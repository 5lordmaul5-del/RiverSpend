import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbMessagePushHandler } from './space-signals-message-push-handler.mjs';

const user = { id: 'supabase-sender-id' };
const messageId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
function response() {
  return { headers: {}, statusCode: 200, setHeader(k,v){this.headers[k]=v;}, status(c){this.statusCode=c;return this;}, json(body){this.body=body;return this;} };
}
function setup(overrides = {}) {
  const calls = [];
  const store = {
    async resolveIdentity(input) { calls.push(['identity', input]); return { userId: 'river-user-id' }; },
    async getMessagePushRecipientsForSender(principal, id) {
      calls.push(['recipients', principal, id]);
      return [{ id, recipient_subject: 'peer-a' }, { id, recipient_subject: 'peer-b' }, { id, recipient_subject: 'peer-a' }];
    }
  };
  const handler = createRiverDbMessagePushHandler({
    createAdminClient: () => ({ admin: true }),
    getUser: async () => ({ user }),
    getStore: async () => store,
    configurePush: () => calls.push(['configure']),
    dispatch: async ({ admin, message }) => { calls.push(['dispatch', admin, message.recipient_subject]); return { sent: 1, removed: 0, duplicate: 0 }; },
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
  await handler({ method: 'POST', body: { id: messageId } }, res);
  assert.equal(res.statusCode, 401);
});

test('validates message UUID before opening RiverDB', async () => {
  let opened = false;
  const { handler } = setup({ getStore: async () => { opened = true; throw new Error('must not open'); } });
  const res = response();
  await handler({ method: 'POST', body: { id: 'invalid' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(opened, false);
});

test('resolves verified sender identity and dispatches once per unique active recipient', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'POST', body: { id: messageId } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, sent: 2, removed: 0, duplicate: 0 });
  assert.deepEqual(calls[0], ['identity', { provider: 'supabase', subject: user.id }]);
  assert.deepEqual(calls[1], ['recipients', { authenticated: true, userId: 'river-user-id', subject: user.id }, messageId]);
  assert.equal(calls[2][0], 'configure');
  assert.deepEqual(calls.slice(3).map(x => x[2]), ['peer-a', 'peer-b']);
});

test('does not configure push when the message is missing or has no active recipients', async () => {
  const { handler, calls } = setup({ getStore: async () => ({
    resolveIdentity: async () => ({ userId: 'river-user-id' }),
    getMessagePushRecipientsForSender: async () => []
  }) });
  const res = response();
  await handler({ method: 'POST', body: { id: messageId } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, sent: 0, removed: 0, duplicate: 0 });
  assert.equal(calls.length, 0);
});

test('fails closed when VAPID or delivery configuration is unavailable', async () => {
  const { handler } = setup({ configurePush: () => { throw new Error('missing VAPID'); } });
  const res = response();
  await handler({ method: 'POST', body: { id: messageId } }, res);
  assert.equal(res.statusCode, 503);
});
