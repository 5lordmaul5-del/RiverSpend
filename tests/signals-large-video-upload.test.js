import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const page = fs.readFileSync(path.join(process.cwd(), 'pages/riverspace-signals.js'), 'utf8');
const migration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20261221100000_signals_private_video_2gb.sql'), 'utf8');
const policyMigration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20261222150000_signals_video_tester_policy_2gb.sql'), 'utf8');

test('SpaceSignals accepts videos up to 2 GiB and rejects larger files', () => {
  assert.match(page, /SIGNALS_MAX_VIDEO_BYTES = 2 \* 1024 \* 1024 \* 1024/);
  assert.match(page, /file\.size > SIGNALS_MAX_VIDEO_BYTES/);
  assert.match(page, /uploadFile\.size > SIGNALS_MAX_VIDEO_BYTES/);
  assert.match(page, /cifratura ENIGMA supera il limite Storage di 2 GB/);
  assert.match(page, /limite Signals 2 GB per video/);
});

test('SpaceSignals uses resumable TUS uploads for large private attachments', () => {
  assert.match(page, /storage\/v1\/upload\/resumable/);
  assert.match(page, /signals-private-media/);
  assert.match(page, /Upload-Offset/);
  assert.match(page, /uploadSignalsLargeFile\(uploadFile, attachmentPath/);
  assert.match(page, /Scarica video/);
});

test('the 2 GiB bucket limit is scoped only to signals-private-media', () => {
  assert.match(migration, /SET file_size_limit = 2147483648/);
  assert.match(migration, /WHERE id = 'signals-private-media'/);
  assert.doesNotMatch(migration, /scrollchat-media|public\s*=|DROP POLICY/i);
});

test('tester video policy permits up to 2 GiB without removing private membership checks', () => {
  assert.match(policyMigration, /signals-private-media/);
  assert.match(policyMigration, /signals_is_active_member_text/);
  assert.match(policyMigration, /2147483648/);
  assert.match(policyMigration, /FOR INSERT TO authenticated/);
  assert.match(policyMigration, /FOR SELECT TO authenticated/);
  assert.doesNotMatch(policyMigration, /CREATE POLICY[^;]+TO\s+anon/i);
});

test('chat unread refresh uses a stable callback and latest conversations ref', () => {
  assert.match(page, /const conversationsRef = useRef\(conversations\)/);
  assert.match(page, /conversationsRef\.current\.filter\(c => c\.conversation_type === 'group'\)/);
  assert.match(page, /setUnreadCounts\(counts\);\n  }, \[\]\);/);
});

test('message loader stays stable when the conversation list refreshes', () => {
  assert.match(page, /const otherIdRef = useRef\(otherId\)/);
  assert.match(page, /conversationsRef\.current\.find\(c => c\.id === conversationId\)/);
  assert.match(page, /otherIdRef\.current/);
  assert.match(page, /\}, \[user\?\.id, refreshUnreadCounts\]\);/);
});

test('chat viewport does not rewrite layout on every visual viewport scroll', () => {
  assert.match(page, /const syncAppViewport = \(\) =>/);
  assert.match(page, /visualViewport\?\.addEventListener\('resize', syncAppViewport\)/);
  assert.doesNotMatch(page, /visualViewport\?\.addEventListener\('scroll',/);
  assert.doesNotMatch(page, /keepAppAtVisibleTop/);
});

test('interrupted uploads retain their object path for retry after reselecting the same file', () => {
  assert.match(page, /signals-pending-upload:/);
  assert.match(page, /savedUploadPath/);
  assert.match(page, /localStorage\.removeItem\(pendingUploadKey\)/);
});


test('conversation history indicator waits for the initial message load', () => {
  assert.match(page, /const \[messageHistoryReady, setMessageHistoryReady\] = useState\(false\)/);
  assert.match(page, /setMessageHistoryReady\(true\)/);
  assert.match(page, /messageHistoryReady && !hasOlderMessages && messages\.length > 0/);
  assert.match(page, /setMessageHistoryReady\(false\);\n    setHasOlderMessages\(false\);\n    loadMessages\(active\)/);
});
