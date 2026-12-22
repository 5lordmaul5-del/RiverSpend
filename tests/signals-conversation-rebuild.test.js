'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('SpaceSignals field tools expose a permission-gated device compass', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'components', 'SignalsFieldTools.js'), 'utf8');
  assert.match(source, /DeviceOrientationEvent/);
  assert.match(source, /requestPermission\(\)/);
  assert.match(source, /deviceorientationabsolute/);
  assert.match(source, /Avvia bussola/);
  assert.match(source, /Bussola in pausa/);
});

test('SpaceSignals shell does not rewrite its position on visualViewport scroll', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.doesNotMatch(source, /visualViewport\?\.addEventListener\(['"]scroll/);
  assert.doesNotMatch(source, /appShellRef/);
  assert.match(source, /height:\s*"100dvh"/);
});
