import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  new URL('../supabase/migrations/20261207120000_signals_message_edit_delete_lifecycle.sql', import.meta.url),
  'utf8',
);

test('Signals message lifecycle migration is transactional and additive', () => {
  assert.match(migration, /\nBEGIN;/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS edited_at timestamptz/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS deleted_at timestamptz/);
  assert.match(migration, /COMMIT;\s*$/);
});

test('message editing is sender-only, active-member-only and excludes ENIGMA', () => {
  assert.match(migration, /m\.sender_id = v_uid/);
  assert.match(migration, /signals_is_active_member\(m\.conversation_id, v_uid\)/);
  assert.match(migration, /m\.message_type = 'text'/);
  assert.match(migration, /metadata->>'enigma'.*<> 'true'/);
  assert.match(migration, /m\.deleted_at IS NULL/);
  assert.match(migration, /edited_at = now\(\)/);
});

test('soft deletion clears message content and attachment references', () => {
  for (const field of ['body = NULL', 'attachment_path = NULL', 'attachment_name = NULL', 'attachment_mime = NULL', 'attachment_size = NULL', "metadata = '{}'::jsonb", 'deleted_at = now()']) {
    assert.ok(migration.includes(field), `missing soft-delete operation: ${field}`);
  }
});

test('lifecycle RPCs are not executable by public or anon', () => {
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.signals_edit_own_message\(uuid, text\) FROM PUBLIC, anon/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.signals_delete_own_message\(uuid\) FROM PUBLIC, anon/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.signals_edit_own_message\(uuid, text\) TO authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.signals_delete_own_message\(uuid\) TO authenticated/);
});
