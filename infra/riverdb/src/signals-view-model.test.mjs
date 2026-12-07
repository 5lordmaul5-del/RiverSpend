import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapRiverDbConversation,
  mapRiverDbMessage,
  mapRiverDbMember,
  mapRiverDbUnreadCounts
} from '../../../lib/riverdb/signals-view-model.mjs';

test('conversation view model exposes the activity timestamp expected by Signals', () => {
  const row = mapRiverDbConversation({ id: 'c1', created_at: '2026-12-01', updated_at: '2026-12-02' });
  assert.equal(row.last_message_at, '2026-12-02');
});

test('message view model uses the verified Supabase subject, never the internal RiverDB UUID', () => {
  const row = mapRiverDbMessage({
    id: 'm1', sender_id: 'riverdb-internal-id',
    sender_external_subject: 'supabase-auth-user-id', body: 'ciao'
  });
  assert.equal(row.sender_id, 'supabase-auth-user-id');
  assert.equal(row.read_at, null);
  assert.equal(row.displayBody, 'ciao');
});

test('message view model safely falls back when an external sender mapping is absent', () => {
  const row = mapRiverDbMessage({ id: 'm2', sender_id: 'legacy-id', body: null });
  assert.equal(row.sender_id, 'legacy-id');
  assert.equal(row.displayBody, '');
});

test('member view model exposes the external identity used by the browser profile list', () => {
  const row = mapRiverDbMember({ user_id: 'internal-id', external_subject: 'auth-id', riverdb_user_id: 'internal-id' });
  assert.equal(row.user_id, 'auth-id');
  assert.equal(row.riverdb_user_id, 'internal-id');
});

test('unread counts are keyed by conversation and normalized to non-negative numbers', () => {
  assert.deepEqual(mapRiverDbUnreadCounts([
    { conversation_id: 'c1', unread_count: '3' },
    { conversation_id: 'c2', unread_count: -1 }
  ]), { c1: 3, c2: 0 });
});

test('view model rejects malformed API payloads instead of silently fabricating records', () => {
  assert.throws(() => mapRiverDbConversation(null), /invalid_signals_conversation/);
  assert.throws(() => mapRiverDbMessage({}), /invalid_signals_message/);
  assert.throws(() => mapRiverDbMember({}), /invalid_signals_member/);
  assert.throws(() => mapRiverDbUnreadCounts({}), /invalid_signals_unread_counts/);
});
