'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('PWA service worker supports update activation and claims clients', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  assert.ok(sw.includes('RS_PWA_SKIP_WAITING'));
  assert.ok(sw.includes('self.skipWaiting()'));
  assert.ok(sw.includes('self.clients.claim()'));
  assert.ok(sw.includes("addEventListener('activate'"));
});

test('app shell detects updates and exposes Signals update action', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'pages', '_app.js'), 'utf8');
  for (const token of ['registration.waiting', "addEventListener('updatefound'", 'registration.update()', 'visibilitychange', 'controllerchange', 'RS_PWA_SKIP_WAITING', 'Nuova versione Signals disponibile', "router.pathname.startsWith('/riverspace-signals')"]) assert.ok(app.includes(token), token);
});
