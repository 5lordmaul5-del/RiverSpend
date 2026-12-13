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
  assert.ok(call.sql.includes('SELECT $1, $2, NULLIF($3, \'\'), $4, $5, $6, $7, $8, $9::jsonb, $10'));
  assert.deepEqual(call.values, [CONVERSATION, USER, 'hello', 'text', null, null, null, null, '{"source":"test"}', null]);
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


test('conversation list includes latest message preview fields for the inbox', async () => {
  const pool = mockPool(async (sql) => sql.includes('FROM signals.conversations c')
    ? { rows: [{
      id: CONVERSATION,
      participant_one: USER,
      participant_two: '55555555-5555-4555-8555-555555555555',
      last_message_body: 'Ci vediamo domani',
      last_message_type: 'text',
      last_message_sender_id: USER,
      last_message_at: '2026-12-08T03:00:00.000Z'
    }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.listConversations(principal);
  assert.equal(result[0].participant_one, USER);
  assert.equal(result[0].last_message_body, 'Ci vediamo domani');
  assert.equal(result[0].last_message_type, 'text');
  assert.equal(result[0].last_message_sender_id, USER);
  assert.match(pool.calls[0].sql, /last_message\.body AS last_message_body/);
  assert.match(pool.calls[0].sql, /last_message\.message_type AS last_message_type/);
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

test('send message persists private attachment metadata under the verified sender path', async () => {
  const pool = mockPool(async (sql) => sql.includes('INSERT INTO signals.messages')
    ? { rows: [{
      id: MESSAGE, conversation_id: CONVERSATION, sender_id: USER, body: 'Foto',
      message_type: 'image', attachment_path: CONVERSATION + '/' + USER + '/photo.webp',
      attachment_name: 'photo.webp', attachment_mime: 'image/webp', attachment_size: 2048
    }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.sendMessage({ ...principal, subject: USER }, {
    conversationId: CONVERSATION, body: 'Foto', messageType: 'image',
    attachmentPath: CONVERSATION + '/' + USER + '/photo.webp',
    attachmentName: 'photo.webp', attachmentMime: 'image/webp', attachmentSize: 2048,
    metadata: { upload_status: 'sent' }, clientMessageId: MESSAGE
  });
  assert.equal(result.attachment_path, CONVERSATION + '/' + USER + '/photo.webp');
  assert.equal(result.attachment_size, 2048);
  assert.match(pool.calls[0].sql, /attachment_path, attachment_name, attachment_mime, attachment_size/);
  assert.equal(pool.calls[0].values[4], CONVERSATION + '/' + USER + '/photo.webp');
  assert.equal(pool.calls[0].values[5], 'photo.webp');
  assert.equal(pool.calls[0].values[6], 'image/webp');
  assert.equal(pool.calls[0].values[7], 2048);
});

test('rejects attachment paths outside the verified conversation and sender namespace', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(() => store.sendMessage({ ...principal, subject: USER }, {
    conversationId: CONVERSATION, body: 'Foto', messageType: 'image',
    attachmentPath: 'another-conversation/' + USER + '/photo.webp',
    attachmentName: 'photo.webp', attachmentMime: 'image/webp', attachmentSize: 2048
  }), /invalid_attachment_path/);
  await assert.rejects(() => store.sendMessage({ ...principal, subject: USER }, {
    conversationId: CONVERSATION, body: 'Foto', messageType: 'image',
    attachmentPath: CONVERSATION + '/' + USER + '/../photo.webp',
    attachmentName: 'photo.webp', attachmentMime: 'image/webp', attachmentSize: 2048
  }), /invalid_attachment_path/);
  await assert.rejects(() => store.sendMessage(principal, {
    conversationId: CONVERSATION, body: 'Foto', messageType: 'image',
    attachmentPath: CONVERSATION + '/' + USER + '/photo.webp',
    attachmentName: 'photo.webp', attachmentMime: 'image/webp', attachmentSize: 2048
  }), /invalid_attachment_path/);
  assert.equal(pool.calls.length, 0);
});

test('enforces image/video attachment MIME and size limits before database access', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  const path = CONVERSATION + '/' + USER + '/upload.bin';
  await assert.rejects(() => store.sendMessage({ ...principal, subject: USER }, {
    conversationId: CONVERSATION, body: 'Foto', messageType: 'image',
    attachmentPath: path, attachmentName: 'upload.bin', attachmentMime: 'application/octet-stream', attachmentSize: 2048
  }), /invalid_attachment_type_or_size/);
  await assert.rejects(() => store.sendMessage({ ...principal, subject: USER }, {
    conversationId: CONVERSATION, body: 'Foto', messageType: 'image',
    attachmentPath: path, attachmentName: 'upload.bin', attachmentMime: 'image/png', attachmentSize: 11 * 1024 * 1024
  }), /invalid_attachment_type_or_size/);
  await assert.rejects(() => store.sendMessage({ ...principal, subject: USER }, {
    conversationId: CONVERSATION, body: 'file', messageType: 'file',
    attachmentPath: path, attachmentName: 'upload.bin', attachmentMime: 'application/octet-stream', attachmentSize: 51 * 1024 * 1024
  }), /invalid_attachment_size/);
  assert.equal(pool.calls.length, 0);
});

test('attachment authorization is scoped to active conversation membership', async () => {
  const pool = mockPool(async (sql) => sql.includes('SELECT 1 FROM signals.conversation_members')
    ? { rows: [{ '?column?': 1 }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  assert.equal(await store.isActiveConversationMember(principal, CONVERSATION), true);
  assert.match(pool.calls[0].sql, /user_id = \$2 AND left_at IS NULL/);
  assert.deepEqual(pool.calls[0].values, [CONVERSATION, USER]);
});

test('attachment lookup returns a path only to an active member of the message conversation', async () => {
  const pool = mockPool(async (sql) => sql.includes('FROM signals.messages msg')
    ? { rows: [{ id: MESSAGE, conversation_id: CONVERSATION, sender_id: USER, attachment_path: CONVERSATION + '/' + USER + '/photo.webp' }] }
    : { rows: [] });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.getMessageAttachment(principal, MESSAGE);
  assert.equal(result.attachment_path, CONVERSATION + '/' + USER + '/photo.webp');
  assert.match(pool.calls[0].sql, /msg\.deleted_at IS NULL/);
  assert.match(pool.calls[0].sql, /cm\.left_at IS NULL/);
  assert.deepEqual(pool.calls[0].values, [MESSAGE, USER]);
});

test('incremental message sync returns inserts, edits, deletes and read receipts within an authorized conversation', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('SELECT now() AS server_time')) return { rows: [{ server_time: '2026-12-07T12:00:00.000Z' }] };
    if (sql.includes('FROM signals.messages msg')) return { rows: [{ id: MESSAGE, conversation_id: CONVERSATION, body: 'updated', edited_at: '2026-12-07T11:59:00.000Z' }] };
    return { rows: [] };
  });
  const store = createRiverDbSignalsStore({ pool });
  const result = await store.syncMessages(principal, CONVERSATION, { since: '2026-12-07T11:58:00.000Z', limit: 100 });
  assert.equal(result.serverTime, '2026-12-07T12:00:00.000Z');
  assert.equal(result.messages[0].id, MESSAGE);
  const query = pool.calls.find((call) => call.sql.includes('FROM signals.messages msg'));
  assert.match(query.sql, /msg\.created_at >= \$3::timestamptz/);
  assert.match(query.sql, /msg\.edited_at >= \$3::timestamptz/);
  assert.match(query.sql, /msg\.deleted_at >= \$3::timestamptz/);
  assert.match(query.sql, /read_receipt\.read_at >= \$3::timestamptz/);
  assert.match(query.sql, /cm\.left_at IS NULL/);
  assert.equal(query.values[0], CONVERSATION);
  assert.equal(query.values[1], USER);
  assert.equal(query.values[2], '2026-12-07T11:56:00.000Z');
  assert.equal(query.values[3], 100);
});

test('incremental message sync rejects malformed cursors before database access', async () => {
  const pool = mockPool();
  const store = createRiverDbSignalsStore({ pool });
  await assert.rejects(store.syncMessages(principal, CONVERSATION, { since: 'not-a-date' }), /invalid_sync_cursor/);
  assert.equal(pool.calls.length, 0);
});
