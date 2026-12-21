import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const page = fs.readFileSync(path.join(process.cwd(), 'pages/riverspace-signals.js'), 'utf8');
const migration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20261221100000_signals_private_video_2gb.sql'), 'utf8');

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
