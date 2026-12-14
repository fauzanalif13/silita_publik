// ============================================================================
// Komponen UI kecil yang dipakai lintas halaman (modular & konsisten).
//
// Catatan desain (revisi PWA v0.9.2):
//   • Semua kontrol berbentuk kotak bertinggi minimal 44px di layar sentuh —
//     ukuran target sentuh yang direkomendasikan WCAG 2.5.5.
//   • Warna status TIDAK lagi memakai palet terang tetap (bg-emerald-50 dark:bg-emerald-500/12 dst.)
//     yang dulu tampak menyilaukan di mode gelap; kini setiap nada punya
//     pasangan gelapnya sendiri.
//   • Modal berubah menjadi lembar-bawah (bottom sheet) di ponsel: jempol
//     berada di bawah, jadi tombol tutup dan aksi harus ada di sana juga.
// ============================================================================

import { useEffect, useRef, type ReactNode } from 'react';
import { useScrollLock } from '../hooks/useScrollLock';
import { CloseIcon, InboxIcon } from './icons';

/** Kartu putih standar. `id` opsional agar kartu dapat dijadikan sasaran anchor. */
export function Card({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`bg-[var(--color-background)] rounded-2xl border border-[var(--color-border)] shadow-[var(--shadow-card)] ${className}`}
    >
      {children}
    </div>
  );
}

/** Badge status kecil */
export function Badge({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'success' | 'warning' | 'info' | 'error' | 'neutral';
}) {
  const tones: Record<string, string> = {
    success:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/12 dark:text-emerald-300 dark:border-emerald-400/25',
    warning:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-400/25',
    info: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/12 dark:text-blue-300 dark:border-blue-400/25',
    error:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/12 dark:text-red-300 dark:border-red-400/25',
    neutral:
      'bg-[var(--color-surface-alt)] text-[var(--color-text-secondary)] border-[var(--color-border)]',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Tombol utama bergradasi amber */
export function PrimaryButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      {...props}
      className={`gradient-accent inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

/** Tombol sekunder outline */
export function SecondaryButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface)] active:scale-[0.98] disabled:opacity-50 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Tombol ikon persegi (tutup, tema, menu). Ukurannya dijaga 40–44px supaya
 * tetap mudah disentuh, tanpa perlu diulang di setiap halaman.
 */
export function IconButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      {...props}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)] active:scale-[0.97] cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

/** Input teks berlabel */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-[var(--color-text-secondary)] mt-1">{hint}</span>}
    </label>
  );
}

/**
 * Kelas standar kolom isian.
 *
 * `text-base sm:text-sm` bukan soal selera: Safari iOS memperbesar halaman
 * setiap kali kursor masuk ke kolom yang ukurannya di bawah 16px, dan halaman
 * tertinggal dalam keadaan ter-zoom. 16px di ponsel, 14px di layar lebar.
 */
export const inputClass =
  'w-full min-w-0 min-h-[44px] rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)] px-3 py-2 text-base sm:text-sm outline-none focus:border-[var(--color-border-focus)] focus:ring-2 focus:ring-amber-100 dark:focus:ring-amber-400/20 transition';

/**
 * Kolom tanggal pada BILAH FILTER (bukan di dalam formulir).
 *
 * MASALAH YANG DIPECAHKAN: `input[type="date"]` punya lebar bawaan yang besar —
 * ia harus memuat "dd/mm/yyyy" beserta ikon kalender, dan di ponsel ukuran
 * hurufnya 16px (lihat catatan pada `inputClass`). Dua kolom tanggal plus label
 * "Dari" / "s.d." dan tombol "Reset" dalam satu baris menuntut ±360px,
 * sementara lebar di dalam kartu pada layar 390px hanya ±326px. Baris itu lalu
 * melebar melewati kartu — dan begitu SATU elemen melebihi lebar layar, seluruh
 * halaman bisa digeser ke samping. Navigasi bawah menempel pada layar (bukan
 * pada halaman), sehingga ia tampak "meleset" terhadap isi yang bergeser.
 *
 * `basis-36 flex-1` membuat kolom tanggal boleh menyusut dan — bersama
 * `flex-wrap` pada barisnya — turun ke baris berikutnya alih-alih memaksa lebar.
 */
export const dateFilterClass =
  'min-w-0 flex-1 basis-36 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-base text-[var(--color-text-primary)] outline-none transition focus:border-[var(--color-border-focus)] focus:ring-2 focus:ring-amber-100 min-h-[44px] sm:basis-auto sm:text-sm dark:focus:ring-amber-400/20';

/**
 * Wadah gulir mendatar tingkat KOMPONEN.
 *
 * Aturan SILITA: halaman tidak pernah boleh digeser ke samping, tetapi
 * komponen yang isinya memang lebar — grid kalender, tabel persuratan, bilah
 * tab — boleh digeser sendiri di dalam batas kartunya (lihat blok "KEBIJAKAN
 * GULIR MENDATAR" di index.css).
 *
 * Sebelum memakainya, tanyakan dulu: bisakah isinya dibungkus ke baris
 * berikutnya? Untuk deretan tombol, chip, dan kolom filter, `flex-wrap` selalu
 * lebih baik — semuanya langsung terlihat tanpa perlu digeser.
 *
 * `role="region"` + `tabIndex` disengaja: tanpanya, area yang bisa digulir
 * tidak dapat dicapai pengguna papan ketik sama sekali.
 */
export function ScrollX({
  children,
  className = '',
  label = 'Area ini dapat digeser ke samping',
}: {
  children: ReactNode;
  className?: string;
  /** Diumumkan pembaca layar — jelaskan ISI-nya, mis. "Grid kalender". */
  label?: string;
}) {
  return (
    <div className={`table-scroll ${className}`} role="region" tabIndex={0} aria-label={label}>
      {children}
    </div>
  );
}

/**
 * Wadah tabel lebar — `ScrollX` dengan label yang sesuai. Tabel
 * persuratan/kearsipan punya banyak kolom; di ponsel ia harus bisa digeser
 * SENDIRI, bukan menggeser seluruh halaman.
 */
export function TableScroll({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ScrollX className={`-mx-px ${className}`} label="Tabel dapat digeser ke samping">
      {children}
    </ScrollX>
  );
}

/**
 * Sakelar tampil/sembunyi sebuah seksi konten.
 *
 * Dipakai pada form CMS untuk menyembunyikan seksi di website publik tanpa
 * menghapus isinya — admin sering perlu "matikan dulu, isi menyusul", dan
 * menghapus konten hanya untuk menyembunyikannya berisiko hilang permanen.
 */
export function Toggle({
  checked,
  onChange,
  label,
  hint,
  boxed = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  /** Tampil sebagai kotak berbingkai — untuk deretan sakelar dalam grid. */
  boxed?: boolean;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-2.5 ${
        boxed
          ? 'rounded-xl border border-[var(--color-border)] px-3 py-3 transition hover:bg-[var(--color-surface)]'
          : 'py-1'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-[1.15rem] w-[1.15rem] shrink-0 cursor-pointer accent-[var(--color-primary)]"
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium break-words text-[var(--color-text-primary)]">
          {label}
        </span>
        {hint && (
          <span className="block text-xs break-words text-[var(--color-text-secondary)]">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}

/**
 * Modal.
 *
 * Di layar lebar: kotak di tengah layar, seperti sebelumnya.
 * Di ponsel: lembar yang naik dari bawah (bottom sheet) dengan tinggi maksimal
 * 92% layar dan jarak aman terhadap garis beranda iPhone — pola yang dikenali
 * pengguna aplikasi dan menempatkan tombol tutup dalam jangkauan jempol.
 *
 * Aksesibilitas: fokus dipindahkan ke dalam modal saat terbuka dan dikembalikan
 * ke pemicunya saat ditutup; Tab berputar di dalam modal; Esc menutup.
 */
export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  /*
    `onClose` hampir selalu ditulis sebagai fungsi sebaris (`onClose={() => …}`),
    sehingga identitasnya berubah pada SETIAP render induk. Bila ia ikut menjadi
    dependensi efek di bawah, efeknya dibersihkan lalu dijalankan ulang setiap
    kali — artinya fokus dikembalikan ke pemicu lalu dipindah lagi ke panel pada
    setiap ketukan papan ketik di dalam modal. Disimpan di ref: efek hanya
    bergantung pada `open`, sementara pemanggilannya selalu versi terbaru.
  */
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;

    returnFocusRef.current = document.activeElement as HTMLElement | null;
    // Fokus ke panel agar pembaca layar mengumumkan judul modal, bukan tetap
    // membaca halaman di belakangnya.
    panelRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const panel = panelRef.current;
      if (!panel) return;
      const focusables = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      returnFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-[var(--color-background)] shadow-[var(--shadow-overlay)] outline-none sm:max-h-[90vh] sm:rounded-2xl ${
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4 sm:px-6">
          {/* Pegangan lembar-bawah — penanda visual bahwa panel ini bisa ditutup. */}
          <span
            className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-[var(--color-border)] sm:hidden"
            aria-hidden="true"
          />
          <h3 className="min-w-0 break-words pt-1 font-bold text-[var(--color-text-primary)] sm:pt-0">
            {title}
          </h3>
          <button
            onClick={onClose}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
            aria-label="Tutup"
          >
            <CloseIcon className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Notifikasi singkat di pojok layar */
export function Toast({ message, tone }: { message: string; tone: 'success' | 'error' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      // Pesan galat dari server bisa panjang. Tanpa batas lebar, toast melebar
      // melampaui layar ponsel; `left-4`/`max-w` membuatnya membungkus rapi.
      // Jaraknya dari bawah mengikuti `--silita-bottom-offset` agar tidak
      // tertutup navigasi bawah ponsel.
      className={`fixed right-4 left-4 z-[85] mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-xl px-4 py-3 text-sm font-medium break-words text-white shadow-lg sm:left-auto sm:mx-0 sm:max-w-sm ${
        tone === 'success' ? 'bg-emerald-600' : 'bg-red-600'
      }`}
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--silita-bottom-offset, 0.75rem) + 0.5rem)' }}
    >
      {message}
    </div>
  );
}

/** Placeholder saat data kosong */
export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="text-center py-16">
      <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
        <InboxIcon className="h-7 w-7" />
      </div>
      <p className="font-semibold text-[var(--color-text-primary)]">{title}</p>
      {subtitle && <p className="text-sm text-[var(--color-text-secondary)] mt-1">{subtitle}</p>}
    </div>
  );
}

/** Indikator memuat */
export function Loading({ label = 'Memuat data…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-3 py-16 text-[var(--color-text-secondary)]"
    >
      <div className="w-6 h-6 border-[3px] border-[var(--color-primary-subtle)] border-t-[var(--color-primary)] rounded-full animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
