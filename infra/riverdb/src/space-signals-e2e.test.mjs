import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { createRiverDbSignalsStore } from './space-signals-store.mjs';
import { createRiverDbSignalsCallStore } from './space-signals-call-store.mjs';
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
  const subjectD = 'riverdb-group-outsider-' + crypto.randomUUID();
  const subjectE = 'riverdb-group-member-e-' + crypto.randomUUID();
  const allowedSubjects = new Set([subjectA, subjectB, subjectC, subjectD, subjectE]);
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
      status: error?.code === '42501' ? 403 : error?.code === '23503' ? 404 : error?.code === '23514' ? 409 : 500,
      message: error?.message || 'isolated_group_test_error'
    })
  });

  try {
    for (const subject of [subjectA, subjectB, subjectC, subjectD, subjectE]) {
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

    // Owner promotes C to admin; admin B invites E as a regular member.
    const promotedC = await request(handler, subjectA, 'PATCH', 'member', {
      conversationId: groupId, memberId: subjectC, role: 'admin'
    });
    assert.equal(promotedC.statusCode, 200);
    assert.equal(promotedC.body.member.member_role, 'admin');

    // Re-inviting an active admin is idempotent and must not silently downgrade the role.
    const duplicateActiveInvite = await request(handler, subjectA, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectC, subjectC]
    });
    assert.equal(duplicateActiveInvite.statusCode, 200);
    assert.equal(duplicateActiveInvite.body.added, 0);
    const membersAfterDuplicateInvite = await request(handler, subjectA, 'GET', 'members', {}, { conversationId: groupId });
    assert.equal(membersAfterDuplicateInvite.body.members.find((member) => member.user_id === subjectC).member_role, 'admin');

    const adminInvitedE = await request(handler, subjectB, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectE]
    });
    assert.equal(adminInvitedE.statusCode, 200);
    assert.equal(adminInvitedE.body.added, 1);

    // An admin may remove an ordinary member, but cannot remove another admin.
    const adminRemoveMember = await request(handler, subjectB, 'DELETE', 'member', {
      conversationId: groupId, memberId: subjectE
    });
    assert.equal(adminRemoveMember.statusCode, 200);
    assert.equal(adminRemoveMember.body.removed, true);
    const adminRemoveAdmin = await request(handler, subjectB, 'DELETE', 'member', {
      conversationId: groupId, memberId: subjectC
    });
    assert.equal(adminRemoveAdmin.statusCode, 403);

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

    // Read receipts are private to each recipient: C reading must not mark B as read.
    const stillUnreadForB = await request(handler, subjectB, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(stillUnreadForB.statusCode, 200);
    assert.equal(stillUnreadForB.body.messages[0].read_at, null);
    const unreadBAfterCRead = await request(handler, subjectB, 'GET', 'unread');
    assert.equal(unreadBAfterCRead.body.unread.find((row) => row.conversation_id === groupId)?.unread_count, 1);

    const unreadC = await request(handler, subjectC, 'GET', 'unread');
    assert.equal(unreadC.body.unread.some((row) => row.conversation_id === groupId), false);

    const left = await request(handler, subjectB, 'POST', 'leave', { conversationId: groupId });
    assert.equal(left.statusCode, 200);
    assert.equal(left.body.left, true);
    const blockedAfterLeave = await request(handler, subjectB, 'POST', 'messages', {
      conversationId: groupId, body: 'Non deve passare'
    });
    assert.equal(blockedAfterLeave.statusCode, 403);

    // Messages sent while B is absent must not be delivered or marked read for B.
    const sentWhileBAbsent = await request(handler, subjectA, 'POST', 'messages', {
      conversationId: groupId, body: 'Messaggio inviato durante assenza di B'
    });
    assert.equal(sentWhileBAbsent.statusCode, 201);
    const absentUnread = await request(handler, subjectB, 'GET', 'unread');
    assert.equal(absentUnread.body.unread.some((row) => row.conversation_id === groupId), false);

    // An owner can restore a departed member without duplicating the membership row.
    const restored = await request(handler, subjectA, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectB]
    });
    assert.equal(restored.statusCode, 200);
    assert.equal(restored.body.added, 1);
    const restoredMessages = await request(handler, subjectB, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(restoredMessages.statusCode, 200);
    assert.equal(restoredMessages.body.messages.length, 2);
    assert.equal(restoredMessages.body.messages[0].id, sentWhileBAbsent.body.message.id);
    assert.equal(restoredMessages.body.messages[0].read_at, null);
    assert.equal(restoredMessages.body.messages[1].id, messageId);
    assert.equal(restoredMessages.body.messages[1].read_at, null);
    const unreadAfterRestore = await request(handler, subjectB, 'GET', 'unread');
    assert.equal(unreadAfterRestore.body.unread.find((row) => row.conversation_id === groupId)?.unread_count, 2);
    const readAfterRestore = await request(handler, subjectB, 'POST', 'read-conversation', { conversationId: groupId });
    assert.equal(readAfterRestore.statusCode, 200);
    assert.equal(readAfterRestore.body.markedCount, 2);
    const unreadAfterCatchup = await request(handler, subjectB, 'GET', 'unread');
    assert.equal(unreadAfterCatchup.body.unread.some((row) => row.conversation_id === groupId), false);

    // A non-member may not read group data or mutate membership.
    const outsiderMessages = await request(handler, subjectD, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(outsiderMessages.statusCode, 200);
    assert.deepEqual(outsiderMessages.body.messages, []);
    const outsiderMembers = await request(handler, subjectD, 'GET', 'members', {}, { conversationId: groupId });
    assert.equal(outsiderMembers.statusCode, 200);
    assert.deepEqual(outsiderMembers.body.members, []);
    const outsiderInvite = await request(handler, subjectD, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectD]
    });
    assert.equal(outsiderInvite.statusCode, 403);

    // The owner cannot leave while still holding ownership; the API returns a conflict, not a server error.
    const ownerLeave = await request(handler, subjectA, 'POST', 'leave', { conversationId: groupId });
    assert.equal(ownerLeave.statusCode, 409);
    assert.equal(ownerLeave.body.error, 'owner_must_transfer_before_leaving');

    // Ownership transfer is atomic: B becomes owner and A is demoted to admin.
    const transferred = await request(handler, subjectA, 'POST', 'ownership', {
      conversationId: groupId, newOwnerId: subjectB
    });
    assert.equal(transferred.statusCode, 200);
    assert.equal(transferred.body.owner_id, users[1]);
    assert.equal(transferred.body.previous_owner_id, users[0]);

    const membersAfterTransfer = await request(handler, subjectB, 'GET', 'members', {}, { conversationId: groupId });
    const roleA = membersAfterTransfer.body.members.find((member) => member.user_id === subjectA);
    const roleB = membersAfterTransfer.body.members.find((member) => member.user_id === subjectB);
    assert.equal(roleA.member_role, 'admin');
    assert.equal(roleB.member_role, 'owner');

    // An administrator cannot remove the current owner.
    const adminRemoveOwner = await request(handler, subjectC, 'DELETE', 'member', {
      conversationId: groupId, memberId: subjectB
    });
    assert.equal(adminRemoveOwner.statusCode, 409);

    // Previous owner is now an admin: cannot transfer ownership or change roles.
    const formerOwnerTransfer = await request(handler, subjectA, 'POST', 'ownership', {
      conversationId: groupId, newOwnerId: subjectC
    });
    assert.equal(formerOwnerTransfer.statusCode, 403);
    const formerOwnerRoleChange = await request(handler, subjectA, 'PATCH', 'member', {
      conversationId: groupId, memberId: subjectC, role: 'admin'
    });
    assert.equal(formerOwnerRoleChange.statusCode, 403);

    // New owner can demote A; a normal member cannot invite anyone.
    const demoted = await request(handler, subjectB, 'PATCH', 'member', {
      conversationId: groupId, memberId: subjectA, role: 'member'
    });
    assert.equal(demoted.statusCode, 200);
    assert.equal(demoted.body.member.member_role, 'member');
    const demotedInvite = await request(handler, subjectA, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectD]
    });
    assert.equal(demotedInvite.statusCode, 403);

    // New owner removes C; removed member loses write access and sees no history.
    const removed = await request(handler, subjectB, 'DELETE', 'member', {
      conversationId: groupId, memberId: subjectC
    });
    assert.equal(removed.statusCode, 200);
    assert.equal(removed.body.removed, true);
    const removedSend = await request(handler, subjectC, 'POST', 'messages', {
      conversationId: groupId, body: 'Invio vietato dopo la rimozione'
    });
    assert.equal(removedSend.statusCode, 403);
    const removedHistory = await request(handler, subjectC, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(removedHistory.statusCode, 200);
    assert.deepEqual(removedHistory.body.messages, []);

    // A removed member cannot create read receipts or retain unread access.
    const removedRead = await request(handler, subjectC, 'POST', 'read-conversation', { conversationId: groupId });
    assert.equal(removedRead.statusCode, 200);
    assert.equal(removedRead.body.markedCount, 0);
    const removedUnread = await request(handler, subjectC, 'GET', 'unread');
    assert.equal(removedUnread.statusCode, 200);
    assert.equal(removedUnread.body.unread.some((row) => row.conversation_id === groupId), false);

    // New owner can still send; the group remains active and retains its history.
    const ownerMessage = await request(handler, subjectB, 'POST', 'messages', {
      conversationId: groupId, body: 'Messaggio del nuovo proprietario'
    });
    assert.equal(ownerMessage.statusCode, 201);

    // Rejoining restores access without duplicating membership or fabricating old read receipts.
    const rejoinedC = await request(handler, subjectB, 'POST', 'members', {
      conversationId: groupId, memberIds: [subjectC]
    });
    assert.equal(rejoinedC.statusCode, 200);
    assert.equal(rejoinedC.body.added, 1);
    const rejoinedHistory = await request(handler, subjectC, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(rejoinedHistory.statusCode, 200);
    assert.equal(rejoinedHistory.body.messages.length, 3);
    assert.ok(rejoinedHistory.body.messages.find((message) => message.id === messageId).read_at);
    assert.equal(rejoinedHistory.body.messages.find((message) => message.id === sentWhileBAbsent.body.message.id).read_at, null);
    assert.equal(rejoinedHistory.body.messages.find((message) => message.id === ownerMessage.body.message.id).read_at, null);
    const rejoinedUnread = await request(handler, subjectC, 'GET', 'unread');
    assert.equal(rejoinedUnread.body.unread.find((row) => row.conversation_id === groupId)?.unread_count, 2);

    const ownerHistory = await request(handler, subjectA, 'GET', 'messages', {}, { conversationId: groupId });
    assert.equal(ownerHistory.statusCode, 200);
    assert.equal(ownerHistory.body.messages.length, 3);

  } finally {
    if (groupId) {
      await pool.query("UPDATE signals.conversation_members SET member_role = 'admin' WHERE conversation_id = $1 AND member_role = 'owner'", [groupId]);
      await pool.query('DELETE FROM signals.conversations WHERE id = $1', [groupId]);
    }
    if (users.length) await pool.query('DELETE FROM identity.users WHERE id = ANY($1::uuid[])', [users]);
    await pool.end();
  }
});


test('two-account SpaceSignals WebRTC signaling round trip enforces membership and acknowledgements', {
  skip: !connectionString && 'RIVERDB_DATABASE_URL is required for the isolated PostgreSQL integration test'
}, async () => {
  const pool = new Pool({ connectionString, max: 3 });
  const baseStore = createRiverDbSignalsStore({ pool });
  const callStore = createRiverDbSignalsCallStore({ pool });
  const store = Object.freeze({ ...baseStore, ...callStore });
  const subjectA = 'riverdb-call-a-' + crypto.randomUUID();
  const subjectB = 'riverdb-call-b-' + crypto.randomUUID();
  const subjectOutsider = 'riverdb-call-outsider-' + crypto.randomUUID();
  const allowedSubjects = new Set([subjectA, subjectB, subjectOutsider]);
  const users = [];
  let conversationId;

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
      message: error?.message || 'isolated_call_test_error'
    })
  });

  try {
    for (const subject of [subjectA, subjectB, subjectOutsider]) {
      users.push((await store.resolveIdentity({ provider: 'supabase', subject })).userId);
    }
    const created = await request(handler, subjectA, 'POST', 'direct', { otherUserId: subjectB });
    assert.equal(created.statusCode, 201);
    conversationId = created.body.conversation.id;

    const invite = await request(handler, subjectA, 'POST', 'call-signals', {
      conversationId, callId: crypto.randomUUID(), recipientId: subjectB,
      eventType: 'invite', payload: { kind: 'video' }
    });
    assert.equal(invite.statusCode, 201);
    assert.equal(invite.body.signal.event_type, 'invite');

    const receivedInvite = await request(handler, subjectB, 'GET', 'call-signals');
    assert.equal(receivedInvite.statusCode, 200);
    assert.equal(receivedInvite.body.signals.length, 1);
    assert.equal(receivedInvite.body.signals[0].id, invite.body.signal.id);
    assert.equal(receivedInvite.body.signals[0].sender_id, subjectA);
    assert.ok(new Date(receivedInvite.body.signals[0].expires_at).getTime() > Date.now());

    const acknowledged = await request(handler, subjectB, 'DELETE', 'call-signals', {
      signalId: invite.body.signal.id
    });
    assert.equal(acknowledged.statusCode, 200);
    assert.equal(acknowledged.body.deleted, true);
    const emptyInbox = await request(handler, subjectB, 'GET', 'call-signals');
    assert.deepEqual(emptyInbox.body.signals, []);

    const answer = await request(handler, subjectB, 'POST', 'call-signals', {
      conversationId, callId: invite.body.signal.call_id, recipientId: subjectA,
      eventType: 'answer', payload: { sdp: { type: 'answer', sdp: 'test-sdp' } }
    });
    assert.equal(answer.statusCode, 201);
    const receivedAnswer = await request(handler, subjectA, 'GET', 'call-signals');
    assert.equal(receivedAnswer.body.signals[0].event_type, 'answer');
    assert.equal(receivedAnswer.body.signals[0].sender_id, subjectB);

    const outsiderSignal = await request(handler, subjectOutsider, 'POST', 'call-signals', {
      conversationId, callId: invite.body.signal.call_id, recipientId: subjectA,
      eventType: 'ice', payload: { candidate: { candidate: 'unauthorized' } }
    });
    assert.equal(outsiderSignal.statusCode, 403);

    const wrongRecipientAck = await request(handler, subjectB, 'DELETE', 'call-signals', {
      signalId: answer.body.signal.id
    });
    assert.equal(wrongRecipientAck.statusCode, 200);
    assert.equal(wrongRecipientAck.body.deleted, false);
  } finally {
    if (conversationId) {
      await pool.query("UPDATE signals.conversation_members SET member_role = 'admin' WHERE conversation_id = $1 AND member_role = 'owner'", [conversationId]);
      await pool.query('DELETE FROM signals.conversations WHERE id = $1', [conversationId]);
    }
    if (users.length) await pool.query('DELETE FROM identity.users WHERE id = ANY($1::uuid[])', [users]);
    await pool.end();
  }
});

test('two-account SpaceSignals attachment metadata round trip enforces sender namespace', {
  skip: !connectionString && 'RIVERDB_DATABASE_URL is required for the isolated PostgreSQL integration test'
}, async () => {
  const pool = new Pool({ connectionString, max: 3 });
  const store = Object.freeze({ ...createRiverDbSignalsStore({ pool }), ...createRiverDbSignalsCallStore({ pool }) });
  const subjectA = 'riverdb-attachment-a-' + crypto.randomUUID();
  const subjectB = 'riverdb-attachment-b-' + crypto.randomUUID();
  const allowedSubjects = new Set([subjectA, subjectB]);
  let userA;
  let userB;
  let conversationId;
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
      status: error?.code === '42501' ? 403 : 400,
      message: error?.code || 'isolated_attachment_test_error'
    })
  });

  try {
    userA = (await store.resolveIdentity({ provider: 'supabase', subject: subjectA })).userId;
    userB = (await store.resolveIdentity({ provider: 'supabase', subject: subjectB })).userId;
    const created = await request(handler, subjectA, 'POST', 'direct', { otherUserId: subjectB });
    assert.equal(created.statusCode, 201);
    conversationId = created.body.conversation.id;

    const attachmentPath = conversationId + '/' + subjectA + '/photo.webp';
    const sent = await request(handler, subjectA, 'POST', 'messages', {
      conversationId,
      body: 'Foto di prova',
      messageType: 'image',
      attachmentPath,
      attachmentName: 'photo.webp',
      attachmentMime: 'image/webp',
      attachmentSize: 2048,
      metadata: { upload_status: 'sent' },
      clientMessageId: crypto.randomUUID()
    });
    assert.equal(sent.statusCode, 201);
    assert.equal(sent.body.message.attachment_path, attachmentPath);
    assert.equal(sent.body.message.attachment_mime, 'image/webp');
    const pushRecipients = await store.getMessagePushRecipientsForSender(
      { authenticated: true, userId: userA, subject: subjectA },
      sent.body.message.id
    );
    assert.deepEqual(pushRecipients.map(row => row.recipient_subject), [subjectB]);

    const received = await request(handler, subjectB, 'GET', 'messages', {}, { conversationId });
    assert.equal(received.statusCode, 200);
    assert.equal(received.body.messages.length, 1);
    assert.equal(received.body.messages[0].sender_external_subject, subjectA);
    assert.equal(received.body.messages[0].attachment_path, attachmentPath);
    assert.equal(received.body.messages[0].attachment_name, 'photo.webp');
    assert.equal(received.body.messages[0].attachment_size, '2048');

    const spoofed = await request(handler, subjectB, 'POST', 'messages', {
      conversationId,
      body: 'Allegato non autorizzato',
      messageType: 'image',
      attachmentPath: conversationId + '/' + subjectA + '/not-mine.webp',
      attachmentName: 'not-mine.webp',
      attachmentMime: 'image/webp',
      attachmentSize: 2048,
      clientMessageId: crypto.randomUUID()
    });
    assert.equal(spoofed.statusCode, 400);
    const afterSpoof = await store.listMessages({ authenticated: true, userId: userB }, conversationId);
    assert.equal(afterSpoof.length, 1);
  } finally {
    if (conversationId) {
      await pool.query("UPDATE signals.conversation_members SET member_role = 'admin' WHERE conversation_id = $1 AND member_role = 'owner'", [conversationId]);
      await pool.query('DELETE FROM signals.conversations WHERE id = $1', [conversationId]);
    }
    const ids = [userA, userB].filter(Boolean);
    if (ids.length) await pool.query('DELETE FROM identity.users WHERE id = ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
