const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('SpaceSignals includes a searchable categorized Brevity Codes glossary', () => {
  const glossary = fs.readFileSync(path.join(root, 'components', 'SignalsBrevityCodes.js'), 'utf8');
  const tools = fs.readFileSync(path.join(root, 'components', 'SignalsFieldTools.js'), 'utf8');
  assert.match(glossary, /const CODES = \[/);
  for (const code of ['ROGER', 'WILCO', 'TALLY', 'NO JOY', 'RTB', 'BINGO', 'FOX ONE', 'MAYDAY', 'PAN-PAN', 'MEDEVAC']) {
    assert.ok(glossary.includes("'" + code + "'"), 'missing code: ' + code);
  }
  assert.match(glossary, /useMemo/);
  assert.match(glossary, /Cerca codice o significato/);
  assert.match(tools, /SignalsBrevityCodes/);
  assert.match(tools, /📡 Brevity Codes/);
  assert.match(tools, /tab === "brevity"/);
});
