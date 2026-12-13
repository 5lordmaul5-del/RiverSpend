'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SIGNALS_LIFETIME_PRODUCT,
  isFreeSignalsMessage,
  isSignalsPremiumFeature,
  canUseSignalsFeature
} = require('../lib/signals-entitlements');

test('la licenza Signals è un acquisto unico da due euro in euro', () => {
  assert.deepEqual(SIGNALS_LIFETIME_PRODUCT, {
    code: 'SIGNALS_LIFETIME',
    priceCents: 200,
    currency: 'EUR',
    priceLabel: '2 €',
    title: 'RiverSpaceSignals · Sblocco a vita'
  });
});

test('il piano gratuito consente soltanto chat dirette di testo, foto e video', () => {
  for (const messageType of ['text', 'image', 'video']) {
    assert.equal(isFreeSignalsMessage({ conversationType: 'direct', messageType }), true);
  }
  for (const messageType of ['audio', 'file', 'document', 'sticker', 'location']) {
    assert.equal(isFreeSignalsMessage({ conversationType: 'direct', messageType }), false);
  }
  assert.equal(isFreeSignalsMessage({ conversationType: 'group', messageType: 'text' }), false);
});

test('il piano gratuito non può usare ENIGMA o richieste di denaro come testo ordinario', () => {
  assert.equal(isFreeSignalsMessage({
    conversationType: 'direct', messageType: 'text', metadata: { enigma: true }
  }), false);
  assert.equal(isFreeSignalsMessage({
    conversationType: 'direct', messageType: 'text', metadata: { kind: 'money_intent' }
  }), false);
});

test('le funzioni premium sono riconosciute e restano bloccate senza licenza', () => {
  for (const feature of [
    'group_chats','anonymous_chats','morse_tools','gifts','money_transfers','games','statuses','voice_messages','documents','stickers','location_sharing',
    'money_requests','enigma','river_ai','field_tools','area51'
  ]) {
    assert.equal(isSignalsPremiumFeature(feature), true);
    assert.equal(canUseSignalsFeature(feature, false), false);
    assert.equal(canUseSignalsFeature(feature, true), true);
  }
});

test('la chat base e le chiamate audio/video restano gratuite', () => {
  assert.equal(canUseSignalsFeature('direct_messages', false), true);
  assert.equal(canUseSignalsFeature('photos', false), true);
  assert.equal(canUseSignalsFeature('videos', false), true);
  assert.equal(isSignalsPremiumFeature('direct_messages'), false);
  assert.equal(canUseSignalsFeature('audio_calls', false), true);
  assert.equal(canUseSignalsFeature('video_calls', false), true);
  assert.equal(isSignalsPremiumFeature('audio_calls'), false);
  assert.equal(isSignalsPremiumFeature('video_calls'), false);
});


test('Signals requests a direct SpaceSignals magic link without manual OTP entry', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.ok(ui.includes('supabase.auth.signInWithOtp({'));
  assert.ok(ui.includes('emailRedirectTo: callbackUrl.toString()'));
  assert.ok(ui.includes("new URL('/auth/callback', 'https://www.riverspend.com')"));
  assert.ok(ui.includes('Invia link di accesso'));
  assert.ok(ui.includes('non devi copiare alcun codice'));
  assert.ok(!ui.includes('pattern="[0-9]{8}"'));
  const callback = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'auth', 'callback.js'), 'utf8');
  assert.ok(callback.includes('supabase.auth.verifyOtp({ token_hash: tokenHash, type })'));
  assert.ok(callback.includes('supabase.auth.exchangeCodeForSession(code)'));
  assert.ok(callback.includes('supabase.auth.getSession()'));
  assert.ok(callback.includes("router.replace('/riverspace-signals')"));
});

test('Signals audio/video call controls are free and invoke WebRTC', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const audioLabel = ui.indexOf('aria-label="Avvia chiamata audio"');
  const videoLabel = ui.indexOf('aria-label="Avvia videochiamata"');
  assert.ok(audioLabel >= 0, 'audio call control is present');
  assert.ok(videoLabel >= 0, 'video call control is present');
  const audioStart = ui.lastIndexOf('<button', audioLabel);
  const videoStart = ui.lastIndexOf('<button', videoLabel);
  const audio = ui.slice(audioStart, ui.indexOf('</button>', audioLabel));
  const video = ui.slice(videoStart, ui.indexOf('</button>', videoLabel));
  assert.doesNotMatch(audio, /requireLifetimeUnlock|Premium|lifetimeUnlocked/);
  assert.doesNotMatch(video, /requireLifetimeUnlock|Premium|lifetimeUnlocked/);
  assert.match(audio, /startCall\('audio'\)/);
  assert.match(video, /startCall\('video'\)/);
});


test('Morse and ENIGMA have visible, mobile-wrapping entry points', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(ui, /<SignalsFieldTools open=\{fieldToolsOpen && lifetimeUnlocked\}/);
  assert.match(ui, /setFieldToolsTab\('morse'\)/);
  assert.match(ui, /🔐 ENIGMA/);
  assert.match(ui, /Apri una chat privata per attivare ENIGMA/);
  assert.match(ui, /requireLifetimeUnlock\('Morse e Walkie'\)/);
});


test('tester access is a server-managed allowlist and disables checkout for testers', () => {
  const migration = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'supabase', 'migrations', '20261213170000_signals_tester_access_no_payments.sql'),
    'utf8'
  );
  assert.ok(migration.includes('create table if not exists public.signals_testers'));
  assert.ok(migration.includes('references auth.users(id) on delete cascade'));
  assert.ok(migration.includes('revoke all on public.signals_testers from anon, authenticated'));
  assert.ok(migration.includes('t.active = true'));
  const api = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'pages', 'api', 'signals', 'entitlement.js'),
    'utf8'
  );
  assert.ok(api.includes("from('signals_testers')"));
  assert.ok(api.includes('unlocked: isTester || Boolean(data)'));
  assert.ok(api.includes('paymentsAvailable: isTester ? false'));
});
