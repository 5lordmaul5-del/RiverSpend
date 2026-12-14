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

test('in modalità collaudo aperta tutte le funzioni sono accessibili senza licenza', () => {
  for (const feature of [
    'group_chats','anonymous_chats','morse_tools','gifts','money_transfers','games','statuses','voice_messages','documents','stickers','location_sharing',
    'money_requests','enigma','river_ai','field_tools','area51'
  ]) {
    assert.equal(isSignalsPremiumFeature(feature), true);
    assert.equal(canUseSignalsFeature(feature, false), true);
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


test('SpaceSignals offers email magic-link access without manual OTP copying', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.ok(ui.includes('supabase.auth.getSession()'));
  assert.ok(ui.includes('supabase.auth.signInWithOtp'));
  assert.ok(ui.includes('emailRedirectTo: redirectTo'));
  assert.ok(ui.includes('Ricevi il link di accesso'));
  assert.ok(ui.includes('Non serve copiare codici'));
  assert.ok(!ui.includes('supabase.auth.signInAnonymously()'));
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


test('SpaceSignals chat keeps auto-scroll inside the message pane and cleans up observers', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('const container = messagesContainerRef.current;');
  const end = ui.indexOf('}, [messages, active]);', start);
  assert.ok(start >= 0 && end > start, 'chat scroll effect must exist');
  const effect = ui.slice(start, end);
  assert.match(effect, /container\.scrollTop = container\.scrollHeight/);
  assert.match(effect, /new ResizeObserver\(scrollToLatest\)/);
  assert.match(effect, /new MutationObserver\(scrollToLatest\)/);
  assert.match(effect, /childList: true, subtree: true, characterData: true/);
  assert.match(effect, /viewport\?\.addEventListener\('resize', scrollToLatest\)/);
  assert.match(effect, /resizeObserver\?\.disconnect\(\)/);
  assert.match(effect, /mutationObserver\?\.disconnect\(\)/);
});


test('SpaceSignals auth callback exchanges magic-link tokens and confirms a persisted session', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const callback = fs.readFileSync(path.join(__dirname, '..', 'pages', 'auth', 'callback.js'), 'utf8');
  assert.match(callback, /params\.get\('token_hash'\)/);
  assert.match(callback, /supabase\.auth\.verifyOtp\(\{ token_hash: tokenHash, type \}\)/);
  assert.match(callback, /params\.get\('code'\)/);
  assert.match(callback, /supabase\.auth\.exchangeCodeForSession\(code\)/);
  assert.match(callback, /supabase\.auth\.getSession\(\)/);
  assert.match(callback, /if \(!data\?\.session\)/);
  assert.match(callback, /router\.replace\('\/riverspace-signals'\)/);
});
