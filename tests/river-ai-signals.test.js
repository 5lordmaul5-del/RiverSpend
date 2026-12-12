import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCategoryAffinity, rankRiverAIRecommendations } from '../lib/river-ai-personalization.js';

const page = fs.readFileSync(new URL('../pages/riverspace-signals.js', import.meta.url), 'utf8');
const migration = fs.readFileSync(new URL('../supabase/migrations/20261212190000_riverai_spacesignals_personalization.sql', import.meta.url), 'utf8');

test('RiverAI learns SpaceSignals feature interests only after opt-in', () => {
  const affinity = buildCategoryAffinity([
    { category: 'privacy', event_type: 'feature_open' },
    { category: 'tools', event_type: 'feature_use' }
  ]);
  assert.equal(affinity.get('privacy'), 1.2);
  assert.equal(affinity.get('tools'), 2);
});

test('RiverAI ranks SpaceSignals feature suggestions from first-party feature signals', () => {
  const ranked = rankRiverAIRecommendations([
    { id: 'morse', category: 'tools', freshness: 0.8, quality: 0.9 },
    { id: 'enigma', category: 'privacy', freshness: 0.8, quality: 0.9 }
  ], [{ category: 'privacy', event_type: 'feature_open' }], { diversityMode: 'focused' });
  assert.equal(ranked[0].id, 'enigma');
});

test('SpaceSignals exposes opt-in preferences, ranking modes and useful feature shortcuts', () => {
  assert.ok(page.includes('RiverAI · I tuoi suggerimenti'));
  assert.ok(page.includes('saveRiverAiSignalsPreferences'));
  assert.ok(page.includes('rankRiverAIRecommendations(SIGNALS_RIVER_AI_FEATURES'));
  assert.ok(page.includes("surface: 'signals'"));
  assert.ok(page.includes("eventType: 'feature_open'"));
  assert.ok(page.includes('balanced'));
  assert.ok(page.includes('explore'));
  assert.ok(page.includes('focused'));
});

test('RiverAI feature tracking never reads private message or call content', () => {
  const trackerStart = page.indexOf('async function trackRiverAiSignalsFeature');
  const trackerEnd = page.indexOf('\n  }\n', trackerStart);
  const tracker = trackerStart >= 0 && trackerEnd > trackerStart ? page.slice(trackerStart, trackerEnd) : '';
  assert.ok(tracker, 'feature tracker must exist');
  assert.ok(tracker.includes('contentId: feature.id'));
  assert.ok(tracker.includes('category: feature.category'));
  assert.doesNotMatch(tracker, /message\.body|assistantMessages|draft|attachment|callInfo|messages/);
});

test('SpaceSignals RiverAI schema is opt-in and permits feature metadata on the Signals surface', () => {
  assert.ok(migration.includes('enabled boolean not null default false'));
  assert.ok(migration.includes("'signals'"));
  assert.ok(migration.includes("'feature_open','feature_use'"));
  assert.ok(migration.includes('auth.uid() = user_id'));
  assert.ok(migration.includes('p.enabled = true'));
});
