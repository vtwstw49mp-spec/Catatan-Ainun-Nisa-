// ============================================================
// Service Worker — Catatan Ainun Nisa ❤️ (AN.1.1)
// Versi cache v3: bebas bug fallback offline & aman di Safari iOS
// ============================================================
const CACHE_NAME = 'ainun-nisa-an-1-1-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg'
];

// Simpan semua aset inti secara segar (melewati cache HTTP lama browser)
async function cacheCoreAssets() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    CORE_ASSETS.map(async (assetUrl) => {
      const req = new Request(assetUrl, { cache: 'reload' });
      const res = await fetch(req);
      if (!res || res.status !== 200) {
        throw new Error(`Gagal memuat aset inti: ${assetUrl} (${res ? res.status : 'tanpa respons'})`);
      }
      // Bersihkan flag redirected bila host sempat melakukan redirect
      const cleanRes = res.redirected
        ? new Response(await res.blob(), {
            status: res.status,
            statusText: res.statusText,
            headers: res.headers
          })
        : res;
      await cache.put(assetUrl, cleanRes);
    })
  );
}

// Helper aman agar penulisan cache tidak memunculkan error tak tertangani
async function safeCachePut(requestOrKey, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(requestOrKey, response);
  } catch (err) {
    // Abaikan jika penyimpanan cache perangkat sedang penuh atau dibatasi
  }
}

// Fallback halaman offline berurutan (tidak berhenti di Promise kosong)
async function getOfflinePageFallback(request) {
  const matchReq = await caches.match(request, { ignoreSearch: true });
  if (matchReq) return matchReq;

  const matchIndex = await caches.match('./index.html');
  if (matchIndex) return matchIndex;

  const matchRoot = await caches.match('./');
  if (matchRoot) return matchRoot;

  return new Response(
    '<!DOCTYPE html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font-family:-apple-system,system-ui,sans-serif;text-align:center;padding:60px 24px;background:#DCE5EE;color:#1D2B3A;"><h2>Sedang Offline</h2><p>Hubungkan internet 1 kali untuk memuat ulang Catatan Ainun Nisa ya, Boo 💙</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

// Tahap install: pastikan seluruh aset inti tersimpan dulu baru aktifkan versi baru
self.addEventListener('install', (event) => {
  event.waitUntil(
    cacheCoreAssets().then(() => self.skipWaiting())
  );
});

// Tahap activate: hapus cache lama & ambil alih halaman yang sedang terbuka
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Tahap fetch: tangani navigasi & aset lokal agar lancar saat online maupun offline
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Abaikan request selain GET & request khusus cache-only lintas origin
  if (request.method !== 'GET') return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }

  // Hanya tangani protokol http dan https
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Jangan simpan sw.js ke cache agar pembaruan versi selalu cepat terdeteksi
  if (url.origin === self.location.origin && (url.pathname.endsWith('/sw.js') || url.pathname === '/sw.js')) {
    event.respondWith(
      fetch(request.url, { cache: 'no-store' }).catch(
        () => new Response('', { status: 503, statusText: 'Offline' })
      )
    );
    return;
  }

  // Permintaan lintas origin (jika ada): utamakan jaringan, fallback ke cache
  if (url.origin !== self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            const copy = res.clone();
            event.waitUntil(safeCachePut(request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then(
            (cached) => cached || new Response('', { status: 504, statusText: 'Offline' })
          )
        )
    );
    return;
  }

  // Navigasi halaman (buka dari ikon Home Screen / Safari)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic' && !res.redirected) {
            // Segarkan kedua kunci './index.html' dan './' agar versi offline selalu ikut terbaru
            const copyIndex = res.clone();
            const copyRoot = res.clone();
            event.waitUntil(
              Promise.all([
                safeCachePut('./index.html', copyIndex),
                safeCachePut('./', copyRoot)
              ])
            );
          }
          return res;
        })
        .catch(() => getOfflinePageFallback(request))
    );
    return;
  }

  // Aset lokal (manifest.json, icon.svg, dll): cache-first + perbarui di latar belakang
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic' && !res.redirected) {
            const copy = res.clone();
            event.waitUntil(safeCachePut(request, copy));
          }
          return res;
        })
        .catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }));

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      return networkFetch;
    })
  );
});
