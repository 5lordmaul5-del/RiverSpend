import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCategoryAffinity, rankRiverAIRecommendations } from '../lib/river-ai-personalization.js';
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

test('RiverAI ranks relevant content but respects muted categories and exploration mode', () => {
  const items = [
    { id: 'a', category: 'gaming', freshness: 0.5, quality: 0.5 },
    { id: 'b', category: 'travel', freshness: 0.8, quality: 0.8 },
    { id: 'c', category: 'blocked', freshness: 1, quality: 1 }
  ];
  const events = [{ category: 'gaming', event_type: 'like' }];
  const ranked = rankRiverAIRecommendations(items, events, { mutedCategories: ['blocked'], diversityMode: 'explore' });
  assert.equal(ranked[0].id, 'c');
  assert.equal(ranked[0].riverAiScore, -1000);
  assert.ok(ranked.some((item) => item.id === 'b'));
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
  assert.ok(shop.includes("trackRiverAiShop('cart_add', p)"));
  assert.ok(shop.includes('rankRiverAIRecommendations(laneAds.map'));
  assert.ok(sponsorships.includes('Pubblicità più pertinenti'));
  assert.ok(sponsorships.includes('rs_ai_personalization_preferences'));
  assert.ok(sponsorships.includes('Le campagne dimostrative non vengono conteggiate.'));
});

test('RiverAI cart-add signals are supported by the shared event schema and scoring', () => {
  const moduleSource = fs.readFileSync(new URL('../lib/river-ai-personalization.js', import.meta.url), 'utf8');
  const migration = fs.readFileSync(new URL('../supabase/migrations/20261212130000_riverai_personalization_innovation_radar.sql', import.meta.url), 'utf8');
  assert.ok(moduleSource.includes('cart_add: 1.8'));
  assert.ok(migration.includes("'cart_add'"));
});
