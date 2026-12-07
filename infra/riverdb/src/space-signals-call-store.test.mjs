import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbSignalsCallStore } from './space-signals-call-store.mjs';

const user = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const peer = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const conversation = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const call = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const signal = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

function poolFor({ rows = [], rowCount = rows.length } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, values) { calls.push({ sql, values }); return { rows, rowCount }; }
  };
}

test('call signaling stores only short-lived control envelopes for active direct-chat members', async () => {
  const pool = poolFor({ rows: [{ id: signal, conversation_id: conversation, call_id: call, event_type: 'invite' }] });
  const store = createRiverDbSignalsCallStore({ pool });
  const result = await store.sendCallSignal(
    { authenticated: true, userId: user },
    { conversationId: conversation, callId: call, recipientId: peer, eventType: 'invite', payload: { kind: 'video' } }
  );
  assert.equal(result.id, signal);
  assert.match(pool.calls[0].sql, /conversation_type = 'direct'/);
  assert.match(pool.calls[0].sql, /m\.left_at IS NULL/);
  assert.equal(pool.calls[0].values[2], user);
  assert.equal(pool.calls[0].values[3], peer);
});

test('call signaling rejects unauthenticated callers and invalid event types before SQL', async () => {
  const pool = poolFor();
  const store = createRiverDbSignalsCallStore({ pool });
  await assert.rejects(() => store.sendCallSignal({}, {
    conversationId: conversation, callId: call, recipientId: peer, eventType: 'invite'
  }), /unauthenticated/);
  await assert.rejects(() => store.sendCallSignal(
    { authenticated: true, userId: user },
    { conversationId: conversation, callId: call, recipientId: peer, eventType: 'drop-database' }
  ), /invalid_call_event/);
  assert.equal(pool.calls.length, 0);
});

test('call signaling rejects oversized payloads and self-directed signals', async () => {
  const pool = poolFor();
  const store = createRiverDbSignalsCallStore({ pool });
  await assert.rejects(() => store.sendCallSignal(
    { authenticated: true, userId: user },
    { conversationId: conversation, callId: call, recipientId: user, eventType: 'invite' }
  ), /invalid_recipient_id/);
  await assert.rejects(() => store.sendCallSignal(
    { authenticated: true, userId: user },
    { conversationId: conversation, callId: call, recipientId: peer, eventType: 'offer', payload: { sdp: 'x'.repeat(70000) } }
  ), /invalid_call_payload/);
  assert.equal(pool.calls.length, 0);
});

test('call signaling lists only the authenticated recipient pending signals', async () => {
  const pool = poolFor({ rows: [{ id: signal, sender_id: peer, event_type: 'ice' }] });
  const store = createRiverDbSignalsCallStore({ pool });
  const rows = await store.listCallSignals({ authenticated: true, userId: user }, { limit: 25 });
  assert.equal(rows[0].id, signal);
  assert.match(pool.calls[0].sql, /s\.recipient_id = \$1/);
  assert.match(pool.calls[0].sql, /s\.expires_at > now\(\)/);
  assert.deepEqual(pool.calls[0].values, [user, 25]);
});

test('call signaling acknowledgements can delete only the recipient envelope', async () => {
  const pool = poolFor({ rows: [{ id: signal }], rowCount: 1 });
  const store = createRiverDbSignalsCallStore({ pool });
  const result = await store.deleteCallSignal({ authenticated: true, userId: user }, signal);
  assert.deepEqual(result, { deleted: true });
  assert.match(pool.calls[0].sql, /id = \$1 AND recipient_id = \$2/);
  assert.deepEqual(pool.calls[0].values, [signal, user]);
});

test('push dispatch lookup exposes only an active sender-owned invite and recipient auth subject', async () => {
  const pool = poolFor({ rows: [{
    id: signal, call_id: call, call_kind: 'audio', recipient_subject: 'supabase-recipient-id'
  }] });
  const store = createRiverDbSignalsCallStore({ pool });
  const invite = await store.getCallInviteForSender(
    { authenticated: true, userId: user, subject: 'supabase-sender-id' },
    signal
  );
  assert.deepEqual(invite, {
    id: signal, call_id: call, call_kind: 'audio', recipient_subject: 'supabase-recipient-id'
  });
  assert.match(pool.calls[0].sql, /s\.event_type = 'invite'/);
  assert.match(pool.calls[0].sql, /s\.expires_at > now\(\)/);
  assert.match(pool.calls[0].sql, /sender\.subject = \$2/);
  assert.match(pool.calls[0].sql, /recipient\.subject AS recipient_subject/);
  assert.deepEqual(pool.calls[0].values, [signal, 'supabase-sender-id']);
});

test('push dispatch lookup requires authenticated sender and valid signal id', async () => {
  const pool = poolFor();
  const store = createRiverDbSignalsCallStore({ pool });
  await assert.rejects(() => store.getCallInviteForSender({}, signal), /unauthenticated/);
  await assert.rejects(() => store.getCallInviteForSender(
    { authenticated: true, userId: user, subject: 'supabase-sender-id' }, 'not-a-uuid'
  ), /invalid_signal_id/);
  assert.equal(pool.calls.length, 0);
});

test('message push recipient lookup is sender-owned and includes active group members only', async () => {
  const pool = poolFor({ rows: [
    { id: signal, conversation_id: conversation, recipient_subject: 'peer-supabase', conversation_type: 'group' },
    { id: signal, conversation_id: conversation, recipient_subject: 'peer-2-supabase', conversation_type: 'group' }
  ] });
  const store = createRiverDbSignalsCallStore({ pool });
  const recipients = await store.getMessagePushRecipientsForSender(
    { authenticated: true, userId: user, subject: 'sender-supabase' }, signal
  );
  assert.equal(recipients.length, 2);
  assert.match(pool.calls[0].sql, /msg\.deleted_at IS NULL/);
  assert.match(pool.calls[0].sql, /sender\.subject = \$2/);
  assert.match(pool.calls[0].sql, /member\.left_at IS NULL/);
  assert.match(pool.calls[0].sql, /recipient\.subject AS recipient_subject/);
  assert.deepEqual(pool.calls[0].values, [signal, 'sender-supabase']);
});

test('message push recipient lookup validates caller and message UUID before SQL', async () => {
  const pool = poolFor();
  const store = createRiverDbSignalsCallStore({ pool });
  await assert.rejects(() => store.getMessagePushRecipientsForSender({}, signal), /unauthenticated/);
  await assert.rejects(() => store.getMessagePushRecipientsForSender(
    { authenticated: true, userId: user, subject: 'sender-supabase' }, 'invalid'
  ), /invalid_message_id/);
  assert.equal(pool.calls.length, 0);
});
