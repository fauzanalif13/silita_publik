/* ============================================================================
   NotifIcon — lencana ikon kategori notifikasi.
   ----------------------------------------------------------------------------
   Kategori notifikasi muncul di EMPAT tempat (lonceng topbar, kartu Beranda,
   halaman Notifikasi, dan daftar admin). Dulu masing-masing menempel emoji
   sendiri dengan ukuran berbeda-beda (`text-lg`, `text-2xl`, polos), sehingga
   notifikasi yang sama terlihat tidak sama dari satu layar ke layar lain.

   Satu komponen ini yang sekarang menentukan bentuknya: ikon garis SILITA di
   atas kotak bernuansa kategori — warnanya sekaligus jadi penanda cepat mana
   yang "Penting" tanpa perlu membaca labelnya.
   ========================================================================== */

import { Icon } from './icons';
import { NOTIF_CATEGORIES, type NotifCategory } from '../types';

/** Nuansa per kategori — semuanya punya pasangan mode gelap. */
const TONE: Record<NotifCategory, string> = {
  info: 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]',
  penting: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  kepegawaian: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  agenda: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
};

const SIZE = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
};

export default function NotifIcon({
  category,
  size = 'sm',
}: {
  category: string;
  size?: keyof typeof SIZE;
}) {
  const meta = NOTIF_CATEGORIES.find((c) => c.value === category);
  const tone = TONE[(meta?.value ?? 'info') as NotifCategory];
  return (
    <span
      className={`grid shrink-0 place-items-center ${SIZE[size]} ${tone}`}
      title={meta?.label}
    >
      <Icon name={meta?.icon ?? 'info'} className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
    </span>
  );
}
