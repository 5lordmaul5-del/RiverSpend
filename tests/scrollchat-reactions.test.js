'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const page = read('pages/scrollchat.js');
const migration = read('supabase/migrations/20261209190000_scrollchat_reactions.sql');
const savedMigration = read('supabase/migrations/20261209210000_scrollchat_saved_videos.sql');

test('ScrollChat renders social actions on one horizontal row', () => {
  assert.ok(page.includes('💬 Commenta'));
  assert.ok(page.includes('➤ Condividi'));
  assert.ok(page.includes('flex min-w-0 flex-1 items-center justify-around'));
});

test('ScrollChat opens reaction picker on press and hold', () => {
  assert.ok(page.includes('function beginReactionHold(postId)'));
  assert.ok(page.includes('}, 450)'));
  for (const reaction of ['like', 'love', 'laugh', 'wow', 'sad', 'hug', 'star']) {
    assert.ok(page.includes("key: '" + reaction + "'"));
  }
  assert.ok(page.includes('setShowReactionPickerPostId(post.id)'));
});

test('ScrollChat shows aggregate reaction total at the lower right of each post', () => {
  assert.ok(page.includes('aria-label="Totale reazioni"'));
  assert.ok(page.includes('justify-end gap-1 text-xs'));
  assert.ok(page.includes('reactionRows.filter((row) => row.post_id === post.id).length'));
});

test('Reaction migration preserves old likes and restricts reaction choices', () => {
  assert.ok(migration.includes("add column if not exists reaction text not null default 'like'"));
  assert.ok(migration.includes("'like', 'love', 'laugh', 'wow', 'sad', 'hug', 'star'"));
});

test('Only the owner can change their own reaction value', () => {
  assert.ok(migration.includes('for update to authenticated'));
  assert.ok(migration.includes('using (auth.uid() = user_id)'));
  assert.ok(migration.includes('with check (auth.uid() = user_id)'));
  assert.ok(migration.includes('grant update (reaction)'));
  assert.ok(page.includes(".update({ reaction })"));
});

test('ScrollChat offers private save and unsave for video posts only', () => {
  assert.ok(page.includes('function toggleSaveVideo(post)'));
  assert.ok(page.includes("post.media_type !== 'video'"));
  assert.ok(page.includes("from('rs_scrollchat_saved_videos')"));
  assert.ok(page.includes("'🔖 Salva video'"));
  assert.ok(savedMigration.includes('rs_scrollchat_saved_videos'));
});
