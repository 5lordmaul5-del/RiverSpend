import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchRiverDbCallPush } from './space-signals-call-push.mjs';

const invite = {
  id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  call_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  call_kind: 'video',
  recipient_subject: 'supabase-recipient-id'
};

function adminWith(subscriptions, claimErrors = [], deleteErrors = []) {
  const calls = [];
  return {
    calls,
    from(table) {
      return {
        select(columns) {
          calls.push(['select', table, columns]);
          return { eq: async (column, value) => {
            calls.push(['eq', table, column, value]);
            return { data: subscriptions, error: null };
          }};
        },
        insert(row) {
          calls.push(['insert', table, row]);
          const error = claimErrors.shift() || null;
          return Promise.resolve({ error });
        },
        delete() {
          const filters = [];
          const query = {
            eq(column, value) { filters.push([column, value]); return query; },
            then(resolve, reject) {
              calls.push(['delete', table, filters]);
              return Promise.resolve({ error: deleteErrors.shift() || null }).then(resolve, reject);
            }
          };
          return query;
        }
      };
    }
  };
}

const subscriptions = [
  { id: 'sub-1', endpoint: 'https://push.example/1', p256dh: 'p1', auth: 'a1' },
  { id: 'sub-2', endpoint: 'https://push.example/2', p256dh: 'p2', auth: 'a2' }
];

test('dispatch sends minimal video-call push once per subscription', async () => {
  const admin = adminWith(subscriptions);
  const sent = [];
  const webpush = { async sendNotification(subscription, payload, options) {
    sent.push({ subscription, payload: JSON.parse(payload), options });
  }};
  const result = await dispatchRiverDbCallPush({ admin, webpush, invite });
  assert.deepEqual(result, { sent: 2, removed: 0, duplicate: 0 });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].payload.kind, 'signals-call');
  assert.equal(sent[0].payload.title, 'Videochiamata RiverSignals');
  assert.equal(sent[0].payload.url, '/riverspace-signals');
  assert.equal(sent[0].payload.tag, 'riverdb-call-' + invite.call_id);
  assert.equal('sdp' in sent[0].payload, false);
  assert.equal('ice' in sent[0].payload, false);
  assert.deepEqual(sent[0].options, { TTL: 90, urgency: 'high' });
  assert.ok(admin.calls.some(call => call[0] === 'insert' && call[2].event_kind === 'riverdb-call'));
});

test('dispatch skips a subscription already claimed for this invite', async () => {
  const admin = adminWith([subscriptions[0]], [{ code: '23505' }]);
  let sends = 0;
  const result = await dispatchRiverDbCallPush({
    admin, webpush: { async sendNotification() { sends++; } }, invite
  });
  assert.deepEqual(result, { sent: 0, removed: 0, duplicate: 1 });
  assert.equal(sends, 0);
});

test('dispatch removes expired subscriptions and releases failed transient claims', async () => {
  const admin = adminWith([subscriptions[0], subscriptions[1]]);
  let index = 0;
  const webpush = { async sendNotification() {
    index++;
    const error = new Error('push failed');
    error.statusCode = index === 1 ? 410 : 503;
    throw error;
  }};
  const result = await dispatchRiverDbCallPush({ admin, webpush, invite });
  assert.deepEqual(result, { sent: 0, removed: 1, duplicate: 0 });
  assert.ok(admin.calls.some(call => call[0] === 'delete' && call[1] === 'rs_signals_push_subscriptions'));
  assert.ok(admin.calls.some(call => call[0] === 'delete' && call[1] === 'rs_signals_push_dispatches'));
});

test('dispatch rejects incomplete dependencies before accessing subscriptions', async () => {
  await assert.rejects(() => dispatchRiverDbCallPush({ admin: {}, webpush: {}, invite: {} }), /dependencies_required/);
});
