// Macht Pastello offline spielbar. Bei jeder Änderung an den Dateien VERSION erhöhen.
const VERSION = 'pastello-7';
const FILES = [
  './', 'css/style.css', 'manifest.webmanifest', 'fonts/dynapuff.woff2', 'fonts/nunito-sans.woff2',
  'icons/icon-192.png', 'icons/apple-touch-icon.png',
  ...['app', 'art', 'board', 'colour', 'core', 'game', 'pictures', 'sound', 'store'].map((f) => `js/${f}.js`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => /^(pastello|sorbetto)-/.test(k) && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    // Fehlt eine Datei im Zwischenspeicher, wird sie beim nächsten Laden wieder abgelegt.
    if (res.ok && e.request.url.startsWith(self.registration.scope)) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then((c) => c.put(e.request, copy))); }
    return res;
  })));
});
