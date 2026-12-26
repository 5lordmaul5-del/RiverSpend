'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('ScrollChat notification trigger functions are internal-only and use a trusted search path', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261209160000_scrollchat_notification_trigger_hardening.sql'), 'utf8');
  for (const name of ['follow', 'like', 'comment']) {
    assert.match(migration, new RegExp('alter function public\\.rs_scrollchat_notify_' + name + '\\(\\)'));
    assert.match(migration, new RegExp('revoke all on function public\\.rs_scrollchat_notify_' + name + '\\(\\) from public, anon, authenticated'));
    assert.match(migration, new RegExp('comment on function public\\.rs_scrollchat_notify_' + name + '\\(\\)'));
  }
  assert.equal((migration.match(/set search_path = pg_catalog, public/g) || []).length, 3);
});
