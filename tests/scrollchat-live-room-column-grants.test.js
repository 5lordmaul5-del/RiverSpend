'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('ScrollChat Live client updates are limited to lifecycle columns', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261209180000_scrollchat_live_room_column_grants.sql'), 'utf8');
  assert.match(migration, /revoke update on table public\.rs_scrollchat_live_rooms from authenticated/i);
  assert.match(migration, /grant update \(status, closed_at\) on table public\.rs_scrollchat_live_rooms to authenticated/i);
});
