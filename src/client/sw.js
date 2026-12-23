/**
 * Service Worker: Spiel offline starten und Mitteilungen zeigen.
 * VERSION und FILES setzt scripts/sw.ts davor. In `bun run dev` gibt es ihn nicht.
 */
/* global VERSION, FILES */
const PREFIX = 'scheisskopf-', CACHE = PREFIX + VERSION;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Seite: zuerst vom Server, damit Updates sofort da sind. Der Rest hat einen Hash im Namen und kommt aus dem Cache.
  if (request.mode === 'navigate') e.respondWith(fetch(request).catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? (await caches.match('/')) ?? Response.error()));
  else e.respondWith(caches.match(request).then(hit => hit ?? fetch(request)));
});

// iOS entzieht die Erlaubnis, wenn eine Nachricht ohne sichtbare Mitteilung bleibt. Also immer eine zeigen.
self.addEventListener('push', e => {
  const body = e.data?.text() || 'Am Tisch tut sich was';
  e.waitUntil(self.registration.showNotification('Scheißkopf', { body, icon: '/icon-192.png', badge: '/badge.png', tag: 'tisch', renotify: true }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([open]) => (open ? open.focus() : self.clients.openWindow('/'))));
});
