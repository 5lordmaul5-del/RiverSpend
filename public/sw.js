self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    data = { title: 'RiverSpendShop', body: event.data ? event.data.text() : 'Hai una nuova notifica.' };
  }
  const title = data.title || 'RiverSpendShop';
  const isSignalsCall = data.kind === 'signals-call';
  const options = {
    body: data.body || 'Scopri le novità su RiverSpendShop.',
    icon: data.icon || (data.kind?.startsWith('signals-') ? '/icons/riverspace-signals-192.svg?v=20261209-gold-static' : '/icons/icon-192.png'),
    badge: data.badge || '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
    data: { url: data.url || '/', kind: data.kind || '', callId: data.callId || '' },
    tag: data.tag || 'riverspend-notification',
    renotify: isSignalsCall,
    requireInteraction: isSignalsCall,
    vibrate: isSignalsCall ? [450, 180, 450, 180, 700] : [120, 80, 120],
    ...(isSignalsCall ? { actions: [{ action: 'open', title: 'Apri Signals' }] } : {})
  };
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focusedSignals = clientsList.find(client =>
      client.url.startsWith(self.location.origin) &&
      new URL(client.url).pathname.startsWith('/riverspace-signals') &&
      client.visibilityState === 'visible' && client.focused
    );
    if (focusedSignals && data.kind?.startsWith('signals-')) {
      focusedSignals.postMessage({ type: 'RS_SIGNALS_PUSH_RECEIVED', kind: data.kind });
      return;
    }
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

// Signals PWA release update: 2026-12-08 — unified cyan SS app icon
