self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    data = { title: 'RiverSpendShop', body: event.data ? event.data.text() : 'Hai una nuova notifica.' };
  }
  const title = data.title || 'RiverSpendShop';
  const options = {
    body: data.body || 'Scopri le novità su RiverSpendShop.',
    icon: data.icon || '/icons/icon-192.png',
    badge: data.badge || '/icons/icon-192.png',
    data: { url: data.url || '/' },
    tag: data.tag || 'riverspend-notification',
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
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
      if (data.kind === 'signals-call' && event.action) {
        client.postMessage({ type: 'RS_SIGNALS_CALL_ACTION', action: event.action, callId: data.callId || '' });
      } else if ('navigate' in client) {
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

// Signals PWA release update: 2026-12-03
