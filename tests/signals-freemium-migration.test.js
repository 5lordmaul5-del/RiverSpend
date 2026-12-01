'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('migration persists a per-account Signals lifetime unlock and fixed EUR price', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /price_cents integer not null default 100 check \(price_cents = 100\)/);
  assert.match(sql, /currency text not null default 'EUR' check \(currency = 'EUR'\)/);
  assert.match(sql, /signals_lifetime_unlocks_one_active_per_user/);
  assert.match(sql, /signals_has_lifetime_unlock/);
});

test('migration enforces premium rules in database policies, not only in the user interface', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /rs_chat_messages_insert_sender[\s\S]*message_type in \('text','image','video'\)/);
  assert.match(sql, /signals_create_group[\s\S]*SIGNALS_LIFETIME_UNLOCK_REQUIRED/);
  assert.match(sql, /Signals members can upload conversation media[\s\S]*metadata->>'mimetype'/);
  assert.match(sql, /Signals status media upload own[\s\S]*signals_has_lifetime_unlock/);\n  assert.match(sql, /metadata->>'size'[\s\S]*10485760/);\n  assert.match(sql, /metadata->>'size'[\s\S]*52428800/);
  assert.match(sql, /Participants can set their own Enigma consent[\s\S]*signals_has_lifetime_unlock/);
});

test('migration restricts entitlement reads to the authenticated owner and grants no browser writes', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /revoke all on public\.signals_lifetime_unlocks from anon, authenticated/i);
  assert.match(sql, /grant select on public\.signals_lifetime_unlocks to authenticated/i);
  assert.match(sql, /using \(user_id = auth\.uid\(\) and status = 'active'\)/i);
});

test('membership helper functions cannot be used to probe another account', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.equal((sql.match(/p_user_id = auth\.uid\(\)/g) || []).length, 3);
  assert.match(sql, /revoke all on function public\.signals_is_active_member\(uuid, uuid\) from public, anon/i);
  assert.match(sql, /revoke all on function public\.signals_is_active_member_text\(text, uuid\) from public, anon/i);
});
