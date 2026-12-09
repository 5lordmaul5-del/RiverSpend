'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const page = fs.readFileSync(path.join(__dirname, '..', 'pages/riverspend-social-network.js'), 'utf8');
const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261209200000_social_network_reactions.sql'), 'utf8');
const savedMigration = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261209211000_social_network_saved_videos.sql'), 'utf8');

test('RiverSpend Social Network aligns like, comment and share actions', () => {
  assert.ok(page.includes('💬 Commenta'));
  assert.ok(page.includes('↗ Condividi'));
  assert.ok(page.includes('items-center justify-around'));
});

test('RiverSpend Social Network opens the reaction selector on press and hold', () => {
  assert.ok(page.includes('function beginLikeHold(postId)'));
  assert.ok(page.includes('}, 450)'));
  for (const key of ['like', 'love', 'laugh', 'wow', 'sad', 'hug', 'star']) {
    assert.ok(page.includes("key: '" + key + "'"));
  }
});

test('RiverSpend Social Network displays reaction icons and total at bottom right', () => {
  assert.ok(page.includes('aria-label="Totale reazioni"'));
  assert.ok(page.includes('justify-end gap-1'));
  assert.ok(page.includes('{postLikes.length}'));
});

test('Social reaction migration preserves existing likes and limits allowed reactions', () => {
  assert.ok(migration.includes("add column if not exists reaction text not null default 'like'"));
  assert.ok(migration.includes("'like', 'love', 'laugh', 'wow', 'sad', 'hug', 'star'"));
  assert.ok(migration.includes('grant update (reaction)'));
  assert.ok(migration.includes('auth.uid() = user_id'));
});

test('RiverSpend Social Network offers private save and unsave for video posts only', () => {
  assert.ok(page.includes('function toggleSaveVideo(post)'));
  assert.ok(page.includes("post.post_type !== 'video'"));
  assert.ok(page.includes("from('rs_social_saved_videos')"));
  assert.ok(page.includes("'🔖 Salva video'"));
  assert.ok(savedMigration.includes('rs_social_saved_videos'));
});
