// Push notifications only: no caching and no offline support.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    // A push must still show something, or the browser revokes the permission.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Copelia', {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag,
      data: { url: data.url },
    }),
  );
});

/** Only paths of this app are ever opened. */
function targetUrl(path) {
  const home = new URL('/home', self.location.origin);
  try {
    const url = new URL(path || '/home', self.location.origin);
    return url.origin === self.location.origin ? url : home;
  } catch {
    return home;
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = targetUrl(event.notification.data?.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).pathname === url.pathname) ?? windows[0];
      if (!open) return self.clients.openWindow(url.href);
      try {
        await open.focus();
        if (new URL(open.url).pathname !== url.pathname) await open.navigate(url.href);
      } catch {
        await self.clients.openWindow(url.href);
      }
    })(),
  );
});
