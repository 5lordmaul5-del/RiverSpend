'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const page = fs.readFileSync(require('node:path').join(__dirname, '..', 'pages/scrollchat.js'), 'utf8');

test('ScrollChat renders the reel options menu with accessible controls', () => {
  for (const label of ['Opzioni del reel', 'Impostazioni sulla qualità', 'Sottotitoli', 'Modalità chiarezza', 'Passa automaticamente al reel successivo', 'Trascrizione', 'Audio e lingua', 'Copia link', 'Remixa questo reel', 'Perché vedo questo reel?', 'Nascondi reel', 'Si è verificato un errore']) {
    assert.ok(page.includes(label), 'missing menu item: ' + label);
  }
  assert.ok(page.includes('aria-label="Opzioni del reel"'));
  assert.ok(page.includes('role="menu"'));
});

test('ScrollChat menu actions are connected to handlers', () => {
  for (const marker of ['function copyPostLink(post)', 'function hidePost(post)', 'function explainRecommendation()', 'function reportContentError(post)', 'onEnded={() => { if (autoNextReel)']) {
    assert.ok(page.includes(marker), 'missing behavior: ' + marker);
  }
  assert.ok(page.includes("void toggleSaveVideo(post)"));
  assert.ok(page.includes("void reportPost(post)"));
});
