'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('ScrollChat clients cannot mark a LiveKit room as live', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261209170000_scrollchat_live_room_status_authorization.sql'), 'utf8');
  assert.match(migration, /drop policy if exists "Hosts manage lifecycle of their own ScrollChat live rooms"/);
  assert.match(migration, /for update to authenticated[\s\S]*?with check \(auth\.uid\(\) = host_id and status = 'closed'\)/);
  assert.match(migration, /live transition is server-only/i);
});
