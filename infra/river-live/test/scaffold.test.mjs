import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createRiverLiveRoomsHandler } from '../src/rooms-http-handler.mjs';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('RiverLive health endpoint is explicit that media is not configured', async () => {
  const server = await read('../src/server.mjs');
  assert.match(server, /GET.*healthz/);
  assert.match(server, /control-plane-scaffold/);
  assert.match(server, /mediaEngine: ready \\? 'mediasoup-ready' : mediaEnabled \\? 'failed' : 'not-configured'/);
  assert.match(server, /createMediasoupMediaEngine/);
});

test('RiverLive container binds its port to localhost by default', async () => {
  const compose = await read('../docker-compose.yml');
  assert.match(compose, /127\.0\.0\.1:8787:8787/);
  assert.match(compose, /no-new-privileges:true/);
  assert.match(compose, /cap_drop:[\s\S]*- ALL/);
});

test('RiverLive documentation forbids production cutover before media tests', async () => {
  const docs = await read('../README.md');
  assert.match(docs, /does \*\*not\*\* yet relay audio\/video/);
  assert.match(docs, /two-user and multi-user device tests pass/);
  assert.match(docs, /LiveKit fallback/);
});

test('RiverMeet disposes a stale media connection before attempting a durable-room rejoin', async () => {
  const client = await read('../../../components/SignalsGroupMeeting.js');
  const disposeStart = client.indexOf('async function disposeMediaConnection()');
  const leaveStart = client.indexOf('async function leave(', disposeStart);
  const joinStart = client.indexOf('async function join()', leaveStart);
  const lookupStart = client.indexOf("const lookupResponse = await fetch('/api/river-live/rooms?conversationId='", joinStart);
  const disconnectStart = client.indexOf('await room?.disconnect()', disposeStart);
  assert.ok(disposeStart >= 0, 'media disposal helper must exist');
  assert.ok(leaveStart > disposeStart, 'leave must use the dedicated disposal helper');
  assert.ok(joinStart > leaveStart, 'join handler must remain separate from leave');
  assert.ok(disconnectStart > disposeStart && disconnectStart < leaveStart, 'old media room must be disconnected during disposal');
  assert.ok(client.indexOf('await disposeMediaConnection();', joinStart) < lookupStart, 'stale media connection must be disposed before room lookup');
  assert.match(client.slice(joinStart, lookupStart), /roomRef\.current \|\| localTracksRef\.current\.length/);
  assert.match(client, /await leave\(\{ notifyServer: true \}\);/);
  assert.match(client, /const persistedRoomId = persistedRoomRef\.current;/);
  assert.match(client, /if \(notifyServer && persistedRoomId\)/);
});


test('RiverMeet requests a fresh server-issued LiveKit token on every full join', async () => {
  const client = await read('../../../components/SignalsGroupMeeting.js');
  const joinStart = client.indexOf('async function join()');
  const joinEnd = client.indexOf('useEffect(() => {\n    if (!connected', joinStart);
  const join = client.slice(joinStart, joinEnd);
  const tokenRequest = join.indexOf("fetch('/api/signals/group-meeting-token'");
  const connectCall = join.indexOf('await room.connect(payload.serverUrl, payload.token)');
  assert.ok(tokenRequest >= 0, 'full join must request a new token from the trusted backend');
  assert.ok(connectCall > tokenRequest, 'the fresh token must be requested before connecting');
  assert.match(join.slice(tokenRequest, connectCall), /Authorization: 'Bearer ' \+ accessToken/);
  assert.match(join.slice(tokenRequest, connectCall), /JSON\.stringify\(\{ conversationId \}\)/);
});

test('LiveKit join tokens have a bounded one-hour initial-connect lifetime', async () => {
  const endpoint = await read('../../../pages/api/signals/group-meeting-token.js');
  assert.match(endpoint, /exp: now \+ 3600/);
  assert.match(endpoint, /iss: apiKey, sub: user\.id/);
  assert.match(endpoint, /roomJoin: true, room: roomName/);
});


function fakeResponse() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = body; }
  };
}
function fakeRequest(method, url, body = '') {
  const request = Readable.from(body ? [Buffer.from(body)] : []);
  request.method = method;
  request.url = url;
  return request;
}

test('RiverMeet preserves durable room presence through media reconnect and offers an explicit re-entry path', async () => {
  const client = await read('../../../components/SignalsGroupMeeting.js');
  const reconnectStart = client.indexOf('room.on(sdk.RoomEvent.Reconnecting');
  const reconnectedStart = client.indexOf('room.on(sdk.RoomEvent.Reconnected', reconnectStart);
  const disconnectedStart = client.indexOf('room.on(sdk.RoomEvent.Disconnected', reconnectedStart);
  const joinStart = client.indexOf('async function join()');
  assert.ok(reconnectStart >= 0 && reconnectedStart > reconnectStart && disconnectedStart > reconnectedStart);
  assert.match(client.slice(reconnectStart, reconnectedStart), /sta tentando di ripristinare audio e video/);
  assert.match(client.slice(reconnectedStart, disconnectedStart), /refreshParticipants\(room\)/);
  assert.match(client.slice(disconnectedStart, client.indexOf('await room.connect', disconnectedStart)), /Rientra nel meeting/);
  assert.match(client, /persistedRoomRef\.current \? 'Rientra nel meeting'/);
  assert.ok(client.indexOf('await disposeMediaConnection();', joinStart) < client.indexOf("fetch('/api/river-live/rooms?conversationId='", joinStart));
  assert.match(client, /const timer = window\.setInterval\(\(\) => \{ void sendHeartbeat\(\); \}, 20000\)/);
});

test('RiverLive HTTP handler rejects unauthenticated calls before room access', async () => {
  let calls = 0;
  const rooms = { findActive: async () => { calls++; return { ok: true, room: null }; } };
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => null, rooms });
  const res = fakeResponse();
  await handler(fakeRequest('GET', '/rooms?conversationId=10000000-0000-4000-8000-000000000001'), res);
  assert.equal(res.status, 401);
  assert.equal(JSON.parse(res.body).error, 'unauthenticated');
  assert.equal(calls, 0);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('RiverLive HTTP handler validates conversation UUID before persistence access', async () => {
  let calls = 0;
  const rooms = { findActive: async () => { calls++; return { ok: true }; } };
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => ({ id: 'user-1' }), rooms });
  const res = fakeResponse();
  await handler(fakeRequest('GET', '/rooms?conversationId=not-a-uuid'), res);
  assert.equal(res.status, 400);
  assert.equal(JSON.parse(res.body).error, 'invalid_conversation_id');
  assert.equal(calls, 0);
});

test('RiverLive HTTP handler rejects malformed JSON and oversized bodies safely', async () => {
  const handler = createRiverLiveRoomsHandler({
    authenticate: async () => ({ id: 'user-1' }),
    rooms: { create: async () => ({ ok: true }) },
    maxBodyBytes: 1_024
  });
  const malformed = fakeResponse();
  await handler(fakeRequest('POST', '/rooms', '{bad-json'), malformed);
  assert.equal(malformed.status, 400);
  assert.equal(JSON.parse(malformed.body).error, 'invalid_json');

  const oversized = fakeResponse();
  await handler(fakeRequest('POST', '/rooms', 'x'.repeat(1_100)), oversized);
  assert.equal(oversized.status, 413);
  assert.equal(JSON.parse(oversized.body).error, 'payload_too_large');
});

test('RiverLive HTTP handler rejects invalid mute payloads before moderation calls', async () => {
  let calls = 0;
  const handler = createRiverLiveRoomsHandler({
    authenticate: async () => ({ id: 'user-1' }),
    rooms: { setMuted: async () => { calls++; return { ok: true }; } }
  });
  const res = fakeResponse();
  await handler(fakeRequest('POST', '/rooms/10000000-0000-4000-8000-000000000001/mute', JSON.stringify({ targetUserId: '', muted: 'yes' })), res);
  assert.equal(res.status, 400);
  assert.equal(JSON.parse(res.body).error, 'invalid_mute_request');
  assert.equal(calls, 0);
});
