import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('SpaceSignals field tools expose a permission-gated device compass', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'components', 'SignalsFieldTools.js'), 'utf8');
  assert.match(source, /DeviceOrientationEvent/);
  assert.match(source, /requestPermission\\(\\)/);
  assert.match(source, /deviceorientationabsolute/);
  assert.match(source, /Avvia bussola/);
  assert.match(source, /Bussola in pausa/);
});

test('SpaceSignals shell does not rewrite its position on visualViewport scroll', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.doesNotMatch(source, /visualViewport\\?\\.addEventListener\\(['"]scroll/);
  assert.doesNotMatch(source, /appShellRef/);
  assert.match(source, /height:\\s*"100dvh"/);
});

test('SpaceSignals keeps attachment media URLs stable across realtime message refreshes', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(source, /mediaSignedUrlCacheRef = useRef\\(\\{\\}\\)/);
  assert.match(source, /cached\\.expiresAt > Date\\.now\\(\\) \\+ 60000/);
  assert.match(source, /cached\\?\\.decryptedUrl/);
});

test('SpaceSignals realtime read receipts patch messages without reloading the full chat', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(source, /payload\\.eventType === 'INSERT'[\\s\\S]*?loadMessages\\(active, \\{ preserveExisting: true \\}\\)/);
  assert.match(source, /payload\\.eventType === 'UPDATE'[\\s\\S]*?setMessages\\(current => current\\.map/);
  assert.match(source, /payload\\.eventType === 'DELETE'[\\s\\S]*?setMessages\\(current => current\\.filter/);
});

test('SpaceSignals compass never treats relative alpha as a north bearing', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'components', 'SignalsFieldTools.js'), 'utf8');
  assert.match(source, /event\\.absolute === true && Number\\.isFinite\\(event\\.alpha\\)/);
  assert.match(source, /Number\\.isFinite\\(event\\.webkitCompassHeading\\)/);
});

test('SpaceSignals older history loads only once until the reader moves away from the top', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(source, /topLoadArmedRef = useRef\\(true\\)/);
  assert.match(source, /element\\.scrollTop > 160\\) topLoadArmedRef\\.current = true/);
  assert.match(source, /element\\.scrollTop < 80 && topLoadArmedRef\\.current/);
  assert.match(source, /topLoadArmedRef\\.current = false;\\s*void loadOlderMessages\\(\\)/);
});

test('SpaceSignals chat theme does not restore green bubbles or infinite orbit motion', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles', 'globals.css'), 'utf8');
  assert.match(css, /bg-\\[\\#0e7490\\][\\s\\S]{0,180}background-color:#0e7490 !important/);
  assert.doesNotMatch(css, /background-color:#005c4b/);
  assert.match(css, /\\.signals-energy-orbit::before[^}]*animation:none/);
});

test('SpaceSignals does not auto-scroll on read receipt or message edits', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(source, /lastAutoScrolledMessageRef = useRef\\(null\\)/);
  assert.match(source, /lastAutoScrolledMessageRef\\.current === lastMessageId/);
  assert.match(source, /Only a genuinely new last message may move the viewport/);
});
