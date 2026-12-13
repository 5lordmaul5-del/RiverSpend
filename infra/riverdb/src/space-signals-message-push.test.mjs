import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchRiverDbMessagePush } from './space-signals-message-push.mjs';

const message = { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', conversation_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', recipient_subject: 'supabase-recipient-id' };
const subscriptions = [
  { id: 'sub-1', endpoint: 'https://push.example/1', p256dh: 'p1', auth: 'a1' },
  { id: 'sub-2', endpoint: 'https://push.example/2', p256dh: 'p2', auth: 'a2' }
];
function makeAdmin(rows, claims = [], deletes = []) {
  const calls = [];
  return { calls, from(table) {
    return {
      select(columns) { calls.push(['select', table, columns]); return { eq: async () => ({ data: rows, error: null }) }; },
      insert(row) { calls.push(['insert', table, row]); return Promise.resolve({ error: claims.shift() || null }); },
      delete() {
        const filters = [];
        const q = { eq(column, value) { filters.push([column, value]); return q; }, then(resolve, reject) {
          calls.push(['delete', table, filters]);
          return Promise.resolve({ error: deletes.shift() || null }).then(resolve, reject);
        } };
        return q;
      }
    };
  }};
}

test('sends a generic message push without message content or attachment details', async () => {
  const admin = makeAdmin(subscriptions), sent = [];
  const result = await dispatchRiverDbMessagePush({
    admin, message: { ...message, body: 'private text', attachment_path: 'private/photo.webp' },
    webpush: { async sendNotification(sub, raw, options) { sent.push({ payload: JSON.parse(raw), options }); } }
  });
  assert.deepEqual(result, { sent: 2, removed: 0, duplicate: 0 });
  assert.equal(sent[0].payload.kind, 'signals-message');
  assert.equal(sent[0].payload.title, 'Nuovo messaggio SpaceSignals');
  assert.equal(sent[0].payload.body, 'Hai ricevuto un nuovo messaggio.');
  assert.equal(sent[0].payload.url, '/riverspace-signals');
  assert.doesNotMatch(JSON.stringify(sent[0].payload), /private text|photo\.webp|attachment|private/);
  assert.deepEqual(sent[0].options, { TTL: 3600, urgency: 'normal' });
  assert.ok(admin.calls.some(x => x[0] === 'insert' && x[2].event_kind === 'message' && x[2].event_id === message.id));
});

test('deduplicates message pushes per subscription', async () => {
  const admin = makeAdmin([subscriptions[0]], [{ code: '23505' }]);
  let sends = 0;
  const result = await dispatchRiverDbMessagePush({ admin, message, webpush: { async sendNotification() { sends++; } } });
  assert.deepEqual(result, { sent: 0, removed: 0, duplicate: 1 });
  assert.equal(sends, 0);
});

test('removes expired subscriptions and releases retryable delivery claims', async () => {
  const admin = makeAdmin(subscriptions);
  let attempt = 0;
  const result = await dispatchRiverDbMessagePush({
    admin, message,
    webpush: { async sendNotification() { const error = new Error('push failed'); error.statusCode = ++attempt === 1 ? 410 : 503; throw error; } }
  });
  assert.deepEqual(result, { sent: 0, removed: 1, duplicate: 0 });
  assert.ok(admin.calls.some(x => x[0] === 'delete' && x[1] === 'rs_signals_push_subscriptions'));
  assert.ok(admin.calls.some(x => x[0] === 'delete' && x[1] === 'rs_signals_push_dispatches'));
});

test('rejects incomplete dispatcher dependencies', async () => {
  await assert.rejects(() => dispatchRiverDbMessagePush({ admin: {}, webpush: {}, message: {} }), /dependencies_required/);
});
