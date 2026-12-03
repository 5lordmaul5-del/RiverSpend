'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('RiverSSBank is listed in the downloadable apps catalogue', () => {
  const apps = read('pages/app.js');
  assert.match(apps, /name: 'RiverSSBank'/);
  assert.match(apps, /href: '\/riverssbank'/);
});

test('RiverSSBank has a dedicated installable PWA manifest and icon', () => {
  const manifest = JSON.parse(read('public/manifest-riverssbank.json'));
  assert.equal(manifest.start_url, '/riverssbank');
  assert.equal(manifest.name, 'RiverSSBank');
  assert.match(read('public/icons/riverssbank.svg'), /<svg/);
  assert.match(read('pages/_app.js'), /match: '\/riverssbank'/);
});

test('RiverMoney and River Token remain distinct and demo issuance is client-only', () => {
  const page = read('pages/riverssbank.js');
  assert.match(page, /RiverMoney/);
  assert.match(page, /River Token/);
  assert.match(page, /non acquistabili/);
  assert.match(page, /non trasferibili/);
  assert.match(page, /setDemoTokens/);
  assert.doesNotMatch(page, /supabase|fetch\(|\.from\(/);
});

test('RiverSSBank entry is linked from the RiverSpend ecosystem menu', () => {
  const home = read('pages/index.js');
  assert.match(home, /RiverSSBank/);
  assert.match(home, /\/riverssbank/);
});
