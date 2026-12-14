// Komponen & util bersama halaman Asisten Notifikasi.
import type { ReactNode } from 'react';
import { Badge } from '../../../components/ui';
import type { KoneksiStatus, WASession } from '../../../types';





const KONEKSI: Record<KoneksiStatus, { label: string; tone: 'success' | 'warning' | 'error' | 'neutral' }> = {
  ok: { label: 'Tersambung', tone: 'success' },
  galat: { label: 'Gangguan', tone: 'warning' },
  perlu_sambung: { label: 'Perlu disambung ulang', tone: 'error' },
  mati: { label: 'Belum disetel', tone: 'neutral' },
};

export function KoneksiBadge({ status }: { status: KoneksiStatus }) {
  const k = KONEKSI[status] ?? KONEKSI.mati;
  return <Badge tone={k.tone}>{k.label}</Badge>;
}

const WA_STATE: Record<WASession['state'], { label: string; tone: 'success' | 'warning' | 'error' | 'neutral' | 'info' }> = {
  connected: { label: 'Tersambung', tone: 'success' },
  connecting: { label: 'Menyambung…', tone: 'info' },
  starting: { label: 'Menyiapkan QR…', tone: 'info' },
  qr: { label: 'Menunggu dipindai', tone: 'warning' },
  off: { label: 'Belum ditautkan', tone: 'neutral' },
  logged_out: { label: 'Dikeluarkan dari ponsel', tone: 'error' },
  banned: { label: 'Diblokir sementara', tone: 'error' },
  error: { label: 'Galat', tone: 'error' },
};

export function WABadge({ state }: { state?: WASession['state'] }) {
  const k = (state && WA_STATE[state]) || WA_STATE.off;
  return <Badge tone={k.tone}>{k.label}</Badge>;
}


/** Kotak keterangan kecil berwarna. */
export function Callout({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warning' | 'error' | 'success';
  title?: string;
  children: ReactNode;
}) {
  const tones = {
    info: 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-400/25 dark:bg-blue-500/10 dark:text-blue-200',
    warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200',
    error: 'border-red-200 bg-red-50 text-red-900 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200',
  } as const;
  return (
    <div className={`rounded-xl border px-3.5 py-3 text-sm ${tones[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-0.5' : ''}>{children}</div>
    </div>
  );
}

/** Judul bagian di dalam kartu. */
export function SectionTitle({ title, hint, right }: { title: string; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">{hint}</p>}
      </div>
      {right}
    </div>
  );
}

/** Pesan galat dari ApiError/Error. */

/** Pratinjau teks WhatsApp: *tebal* dan _miring_ ditampilkan seperti di WA. */
export function WAText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
  return (
    <div className="whitespace-pre-wrap break-words rounded-xl bg-[#e7fcd8] px-3.5 py-3 font-[system-ui] text-[13.5px] leading-relaxed text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
      {parts.map((p, i) =>
        p.startsWith('*') && p.endsWith('*') && p.length > 2 ? (
          <strong key={i}>{p.slice(1, -1)}</strong>
        ) : p.startsWith('_') && p.endsWith('_') && p.length > 2 ? (
          <em key={i}>{p.slice(1, -1)}</em>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </div>
  );
}
