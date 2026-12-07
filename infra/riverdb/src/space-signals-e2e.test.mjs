import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { createRiverDbSignalsStore } from './space-signals-store.mjs';
import { createSignalsHandler } from './space-signals-handler.mjs';

const { Pool } = pg;
const connectionString = process.env.RIVERDB_DATABASE_URL;

function response() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function request(handler, subject, method, action, body = {}, query = {}) {
  const res = response();
  return handler({
    method,
    query: { action, ...query },
    headers: { 'x-riverdb-test-subject': subject },
    body
  }, res).then(() => res);
}

test('two-account SpaceSignals round trip persists, receives, reads, retries and reopens', {
  skip: !connectionString && 'RIVERDB_DATABASE_URL is required for the isolated PostgreSQL integration test'
}, async () => {
  const pool = new Pool({ connectionString, max: 3 });
  const store = createRiverDbSignalsStore({ pool });
  const subjectA = 'riverdb-e2e-a-' + crypto.randomUUID();
  const subjectB = 'riverdb-e2e-b-' + crypto.randomUUID();
  let userA;
  let userB;
  let conversationId;

  const allowedSubjects = new Set([subjectA, subjectB]);
  const handler = createSignalsHandler({
    authenticate: async (req) => {
      const id = req.headers['x-riverdb-test-subject'];
      return allowedSubjects.has(id) ? { user: { id } } : { user: null, error: 'test_identity_required' };
    },
    getStore: async () => store,
    resolveContact: async ({ subject }) => {
      if (!allowedSubjects.has(subject)) return null;
      return (await store.resolveIdentity({ provider: 'supabase', subject })).userId;
    },
    mapError: (error) => ({
      status: error?.code === '42501' ? 403 : 500,
      message: error?.message || 'isolated_test_error'
    })
  });

  try {
    userA = (await store.resolveIdentity({ provider: 'supabase', subject: subjectA })).userId;
    userB = (await store.resolveIdentity({ provider: 'supabase', subject: subjectB })).userId;

    // A starts a direct chat with B through the same HTTP handler used by the API route.
    const created = await request(handler, subjectA, 'POST', 'direct', { otherUserId: subjectB });
    assert.equal(created.statusCode, 201);
    conversationId = created.body.conversation.id;
    assert.ok(conversationId);

    // Both authenticated accounts must see the same conversation and external peer identity.
    const listA = await request(handler, subjectA, 'GET', 'conversations');
    const listB = await request(handler, subjectB, 'GET', 'conversations');
    assert.equal(listA.statusCode, 200);
    assert.equal(listB.statusCode, 200);
    assert.equal(listA.body.conversations[0].id, conversationId);
    assert.equal(listB.body.conversations[0].id, conversationId);
    assert.equal(listA.body.conversations[0].other_user_id, subjectB);
    assert.equal(listB.body.conversations[0].other_user_id, subjectA);

    // A sends a message; B retrieves it through the authenticated messages endpoint.
    const clientMessageId = crypto.randomUUID();
    const sent = await request(handler, subjectA, 'POST', 'messages', {
      conversationId, body: 'Messaggio di collaudo A → B', clientMessageId
    });
    assert.equal(sent.statusCode, 201);
    const messageId = sent.body.message.id;
    assert.ok(messageId);

    const received = await request(handler, subjectB, 'GET', 'messages', {}, { conversationId });
    assert.equal(received.statusCode, 200);
    assert.equal(received.body.messages.length, 1);
    assert.equal(received.body.messages[0].id, messageId);
    assert.equal(received.body.messages[0].sender_external_subject, subjectA);
    assert.equal(received.body.messages[0].body, 'Messaggio di collaudo A → B');
    assert.equal(received.body.messages[0].read_at, null);

    // A network retry with the same client ID must return the same persisted row.
    const retry = await request(handler, subjectA, 'POST', 'messages', {
      conversationId, body: 'Messaggio di collaudo A → B', clientMessageId
    });
    assert.equal(retry.statusCode, 201);
    assert.equal(retry.body.message.id, messageId);
    assert.equal(retry.body.message.duplicate, true);
    const afterRetry = await store.listMessages({ authenticated: true, userId: userA }, conversationId);
    assert.equal(afterRetry.length, 1);

    // B marks the conversation read. The receipt is visible to B and unread count returns to zero.
    const marked = await request(handler, subjectB, 'POST', 'read-conversation', { conversationId });
    assert.equal(marked.statusCode, 200);
    assert.equal(marked.body.markedCount, 1);
    const unreadB = await request(handler, subjectB, 'GET', 'unread');
    assert.equal(unreadB.statusCode, 200);
    assert.equal(unreadB.body.unread.some((row) => row.conversation_id === conversationId), false);
    const readBack = await request(handler, subjectB, 'GET', 'messages', {}, { conversationId });
    assert.ok(readBack.body.messages[0].read_at);

    // Reload/reopen must return the original conversation and its original message.
    const reopened = await request(handler, subjectA, 'POST', 'direct', { otherUserId: subjectB });
    assert.equal(reopened.statusCode, 200);
    assert.equal(reopened.body.conversation.id, conversationId);
    const history = await request(handler, subjectA, 'GET', 'messages', {}, { conversationId });
    assert.equal(history.statusCode, 200);
    assert.equal(history.body.messages.length, 1);
    assert.equal(history.body.messages[0].id, messageId);
  } finally {
    if (conversationId) {
      // The owner-history trigger intentionally prevents deleting owner rows;
      // demote this disposable test owner before cascading test cleanup.
      await pool.query("UPDATE signals.conversation_members SET member_role = 'admin' WHERE conversation_id = $1 AND member_role = 'owner'", [conversationId]);
      await pool.query('DELETE FROM signals.conversations WHERE id = $1', [conversationId]);
    }
    const ids = [userA, userB].filter(Boolean);
    if (ids.length) {
      await pool.query('DELETE FROM identity.users WHERE id = ANY($1::uuid[])', [ids]);
    }
    await pool.end();
  }
});


test('three-account SpaceSignals group lifecycle enforces roles, membership and read receipts', {
  skip: !connectionString && 'RIVERDB_DATABASE_URL is required for the isolated PostgreSQL integration test'
}, async () => {
  const pool = new Pool({ connectionString, max: 3 });
  const store = createRiverDbSignalsStore({ pool });
  const subjectA = 'riverdb-group-a-' + crypto.randomUUID();
  const subjectB = 'riverdb-group-b-' + crypto.randomUUID();
  const subjectC = 'riverdb-group-c-' + crypto.randomUUID();
  const allowedSubjects = new Set([subjectA, subjectB, subjectC]);
  const users = [];
  let groupId;

  const handler = createSignalsHandler({
    authenticate: async (req) => {
      const id = req.headers['x-riverdb-test-subject'];
      return allowedSubjects.has(id) ? { user: { id } } : { user: null, error: 'test_identity_required' };
    },
    getStore: async () => store,
    resolveContact: async ({ subject }) => {
      if (!allowedSubjects.has(subject)) return null;
      return (await store.resolveIdentity({ provider: 'supabase', subject })).userId;
    },
    mapError: (error) => ({
      status: error?.code === '42501' ? 403 : error?.code === '23503' ? 404 : 500,
      message: error?.message || 'isolated_group_test_error'
    })
  });

  try {
    for (const subject of [subjectA, subjectB, subjectC]) {
      users.push((await store.resolveIdentity({ provider: 'supabase', subject })).userId);
    }

    const created = await request(handler, subjectA, 'POST', 'groups', {
      name: 'Collaudo RiverSignals',
      memberIds: [subjectB]
    });
    assert.equal(created.statusCode, 201);
    groupId = created.body.conversation.id;
    assert.equal(created.body.conversation.conversation_type, 'group');
    assert.equal(created.body.conversation.member_count, 2);

    const initialMembers = await request(handler, subjectA, 'GET', 'members', {}, { conversationId: groupId });
    assert.equal(initialMembers.statusCode, 200);
    assert.deepEqual(new Set(initialMembers.body.members.map((member) => member.user_id)), new Set([subjectA, subjectB]));

    // A normal member cannot invite contacts until an owner explicitly promotes them.
    const deniedInvite = await request(handler, subjectB, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectC]
    });
    assert.equal(deniedInvite.statusCode, 403);

    const promoted = await request(handler, subjectA, 'PATCH', 'member', {
      conversationId: groupId, memberId: subjectB, role: 'admin'
    });
    assert.equal(promoted.statusCode, 200);
    assert.equal(promoted.body.member.member_role, 'admin');

    const invited = await request(handler, subjectB, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectC]
    });
    assert.equal(invited.statusCode, 200);
    assert.equal(invited.body.added, 1);

    const sent = await request(handler, subjectA, 'POST', 'messages', {
      conversationId: groupId,
      body: 'Messaggio di gruppo A → B e C',
      clientMessageId: crypto.randomUUID()
    });
    assert.equal(sent.statusCode, 201);
    const messageId = sent.body.message.id;

    for (const recipient of [subjectB, subjectC]) {
      const received = await request(handler, recipient, 'GET', 'messages', {}, { conversationId: groupId });
      assert.equal(received.statusCode, 200);
      assert.equal(received.body.messages.length, 1);
      assert.equal(received.body.messages[0].id, messageId);
      assert.equal(received.body.messages[0].sender_external_subject, subjectA);
      assert.equal(received.body.messages[0].read_at, null);
    }

    const readC = await request(handler, subjectC, 'POST', 'read-conversation', { conversationId: groupId });
    assert.equal(readC.statusCode, 200);
    assert.equal(readC.body.markedCount, 1);
    const readBackC = await request(handler, subjectC, 'GET', 'messages', {}, { conversationId: groupId });
    assert.ok(readBackC.body.messages[0].read_at);
    const unreadC = await request(handler, subjectC, 'GET', 'unread');
    assert.equal(unreadC.body.unread.some((row) => row.conversation_id === groupId), false);

    const left = await request(handler, subjectB, 'POST', 'leave', { conversationId: groupId });
    assert.equal(left.statusCode, 200);
    assert.equal(left.body.left, true);
    const blockedAfterLeave = await request(handler, subjectB, 'POST', 'messages', {
      conversationId: groupId, body: 'Non deve passare'
    });
    assert.equal(blockedAfterLeave.statusCode, 403);

    // An owner can restore a departed member without duplicating the membership row.
    const restored = await request(handler, subjectA, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectB]
    });
    assert.equal(restored.statusCode, 200);
    assert.equal(restored.body.added, 1);
    const restoredMessages = await request(handler, subjectB, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(restoredMessages.statusCode, 200);
    assert.equal(restoredMessages.body.messages.length, 1);
    assert.equal(restoredMessages.body.messages[0].id, messageId);
  } finally {
    if (groupId) {
      await pool.query("UPDATE signals.conversation_members SET member_role = 'admin' WHERE conversation_id = $1 AND member_role = 'owner'", [groupId]);
      await pool.query('DELETE FROM signals.conversations WHERE id = $1', [groupId]);
    }
    if (users.length) await pool.query('DELETE FROM identity.users WHERE id = ANY($1::uuid[])', [users]);
    await pool.end();
  }
});
