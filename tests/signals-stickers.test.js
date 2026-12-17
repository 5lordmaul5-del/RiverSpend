'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'pages', 'riverspace-signals.js'), 'utf8');
const pack = fs.readFileSync(path.join(root, 'components', 'SignalsRiverSpendStickers.js'), 'utf8');

test('RiverSpend Exclusive contains 24 original sticker entries', () => {
  assert.equal((pack.match(/\\{ id: '/g) || []).length, 24);
  assert.match(pack, /export function RiverSpendSticker/);
  assert.match(pack, /export default function RiverSpendStickerPicker/);
});

test('RiverSpend Exclusive stickers are available to testers without premium unlock', () => {
  assert.match(ui, /Sticker RiverSpend · gratuito in prova/);
  assert.doesNotMatch(ui, /requireLifetimeUnlock\\('Sticker'\\)/);
  assert.match(ui, /stickerOpen && <div/);
});

test('sticker messages preserve stable IDs and render the original SVG artwork', () => {
  assert.match(ui, /metadata\\?\\.sticker_id/);
  assert.match(ui, /rs-sticker:/);
  assert.match(ui, /RiverSpendStickerPicker onSelect=\\{sendSticker\\}/);
  assert.match(ui, /RiverSpendSticker id=\\{/);
});
