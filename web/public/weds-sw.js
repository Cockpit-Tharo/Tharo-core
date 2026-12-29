/* Tharo Wedding OS — Lightweight Offline Guest Service Worker
 * - Strictly keeps BTS videos, cloud presigned media, SSE streams, and ALL authenticated/tokenized
 *   HTML navigations NetworkOnly so private guest passes & host views never linger in CacheStorage.
 * - Caches static immutable assets & ~3 KB locale chunks cleanly with versioned cache eviction.
 */

const SHELL_CACHE = 'tharo-weds-shell-v2';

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

  // HARD GUARDRAIL 1: Never cache videos, presigned cloud downloads, or SSE streams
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

  // HARD GUARDRAIL 2: Never cache API responses or authenticated / tokenized HTML navigations
  if (
    url.pathname.startsWith('/api/wedding/') ||
    req.mode === 'navigate' ||
    req.destination === 'document' ||
    /\/(host|crew|caterer|hotel|planner|planner-live)\b/i.test(url.pathname) ||
    url.pathname.includes('/g/') ||
    url.searchParams.has('preview') ||
    url.searchParams.has('magic') ||
    url.searchParams.has('householdId')
  ) {
    return;
  }

  // Cache static immutable assets only (`_next/static`, `/themes/`, icons, fonts)
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/_next/static/') ||
      url.pathname.startsWith('/themes/') ||
      url.pathname.startsWith('/weds/') ||
      url.pathname.startsWith('/weds-icon-') ||
      /\.(css|js|woff2|webp|png|jpg|svg|json)$/i.test(url.pathname))
  ) {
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
