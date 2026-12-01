import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root=process.cwd();
const migrationDir=join(root,'supabase','migrations');
const foundation=readFileSync(join(migrationDir,'20261201090000_signals_group_conversation_foundation.sql'),'utf8');
const membershipAccess=readFileSync(join(migrationDir,'20261201090100_signals_membership_access_policies.sql'),'utf8');
const initialGroupProvisioning=readFileSync(join(migrationDir,'20261201090200_signals_group_provisioning_rpc.sql'),'utf8');
const provisioning=readFileSync(join(migrationDir,'20261201090900_signals_group_unbounded_provisioning.sql'),'utf8');
const readMedia=readFileSync(join(migrationDir,'20261201091000_signals_group_media_and_read_receipts.sql'),'utf8');
const realtime=readFileSync(join(migrationDir,'20261201093000_signals_realtime_subscriptions.sql'),'utf8');
const hardening=readFileSync(join(migrationDir,'20261201103000_signals_group_management_authorization_hardening.sql'),'utf8');
const rosterPolicy=readFileSync(join(migrationDir,'20261201104000_signals_group_roster_read_policy.sql'),'utf8');
const membershipRealtime=readFileSync(join(migrationDir,'20261201105000_signals_membership_and_receipts_realtime.sql'),'utf8');
const ui=readFileSync(join(root,'pages','riverspace-signals.js'),'utf8');


test('membership access and initial group RPC migrations follow their required foundation',()=>{
  assert.match(foundation,/add column if not exists conversation_type/);
  assert.match(foundation,/create table if not exists public\.rs_chat_conversation_members/);
  assert.match(membershipAccess,/signals_is_active_member/);
  assert.match(initialGroupProvisioning,/conversation_type='direct'/);
  const order=[
    '20261201090000_signals_group_conversation_foundation.sql',
    '20261201090100_signals_membership_access_policies.sql',
    '20261201090200_signals_group_provisioning_rpc.sql',
    '20261201090900_signals_group_unbounded_provisioning.sql'
  ].map(name=>Number(name.slice(0,14)));
  assert.ok(order.every((value,index)=>index===0||order[index-1]<value),'foundation must precede membership policies and group provisioning');
});

test('group provisioning removes artificial size cap and preserves direct-only uniqueness',()=>{
  assert.match(provisioning,/DROP CONSTRAINT IF EXISTS rs_chat_pair_unique/i);
  assert.match(provisioning,/WHERE conversation_type='direct'/i);
  assert.match(provisioning,/signals_create_group/);
  assert.match(provisioning,/auth\.uid\(\)/);
  assert.match(provisioning,/array_agg\(DISTINCT x ORDER BY x\)/);
  assert.doesNotMatch(provisioning,/cardinality\(v_members\)\s*>\s*\d+/i);
});

test('group picker searches profiles and provisions selected member ids',()=>{
  assert.match(ui,/groupMemberSearch/);
  assert.match(ui,/groupSearchResults/);
  assert.match(ui,/groupSelectedIds/);
  assert.match(ui,/rpc\('signals_create_group'/);
  assert.match(ui,/Crea gruppo RiverSpace/);
  assert.doesNotMatch(ui,/massimo 999/);
});

test('membership-based media authorization and per-member group read receipts are present',()=>{
  assert.match(readMedia,/signals_is_active_member/);
  assert.match(readMedia,/signals_is_active_member_text/);
  assert.match(readMedia,/foldername\(name\)\)\[2\]=\(auth\.uid\(\)\)::text/);
  assert.match(readMedia,/signals-private-media/);
  assert.match(readMedia,/rs_chat_message_reads/);
  assert.match(readMedia,/signals_mark_messages_read/);
  assert.match(readMedia,/v_type='group'/);
  assert.match(readMedia,/GRANT UPDATE \(attachment_path,metadata\)/);
  assert.match(readMedia,/metadata->>'upload_status'='failed'/);
  assert.match(ui,/rpc\('signals_mark_messages_read'/);
  assert.match(ui,/rs_chat_message_reads/);
});

test('Signals statuses and ENIGMA consent tables are included in realtime publication',()=>{
  assert.match(realtime,/supabase_realtime/);
  assert.match(realtime,/rs_chat_statuses/);
  assert.match(realtime,/rs_chat_enigma_consents/);
  assert.match(ui,/signals-statuses-/);
  assert.match(ui,/signals-enigma-consent-/);
});

function extractFunction(name) {
  const start=hardening.indexOf('CREATE OR REPLACE FUNCTION public.'+name);
  assert.notEqual(start,-1,'missing function '+name);
  const end=hardening.indexOf('$$;',start);
  assert.notEqual(end,-1,'unterminated function '+name);
  return hardening.slice(start,end+3);
}

test('group management RPCs require active group membership and enforce role boundaries',()=>{
  const add=extractFunction('signals_group_add_members');
  const remove=extractFunction('signals_group_remove_member');
  const setRole=extractFunction('signals_group_set_role');
  const leave=extractFunction('signals_group_leave');
  for (const fn of [add,remove,setRole,leave]) {
    assert.match(fn,/SECURITY DEFINER/);
    assert.match(fn,/SET search_path=public,pg_temp/);
  }
  assert.match(add,/conversation_type='group'/);
  assert.match(add,/v_role IS NULL OR v_role NOT IN/);
  assert.match(add,/array_agg\(DISTINCT x ORDER BY x\)/);
  assert.match(remove,/conversation_type='group'/);
  assert.match(remove,/v_role IS NULL OR v_role NOT IN/);
  assert.match(remove,/v_target_role IS NULL/);
  assert.match(remove,/only owner can remove admins/);
  assert.match(setRole,/p_role IS NULL OR p_role NOT IN/);
  assert.match(setRole,/conversation_type='group'/);
  assert.match(setRole,/member_role='owner'/);
  assert.match(leave,/conversation_type='group'/);
  assert.match(leave,/v_role IS NULL/);
  assert.match(leave,/owner must transfer ownership before leaving/);
  for (const signature of [
    'signals_group_add_members(uuid,uuid[])',
    'signals_group_remove_member(uuid,uuid)',
    'signals_group_set_role(uuid,uuid,text)',
    'signals_group_leave(uuid)'
  ]) {
    assert.ok(hardening.includes('REVOKE ALL ON FUNCTION public.'+signature+' FROM public'));
    assert.ok(hardening.includes('GRANT EXECUTE ON FUNCTION public.'+signature+' TO authenticated'));
  }
});

test('group roster read access is membership-scoped and picker loads profiles in pages',()=>{
  assert.ok(rosterPolicy.includes('signals_is_active_member(conversation_id,auth.uid())'));
  assert.match(rosterPolicy,/FOR SELECT TO authenticated/);
  assert.ok(ui.includes('range(offset, offset+999)'));
  assert.match(ui,/signals_group_add_members/);
  assert.match(ui,/signals_group_remove_member/);
  assert.match(ui,/signals_group_set_role/);
  assert.match(ui,/signals_group_leave/);
  assert.match(ui,/Gestisci gruppo/);
  assert.match(ui,/signals-membership-/);
  assert.match(membershipRealtime,/rs_chat_conversation_members/);
  assert.match(membershipRealtime,/rs_chat_message_reads/);
});

test('migration version prefixes are unique',()=>{
  const versions=readdirSync(migrationDir).filter(x=>x.endsWith('.sql')).map(x=>x.slice(0,14));
  assert.equal(versions.length,new Set(versions).size,'Duplicate migration version timestamp detected');
});
