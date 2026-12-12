'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('PWA service worker supports immediate activation of a new release', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  assert.ok(sw.includes('RS_PWA_SKIP_WAITING'));
  assert.ok(sw.includes('self.skipWaiting()'));
  assert.ok(sw.includes('self.clients.claim()'));
  assert.ok(sw.includes("addEventListener('activate'"));
});

test('Signals announces a new PWA version and waits for the user to apply it', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'pages', '_app.js'), 'utf8');
  const page = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  for (const token of ['registration.waiting', "addEventListener('updatefound'", 'registration.update()', 'visibilitychange', 'controllerchange', 'RS_PWA_SKIP_WAITING', 'window.__riverspendApplyPwaUpdate', 'riverspend:pwa-update-available', 'window.location.reload()', 'riversignals:safe-to-update']) assert.ok(app.includes(token), token);
  assert.ok(app.includes("window.addEventListener('online', onOnline)"));
  assert.ok(app.includes('10 * 60 * 1000'));
  assert.ok(app.includes('window.clearInterval(updateCheckInterval)'));
  assert.ok(page.includes('Nuovo aggiornamento Signals disponibile'));
  assert.ok(page.includes('Scarica e aggiorna'));
  assert.ok(page.includes('pwaCanApplyUpdate'));
  assert.ok(page.includes('SpaceSignals by RiverSpend'));
  assert.ok(page.includes('aria-label="Menu SpaceSignals"'));
  assert.ok(page.includes('/icons/riverspace-signals-192.svg?v=20261209-gold-static'));
  assert.doesNotMatch(app, /registration\.waiting\.postMessage\(\{ type: 'RS_PWA_SKIP_WAITING' \}\);\s*\}\s*registration\.addEventListener/);
});

test('Signals delays automatic reload while there is unsent work or an active call', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  for (const token of ['window.__rsSignalsCanReload', '!callRef.current', '!incomingCallRef.current', '!draft.trim()', '!attachment', '!uploading', '!recording', '!assistantDraft.trim()', '!busy', 'riversignals:safe-to-update']) assert.ok(page.includes(token), token);
});

test('Signals exposes unread badge counts and routes incoming call notification actions', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  for (const token of ['navigator.setAppBadge(total)', 'navigator.clearAppBadge()', 'unreadCounts', 'RS_SIGNALS_CALL_ACTION', "action: 'answer'", "action: 'reject'", 'registration.showNotification', 'Notification.requestPermission()', 'Attiva avvisi']) assert.ok(page.includes(token), token);
  for (const token of ["data.kind === 'signals-call'", 'requireInteraction: isSignalsCall', 'vibrate: isSignalsCall']) assert.ok(sw.includes(token), token);
});
