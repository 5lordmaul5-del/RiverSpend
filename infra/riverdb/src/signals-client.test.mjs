import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbSignalsClient } from '../../../lib/riverdb/signals-client.mjs';

test('client sends the current bearer token and serializes message requests', async () => {
  let call;
  const client = createRiverDbSignalsClient({
    getAccessToken: async () => 'session-token',
    fetchImpl: async (url, options) => {
      call = { url, options };
      return { ok: true, status: 200, json: async () => ({ message: { id: 'm1' } }) };
    }
  });
  const result = await client.sendMessage({ conversationId: 'c1', body: 'hello', clientMessageId: 'client-1' });
  assert.deepEqual(result, { message: { id: 'm1' } });
  assert.equal(call.url, '/api/riverdb/signals/messages');
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.headers.Authorization, 'Bearer session-token');
  assert.deepEqual(JSON.parse(call.options.body), { conversationId: 'c1', body: 'hello', clientMessageId: 'client-1' });
  assert.equal(call.options.cache, 'no-store');
});

test('client encodes conversation pagination query and does not send an empty body', async () => {
  let call;
  const client = createRiverDbSignalsClient({
    getAccessToken: async () => 'token',
    fetchImpl: async (url, options) => {
      call = { url, options };
      return { ok: true, status: 200, json: async () => ({ messages: [] }) };
    }
  });
  await client.listMessages('conversation id', { before: 'message-id', limit: 25 });
  assert.equal(call.url, '/api/riverdb/signals/messages?conversationId=conversation+id&before=message-id&limit=25');
  assert.equal(call.options.headers['Content-Type'], undefined);
  assert.equal(call.options.body, undefined);
});

test('client refuses unauthenticated requests before network access', async () => {
  let called = false;
  const client = createRiverDbSignalsClient({
    getAccessToken: async () => null,
    fetchImpl: async () => { called = true; }
  });
  await assert.rejects(client.getUnreadCounts(), (error) => error.code === 'unauthenticated' && error.status === 401);
  assert.equal(called, false);
});

test('client reports server-side failures without losing the API error', async () => {
  const client = createRiverDbSignalsClient({
    getAccessToken: async () => 'token',
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({ error: 'RiverDB non raggiungibile.' }) })
  });
  await assert.rejects(
    createRiverDbSignalsClient({ getAccessToken: async () => 'token', fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({ error: 'RiverDB non raggiungibile.' }) }) }).getUnreadCounts(),
    (error) => error.status === 503 && error.message === 'RiverDB non raggiungibile.'
  );
});
