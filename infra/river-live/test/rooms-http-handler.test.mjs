import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createRiverLiveRoomsHandler } from '../src/rooms-http-handler.mjs';

const roomId = '223e4567-e89b-42d3-a456-426614174000';
const conversationId = '123e4567-e89b-42d3-a456-426614174000';

function invoke(handler, { method = 'GET', url = '/', body = '', user = { id: 'alice' } } = {}) {
  const req = Readable.from(body ? [body] : []);
  req.method = method;
  req.url = url;
  const response = {
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(payload) { this.payload = JSON.parse(payload); }
  };
  return handler(req, response).then(() => response);
}

function roomService() {
  const calls = [];
  return {
    calls,
    async findActive(user, id) { calls.push(['findActive', user.id, id]); return { ok: true, room: null }; },
    async create(user, id) { calls.push(['create', user.id, id]); return { ok: true, room: { roomId, conversationId: id } }; },
    async get(user, id) { calls.push(['get', user.id, id]); return { ok: true, room: { roomId: id } }; },
    async join(user, id) { calls.push(['join', user.id, id]); return { ok: true }; },
    async leave(user, id) { calls.push(['leave', user.id, id]); return { ok: true }; },
    async touch(user, id) { calls.push(['heartbeat', user.id, id]); return { ok: true }; },
    async setMuted(user, id, target, muted) { calls.push(['mute', user.id, id, target, muted]); return { ok: true }; }
  };
}

test('rejects unauthenticated callers before dispatch', async () => {
  const rooms = roomService();
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => null, rooms });
  const res = await invoke(handler, { method: 'POST', url: '/rooms', body: JSON.stringify({ conversationId }) });
  assert.equal(res.status, 401);
  assert.equal(rooms.calls.length, 0);
});

test('uses server-authenticated identity and routes room creation', async () => {
  const rooms = roomService();
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => ({ id: 'trusted-user' }), rooms });
  const res = await invoke(handler, {
    method: 'POST', url: '/rooms',
    body: JSON.stringify({ conversationId, userId: 'attacker' })
  });
  assert.equal(res.status, 200);
  assert.deepEqual(rooms.calls[0], ['create', 'trusted-user', conversationId]);
});

test('routes get, join, leave and moderator mute', async () => {
  const rooms = roomService();
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => ({ id: 'alice' }), rooms });
  assert.equal((await invoke(handler, { url: '/rooms/' + roomId })).status, 200);
  assert.equal((await invoke(handler, { method: 'POST', url: '/rooms/' + roomId + '/join' })).status, 200);
  assert.equal((await invoke(handler, { method: 'POST', url: '/rooms/' + roomId + '/leave' })).status, 200);
  assert.equal((await invoke(handler, { method: 'POST', url: '/rooms/' + roomId + '/heartbeat' })).status, 200);
  assert.equal((await invoke(handler, {
    method: 'POST', url: '/rooms/' + roomId + '/mute',
    body: JSON.stringify({ targetUserId: 'bob', muted: true })
  })).status, 200);
  assert.deepEqual(rooms.calls.map((call) => call[0]), ['get', 'join', 'leave', 'heartbeat', 'mute']);
});

test('validates input and maps authorization failures', async () => {
  const rooms = roomService();
  rooms.create = async () => ({ ok: false, error: 'not_active_group_member' });
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => ({ id: 'alice' }), rooms });
  assert.equal((await invoke(handler, { method: 'POST', url: '/rooms', body: '{' })).status, 400);
  assert.equal((await invoke(handler, { method: 'POST', url: '/rooms', body: '{}' })).status, 400);
  const denied = await invoke(handler, { method: 'POST', url: '/rooms', body: JSON.stringify({ conversationId }) });
  assert.equal(denied.status, 403);
});

test('finds an active group room only through an authenticated conversation lookup', async () => {
  const rooms = roomService();
  const handler = createRiverLiveRoomsHandler({ authenticate: async () => ({ id: 'trusted-user' }), rooms });
  const res = await invoke(handler, { method: 'GET', url: '/rooms?conversationId=' + conversationId });
  assert.equal(res.status, 200);
  assert.deepEqual(rooms.calls[0], ['findActive', 'trusted-user', conversationId]);
  const invalid = await invoke(handler, { method: 'GET', url: '/rooms?conversationId=bad' });
  assert.equal(invalid.status, 400);
});
