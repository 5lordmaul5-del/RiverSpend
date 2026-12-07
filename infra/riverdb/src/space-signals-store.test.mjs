import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbSignalsStore } from './space-signals-store.mjs';

const USER = '11111111-1111-4111-8111-111111111111';
const CONVERSATION = '22222222-2222-4222-8222-222222222222';
const MESSAGE = '33333333-3333-4333-8333-333333333333';
const principal = { authenticated: true, userId: USER };

function mockPool(handler = async () => ({ rows: [] })) {
  const calls = [];
  const client = {
    async query(sql, values = []) {
      calls.push({ sql, values });
      return handler(sql, values);
    },
    release() { calls.push({ sql: 'RELEASE', values: [] }); }
  };
  return {
    calls,
    async query(sql, values = []) {
      calls.push({ sql, values });
      return handler(sql, values);
    },
    async connect() { return client; }
  };
}

test('adapter requires a server-side pool', () => {
  assert.throws(() => createRiverDbSignalsStore({ pool: null }), /riverdb_pool_required/);
});

test('rejects unauthenticated callers before querying RiverDB', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(store.listConversations({ authenticated: false }), /unauthenticated/);
  assert.equal(pool.calls.length, 0);
});

test('resolves external auth subject inside a transaction', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.startsWith('SELECT user_id')) return { rows: [] };
    if (sql.startsWith('INSERT INTO identity.users')) return { rows: [{ id: USER }] };
    if (sql.includes('INSERT INTO identity.external_identities')) return { rows: [{ user_id: USER }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.resolveIdentity({ provider: 'supabase', subject: USER });
  assert.deepEqual(result, { userId: USER, created: true });
  assert.equal(pool.calls[0].sql, 'BEGIN');
  assert.equal(pool.calls.at(-2).sql, 'COMMIT');
  assert.equal(pool.calls.at(-1).sql, 'RELEASE');
  const identityInsert = pool.calls.find((call) => call.sql.includes('INSERT INTO identity.external_identities'));
  assert.deepEqual(identityInsert.values, [USER, 'supabase', USER]);
  assert.match(identityInsert.sql, /ON CONFLICT \(provider, subject\) DO NOTHING/);
});

test('send message uses bound parameters and verified principal id', async () => {
  const pool = mockPool(async (sql) => sql.includes('INSERT INTO signals.messages')
    ? { rows: [{ id: MESSAGE, conversation_id: CONVERSATION, sender_id: USER, body: 'hello' }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.sendMessage(principal, {
    conversationId: CONVERSATION,
    body: ' hello ',
    metadata: { source: 'test' }
  });
  assert.equal(result.id, MESSAGE);
  const call = pool.calls[0];
  assert.ok(call.sql.includes('SELECT $1, $2, $3, $4, $5::jsonb, $6'));
  assert.deepEqual(call.values, [CONVERSATION, USER, 'hello', 'text', '{"source":"test"}', null]);
});

test('rejects invalid conversation ids and message payloads before database access', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(store.listMessages(principal, 'not-a-uuid'), /invalid_conversation_id/);
  await assert.rejects(store.sendMessage(principal, { conversationId: CONVERSATION, body: '  ' }), /invalid_message_body/);
  assert.equal(pool.calls.length, 0);
});

test('read receipt is scoped to the authenticated user and message', async () => {
  const pool = mockPool(async (sql) => sql.includes('INSERT INTO signals.message_reads')
    ? { rows: [{ message_id: MESSAGE, user_id: USER, read_at: '2026-12-07T00:00:00Z' }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.markMessageRead(principal, MESSAGE);
  assert.equal(result.marked, true);
  assert.deepEqual(pool.calls[0].values, [MESSAGE, USER]);
  assert.match(pool.calls[0].sql, /cm\.left_at IS NULL/);
});


test('identity race reuses the winning provider subject and removes the unused user', async () => {
  const winner = '44444444-4444-4444-8444-444444444444';
  let identityLookups = 0;
  const pool = mockPool(async (sql) => {
    if (sql.startsWith('SELECT user_id')) {
      identityLookups += 1;
      return identityLookups === 1 ? { rows: [] } : { rows: [{ user_id: winner }] };
    }
    if (sql.startsWith('INSERT INTO identity.users')) return { rows: [{ id: USER }] };
    if (sql.includes('INSERT INTO identity.external_identities')) return { rows: [] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.resolveIdentity({ provider: 'supabase', subject: USER });
  assert.deepEqual(result, { userId: winner, created: false });
  assert.ok(pool.calls.some((call) => call.sql === 'DELETE FROM identity.users WHERE id = $1'));
});

test('message pagination cursor is constrained to the requested conversation', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  await store.listMessages(principal, CONVERSATION, { before: MESSAGE });
  const query = pool.calls[0];
  assert.match(query.sql, /cursor_msg\.conversation_id = msg\.conversation_id/);
  assert.match(query.sql, /cursor_msg\.id = \$3/);
  assert.deepEqual(query.values, [CONVERSATION, USER, MESSAGE, 50]);
});


test('conversation list exposes only mapped Supabase participant subjects for direct chats', async () => {
  const pool = mockPool(async (sql) => sql.includes('FROM signals.conversations c')
    ? { rows: [{ id: CONVERSATION, participant_one: USER, participant_two: '55555555-5555-4555-8555-555555555555' }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.listConversations(principal);
  assert.equal(result[0].participant_one, USER);
  assert.match(pool.calls[0].sql, /low_identity\.subject AS participant_one/);
  assert.match(pool.calls[0].sql, /high_identity\.subject AS participant_two/);
  assert.match(pool.calls[0].sql, /other_user_id/);
});

test('conversation members and messages expose external subjects without replacing internal authorization ids', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('FROM signals.messages msg')) {
      return { rows: [{ id: MESSAGE, sender_id: USER, sender_external_subject: USER, body: 'hello' }] };
    }
    if (sql.includes('FROM signals.conversation_members cm')) {
      return { rows: [{ riverdb_user_id: USER, user_id: USER, external_subject: USER, member_role: 'owner' }] };
    }
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const members = await store.listConversationMembers(principal, CONVERSATION);
  const messages = await store.listMessages(principal, CONVERSATION);
  assert.equal(members[0].user_id, USER);
  assert.equal(members[0].riverdb_user_id, USER);
  assert.equal(members[0].external_subject, USER);
  assert.equal(messages[0].sender_id, USER);
  assert.equal(messages[0].sender_external_subject, USER);
  assert.match(pool.calls[0].sql, /external_identity\.subject AS external_subject/);
  assert.match(pool.calls[1].sql, /sender_identity\.subject AS sender_external_subject/);
});
