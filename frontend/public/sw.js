const CACHE_NAME = 'krikbuzz-live-v2';

self.addEventListener('install', () => {
  // Activate immediately so stale v1 caches are purged right away
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Never cache hashed Vite JS/CSS bundles in SW (prevents white screen after redeploys)
  if (url.pathname.startsWith('/assets/')) {
    return;
  }

  // Network-first for API match snapshots (offline fallback only)
  if (url.pathname.startsWith('/api/matches')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const ct = response.headers.get('content-type') || '';
          if (response.ok && ct.includes('application/json')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Always network-first for HTML navigations so users get the latest asset hashes
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html'))
    );
  }
});
