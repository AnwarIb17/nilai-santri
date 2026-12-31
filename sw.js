const CACHE = 'nilai-santri-v2';
// Path relatif terhadap scope service worker, agar cocok di "/" maupun "/nama-repo/".
const SCOPE = self.registration.scope;
const SHELL = ['', 'index.html', 'manifest.json', 'icon.png'].map((p) => SCOPE + p);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const fallback = () => caches.match(SCOPE + 'index.html');
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(fallback).then((r) => r || fallback()),
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
    }),
  );
});
