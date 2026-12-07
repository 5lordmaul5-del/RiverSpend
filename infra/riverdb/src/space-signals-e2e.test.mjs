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
