/* =====================================================================
   Antarmuka PWA SILITA — tiga hal yang harus selalu bisa dilihat pengguna:
     1. OfflineBar   — "sedang luring", supaya kegagalan simpan bisa dipahami.
     2. UpdateToast  — "versi baru siap", tanpa menukar halaman diam-diam.
     3. InstallCard  — ajakan memasang aplikasi (Android/desktop otomatis,
                       iOS dipandu manual lewat menu Bagikan).
   ===================================================================== */

import { useEffect, useState } from 'react';
import { usePwa } from '../../pwa/usePwa';
import { CheckIcon, CloseIcon, DownloadIcon, PlusSquareIcon, ShareIosIcon } from '../icons';

/* --------------------------------------------------------- offline bar --- */

/**
 * Penanda luring. Sengaja MELAYANG DI BAWAH, bukan bilah di atas: topbar
 * dasbor sudah sticky, dan menyisipkan bilah baru di atasnya menggeser
 * seluruh halaman setiap kali sinyal putus-nyambung — persis saat pengguna
 * sedang menggulir. Di bawah, ia terlihat jelas tanpa memindahkan apa pun.
 */
function OfflineBar() {
  const { online } = usePwa();
  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-2 whitespace-nowrap rounded-full bg-amber-500 px-4 py-2 text-[12.5px] font-semibold text-white shadow-[0_10px_25px_-10px_rgb(245_158_11/0.8)]"
    >
      <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-white" />
      Tidak ada koneksi internet
    </div>
  );
}

/* --------------------------------------------------------- update toast -- */

function UpdateToast() {
  const { updateReady, applyUpdate } = usePwa();
  if (!updateReady) return null;

  return (
    <div
      role="status"
      className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 shadow-[0_18px_40px_-18px_rgb(15_23_42/0.45)]"
    >
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
          <DownloadIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
            Versi baru tersedia
          </p>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Muat ulang untuk memakainya.
          </p>
        </div>
        <button
          type="button"
          onClick={applyUpdate}
          className="gradient-accent min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold text-white active:scale-[0.98]"
        >
          Muat ulang
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------ panduan iOS ----- */

function IosSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const steps = [
    { icon: <ShareIosIcon className="h-5 w-5" />, text: 'Ketuk tombol Bagikan di bilah bawah Safari.' },
    { icon: <PlusSquareIcon className="h-5 w-5" />, text: 'Pilih "Tambah ke Layar Utama".' },
    { icon: <CheckIcon className="h-5 w-5" />, text: 'Ketuk "Tambah" — ikon SILITA muncul di layar utama.' },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cara memasang SILITA di iPhone"
        className="relative w-full max-w-md rounded-t-3xl border border-[var(--color-border)] bg-[var(--color-background)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-6"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--color-border)] sm:hidden" />
        <div className="flex items-center gap-3">
          <img src="/icons/logo-kct-96.png" alt="" className="h-11 w-11 object-contain" />
          <div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">Pasang SILITA di iPhone</h3>
            <p className="text-xs text-[var(--color-text-secondary)]">Tiga langkah, lewat Safari.</p>
          </div>
        </div>

        <ol className="mt-5 space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                {s.icon}
              </span>
              <p className="pt-1.5 text-sm text-[var(--color-text-primary)]">{s.text}</p>
            </li>
          ))}
        </ol>

        <p className="mt-4 rounded-xl bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
          Catatan: di iPhone, langkah ini hanya tersedia pada browser Safari.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--color-border)] text-sm font-semibold text-[var(--color-text-primary)] active:scale-[0.99]"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- kartu pasang - */

/**
 * Ajakan memasang aplikasi. Ditempatkan di tempat yang memang dilihat
 * (halaman login & beranda dasbor), bukan sebagai pop-up yang menutup layar.
 *
 * `variant="compact"` untuk dipakai di dalam halaman yang sudah padat.
 */
export function InstallCard({ variant = 'full' }: { variant?: 'full' | 'compact' }) {
  const { shouldPromote, canInstall, isIos, promptInstall, dismissInstall } = usePwa();
  const [sheet, setSheet] = useState(false);

  if (!shouldPromote) return null;

  const onClick = () => {
    if (canInstall) void promptInstall();
    else if (isIos) setSheet(true);
  };

  return (
    <>
      <div
        className={`relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] ${
          variant === 'compact' ? 'p-3.5' : 'p-4 sm:p-5'
        }`}
      >
        {/* Aksen amber tipis di tepi kiri — penanda "ini ajakan, bukan galat". */}
        <span className="gradient-accent absolute inset-y-0 left-0 w-1" aria-hidden="true" />

        {/* Tombol tutup di pojok, bukan tombol kedua di samping "Pasang".
            Pada layar 390px dua tombol bersebelahan selalu terpaksa membungkus
            dan menyisakan kartu yang tinggi dan kosong. */}
        <button
          type="button"
          onClick={dismissInstall}
          aria-label="Sembunyikan ajakan pasang aplikasi"
          className="absolute right-1.5 top-1.5 grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)]"
        >
          <CloseIcon className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-3 pl-2 pr-8">
          <img
            src="/icons/logo-kct-96.png"
            alt=""
            width={44}
            height={44}
            className={variant === 'compact' ? 'h-9 w-9 object-contain' : 'h-11 w-11 object-contain'}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[var(--color-text-primary)]">
              Pasang SILITA di perangkat ini
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Terbuka dari layar utama tanpa bilah alamat, dan lebih cepat dibuka saat
              sinyal sedang lemah.
            </p>

            <button
              type="button"
              onClick={onClick}
              className="gradient-accent mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white active:scale-[0.98]"
            >
              <DownloadIcon className="h-4 w-4" />
              {canInstall ? 'Pasang aplikasi' : 'Lihat caranya'}
            </button>
          </div>
        </div>
      </div>

      <IosSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}

/* --------------------------------------------------- kartu di Akun Saya -- */

/**
 * Panel status aplikasi di halaman "Akun Saya".
 *
 * Berbeda dari InstallCard yang bisa ditutup, panel ini SELALU ada: ia
 * menjawab pertanyaan "saya pakai versi berapa?" saat melapor kendala, dan
 * menjadi tempat tetap memasang aplikasi bagi pegawai yang sempat menutup
 * ajakannya.
 */
export function AppInstallCard() {
  const { isInstalled, canInstall, isIos, promptInstall, version, online } = usePwa();
  const [sheet, setSheet] = useState(false);

  const status = isInstalled
    ? { text: 'Terpasang di perangkat ini', tone: 'ok' as const }
    : { text: 'Belum terpasang — masih berjalan di peramban', tone: 'idle' as const };

  return (
    <>
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-6 shadow-[var(--shadow-card)]">
        <div className="flex items-start gap-4">
          <img src="/icons/logo-kct-96.png" alt="" className="h-12 w-12 shrink-0 object-contain" />
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-[var(--color-text-primary)]">Aplikasi SILITA</h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              SILITA dapat dipasang ke layar utama ponsel maupun desktop, lalu dibuka
              seperti aplikasi biasa — tanpa bilah alamat.
            </p>

            <dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <dt className="text-xs text-[var(--color-text-secondary)]">Status</dt>
                <dd
                  className={`font-semibold ${
                    status.tone === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--color-text-primary)]'
                  }`}
                >
                  {status.text}
                </dd>
              </div>
              <div className="rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <dt className="text-xs text-[var(--color-text-secondary)]">Versi</dt>
                <dd className="font-semibold text-[var(--color-text-primary)]">
                  {version || '—'}{' '}
                  <span className="font-normal text-[var(--color-text-secondary)]">
                    · {online ? 'daring' : 'luring'}
                  </span>
                </dd>
              </div>
            </dl>

            {!isInstalled && (canInstall || isIos) && (
              <button
                type="button"
                onClick={() => (canInstall ? void promptInstall() : setSheet(true))}
                className="gradient-accent mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white active:scale-[0.98]"
              >
                <DownloadIcon className="h-4 w-4" />
                {canInstall ? 'Pasang aplikasi' : 'Cara memasang di iPhone'}
              </button>
            )}

            {!isInstalled && !canInstall && !isIos && (
              <p className="mt-4 rounded-xl bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
                Peramban ini belum menawarkan pemasangan. Di Chrome/Edge, buka menu ⋮ lalu
                pilih <b>Instal SILITA</b>. Pemasangan hanya tersedia pada koneksi aman
                (HTTPS).
              </p>
            )}
          </div>
        </div>
      </div>

      <IosSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}

/* ------------------------------------------------------------ lapisan ---- */

/**
 * Dipasang sekali di akar aplikasi. Satu wadah melayang di bawah menampung
 * seluruh pesan sistem PWA, sehingga penanda luring dan ajakan muat ulang
 * tidak pernah saling menimpa. Jaraknya dari tepi bawah mengikuti
 * `--silita-bottom-offset` — dinaikkan otomatis saat navigasi bawah tampil
 * (lihat index.css & DashboardLayout).
 */
export function PwaLayer() {
  return (
    <div
      className="pointer-events-none fixed inset-x-3 z-[80] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--silita-bottom-offset, 0.75rem))' }}
    >
      <OfflineBar />
      <UpdateToast />
    </div>
  );
}
