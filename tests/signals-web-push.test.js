'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('Signals Web Push keeps VAPID private key server-side and exposes only the public key', () => {
  const keyRoute = read('pages/api/signals/push/key.js');
  const dispatch = read('pages/api/signals/push/dispatch.js');
  const docs = read('infra/river-ai/SIGNALS-WEB-PUSH.md');
  const gateway = read('supabase/functions/signals-gateway/index.ts');
  assert.ok(keyRoute.includes("callSignalsGateway(req, 'push-key')"));
  assert.ok(!keyRoute.includes('VAPID_PRIVATE_KEY'));
  assert.ok(dispatch.includes("callSignalsGateway(req, 'push-dispatch'"));
  assert.ok(gateway.includes('WEB_PUSH_VAPID_PUBLIC_KEY'));
  assert.ok(gateway.includes('WEB_PUSH_VAPID_PRIVATE_KEY'));
  assert.ok(gateway.includes('webpush.setVapidDetails'));
  assert.ok(docs.includes('Do not commit the generated values'));
});

test('Signals stores authenticated browser push subscriptions in the admin Edge gateway', () => {
  const subscribe = read('pages/api/signals/push/subscribe.js');
  const gateway = read('supabase/functions/signals-gateway/index.ts');
  const migration = read('supabase/migrations/20261203120000_signals_web_push_subscriptions.sql');
  assert.ok(subscribe.includes("callSignalsGateway(req, 'push-subscribe'"));
  assert.ok(gateway.includes('authClient.auth.getUser(token)'));
  assert.ok(gateway.includes('action === "push-subscribe"'));
  assert.ok(gateway.includes('rs_signals_push_subscriptions'));
  assert.ok(gateway.includes('fcm.googleapis.com'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('revoke all on public.rs_signals_push_subscriptions from anon, authenticated'));
});

test('Signals dispatches push only after verifying sender and event in the Edge gateway', () => {
  const dispatch = read('pages/api/signals/push/dispatch.js');
  const gateway = read('supabase/functions/signals-gateway/index.ts');
  assert.ok(dispatch.includes("callSignalsGateway(req, 'push-dispatch'"));
  assert.ok(gateway.includes('message.sender_id !== user.id'));
  assert.ok(gateway.includes('signal.sender_id !== user.id'));
  assert.ok(gateway.includes('signal.event_type !== "invite"'));
  assert.ok(gateway.includes('rs_signals_push_dispatches'));
  assert.ok(gateway.includes('error?.statusCode === 404 || error?.statusCode === 410'));
  assert.ok(gateway.includes('notifyUsers(admin, recipients, payload, eventKind, eventId)'));
  assert.ok(!gateway.includes('deliveries:'));
});

test('Signals UI creates a PushManager subscription and calls server dispatch for messages and calls', () => {
  const page = read('pages/riverspace-signals.js');
  assert.ok(page.includes('registration.pushManager.subscribe'));
  assert.ok(page.includes('sameVapidApplicationKey'));
  assert.ok(page.includes('ensureSignalsPushSubscription'));
  assert.ok(page.includes('subscription.unsubscribe()'));
  assert.ok(page.includes('/api/signals/push/subscribe'));
  assert.ok(page.includes('/api/signals/push/dispatch'));
  assert.ok(page.includes("dispatchSignalsPush('message'"));
  assert.ok(page.includes("dispatchSignalsPush('call'"));
});

test('Service worker shows interruptive Signals message and call notifications', () => {
  const sw = read('public/sw.js');
  assert.ok(sw.includes("data.kind === 'signals-call'"));
  assert.ok(sw.includes("data.kind === 'signals-message'"));
  assert.ok(sw.includes('renotify: isSignalsAlert'));
  assert.ok(sw.includes('requireInteraction: isSignalsAlert'));
  assert.ok(sw.includes('silent: false'));
  assert.ok(sw.includes('timestamp: Date.now()'));
  assert.ok(sw.includes('vibrate: isSignalsCall'));
  assert.ok(sw.includes("self.registration.showNotification(title, options)"));
  assert.ok(sw.includes('Always surface a system notification'));
  assert.ok(!sw.includes('if (focusedSignals'));
});
