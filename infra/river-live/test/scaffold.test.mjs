import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('RiverLive health endpoint is explicit that media is not configured', async () => {
  const server = await read('../src/server.mjs');
  assert.match(server, /GET.*healthz/);
  assert.match(server, /control-plane-scaffold/);
  assert.match(server, /mediaEngine: 'not-configured'/);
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
