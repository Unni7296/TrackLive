self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  // Network first: live train data must never come from cache.
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
