import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchRiverDbCallPush } from './space-signals-call-push.mjs';

const invite = { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', call_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', call_kind: 'video', recipient_subject: 'supabase-recipient-id' };
const subscriptions = [{ id: 'sub-1', endpoint: 'https://push.example/1', p256dh: 'p1', auth: 'a1' }, { id: 'sub-2', endpoint: 'https://push.example/2', p256dh: 'p2', auth: 'a2' }];

function makeAdmin(rows, claims = [], deletes = []) {
  const calls = [];
  return { calls, from(table) {
    return {
      select(columns) { calls.push(['select', table, columns]); return { eq: async (column, value) => ({ data: rows, error: null }) }; },
      insert(row) { calls.push(['insert', table, row]); return Promise.resolve({ error: claims.shift() || null }); },
      delete() {
        const filters = [];
        const q = { eq(column, value) { filters.push([column, value]); return q; }, then(resolve, reject) { calls.push(['delete', table, filters]); return Promise.resolve({ error: deletes.shift() || null }).then(resolve, reject); } };
        return q;
      }
    };
  }};
}

test('sends minimal high-priority video call push to recipient subscriptions', async () => {
  const admin = makeAdmin(subscriptions), sent = [];
  const result = await dispatchRiverDbCallPush({ admin, invite, webpush: { async sendNotification(sub, raw, options) { sent.push({ sub, payload: JSON.parse(raw), options }); } } });
  assert.deepEqual(result, { sent: 2, removed: 0, duplicate: 0 });
  assert.equal(sent[0].payload.kind, 'signals-call');
  assert.equal(sent[0].payload.title, 'Videochiamata RiverSignals');
  assert.equal(sent[0].payload.url, '/riverspace-signals');
  assert.equal('sdp' in sent[0].payload, false);
  assert.equal('ice' in sent[0].payload, false);
  assert.deepEqual(sent[0].options, { TTL: 90, urgency: 'high' });
  assert.ok(admin.calls.some(x => x[0] === 'insert' && x[2].event_kind === 'call'));
});

test('does not send a duplicate invite already claimed for a subscription', async () => {
  const admin = makeAdmin([subscriptions[0]], [{ code: '23505' }]); let sends = 0;
  const result = await dispatchRiverDbCallPush({ admin, invite, webpush: { async sendNotification() { sends++; } } });
  assert.deepEqual(result, { sent: 0, removed: 0, duplicate: 1 }); assert.equal(sends, 0);
});

test('removes expired subscriptions and releases retryable failed claims', async () => {
  const admin = makeAdmin(subscriptions); let attempt = 0;
  const result = await dispatchRiverDbCallPush({ admin, invite, webpush: { async sendNotification() { const e = new Error('push failed'); e.statusCode = ++attempt === 1 ? 410 : 503; throw e; } } });
  assert.deepEqual(result, { sent: 0, removed: 1, duplicate: 0 });
  assert.ok(admin.calls.some(x => x[0] === 'delete' && x[1] === 'rs_signals_push_subscriptions'));
  assert.ok(admin.calls.some(x => x[0] === 'delete' && x[1] === 'rs_signals_push_dispatches'));
});

test('rejects incomplete dispatcher dependencies', async () => {
  await assert.rejects(() => dispatchRiverDbCallPush({ admin: {}, webpush: {}, invite: {} }), /dependencies_required/);
});
