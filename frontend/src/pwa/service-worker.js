/* =====================================================================
   SILITA — Service Worker
   ---------------------------------------------------------------------
   Berkas ini BUKAN bagian dari bundel aplikasi. Ia disalin apa adanya ke
   `dist/sw.js` oleh plugin `silitaPwa()` (lihat vite-plugin-pwa.ts), yang
   mengganti dua penanda pada konstanta di bawah dengan nilai hasil build:
   VERSION diisi versi aplikasi + hash build (itulah yang memaksa browser
   memasang service worker baru), dan PRECACHE_URLS diisi daftar berkas
   cangkang aplikasi yang harus tersedia saat luring.

   STRATEGI — "cangkang saja" (app shell only), disengaja:
   SILITA adalah aplikasi internal berisi data kedinasan (surat, kepegawaian)
   yang dilindungi JWT. Karena itu **tidak ada satu pun respons /api yang
   disimpan**: perangkat yang hilang tidak boleh membawa data dinas di
   cache-nya. Yang di-cache hanya kerangka aplikasi (HTML, JS, CSS, ikon),
   sehingga aplikasi tetap terbuka cepat dan tidak "putih" saat sinyal buruk.
   ===================================================================== */

const VERSION = '__SW_VERSION__';
const PRECACHE_URLS = __SW_PRECACHE__;

const SHELL_CACHE = `silita-shell-${VERSION}`;
const ASSET_CACHE = `silita-assets-${VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, ASSET_CACHE];

const OFFLINE_URL = '/offline.html';
const APP_SHELL_URL = '/index.html';

/** Batas aset runtime agar cache tidak tumbuh tanpa henti. */
const ASSET_CACHE_LIMIT = 80;

// ---------------------------------------------------------------------
// Install — precache cangkang aplikasi.
// ---------------------------------------------------------------------
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      // addAll() gagal total bila satu berkas saja gagal; tambahkan satu per
      // satu agar berkas opsional (mis. ikon yang belum ada) tidak menggagalkan
      // pemasangan service worker.
      await Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined),
        ),
      );
    }),
  );
  // Tidak skipWaiting() otomatis: pengguna yang sedang mengisi formulir tidak
  // boleh halamannya ditukar diam-diam. Aplikasi menampilkan ajakan "Muat
  // ulang" lalu mengirim pesan SKIP_WAITING (lihat handler 'message').
});

// ---------------------------------------------------------------------
// Activate — buang cache versi lama & ambil alih halaman yang terbuka.
// ---------------------------------------------------------------------
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('silita-') && !CURRENT_CACHES.includes(k))
          .map((k) => caches.delete(k)),
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })(),
  );
});

// ---------------------------------------------------------------------
// Pesan dari halaman.
// ---------------------------------------------------------------------
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  // Dipanggil saat pengguna keluar (logout): bersihkan seluruh cache agar
  // perangkat bersama tidak menyimpan jejak sesi sebelumnya.
  if (data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('silita-')).map((k) => caches.delete(k))),
      ),
    );
  }
});

// ---------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------

/** Buang entri terlama bila cache aset melebihi batas. */
async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(keys.slice(0, keys.length - maxEntries).map((k) => cache.delete(k)));
}

/** Aset ber-hash Vite (/assets/index-AbC123.js) — isinya tidak pernah berubah. */
function isHashedAsset(url) {
  return url.pathname.startsWith('/assets/');
}

/** Berkas statis lain yang aman disimpan (ikon, logo, PDF panduan, manifest). */
function isStaticFile(url) {
  return /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?|ttf|pdf|webmanifest)$/i.test(url.pathname);
}

// ---------------------------------------------------------------------
// Fetch
// ---------------------------------------------------------------------
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Hanya GET; POST/PUT/DELETE selalu langsung ke jaringan.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Lintas-origin (mis. tautan website publik) — biarkan browser menanganinya.
  if (url.origin !== self.location.origin) return;

  // DATA KEDINASAN — tidak pernah disimpan. Lihat catatan strategi di atas.
  if (url.pathname.startsWith('/api')) return;

  // --- Navigasi (buka/muat ulang halaman) → jaringan dulu, cangkang bila gagal.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse;
          const res = preload || (await fetch(req));
          // Simpan salinan sebagai cangkang SPA (server selalu membalas
          // index.html untuk rute apa pun).
          if (res && res.ok && res.type === 'basic') {
            const cache = await caches.open(SHELL_CACHE);
            cache.put(APP_SHELL_URL, res.clone());
          }
          return res;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(APP_SHELL_URL)) ||
            (await cache.match(OFFLINE_URL)) ||
            new Response('Tidak ada koneksi.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }
      })(),
    );
    return;
  }

  // --- Aset ber-hash → cache dulu (paling cepat, isinya tidak berubah).
  if (isHashedAsset(url)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res && res.ok) {
          const cache = await caches.open(ASSET_CACHE);
          cache.put(req, res.clone());
          trimCache(ASSET_CACHE, ASSET_CACHE_LIMIT);
        }
        return res;
      })(),
    );
    return;
  }

  // --- Berkas statis lain → tampilkan cache, perbarui di latar belakang.
  if (isStaticFile(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(req);
        const network = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => undefined);
        return cached || (await network) || Response.error();
      })(),
    );
  }
});
