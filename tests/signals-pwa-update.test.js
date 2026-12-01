'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('PWA service worker supports update activation and claims clients', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  assert.match(sw, /RS_PWA_SKIP_WAITING/);
  assert.match(sw, /self\\.skipWaiting\\(\\)/);
  assert.match(sw, /self\\.clients\\.claim\\(\\)/);
  assert.match(sw, /addEventListener\\('activate'/);
});

test('app shell detects waiting workers, checks updates and reloads after controller change', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'pages', '_app.js'), 'utf8');
  assert.match(app, /registration\\.waiting/);
  assert.match(app, /addEventListener\\('updatefound'/);
  assert.match(app, /registration\\.update\\(\\)/);
  assert.match(app, /visibilitychange/);
  assert.match(app, /controllerchange/);
  assert.match(app, /RS_PWA_SKIP_WAITING/);
  assert.match(app, /Nuova versione Signals disponibile/);
  assert.match(app, /router\\.pathname\\.startsWith\\('\\/riverspace-signals'\\)/);
});
