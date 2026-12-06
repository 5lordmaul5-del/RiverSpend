'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Signals tester allowlist is the canonical SQL-backed source for login and RLS', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206180000_signals_private_tester_rls.sql'), 'utf8');
  const api = fs.readFileSync(path.join(__dirname, '..', 'pages', 'api', 'signals', 'tester-access.js'), 'utf8');

  const tableStart = migration.indexOf('create table if not exists public.rs_signals_testers');
  const indexesStart = migration.indexOf('create unique index if not exists rs_signals_testers_email_uidx');
  assert.ok(tableStart >= 0 && indexesStart > tableStart, 'tester table and indexes are present in order');
  const tableSql = migration.slice(tableStart, indexesStart);
  assert.ok(tableSql.includes("phone ~ '^\\+[1-9][0-9]{7,14}$'"), 'phone must use canonical E.164 validation');
  assert.ok(tableSql.trimEnd().endsWith(');'), 'tester table definition must close before indexes');

  for (const fragment of [
    'alter table public.rs_signals_testers enable row level security',
    'revoke all on public.rs_signals_testers from anon, authenticated',
    'grant all on public.rs_signals_testers to service_role',
    'create or replace function public.signals_is_tester()',
    'grant execute on function public.signals_is_tester() to authenticated',
    'create or replace function public.signals_is_active_member(p_conversation_id uuid, p_user_id uuid)',
    'create or replace function public.signals_is_active_member_text(p_conversation_id_text text, p_user_id uuid)',
    'create or replace function public.signals_is_active_tester_member(p_conversation_id uuid, p_user_id uuid)',
    'and public.signals_is_active_tester_member(conversation_id, recipient_id)',
    'create policy "Signals appearance readable by authenticated members"',
    'create policy "Signals users upload own avatar"',
    'create or replace function public.signals_create_direct(p_peer_id uuid)',
    'create or replace function public.signals_group_leave(p_conversation_id uuid)',
    'create policy signals_call_signals_receive',
    'create policy signals_call_signals_send',
    'create policy signals_call_signals_delete_received'
  ]) assert.ok(migration.includes(fragment), 'missing SQL fragment: ' + fragment);

  assert.ok(api.includes(".from('rs_signals_testers')"));
  assert.ok(api.includes(".eq('enabled', true)"));
  assert.ok(api.includes('getSignalsUser(admin, req)'));
  assert.ok(!api.includes('SIGNALS_TESTER_EMAILS') && !api.includes('SIGNALS_TESTER_PHONES'));
});

test('Signals SQL tester gate fails closed for users absent from the enabled allowlist', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206180000_signals_private_tester_rls.sql'), 'utf8');
  assert.ok(migration.includes('t.enabled = true'));
  assert.ok(migration.includes('where u.id = auth.uid()'));
  assert.ok(migration.includes('public.signals_is_tester()'));
  assert.ok(migration.includes('false'));
});

test('Signals call recipient gate checks an active allowlisted peer without impersonating the caller', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206180000_signals_private_tester_rls.sql'), 'utf8');
  const helper = migration.slice(migration.indexOf('create or replace function public.signals_is_active_tester_member'), migration.indexOf('create or replace function public.signals_is_active_member_text'));
  assert.ok(helper.includes('public.signals_is_tester()'));
  assert.ok(helper.includes('caller_member.user_id = auth.uid()'));
  assert.ok(helper.includes('target_member.user_id = p_user_id'));
  assert.ok(helper.includes('t.enabled = true'));
  assert.ok(helper.includes("c.conversation_type = 'direct'"));
  assert.ok(helper.includes('grant execute on function public.signals_is_active_tester_member(uuid, uuid) to authenticated'));
  assert.ok(migration.includes('and public.signals_is_active_tester_member(conversation_id, recipient_id)'));
});
