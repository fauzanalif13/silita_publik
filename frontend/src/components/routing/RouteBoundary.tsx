/* =====================================================================
   RouteBoundary — penjaga halaman yang dimuat malas (lazy).
   ---------------------------------------------------------------------
   Sejak v0.9.2 setiap halaman dasbor diunduh saat pertama kali dibuka,
   bukan sekaligus di awal. Konsekuensinya: bila jaringan putus TEPAT saat
   pengguna berpindah ke halaman yang belum pernah dibuka, unduhan potongan
   (chunk) itu gagal. Tanpa penjaga, React hanya menampilkan layar kosong.

   Di sini kegagalan tersebut dijelaskan apa adanya dan diberi jalan keluar:
   coba lagi (bila koneksi sudah pulih) atau kembali ke Beranda.
   ===================================================================== */

import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { WifiOffIcon } from '../icons';

/** Kerangka halaman selama potongan rute diunduh. */
export function RouteSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Memuat halaman">
      <div className="space-y-2">
        <div className="skeleton h-7 w-52 rounded-lg" />
        <div className="skeleton h-4 w-72 max-w-full rounded" />
      </div>
      <div className="skeleton h-36 rounded-2xl" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-24 rounded-2xl" />
      </div>
      <span className="sr-only">Memuat halaman…</span>
    </div>
  );
}

interface State {
  failed: boolean;
}

class ChunkErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Dicatat ke konsol saja: tidak ada layanan pemantauan galat di SILITA,
    // dan isi galat dapat memuat nama berkas internal.
    console.error('[SILITA] gagal memuat halaman', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-6 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
          <WifiOffIcon className="h-7 w-7" />
        </div>
        <p className="mt-3 font-semibold text-[var(--color-text-primary)]">
          Halaman ini gagal dimuat
        </p>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Halaman yang belum pernah dibuka memerlukan koneksi. Periksa jaringan Anda,
          lalu coba lagi.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="gradient-accent min-h-[44px] cursor-pointer rounded-xl px-5 text-sm font-semibold text-white active:scale-[0.98]"
          >
            Coba lagi
          </button>
          <a
            href="/dashboard"
            className="grid min-h-[44px] cursor-pointer place-items-center rounded-xl border border-[var(--color-border)] px-5 text-sm font-medium text-[var(--color-text-primary)]"
          >
            Kembali ke Beranda
          </a>
        </div>
      </div>
    );
  }
}

/** Bungkus <Outlet/> dasbor: kerangka saat memuat, pesan jelas saat gagal. */
export default function RouteBoundary({ children }: { children: ReactNode }) {
  return (
    <ChunkErrorBoundary>
      <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
    </ChunkErrorBoundary>
  );
}
