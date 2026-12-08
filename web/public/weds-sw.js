/* Tharo Wedding OS — Lightweight Offline Guest & Crew Service Worker
 * - Strictly keeps BTS videos & cloud presigned media URLs NetworkOnly so phones never bloat cache.
 * - Caches static Wedding UI shell assets & ~3 KB locale chunks for instant offline fallback at resorts.
 */

const SHELL_CACHE = 'tharo-weds-shell-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL_CACHE));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k.startsWith('tharo-weds-') && k !== SHELL_CACHE).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // HARD GUARDRAIL: Never cache BTS video streams, presigned cloud downloads, or SSE streams
  if (
    req.destination === 'video' ||
    url.pathname.includes('/events/stream') ||
    url.pathname.includes('/storage/') ||
    url.pathname.includes('/ceremony-zip/') ||
    url.hostname.includes('r2.cloudflarestorage.com') ||
    /\.(mp4|mov|webm|zip)$/i.test(url.pathname)
  ) {
    return;
  }

  // API GET responses: Network-first (IndexedDB handles structured guest pass persistence cleanly)
  if (url.pathname.startsWith('/api/wedding/')) {
    return;
  }

  // Static Next.js assets & Wedding HTML pages: Network-first with cache fallback for offline resort Wi-Fi
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
