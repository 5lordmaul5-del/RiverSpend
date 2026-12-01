import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root=process.cwd();
const migrationDir=join(root,'supabase','migrations');
const provisioning=readFileSync(join(migrationDir,'20261201090900_signals_group_unbounded_provisioning.sql'),'utf8');
const readMedia=readFileSync(join(migrationDir,'20261201091000_signals_group_media_and_read_receipts.sql'),'utf8');
const realtime=readFileSync(join(migrationDir,'20261201093000_signals_realtime_subscriptions.sql'),'utf8');
const ui=readFileSync(join(root,'pages','riverspace-signals.js'),'utf8');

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

test('migration version prefixes are unique',()=>{
  const versions=readdirSync(migrationDir).filter(x=>x.endsWith('.sql')).map(x=>x.slice(0,14));
  assert.equal(versions.length,new Set(versions).size,'Duplicate migration version timestamp detected');
});
