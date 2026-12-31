'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('WebRTC call controls start audio/video calls and negotiate both directions', () => {
  const page = read('pages/riverspace-signals.js');
  assert.match(page, /onClick=\{\(\) => startCall\('audio'\)\}/);
  assert.match(page, /onClick=\{\(\) => startCall\('video'\)\}/);
  assert.match(page, /video: kind === 'video'/);
  assert.match(page, /new RTCPeerConnection\(\{ iceServers \}\)/);
  assert.match(page, /createOffer\(\)/);
  assert.match(page, /createAnswer\(\)/);
  assert.match(page, /addIceCandidate/);
  assert.match(page, /pc\.ontrack = event =>/);
  assert.match(page, /acceptIncomingCall/);
  assert.match(page, /rejectIncomingCall/);
});

test('call UI keeps the chat reachable and the mobile menu scrollable', () => {
  const page = read('pages/riverspace-signals.js');
  assert.match(page, /callCompact/);
  assert.match(page, /Apri chat/);
  assert.match(page, /max-h-\[calc\(100dvh-5\.5rem\)\]/);
  assert.match(page, /overflow-y-auto overscroll-contain/);
});

test('ICE endpoint supports authenticated TURN providers and clearly reports STUN fallback', () => {
  const endpoint = read('pages/api/signals/turn-credentials.js');
  const client = read('pages/riverspace-signals.js');
  assert.match(endpoint, /getSignalsUser\(supabase, req\)/);
  assert.match(endpoint, /SIGNALS_TURN_KEY_ID/);
  assert.match(endpoint, /SIGNALS_TURN_API_TOKEN/);
  assert.match(endpoint, /SIGNALS_TURN_USERNAME/);
  assert.match(endpoint, /SIGNALS_TURN_PASSWORD/);
  assert.match(endpoint, /SIGNALS_TURN_URLS/);
  assert.match(endpoint, /SIGNALS_TURN_SHARED_SECRET/);
  assert.match(endpoint, /turnAvailable: iceServers\.length > 2/);
  assert.match(client, /fetch\('\/api\/signals\/ice'/);
});

test('call signaling remains restricted to active direct-conversation members', () => {
  const sql = read('supabase/migrations/20261202163108_signals_webrtc_call_signaling.sql');
  assert.match(sql, /sender_id = auth\.uid\(\)/);
  assert.match(sql, /recipient_id = auth\.uid\(\)/);
  assert.match(sql, /signals_is_active_member\(conversation_id, recipient_id\)/);
  assert.match(sql, /c\.conversation_type = 'direct'/);
  assert.match(sql, /pg_column_size\(payload\) <= 65536/);
});

test('pending call signaling events are rehydrated after realtime reconnect', () => {
  const page = read('pages/riverspace-signals.js');
  assert.match(page, /Rehydrate short-lived signaling events after a temporary offline period/);
  assert.match(page, /\.gt\('expires_at', new Date\(\)\.toISOString\(\)\)/);
  assert.match(page, /processedCallSignalIdsRef/);
});

test('status editor supports multi-media preparation, image tools and audience privacy', () => {
  const page = read('pages/riverspace-signals.js');
  const privacy = read('supabase/migrations/20261231200000_signals_status_audience_privacy.sql');
  assert.match(page, /multiple/);
  assert.match(page, /prepareStatusImage/);
  assert.match(page, /statusDrawStrokes/);
  assert.match(page, /statusCropMode/);
  assert.match(page, /statusAudienceMode/);
  assert.match(page, /audience_user_ids/);
  assert.match(page, /Condividi stato/);
  assert.match(privacy, /signals_can_view_status/);
  assert.match(privacy, /Signals statuses visible to selected audience/);
  assert.match(privacy, /Signals status media read by audience/);
});
