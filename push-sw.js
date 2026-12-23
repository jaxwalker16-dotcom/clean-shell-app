// Clean Shell: phone notifications only. No caching, so app updates show up as before.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Clean Shell', { body: d.body || '', tag: d.tag || 'scout', renotify: true, icon: 'icon.png', badge: 'icon.png', data: { url: d.url || '/#/scout' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/#/scout', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (new URL(c.url).origin === self.location.origin) { c.postMessage({ nav: new URL(url).hash || '#/scout' }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
