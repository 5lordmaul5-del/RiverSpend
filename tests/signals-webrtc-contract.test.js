'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('WebRTC call controls start audio/video calls without Premium gating', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(page, /onClick=\{\(\) => startCall\('audio'\)\}/);
  assert.match(page, /onClick=\{\(\) => startCall\('video'\)\}/);
  assert.match(page, /getUserMedia\([\s\S]*video: kind === 'video'/);
  assert.match(page, /new RTCPeerConnection\(\{ iceServers \}\)/);
  assert.match(page, /createOffer\(\)/);
  assert.match(page, /createAnswer\(\)/);
  assert.match(page, /addIceCandidate/);
  assert.match(page, /acceptIncomingCall/);
  assert.match(page, /rejectIncomingCall/);
  assert.match(page, /stopActiveCall\(true\)/);
});

test('WebRTC signaling migration restricts calls to active direct-conversation members', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261202163108_signals_webrtc_call_signaling.sql'), 'utf8');
  assert.match(sql, /sender_id = auth\.uid\(\)/);
  assert.match(sql, /recipient_id = auth\.uid\(\)/);
  assert.match(sql, /signals_is_active_member\(conversation_id, recipient_id\)/);
  assert.match(sql, /c\.conversation_type = 'direct'/);
  assert.match(sql, /alter publication supabase_realtime add table public\.rs_chat_call_signals/i);
  assert.match(sql, /pg_column_size\(payload\) <= 65536/);
});

test('TURN credentials are generated inside the authenticated Supabase Edge gateway', () => {
  const api = fs.readFileSync(path.join(__dirname, '..', 'pages', 'api', 'signals', 'turn-credentials.js'), 'utf8');
  const gateway = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'signals-gateway', 'index.ts'), 'utf8');
  assert.match(api, /callSignalsGateway\(req, 'turn-credentials'\)/);
  assert.match(gateway, /authClient\.auth\.getUser\(token\)/);
  assert.match(gateway, /action === "turn-credentials"/);
  assert.match(gateway, /createHmac\("sha1", secret\)/);
  assert.match(gateway, /SIGNALS_TURN_SHARED_SECRET/);
  assert.doesNotMatch(gateway, /NEXT_PUBLIC_.*TURN.*SECRET/);
});

test('pending call signaling events are rehydrated after realtime reconnect', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(page, /Rehydrate short-lived signaling events after a temporary offline period/);
  assert.match(page, /\.gt\('expires_at', new Date\(\)\.toISOString\(\)\)/);
  assert.match(page, /processedCallSignalIdsRef/);
});
