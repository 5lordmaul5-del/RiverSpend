import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbCallPushHandler } from './space-signals-call-push-handler.mjs';

const user = { id: 'supabase-user-1' };
const signalId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const invite = { id: signalId, call_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', recipient_subject: 'peer' };

function response() {
  return { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(body) { this.body = body; return this; } };
}
function setup(overrides = {}) {
  const calls = [];
  const store = {
    async resolveIdentity(input) { calls.push(['identity', input]); return { userId: 'river-user-1' }; },
    async getCallInviteForSender(principal, id) { calls.push(['invite', principal, id]); return invite; }
  };
  const handler = createRiverDbCallPushHandler({
    createAdminClient: () => ({ admin: true }),
    getUser: async () => ({ user }),
    getStore: async () => store,
    configurePush: () => calls.push(['configure']),
    dispatch: async ({ admin, invite: value }) => { calls.push(['dispatch', admin, value]); return { sent: 1, removed: 0, duplicate: 0 }; },
    ...overrides
  });
  return { handler, calls };
}

test('rejects non-POST requests without authenticating', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'POST');
  assert.equal(calls.length, 0);
});

test('rejects unauthenticated callers', async () => {
  const { handler } = setup({ getUser: async () => ({ user: null, error: 'invalid session' }) });
  const res = response();
  await handler({ method: 'POST', body: { id: signalId } }, res);
  assert.equal(res.statusCode, 401);
});

test('validates signal UUID before opening RiverDB store', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'POST', body: { id: 'not-a-uuid' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
});

test('verifies caller ownership before dispatching push', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'POST', body: { id: signalId } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, sent: 1, removed: 0, duplicate: 0 });
  assert.deepEqual(calls[0], ['identity', { provider: 'supabase', subject: user.id }]);
  assert.deepEqual(calls[1], ['invite', { authenticated: true, userId: 'river-user-1', subject: user.id }, signalId]);
  assert.equal(calls[2][0], 'configure');
  assert.equal(calls[3][0], 'dispatch');
});

test('does not dispatch when invite is not owned by the authenticated sender', async () => {
  const { handler, calls } = setup({
    getStore: async () => ({ resolveIdentity: async () => ({ userId: 'river-user-1' }), getCallInviteForSender: async () => null })
  });
  const res = response();
  await handler({ method: 'POST', body: { id: signalId } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(calls.length, 0);
});

test('fails closed when push configuration is incomplete', async () => {
  const { handler } = setup({ configurePush: () => { throw new Error('VAPID missing'); } });
  const res = response();
  await handler({ method: 'POST', body: { id: signalId } }, res);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { error: 'Invio notifica chiamata non disponibile.' });
});
