const SW_CACHE = 'ab-gadgetz-shell-v121';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SW_CACHE).then((cache) =>
      cache.addAll([
        '/styles.css',
        '/math-core.js',
        '/qr-inventory.js',
        '/vendor/qrcode.min.js',
        '/vendor/jsQR.min.js',
        '/scan/',
        '/scan-manifest.webmanifest',
        '/vendor/jsQR.min.js',
        '/ab-logo-square.png',
        '/manifest.webmanifest',
      ]).catch(() => {})
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SW_CACHE && k.startsWith('ab-gadgetz-shell-')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const p = url.pathname;
  const isStaticAsset =
    p.endsWith('.css') ||
    p.endsWith('.js') ||
    p.endsWith('.png') ||
    p.endsWith('.webp') ||
    p.endsWith('.jpg') ||
    p.endsWith('.webmanifest') ||
    p.startsWith('/img/');

  if (p.endsWith('.js')) {
    // Network-first for app scripts so updates take effect immediately on normal reload
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SW_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  if (isStaticAsset) {
    // Stale-while-revalidate for fast instant loads + automatic background refresh
    event.respondWith(
      caches.open(SW_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const netFetch = fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
              return res;
            })
            .catch(() => cached);
          return cached || netFetch;
        })
      )
    );
    return;
  }

  // Network-first with offline cache fallback for HTML pages & /data/*.json
  if (req.mode === 'navigate' || p.endsWith('.html') || p.endsWith('/') || p.startsWith('/data/')) {
    event.respondWith(
      caches.open(SW_CACHE).then((cache) =>
        fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
            return res;
          })
          .catch(() => cache.match(req))
      )
    );
  }
});
