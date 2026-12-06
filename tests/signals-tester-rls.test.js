'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Signals tester allowlist is the canonical SQL-backed source for login and RLS', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206180000_signals_private_tester_rls.sql'), 'utf8');
  const api = fs.readFileSync(path.join(__dirname, '..', 'pages', 'api', 'signals', 'tester-access.js'), 'utf8');

  assert.match(migration, /create table if not exists public\.rs_signals_testers[\s\S]*rs_signals_testers_phone_e164_check[\s\S]*phone ~ '\\\\?\+[1-9]\[0-9\]\{7,14\}\
  assert.match(migration, /alter table public\.rs_signals_testers enable row level security/);
  assert.match(migration, /revoke all on public\.rs_signals_testers from anon, authenticated/i);
  assert.match(migration, /grant all on public\.rs_signals_testers to service_role/i);
  assert.match(migration, /create or replace function public\.signals_is_tester\(\)/);
  assert.match(migration, /grant execute on function public\.signals_is_tester\(\) to authenticated/i);
  assert.match(migration, /public\.signals_is_tester\(\)/);
  assert.match(migration, /create or replace function public\.signals_is_active_member\(p_conversation_id uuid, p_user_id uuid\)/);
  assert.match(migration, /create or replace function public\.signals_is_active_member_text\(p_conversation_id_text text, p_user_id uuid\)/);
  assert.match(migration, /rs_signals_profile_appearance[\s\S]*signals_is_tester/);
  assert.match(migration, /signals-avatars[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_create_direct[\s\S]*SpaceSignals tester access required/);
  assert.match(migration, /signals_group_leave[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_call_signals_receive[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_call_signals_send[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_call_signals_delete_received[\s\S]*signals_is_tester/);

  assert.match(api, /\.from\('rs_signals_testers'\)/);
  assert.match(api, /\.eq\('enabled', true\)/);
  assert.match(api, /getSignalsUser\(admin, req\)/);
  assert.doesNotMatch(api, /SIGNALS_TESTER_EMAILS|SIGNALS_TESTER_PHONES/);
});

test('Signals SQL tester gate fails closed for users absent from the enabled allowlist', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206180000_signals_private_tester_rls.sql'), 'utf8');
  assert.match(migration, /t\.enabled = true/);
  assert.match(migration, /where u\.id = auth\.uid\(\)/);
  assert.match(migration, /coalesce\([\s\S]*public\.signals_is_tester\(\)[\s\S]*false/);
});
\)\s*\);/);
  assert.match(migration, /alter table public\.rs_signals_testers enable row level security/);
  assert.match(migration, /revoke all on public\.rs_signals_testers from anon, authenticated/i);
  assert.match(migration, /grant all on public\.rs_signals_testers to service_role/i);
  assert.match(migration, /create or replace function public\.signals_is_tester\(\)/);
  assert.match(migration, /grant execute on function public\.signals_is_tester\(\) to authenticated/i);
  assert.match(migration, /public\.signals_is_tester\(\)/);
  assert.match(migration, /create or replace function public\.signals_is_active_member\(p_conversation_id uuid, p_user_id uuid\)/);
  assert.match(migration, /create or replace function public\.signals_is_active_member_text\(p_conversation_id_text text, p_user_id uuid\)/);
  assert.match(migration, /rs_signals_profile_appearance[\s\S]*signals_is_tester/);
  assert.match(migration, /signals-avatars[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_create_direct[\s\S]*SpaceSignals tester access required/);
  assert.match(migration, /signals_group_leave[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_call_signals_receive[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_call_signals_send[\s\S]*signals_is_tester/);
  assert.match(migration, /signals_call_signals_delete_received[\s\S]*signals_is_tester/);

  assert.match(api, /\.from\('rs_signals_testers'\)/);
  assert.match(api, /\.eq\('enabled', true\)/);
  assert.match(api, /getSignalsUser\(admin, req\)/);
  assert.doesNotMatch(api, /SIGNALS_TESTER_EMAILS|SIGNALS_TESTER_PHONES/);
});

test('Signals SQL tester gate fails closed for users absent from the enabled allowlist', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206180000_signals_private_tester_rls.sql'), 'utf8');
  assert.match(migration, /t\.enabled = true/);
  assert.match(migration, /where u\.id = auth\.uid\(\)/);
  assert.match(migration, /coalesce\([\s\S]*public\.signals_is_tester\(\)[\s\S]*false/);
});
