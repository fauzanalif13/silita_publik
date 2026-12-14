import type { ReactNode } from 'react';
import { Badge } from '../../../components/ui';
import { ApiError } from '../../../lib/api';
import type { JelitaChatMode, WASession } from '../../../types';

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

export function pesanGalat(e: unknown, fallback = 'Terjadi kesalahan'): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

/** Teks WhatsApp sederhana: *tebal* dan _miring_. */
export function WAText({ text, out = false }: { text: string; out?: boolean }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
  return (
    <div
      className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-sm ${
        out
          ? 'bg-[#e7fcd8] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]'
          : 'bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]'
      }`}
    >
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

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
      <p className="text-xs font-medium text-[var(--color-text-secondary)]">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">{hint}</p>}
    </div>
  );
}

const WA_LABEL: Record<WASession['state'], { text: string; tone: 'success' | 'warning' | 'error' | 'neutral' | 'info' }> = {
  connected: { text: 'WhatsApp tersambung', tone: 'success' },
  connecting: { text: 'Menyambung…', tone: 'info' },
  starting: { text: 'Menyiapkan QR…', tone: 'info' },
  qr: { text: 'Menunggu dipindai', tone: 'warning' },
  off: { text: 'Belum ditautkan', tone: 'neutral' },
  logged_out: { text: 'Dikeluarkan dari ponsel', tone: 'error' },
  banned: { text: 'Diblokir sementara', tone: 'error' },
  error: { text: 'Galat WhatsApp', tone: 'error' },
};

export function WAStateBadge({ state }: { state?: WASession['state'] }) {
  const k = (state && WA_LABEL[state]) || WA_LABEL.off;
  return <Badge tone={k.tone}>{k.text}</Badge>;
}

export function ModeBadge({ mode }: { mode: JelitaChatMode }) {
  return mode === 'petugas' ? (
    <Badge tone="warning">Ditangani petugas</Badge>
  ) : (
    <Badge tone="success">Dibalas JELITA</Badge>
  );
}

export function relative(iso?: string | null): string {
  if (!iso) return '—';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '—';
  const diff = Date.now() - t.getTime();
  if (diff < 60_000) return 'baru saja';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} menit lalu`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} jam lalu`;
  return t.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function waktu(iso?: string | null): string {
  if (!iso) return '—';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '—';
  return t.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function parseJamBuka(raw: string): Record<string, string[]> {
  try {
    const v = JSON.parse(raw || '{}') as Record<string, string[]>;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export const HARI: Array<[string, string]> = [
  ['1', 'Senin'],
  ['2', 'Selasa'],
  ['3', 'Rabu'],
  ['4', 'Kamis'],
  ['5', 'Jumat'],
  ['6', 'Sabtu'],
  ['7', 'Minggu'],
];

export function avatarInisial(name?: string): string {
  const s = (name || 'W').replace(/[^A-Za-z ]/g, ' ').trim();
  const parts = s.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? 'W').toUpperCase() + (parts[1]?.[0]?.toUpperCase() ?? '');
}
