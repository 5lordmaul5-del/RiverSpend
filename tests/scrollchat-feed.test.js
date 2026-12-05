'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const page = read('pages/scrollchat.js');
const migration = read('supabase/migrations/20261204193000_scrollchat_media_feed.sql');

test('ScrollChat publishes only after an authenticated shared SpaceSignals session', () => {
  assert.match(page, /supabase\\.auth\\.getSession\\(\\)/);
  assert.match(page, /if \\(sessionError \\|\\| !user\\)/);
  assert.match(page, /\\.from\\('rs_scrollchat_posts'\\)\\.insert/);
});

test('ScrollChat validates accepted media types and file size before upload', () => {
  assert.match(page, /const ALLOWED_TYPES = new Set/);
  assert.match(page, /MAX_IMAGE_BYTES = 15 \\* 1024 \\* 1024/);
  assert.match(page, /MAX_VIDEO_BYTES = 100 \\* 1024 \\* 1024/);
  assert.match(page, /if \\(!ALLOWED_TYPES\\.has\\(file\\.type\\)\\)/);
});

test('ScrollChat removes an uploaded object if feed record creation fails', () => {
  assert.match(page, /if \\(insertError\\) \\{\\s*await supabase\\.storage\\.from\\('scrollchat-media'\\)\\.remove\\(\\[path\\]\\);/);
});

test('ScrollChat feed migration scopes writes and media paths to the authenticated owner', () => {
  assert.match(migration, /auth\\.uid\\(\\) = user_id/);
  assert.match(migration, /split_part\\(media_path, '\\/', 1\\) = user_id::text/);
  assert.match(migration, /storage\\.foldername\\(name\\)\\)\\[1\\] = auth\\.uid\\(\\)::text/);
});

test('ScrollChat feed migration permits public feed reads but keeps uploads owner-scoped', () => {
  assert.match(migration, /for select\\s+to anon, authenticated using \\(true\\)/);
  assert.match(migration, /bucket_id = 'scrollchat-media'/);
  assert.match(migration, /file_size_limit/);
});

test('ScrollChat Stories are uploaded under the authenticated owner story folder', () => {
  assert.match(page, /user\\.id \\+ '\\/stories\\//);
  assert.match(page, /from\\('rs_scrollchat_stories'\\)\\.insert/);
  assert.match(page, /await loadStories\\(\\)/);
});

test('ScrollChat Stories are filtered by expiry and expire exactly after 24 hours', () => {
  const storyMigration = read('supabase/migrations/20261204200000_scrollchat_stories_24h.sql');
  assert.match(page, /\\.gt\\('expires_at', new Date\\(\\)\\.toISOString\\(\\)\\)/);
  assert.match(storyMigration, /new\\.expires_at := new\\.created_at \\+ interval '24 hours'/);
  assert.match(storyMigration, /using \\(expires_at > now\\(\\)\\)/);
  assert.match(storyMigration, /split_part\\(media_path, '\\/', 2\\) = 'stories'/);
});

test('ScrollChat labels story publishing separately and does not present the global feed as followed content', () => {
  assert.match(page, /tab === 'storie' \\? 'Pubblica la Storia' : 'Pubblica nel feed'/);
  assert.match(page, /tab === 'seguiti' \\? <section/);
  assert.match(page, /Il tuo feed Seguiti/);
  assert.match(page, /posts\\.filter\\(\\(post\\) => followedIds\\.includes\\(post\\.user_id\\)\\)/);
});

test('ScrollChat community migration protects profile, follow, like and comment writes', () => {
  const community = read('supabase/migrations/20261205200000_scrollchat_community_layer.sql');
  assert.match(community, /create table if not exists public\\.rs_scrollchat_profiles/);
  assert.match(community, /create table if not exists public\\.rs_scrollchat_follows/);
  assert.match(community, /create table if not exists public\\.rs_scrollchat_likes/);
  assert.match(community, /create table if not exists public\\.rs_scrollchat_comments/);
  assert.match(community, /auth\\.uid\\(\\) = follower_id/);
  assert.match(community, /auth\\.uid\\(\\) = user_id/);
  assert.match(community, /char_length\\(body\\) between 1 and 500/);
});

test('ScrollChat UI supports profile editing, following, likes, comments and followed feed', () => {
  assert.match(page, /async function saveProfile\\(\\)/);
  assert.match(page, /async function toggleFollow\\(userId\\)/);
  assert.match(page, /async function toggleLike\\(postId\\)/);
  assert.match(page, /async function addComment\\(postId\\)/);
  assert.match(page, /posts\\.filter\\(\\(post\\) => followedIds\\.includes\\(post\\.user_id\\)\\)/);
  assert.match(page, /renderPostCard/);
});
