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


test('Signals account activation accepts six- or eight-digit email OTP', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(ui, /supabase\.auth\.signInWithOtp\([\s\S]*shouldCreateUser: true/);
  assert.match(ui, /supabase\.auth\.verifyOtp\([\s\S]*type: 'email'/);
  assert.match(ui, /setOtpSent\(true\)/);
  assert.match(ui, /pattern="\[0-9\]\{6\}\|\[0-9\]\{8\}" maxLength=\{8\}/);
  assert.match(ui, /slice\(0,8\)/);
  assert.match(ui, /\^\(\?:\\d\{6\}\|\\d\{8\}\)\$/);
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', '_app.js'), 'utf8');
  const manifest = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'public', 'manifest-signals.json'), 'utf8');
  assert.match(app, /manifest-signals\.json\?v=20261208/);
  assert.match(manifest, /riverspace-signals\?app_version=20261208/);
  assert.match(manifest, /space-signals-app\.svg\?v=20261208/);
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


test('Sticker Store includes the complete 22-category emoji catalog and remains Premium-gated', () => {
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const categories = [
    'siamesi','felini','cani','selvatici','volatili','dinosauri','fantasy','spazio',
    'emozioni','amore','feste','gesti','natura','cibo','sport','musica','gaming',
    'viaggi','veicoli','mare','lavoro','simboli'
  ];
  for (const category of categories) {
    assert.match(ui, new RegExp('^\\s*' + category + ':\\[', 'm'), category + ' sticker pack exists');
  }
  assert.match(ui, /stickerOpen && lifetimeUnlocked/);
  assert.ok(ui.includes("requireLifetimeUnlock('Sticker')"));
  assert.match(ui, /22 collezioni di sticker emoji già inviabili/);
});


test('SpaceSignals language picker covers onboarding languages, remembers choice and supports RTL', () => {
  const { SIGNALS_LANGUAGES, getSignalsLocale, normalizeSignalsLanguage } = require('../lib/signals-i18n');
  const required = ['it','en','en-US','ar','ja','zh-CN','zh-TW','no','es','fr','de','pt','pt-BR','ru','hi','ko','nl','sv','da','fi','pl','tr','he'];
  for (const code of required) {
    assert.ok(SIGNALS_LANGUAGES.some(language => language.code === code), code + ' is selectable');
    assert.equal(typeof getSignalsLocale(code).messages.authTitle, 'string', code + ' has translated activation text');
  }
  assert.equal(getSignalsLocale('ar').dir, 'rtl');
  assert.equal(getSignalsLocale('he').dir, 'rtl');
  assert.equal(getSignalsLocale('ja').dir, 'ltr');
  assert.equal(normalizeSignalsLanguage('en-US'), 'en-US');
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(ui, /riverspace-signals-language/);
  assert.match(ui, /navigator\.languages/);
  assert.match(ui, /signals-language-install/);
  assert.match(ui, /signals-language-auth/);
  assert.match(ui, /document\.documentElement\.dir = locale\.dir/);
  assert.match(ui, /supabase\.auth\.signInWithOtp/);
  assert.match(ui, /supabase\.auth\.verifyOtp/);
});


test('SpaceSignals zodiac calendar and Event Days link to explicit RiverSpendShop catalog tags', () => {
  const signals = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const shop = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'index.js'), 'utf8');
  const zodiac = signals.match(/const SIGNALS_ZODIAC_SIGNS = \[([\s\S]*?)\n\];/);
  const events = signals.match(/const SIGNALS_EVENT_DAYS = \[([\s\S]*?)\n\];/);
  assert.ok(zodiac, 'zodiac calendar exists');
  assert.ok(events, 'Event Days catalog exists');
  assert.equal((zodiac[1].match(/id: '/g) || []).length, 12, 'all twelve zodiac signs are listed');
  assert.equal((events[1].match(/id: '/g) || []).length, 8, 'Event Days has eight initial occasions');
  assert.match(signals, /\?event_day=/, 'event cards pass their identifier to RiverSpendShop');
  assert.match(shop, /params\.get\('event_day'\)/, 'Shop reads the selected event');
  assert.match(shop, /p\.event_day, p\.eventDay, p\.event_days, p\.eventDays, p\.campaign, p\.tags/, 'Shop filters only products explicitly tagged for the event');
});


test('RiverDB Signals feature flag is opt-in and never enabled by an unset or false value', () => {
  const { isRiverDbSignalsEnabled } = require('../lib/riverdb/signals-mode.mjs');
  assert.equal(isRiverDbSignalsEnabled(undefined), false);
  assert.equal(isRiverDbSignalsEnabled(''), false);
  assert.equal(isRiverDbSignalsEnabled('false'), false);
  assert.equal(isRiverDbSignalsEnabled('TRUE'), false);
  assert.equal(isRiverDbSignalsEnabled('true'), true);
  const ui = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(ui, /isRiverDbSignalsEnabled\(process\.env\.NEXT_PUBLIC_RIVERDB_SIGNALS_ENABLED\)/);
  assert.match(ui, /if \(riverDbSignalsEnabled && enigmaActive\)[\s\S]{0,180}ENIGMA resta temporaneamente disattivato/);
});
