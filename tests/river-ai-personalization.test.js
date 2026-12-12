import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCategoryAffinity, normalizeRiverAICategory, rankRiverAIRecommendations } from '../lib/river-ai-personalization.js';
import { isAllowedInnovationSource, validateInnovationFinding } from '../lib/river-ai-innovation-radar.js';

test('RiverAI affinity increases for meaningful positive actions and watch time', () => {
  const affinity = buildCategoryAffinity([
    { category: 'gaming', event_type: 'like' },
    { category: 'gaming', event_type: 'watch', watch_seconds: 60 },
    { category: 'fashion', event_type: 'hide' }
  ]);
  assert.equal(affinity.get('gaming'), 5);
  assert.equal(affinity.get('fashion'), -5);
});

test('RiverAI completely excludes muted categories, regardless of score', () => {
  const items = [
    { id: 'a', category: 'gaming', freshness: 0.5, quality: 0.5 },
    { id: 'b', category: 'travel', freshness: 0.8, quality: 0.8 },
    { id: 'c', category: 'blocked', freshness: 1, quality: 1 }
  ];
  const events = [{ category: 'gaming', event_type: 'like' }];
  const ranked = rankRiverAIRecommendations(items, events, { mutedCategories: [' BLOCKED '], diversityMode: 'explore' });
  assert.equal(ranked.some((item) => item.id === 'c'), false);
  assert.deepEqual(new Set(ranked.map((item) => item.id)), new Set(['a', 'b']));
});

test('RiverAI focused mode prioritizes established interests', () => {
  const ranked = rankRiverAIRecommendations([
    { id: 'new', category: 'travel' },
    { id: 'known', category: 'gaming' }
  ], [{ category: 'gaming', event_type: 'follow' }], { diversityMode: 'focused' });
  assert.equal(ranked[0].id, 'known');
});

test('Innovation Radar accepts public source types and validates source links', () => {
  assert.equal(isAllowedInnovationSource('official_blog'), true);
  assert.equal(isAllowedInnovationSource('private_account'), false);
  assert.equal(validateInnovationFinding({ title: 'New feature', summary: 'Public announcement', sourceUrl: 'https://example.com/news' }).valid, true);
  assert.equal(validateInnovationFinding({ title: 'x', summary: 'y', sourceUrl: 'javascript:alert(1)' }).valid, false);
});

test('RiverAI is connected to RiverSpendShop products and RS Spons placements', () => {
  const shop = fs.readFileSync(new URL('../pages/index.js', import.meta.url), 'utf8');
  const sponsorships = fs.readFileSync(new URL('../pages/rs-spons.js', import.meta.url), 'utf8');
  assert.ok(shop.includes('rankRiverAIRecommendations(prodottiVisibili, riverAiShopEvents'));
  assert.ok(shop.includes("trackRiverAiShop('cart_add', p)"));
  assert.ok(shop.includes('rankRiverAIRecommendations(laneAds.map'));
  assert.ok(sponsorships.includes('Pubblicità più pertinenti'));
  assert.ok(sponsorships.includes('rs_ai_personalization_preferences'));
  assert.ok(shop.includes("eventType: 'impression'"));
  assert.ok(shop.includes("trackRiverAiShop('product_view', p)"));
  assert.ok(sponsorships.includes('Le campagne dimostrative non vengono conteggiate.'));
});

test('ScrollChat feeds new first-party signals back into live ranking and saves post categories', () => {
  const scrollchat = fs.readFileSync(new URL('../pages/scrollchat.js', import.meta.url), 'utf8');
  assert.ok(scrollchat.includes("setRiverAiEvents((previous) => [{ event_type: eventType"));
  assert.ok(scrollchat.includes("eventType: 'watch'"));
  assert.ok(scrollchat.includes('recordedVideoWatchesRef.current.has(post.id)'));
  assert.ok(scrollchat.includes('pendingVideoWatchesRef.current.has(post.id)'));
  assert.ok(scrollchat.includes('if (recorded) recordedVideoWatchesRef.current.add(post.id)'));
  assert.ok(scrollchat.includes('return Boolean(result.recorded)'));
  assert.ok(scrollchat.includes('watchedSeconds < 5'));
  assert.ok(scrollchat.includes('onTimeUpdate={(event) => trackVideoWatch(post, event.currentTarget.currentTime)}'));
  assert.ok(scrollchat.includes('onEnded={(event) => trackVideoWatch(post, event.currentTarget.duration)}'));
  assert.ok(scrollchat.includes('category: postCategory || null'));
  assert.ok(scrollchat.includes("eventType: 'comment''));
  const storyInsert = scrollchat.match(/from\('rs_scrollchat_stories'\)\.insert\(\{[\s\S]*?\}\)/);
  assert.ok(storyInsert, 'Story insert must remain present');
  assert.doesNotMatch(storyInsert[0], /category:/, 'Stories table has no category column');
});

test('RiverAI cart-add signals are supported by the shared event schema and scoring', () => {
  const moduleSource = fs.readFileSync(new URL('../lib/river-ai-personalization.js', import.meta.url), 'utf8');
  const migration = fs.readFileSync(new URL('../supabase/migrations/20261212130000_riverai_personalization_innovation_radar.sql', import.meta.url), 'utf8');
  assert.ok(moduleSource.includes('cart_add: 1.8'));
  assert.ok(migration.includes("'cart_add'"));
});

test('RiverAI normalizes category aliases across ScrollChat, Shop and RS Spons', () => {
  assert.equal(normalizeRiverAICategory('Abbigliamento'), 'moda');
  assert.equal(normalizeRiverAICategory('technology'), 'tecnologia');
  assert.equal(normalizeRiverAICategory('  TECNOLOGIA  '), 'tecnologia');
  assert.equal(normalizeRiverAICategory('Creatività'), 'arte');
  const affinity = buildCategoryAffinity([
    { category: 'Abbigliamento', event_type: 'like' },
    { category: 'fashion', event_type: 'watch', watch_seconds: 30 }
  ]);
  assert.equal(affinity.get('moda'), 4);
  const ranked = rankRiverAIRecommendations([
    { id: 'fashion-item', category: 'Fashion' },
    { id: 'tech-item', category: 'Elettronica' }
  ], [], { mutedCategories: ['tecnologia'] });
  assert.deepEqual(ranked.map((item) => item.id), ['fashion-item']);
  const mutedFashion = rankRiverAIRecommendations([
    { id: 'fashion-alias', category: 'Fashion' },
    { id: 'clothing-alias', category: 'Abbigliamento' },
    { id: 'tech-item', category: 'Elettronica' }
  ], [], { mutedCategories: ['moda'] });
  assert.deepEqual(mutedFashion.map((item) => item.id), ['tech-item']);
});


test('RiverAI is connected to RiverSpend Social Network with shared consent and first-party signals', () => {
  const social = fs.readFileSync(new URL('../pages/riverspend-social-network.js', import.meta.url), 'utf8');
  const migration = fs.readFileSync(new URL('../supabase/migrations/20261212170000_riverai_social_network_categories.sql', import.meta.url), 'utf8');
  assert.ok(social.includes('rankRiverAIRecommendations(visiblePosts'));
  assert.ok(social.includes("surface: 'social'"));
  assert.ok(social.includes("eventType: 'impression'"));
  assert.ok(social.includes("trackSocialRiverAI('like'"));
  assert.ok(social.includes("trackSocialRiverAI('comment'"));
  assert.ok(social.includes("category: postCategory || null"));
  assert.ok(social.includes('rs_ai_personalization_preferences'));
  assert.ok(social.includes('Categorie da escludere'));
  assert.ok(migration.includes('add column if not exists category text'));
});
