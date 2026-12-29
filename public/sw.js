self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    data = { title: 'RiverSpendShop', body: event.data ? event.data.text() : 'Hai una nuova notifica.' };
  }
  const title = data.title || 'RiverSpendShop';
  const isSignalsCall = data.kind === 'signals-call';
  const isSignalsMessage = data.kind === 'signals-message';
  const isSignalsAlert = isSignalsCall || isSignalsMessage;
  const options = {
    body: data.body || 'Scopri le novità su RiverSpendShop.',
    icon: data.icon || (data.kind?.startsWith('signals-') ? '/icons/space-signals-official.svg?v=20261217' : '/icons/scrollchat-official.svg?v=20261217'),
    badge: data.badge || (data.kind?.startsWith('signals-') ? '/icons/space-signals-official.svg?v=20261217' : '/icons/scrollchat-official.svg?v=20261217'),
    data: { url: data.url || (data.kind?.startsWith('signals-') ? '/riverspace-signals' : '/scrollchat'), kind: data.kind || '', callId: data.callId || '' },
    tag: data.tag || 'riverspend-notification',
    renotify: isSignalsAlert,
    requireInteraction: isSignalsAlert,
    silent: false,
    timestamp: Date.now(),
    vibrate: isSignalsCall ? [450, 180, 450, 180, 700] : isSignalsMessage ? [300, 120, 300] : [120, 80, 120],
    ...(isSignalsCall ? { actions: [{ action: 'open', title: 'Apri Signals' }] } : {})
  };
  event.waitUntil((async () => {
    // Always surface a system notification, including when Signals is open.
    // The app unread badge remains independent from the operating-system alert.
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = new URL(data.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if (!client.url.startsWith(self.location.origin)) continue;
      await client.focus();
      if ('navigate' in client && new URL(client.url).pathname !== new URL(target).pathname) {
        await client.navigate(target);
      }
      return;
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'RS_PWA_SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// RiverSpend PWA release update: 2026-12-29 shop splash v8 solo scritta animata — refresh clients on the current app shell.

self.addEventListener('install', () => { self.skipWaiting(); });
