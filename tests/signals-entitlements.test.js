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


test('Signals account activation sends and verifies a six-digit email OTP', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(ui, /supabase\.auth\.signInWithOtp\([\s\S]*shouldCreateUser: true/);
  assert.match(ui, /supabase\.auth\.verifyOtp\([\s\S]*type: 'email'/);
  assert.match(ui, /setOtpSent\(true\)/);
  assert.match(ui, /\^\\d\{6\}\$/);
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
  assert.match(ui, /aria-label="Strumenti RiverSpaceSignals" className="mt-2 flex flex-wrap/);
  assert.match(ui, /📡 Alfabeto Morse/);
  assert.match(ui, /setFieldToolsTab\('morse'\); setFieldToolsOpen\(true\)/);
  assert.match(ui, /🔐 ENIGMA/);
  assert.match(ui, /if \(active\) enableEnigma\(\); else setNotice\('Apri una chat privata/);
  assert.match(ui, /requireLifetimeUnlock\('Morse e Walkie'\)/);
  assert.match(ui, /requireLifetimeUnlock\('Cifratura ENIGMA'\)/);
});
