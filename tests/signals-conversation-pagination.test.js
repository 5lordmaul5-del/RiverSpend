import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page=readFileSync(join(process.cwd(),'pages','riverspace-signals.js'),'utf8');
const start=page.indexOf('const loadConversations = useCallback');
const end=page.indexOf('const refreshUnreadCounts = useCallback',start);
assert.notEqual(start,-1,'loadConversations must exist');
assert.notEqual(end,-1,'refreshUnreadCounts boundary must exist');
const loader=page.slice(start,end);

test('conversation list loading pages active membership rows past the Supabase default limit',()=>{
  assert.match(loader,/let offset = 0/);
  assert.match(loader,/for\s*\(\s*;\s*;\s*\)/);
  assert.match(loader,/\.range\(offset, offset \+ 999\)/);
  assert.match(loader,/offset \+= 1000/);
  assert.match(loader,/memberships\.length < 1000/);
  assert.match(loader,/\.is\('left_at', null\)/);
  assert.match(loader,/ids\.slice\(i, i \+ 500\)/);
  assert.match(loader,/\.in\('id', batch\)/);
  assert.match(loader,/rows\.sort\(/);
  assert.match(loader,/setConversations\(rows\)/);
});


test('ENIGMA remains direct-chat scoped and groups fail closed with explicit notice',()=>{
  assert.match(page,/activeConversation\?\.conversation_type !== 'group' && isEnigmaConsentActive\(enigmaConsents, active, user\?\.id, otherId\)/);
  assert.match(page,/ENIGMA multi-dispositivo per gruppi non è ancora implementato/);
});
