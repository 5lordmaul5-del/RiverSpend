self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : 'Hai una novità su ScrollChat.' };
  }
  const options = {
    body: data.body || 'Hai una nuova attività su ScrollChat.',
    icon: data.icon || '/icons/scrollchat-gold.svg',
    badge: data.badge || '/icons/scrollchat-gold.svg',
    tag: data.tag || 'scrollchat-notification',
    renotify: false,
    data: { url: data.url || '/scrollchat', app: 'scrollchat' }
  };
  event.waitUntil(self.registration.showNotification(data.title || 'ScrollChat', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || '/scrollchat';
  const parsed = new URL(rawUrl, self.location.origin);
  const target = parsed.origin === self.location.origin && parsed.pathname.startsWith('/scrollchat')
    ? parsed.href
    : new URL('/scrollchat', self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const appClient = clientsList.find((client) => {
      try { return new URL(client.url).origin === self.location.origin && new URL(client.url).pathname.startsWith('/scrollchat'); }
      catch (_) { return false; }
    });
    if (appClient) {
      await appClient.focus();
      if ('navigate' in appClient && appClient.url !== target) await appClient.navigate(target);
      return;
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'RS_PWA_SKIP_WAITING') self.skipWaiting();
});
