/* =====================================================================
   Pendaftaran service worker SILITA.
   ---------------------------------------------------------------------
   Hanya berjalan pada build produksi. Saat `npm run dev`, service worker
   justru menyulitkan (aset ter-cache padahal sedang diubah), jadi bila
   pernah terpasang di origin yang sama ia dilepas kembali.
   ===================================================================== */

export interface SwHandlers {
  /** Dipanggil saat versi baru sudah terunduh & menunggu diaktifkan. */
  onUpdateReady: (apply: () => void) => void;
}

/** Apakah aplikasi sedang dijalankan sebagai aplikasi terpasang? */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    // Safari iOS memakai properti non-standar ini.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Perangkat iOS/iPadOS — tidak punya tombol pasang otomatis. */
export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ menyamar sebagai macOS; bedakan lewat layar sentuh.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  );
}

export function registerServiceWorker({ onUpdateReady }: SwHandlers): void {
  if (!('serviceWorker' in navigator)) return;

  if (import.meta.env.DEV) {
    navigator.serviceWorker.getRegistrations?.().then((regs) => {
      regs.forEach((r) => {
        if (r.active?.scriptURL.endsWith('/sw.js')) r.unregister();
      });
    });
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        /** Tawarkan pembaruan bila SW baru sudah siap DAN ada versi lama. */
        const offer = (worker: ServiceWorker) => {
          onUpdateReady(() => {
            worker.postMessage({ type: 'SKIP_WAITING' });
          });
        };

        if (registration.waiting && navigator.serviceWorker.controller) {
          offer(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            // `controller` yang sudah ada berarti ini pembaruan, bukan
            // pemasangan pertama — pemasangan pertama tidak perlu diganggu.
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              offer(installing);
            }
          });
        });

        // Periksa pembaruan saat aplikasi kembali dibuka dari latar belakang.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {});
        });
      })
      .catch(() => {
        // Gagal mendaftar bukan galat fatal — aplikasi tetap jalan online.
      });

    // Muat ulang HANYA saat versi baru mengambil alih.
    //
    // Pada pemasangan PERTAMA, `clients.claim()` di dalam service worker juga
    // memicu 'controllerchange'. Tanpa penjaga di bawah, kunjungan pertama
    // setiap pegawai akan memuat ulang halaman sendiri beberapa saat setelah
    // terbuka — terlihat persis seperti aplikasi yang bermasalah.
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    });
  });
}

/** Bersihkan seluruh cache SILITA — dipanggil saat pengguna keluar. */
export function clearPwaCaches(): void {
  navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHES' });
}
