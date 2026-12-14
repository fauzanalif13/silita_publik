// ============================================================================
// Bilah status penyimpanan.
//
// Isian butir tersimpan sendiri beberapa saat setelah auditor berhenti
// mengetik. Perilaku itu nyaman, tetapi TIDAK TERLIHAT — dan pekerjaan yang
// tidak terlihat tersimpan akan diperlakukan seolah bisa hilang: auditor
// menahan diri menutup tab, atau mengulang isian karena ragu. Bilah ini
// mengatakannya terang-terangan, lengkap dengan tombol simpan manual bagi yang
// tetap ingin memastikan sendiri.
// ============================================================================

import { SecondaryButton } from '../../../components/ui';
import { Icon, LockIcon, type IconName } from '../../../components/icons';

export type StatusSimpan = 'bersih' | 'tertunda' | 'menyimpan' | 'gagal';

export default function AuditSimpanBar({
  status,
  waktuTersimpan,
  terkunci,
  onSimpan,
}: {
  status: StatusSimpan;
  /** Jam penyimpanan terakhir, mis. "10.32". Kosong = belum pernah. */
  waktuTersimpan: string;
  terkunci: boolean;
  onSimpan: () => void;
}) {
  if (terkunci) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
        <LockIcon className="h-4 w-4 shrink-0" />
        Audit sudah ditetapkan — jawaban terkunci dan tidak lagi disimpan otomatis.
      </div>
    );
  }

  const tampilan: Record<StatusSimpan, { ikon: IconName; teks: string; warna: string }> = {
    bersih: {
      ikon: 'check-circle',
      teks: waktuTersimpan
        ? `Draft tersimpan otomatis pukul ${waktuTersimpan}`
        : 'Seluruh isian tersimpan sebagai draft',
      warna: 'text-emerald-700 dark:text-emerald-300',
    },
    tertunda: {
      ikon: 'signature',
      teks: 'Ada perubahan yang belum tersimpan — tersimpan sendiri sesaat lagi',
      warna: 'text-amber-700 dark:text-amber-300',
    },
    menyimpan: { ikon: 'refresh', teks: 'Menyimpan draft…', warna: 'text-[var(--color-text-secondary)]' },
    gagal: {
      ikon: 'alert',
      teks: 'Penyimpanan terakhir gagal — tekan Simpan Draft untuk mencoba lagi',
      warna: 'text-rose-700 dark:text-rose-300',
    },
  };
  const v = tampilan[status];

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
      aria-live="polite"
    >
      <span className={`flex min-w-0 items-center gap-2 text-xs font-medium ${v.warna}`}>
        <Icon name={v.ikon} className={`h-4 w-4 shrink-0 ${status === 'menyimpan' ? 'animate-spin' : ''}`} />
        <span className="min-w-0 break-words">{v.teks}</span>
      </span>
      <span className="flex items-center gap-2">
        <span className="hidden text-xs text-[var(--color-text-secondary)] sm:inline">
          Aman ditinggal — progres tidak hilang.
        </span>
        <SecondaryButton
          className="!py-1.5 !text-xs"
          onClick={onSimpan}
          disabled={status === 'menyimpan' || status === 'bersih'}
        >
          Simpan Draft
        </SecondaryButton>
      </span>
    </div>
  );
}
