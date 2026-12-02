import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root=process.cwd();
const migrationPath=join(root,'supabase','migrations','20261201110000_signals_direct_provisioning_race_safe.sql');
const migration=readFileSync(migrationPath,'utf8');
const page=readFileSync(join(root,'pages','riverspace-signals.js'),'utf8');

test('direct provisioning uses the partial expression index as an atomic race arbiter',()=>{
  assert.match(migration,/ON CONFLICT\s*\(LEAST\(participant_one,participant_two\),\s*GREATEST\(participant_one,participant_two\)\)/i);
  assert.match(migration,/WHERE conversation_type='direct'\s+DO NOTHING/i);
  assert.match(migration,/RETURNING id INTO v_id/i);
  assert.match(migration,/IF v_id IS NULL THEN\s+SELECT id INTO v_id/i);
  assert.match(migration,/WHERE LEAST\(participant_one,participant_two\)=v_one\s+AND GREATEST\(participant_one,participant_two\)=v_two/i);
  assert.match(migration,/conversation_type='direct'/i);
});

test('direct provisioning validates the actor and peer and grants only authenticated execution',()=>{
  assert.match(migration,/auth\.uid\(\)/);
  assert.match(migration,/p_peer_id IS NULL OR p_peer_id=v_uid/);
  assert.match(migration,/FROM auth\.users WHERE id=p_peer_id/);
  assert.match(migration,/REVOKE ALL ON FUNCTION public\.signals_create_direct\(uuid\) FROM public/);
  assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.signals_create_direct\(uuid\) TO authenticated/);
  assert.match(migration,/ON CONFLICT\(conversation_id,user_id\) DO NOTHING/);
});

test('Free direct-chat creation uses the authorized RPC instead of a client-side RLS insert',()=>{
  const startChat=page.slice(page.indexOf('async function startChat'),page.indexOf('async function loadGroupMembers'));
  assert.match(startChat,/supabase\.rpc\('signals_create_direct',\s*\{\s*p_peer_id:\s*person\.id\s*\}\)/);
  assert.doesNotMatch(startChat,/from\(['\"]rs_chat_conversations['\"]\)\s*\.insert/);
  assert.match(migration,/VALUES\(v_uid,v_one,v_two,'direct'\)/);
});

test('Signals migration versions remain unique',()=>{
  const versions=readdirSync(join(root,'supabase','migrations')).filter(name=>name.endsWith('.sql')).map(name=>name.slice(0,14));
  assert.equal(versions.length,new Set(versions).size,'Duplicate migration version timestamp detected');
});
