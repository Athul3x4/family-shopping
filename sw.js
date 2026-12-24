// Network first, so updates arrive at once; saved copy when offline or slow.
const CACHE = 'shopping-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'config.js', 'vendor/firebase.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('shopping-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = fetch(e.request.url, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(e.request.url, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(Promise.race([
    fresh.catch(async () => (await saved()) || Response.error()),
    new Promise(ok => setTimeout(async () => { const s = await saved(); if (s) ok(s); }, 3000)),
  ]));
});
