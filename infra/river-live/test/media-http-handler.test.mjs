import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createRiverLiveMediaHandler } from '../src/media-http-handler.mjs';

const roomId = '10000000-0000-4000-8000-000000000001';
function response() {
  return {
    status: 0, headers: {}, body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = body; }
  };
}
function request(method, url, body = '') {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  req.method = method; req.url = url; return req;
}

test('rejects unauthenticated media signaling before invoking media services', async () => {
  let calls = 0;
  const handler = createRiverLiveMediaHandler({
    authenticate: async () => null,
    mediaSessions: { createTransport: async () => { calls++; return { ok: true }; } }
  });
  const res = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/transport.create', '{}'), res);
  assert.equal(res.status, 401);
  assert.equal(JSON.parse(res.body).error, 'unauthenticated');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(calls, 0);
});

test('routes transport creation using only the authenticated user and validated room path', async () => {
  let received;
  const handler = createRiverLiveMediaHandler({
    authenticate: async () => ({ id: 'trusted-user' }),
    mediaSessions: { createTransport: async (...args) => { received = args; return { ok: true, transport: { id: 't1' } }; } }
  });
  const res = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/transport.create', JSON.stringify({ direction: 'send' })), res);
  assert.equal(res.status, 200);
  assert.equal(received[0].id, 'trusted-user');
  assert.equal(received[1], roomId);
  assert.deepEqual(received[2], { direction: 'send' });
});

test('rejects client-supplied identity, role and unknown signaling fields', async () => {
  let calls = 0;
  const handler = createRiverLiveMediaHandler({
    authenticate: async () => ({ id: 'trusted-user' }),
    mediaSessions: { createTransport: async () => { calls++; return { ok: true }; } }
  });
  const res = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/transport.create', JSON.stringify({
    direction: 'send', userId: 'attacker', role: 'owner', participantId: 'forged'
  })), res);
  assert.equal(res.status, 400);
  assert.equal(JSON.parse(res.body).error, 'unknown_field');
  assert.equal(calls, 0);
});

test('rejects malformed room identifiers, unsupported actions and non-POST requests', async () => {
  const handler = createRiverLiveMediaHandler({
    authenticate: async () => ({ id: 'trusted-user' }),
    mediaSessions: {}
  });
  const invalidRoom = response();
  await handler(request('POST', '/rooms/not-a-uuid/media/transport.create', '{}'), invalidRoom);
  assert.equal(invalidRoom.status, 404);
  const invalidAction = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/room.join', '{}'), invalidAction);
  assert.equal(invalidAction.status, 404);
  const method = response();
  await handler(request('GET', '/rooms/' + roomId + '/media/transport.create'), method);
  assert.equal(method.status, 405);
});

test('maps room authorization errors and rejects malformed or oversized JSON', async () => {
  const handler = createRiverLiveMediaHandler({
    authenticate: async () => ({ id: 'trusted-user' }),
    mediaSessions: { createTransport: async () => ({ ok: false, error: 'not_active_group_member' }) },
    maxBodyBytes: 1_024
  });
  const denied = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/transport.create', '{}'), denied);
  assert.equal(denied.status, 403);
  const malformed = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/transport.create', '{bad'), malformed);
  assert.equal(malformed.status, 400);
  const oversized = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/transport.create', 'x'.repeat(1_100)), oversized);
  assert.equal(oversized.status, 413);
});


test('routes authenticated remote producer discovery', async () => {
  let received;
  const handler = createRiverLiveMediaHandler({
    authenticate: async () => ({ id: 'trusted-user' }),
    mediaSessions: { listProducers: async (...args) => { received = args; return { ok: true, producers: [] }; } }
  });
  const res = response();
  await handler(request('POST', '/rooms/' + roomId + '/media/producers.list', '{}'), res);
  assert.equal(res.status, 200);
  assert.equal(received[0].id, 'trusted-user');
  assert.equal(received[1], roomId);
});
