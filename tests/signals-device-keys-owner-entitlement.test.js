'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('device public keys remain available to authenticated accounts without exposing private keys', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261203210000_signals_device_keys_and_owner_entitlement.sql'), 'utf8');
  assert.match(sql, /for select to authenticated\s+using \(true\)/i);
  assert.match(sql, /for insert to authenticated\s+with check \(auth\.uid\(\) = user_id\)/i);
  assert.match(sql, /for update to authenticated\s+using \(auth\.uid\(\) = user_id\)/i);
  assert.match(sql, /for delete to authenticated\s+using \(auth\.uid\(\) = user_id\)/i);
  assert.match(sql, /private key material remains local/i);
});

test('owner entitlement depends only on server-controlled app metadata', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261203210000_signals_device_keys_and_owner_entitlement.sql'), 'utf8');
  assert.match(sql, /auth\.jwt\(\)->'app_metadata'->>'riverspend_role'/i);
  assert.match(sql, /in \('owner','ceo'\)/i);
  assert.doesNotMatch(sql, /user_metadata/);
  assert.match(sql, /revoke all on function public\.signals_is_platform_owner\(\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.signals_is_platform_owner\(\) to authenticated/i);
});

test('lifetime entitlement remains scoped to the signed-in user and recognizes verified unlocks or owner role', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261203210000_signals_device_keys_and_owner_entitlement.sql'), 'utf8');
  assert.match(sql, /p_user_id = auth\.uid\(\)/i);
  assert.match(sql, /public\.signals_is_platform_owner\(\)/i);
  assert.match(sql, /u\.status = 'active'/i);
  assert.match(sql, /revoke all on function public\.signals_has_lifetime_unlock\(uuid\) from public, anon/i);
});
