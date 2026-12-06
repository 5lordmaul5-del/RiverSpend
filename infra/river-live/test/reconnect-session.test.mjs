import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverRiverLiveSession } from '../src/reconnect-session.mjs';

const roomId = '10000000-0000-4000-8000-000000000001';

function harness(overrides = {}) {
  const calls = [];
  let currentRoom = roomId;
  let mounted = true;
  let active = { close: async () => calls.push('close:previous') };
  const client = {
    connect: async () => calls.push('connect'),
    publishLocalTrack: async (track) => calls.push('publish:' + track.kind),
    close: async () => calls.push('close:new')
  };
  const options = {
    roomId, getCurrentRoomId: () => currentRoom, isMounted: () => mounted,
    getSession: async () => ({ data: { session: { access_token: 'fresh-token' } } }),
    getPreviousClient: () => active, setActiveClient: (value) => { active = value; calls.push(value ? 'set:client' : 'set:null'); },
    unsubscribe: () => calls.push('unsubscribe'),
    createClient: async (config) => { calls.push('create:' + config.roomId + ':' + config.accessToken); return client; },
    signalingUrl: 'https://media.example.test',
    tracks: [{ kind: 'audio', readyState: 'live' }, { kind: 'video', readyState: 'live' }, { kind: 'audio', readyState: 'ended' }],
    attachRemote: async (value) => { assert.equal(value, client); calls.push('attach-remote'); },
    ...overrides
  };
  return { options, calls, client, setRoom: (v) => { currentRoom = v; }, unmount: () => { mounted = false; }, getActive: () => active };
}

test('recovery refreshes auth, reuses the same room, republishes live tracks and reattaches remote media', async () => {
  const h = harness();
  const result = await recoverRiverLiveSession(h.options);
  assert.equal(result.stale, false);
  assert.equal(result.client, h.client);
  assert.equal(result.accessToken, 'fresh-token');
  assert.deepEqual(h.calls, [
    'unsubscribe', 'set:null', 'close:previous',
    'create:' + roomId + ':fresh-token', 'set:client', 'connect',
    'publish:audio', 'publish:video', 'attach-remote'
  ]);
});

test('leave while client creation is pending closes the late client and never connects it', async () => {
  let release;
  const h = harness({ createClient: async () => {
    await new Promise((resolve) => { release = resolve; });
    return { connect: async () => h.calls.push('unexpected-connect'), close: async () => h.calls.push('close:late') };
  }});
  const pending = recoverRiverLiveSession(h.options);
  await new Promise((resolve) => setImmediate(resolve));
  h.setRoom(null);
  release();
  const result = await pending;
  assert.equal(result.stale, true);
  assert.ok(h.calls.includes('close:late'));
  assert.ok(!h.calls.includes('unexpected-connect'));
});

test('unmount during connect closes the client and prevents publishing tracks', async () => {
  let release;
  const h = harness({ createClient: async () => ({
    connect: async () => new Promise((resolve) => { release = resolve; }),
    publishLocalTrack: async () => h.calls.push('unexpected-publish'),
    close: async () => h.calls.push('close:late')
  })});
  const pending = recoverRiverLiveSession(h.options);
  await new Promise((resolve) => setImmediate(resolve));
  h.unmount();
  release();
  const result = await pending;
  assert.equal(result.stale, true);
  assert.ok(h.calls.includes('close:late'));
  assert.ok(!h.calls.includes('unexpected-publish'));
});

test('a session without a fresh access token fails closed', async () => {
  const h = harness({ getSession: async () => ({ data: { session: null } }) });
  await assert.rejects(recoverRiverLiveSession(h.options), /Sessione scaduta/);
  assert.deepEqual(h.calls, []);
});
