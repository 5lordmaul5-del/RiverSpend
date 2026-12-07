import test from 'node:test';
import assert from 'node:assert/strict';
import { createSignalsHandler } from './space-signals-handler.mjs';

const user = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const peer = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const conversation = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const call = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const signalId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

function response() {
  return { headers: {}, statusCode: 200, setHeader(k,v){this.headers[k]=v;}, status(c){this.statusCode=c;return this;}, json(body){this.body=body;return this;} };
}

function setup() {
  const calls = [];
  const store = {
    async resolveIdentity() { return { userId: user }; },
    async sendCallSignal(principal, value) { calls.push(['send', principal, value]); return { id: signalId, event_type: value.eventType }; },
    async listCallSignals(principal, options) { calls.push(['list', principal, options]); return [{ id: signalId, sender_id: peer }]; },
    async deleteCallSignal(principal, id) { calls.push(['delete', principal, id]); return { deleted: true }; }
  };
  const handler = createSignalsHandler({
    authenticate: async () => ({ user: { id: 'verified-supabase-subject' } }),
    getStore: async () => store,
    resolveContact: async ({ subject }) => subject === peer ? peer : null,
    mapError: () => ({ status: 503, message: 'Servizio non disponibile.' })
  });
  return { handler, calls };
}

test('call signaling endpoint resolves recipient identity server-side before insert', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'POST', query: { action: 'call-signals' }, body: {
    conversationId: conversation, callId: call, recipientId: peer, eventType: 'invite', payload: { kind: 'audio' }
  } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(calls[0][1].userId, user);
  assert.equal(calls[0][2].recipientId, peer);
});

test('call signaling endpoint lists pending envelopes for authenticated recipient', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'GET', query: { action: 'call-signals', limit: '25' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.signals[0].id, signalId);
  assert.deepEqual(calls[0], ['list', { authenticated: true, userId: user, subject: 'verified-supabase-subject' }, { limit: 25 }]);
});

test('call signaling endpoint acknowledges only through the authenticated store principal', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'DELETE', query: { action: 'call-signals' }, body: { signalId } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls[0], ['delete', { authenticated: true, userId: user, subject: 'verified-supabase-subject' }, signalId]);
});

test('call signaling endpoint rejects an invalid polling limit', async () => {
  const { handler, calls } = setup();
  const res = response();
  await handler({ method: 'GET', query: { action: 'call-signals', limit: '1000' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
});
