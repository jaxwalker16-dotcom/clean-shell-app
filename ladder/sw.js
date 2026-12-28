// Ladder: opens offline with the last copy, and shows the good-day alerts. Network first, so updates show right away.
const C = 'ladder-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  const mine = u.origin === location.origin && u.pathname.startsWith('/ladder/') && !u.pathname.endsWith('version.json');
  if (r.method !== 'GET' || !(mine || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok || res.type === 'opaque') { const c = res.clone(); e.waitUntil(caches.open(C).then(x => x.put(r, c))); }
    return res;
  }).catch(async () => (await caches.match(r, { ignoreSearch: true })) || Response.error()));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  e.waitUntil(self.registration.showNotification(d.title || 'Ladder', { body: d.body || '', tag: d.tag || 'ladder', renotify: true, icon: '/ladder/icon-jax.png', data: { url: d.url || '/ladder/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || '/ladder/', location.origin);
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => {
    const c = list.find(x => new URL(x.url).pathname === url.pathname);
    return c ? c.focus() : self.clients.openWindow(url.href);
  }));
});
