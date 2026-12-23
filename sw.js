// ============================================================
// Service Worker — Catatan Ainun Nisa ❤️
// Menyimpan aset inti lokal agar mendukung pembukaan offline
// Catatan: uji langsung di Safari iPhone setelah upload HTTPS
// ============================================================
const CACHE_NAME = 'ainun-nisa-pwa-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg'
];

// Tahap install: simpan file inti aplikasi ke cache browser
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

// Tahap activate: hapus cache lama agar versi terbaru langsung aktif
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Tahap fetch: tangani mode offline untuk navigasi, aset lokal, dan font opsional
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Permintaan lintas origin (misal Google Fonts opsional)
  if (url.origin !== self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) =>
        fetch(event.request)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            }
            return res;
          })
          .catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }))
      )
    );
    return;
  }

  // Navigasi halaman (misal buka dari ikon Home Screen saat offline)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(event.request)
            .then((cached) => cached || caches.match('./index.html') || caches.match('./'))
        )
    );
    return;
  }

  // Aset lokal: cache-first dengan pembaruan di latar belakang
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }));

      return cached || networkFetch;
    })
  );
});
