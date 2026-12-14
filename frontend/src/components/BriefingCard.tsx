// ============================================================================
// BriefingCard — kartu "Briefing Kegiatan" di atas Ringkasan Bulan
// (halaman Kalender Kegiatan).
//
//  • Menampilkan highlight untuk dua rentang: HARIAN & PEKANAN. Ringkasan
//    bulanan sudah punya kartu tersendiri (Ringkasan Bulan), jadi tidak
//    diulang di sini.
//  • Role briefing (Superadmin, Admin Surat, Admin Kepegawaian) mendapat TIGA
//    tombol: Briefing Mingguan, Briefing Harian, Ucapan Ulang Tahun — menekan
//    tombol menyusun pesan lalu menampilkan pratinjau untuk disalin ke grup
//    WhatsApp.
//  • Kartu memuat datanya sendiri dari endpoint briefing sehingga selalu
//    menampilkan periode saat ini, tak terpengaruh navigasi bulan pada kalender.
// ============================================================================

import { useEffect, useState, type ReactNode } from 'react';
import { briefingApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import type { BriefingMessages, BriefingOverview, BriefItem } from '../types';
import { Card, PrimaryButton, SecondaryButton } from './ui';
import BriefingAnnouncements from './BriefingAnnouncements';

/* ------------------------------- util tanggal ----------------------------- */

const SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** "Sen" dari ISO. */
function shortWeekday(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return SHORT[d.getDay()];
}
/* --------------------------------- tombol --------------------------------- */

type MsgKind = 'weekly' | 'daily' | 'birthday';

const BUTTONS: { kind: MsgKind; label: string }[] = [
  { kind: 'weekly', label: 'Briefing Mingguan' },
  { kind: 'daily', label: 'Briefing Harian' },
  { kind: 'birthday', label: 'Ucapan Ulang Tahun' },
];

function messageText(msg: BriefingMessages | null, kind: MsgKind): string {
  if (!msg) return '';
  if (kind === 'weekly') return msg.weekly;
  if (kind === 'daily') return msg.daily;
  return msg.birthday_single;
}

/* ------------------------------- komponen --------------------------------- */

export default function BriefingCard() {
  const { canBriefing } = useAuth();
  const { toast, showToast } = useToast();

  const [overview, setOverview] = useState<BriefingOverview | null>(null);
  const [messages, setMessages] = useState<BriefingMessages | null>(null);
  const [active, setActive] = useState<MsgKind | null>(null);
  const [loadingMsg, setLoadingMsg] = useState(canBriefing);

  // Data harian & pekanan + pesan siap-salin.
  useEffect(() => {
    let alive = true;
    briefingApi.overview().then((r) => alive && setOverview(r.data ?? null)).catch(() => {});
    if (canBriefing) {
      setLoadingMsg(true);
      briefingApi
        .messages()
        .then((r) => alive && setMessages(r.data ?? null))
        .catch(() => alive && showToast('Gagal memuat pesan briefing', 'error'))
        .finally(() => alive && setLoadingMsg(false));
    }
    return () => {
      alive = false;
    };
  }, [canBriefing, showToast]);

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} disalin — tinggal tempel ke grup WhatsApp`);
    } catch {
      showToast('Gagal menyalin. Salin manual dari kotak pratinjau.', 'error');
    }
  };

  // Teks pesan sebenarnya (kosong bila belum tersedia). Untuk ucapan ulang
  // tahun tanpa yang berulang tahun, tampilkan pratinjau penjelas.
  const activeReal = active ? messageText(messages, active) : '';
  const previewText =
    active === 'birthday' && !activeReal
      ? 'Tidak ada yang berulang tahun hari ini.'
      : activeReal;
  const activeLabel = active ? BUTTONS.find((b) => b.kind === active)?.label ?? 'Pesan' : 'Pesan';
  const shareUrl = overview?.share_url ?? '';

  // Agenda hari ini TANPA ulang tahun (ulang tahun punya blok tersendiri di
  // bawah agar tidak tampil ganda).
  const todayAgenda = (overview?.today_items ?? []).filter((it) => it.category !== 'ulang_tahun');

  return (
    <Card className="p-5 sm:p-6">
      {toast}

      <div className="mb-4">
        <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Briefing Kegiatan</h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          Ringkasan harian &amp; pekanan — siap dibagikan ke grup WhatsApp.
        </p>
      </div>

      {/* Tombol aksi — pilih pesan untuk disalin (role briefing) */}
      {canBriefing && (
        <div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {BUTTONS.map((b) => (
              <button
                key={b.kind}
                type="button"
                disabled={loadingMsg}
                onClick={() => setActive((a) => (a === b.kind ? null : b.kind))}
                className={`rounded-lg border px-3 py-2 text-sm font-semibold transition cursor-pointer disabled:opacity-50 ${
                  active === b.kind
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-text-primary)]'
                    : 'border-[var(--color-border)] hover:border-[var(--color-primary)] bg-[var(--color-background)] text-[var(--color-text-secondary)]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {active && previewText && (
            <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[var(--color-text-secondary)]">Pratinjau pesan</span>
                {activeReal && (
                  <PrimaryButton onClick={() => copy(activeReal, activeLabel)} className="!px-3 !py-1 text-xs">
                    Salin
                  </PrimaryButton>
                )}
              </div>
              <pre className="whitespace-pre-wrap break-words text-sm font-sans text-[var(--color-text-primary)] max-h-72 overflow-y-auto">
                {previewText}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Pengumuman & Arahan (view semua; edit Superadmin & Admin Kepegawaian) */}
      <div className="mt-5">
        <BriefingAnnouncements />
      </div>

      {/* Highlight dua rentang */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* HARIAN */}
        <Panel title="Hari Ini" subtitle={overview?.today_label ?? ''}>
          <AgendaList items={todayAgenda} empty="Tidak ada agenda terjadwal hari ini." />
          {(overview?.new_surat?.length ?? 0) > 0 && (
            <MiniBlock label={`Surat masuk baru kemarin — ${overview?.new_surat?.length ?? 0}`}>
              {(overview?.new_surat ?? []).slice(0, 4).map((s) => (
                <li key={s.id} className="truncate">
                  {s.nomor ? `No. ${s.nomor} — ` : ''}
                  {s.acara || s.perihal || '(tanpa perihal)'}
                </li>
              ))}
            </MiniBlock>
          )}
          {(overview?.birthdays?.length ?? 0) > 0 && (
            <MiniBlock label="Ulang tahun hari ini">
              {(overview?.birthdays ?? []).map((b) => (
                <li key={b.name} className="truncate">{b.name}</li>
              ))}
            </MiniBlock>
          )}
        </Panel>

        {/* PEKANAN */}
        <Panel
          title="Pekan Ini"
          subtitle={overview ? `Pekan ${overview.week_number} · ${overview.week_label}` : ''}
        >
          {overview && (overview.days?.length ?? 0) > 0 ? (
            <ul className="divide-y divide-[var(--color-border)]">
              {(overview.days ?? []).map((d) => {
                const empty = (d.items ?? []).length === 0;
                return (
                  <li key={d.date} className="flex items-baseline gap-3 py-1.5">
                    <span
                      className={`w-16 shrink-0 text-xs font-semibold tabular-nums ${
                        empty ? 'text-[var(--color-text-secondary)]/60' : 'text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {shortWeekday(d.date)}, {Number(d.date.slice(8, 10))}
                    </span>
                    {empty ? (
                      <span className="text-sm text-[var(--color-text-secondary)]/50">—</span>
                    ) : (
                      <span className="text-sm text-[var(--color-text-primary)] min-w-0">
                        {(d.items ?? []).map((it) => it.title).join(', ')}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty text="Belum ada agenda pekan ini." />
          )}
          <p className="mt-3 pt-3 border-t border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
            Total <b className="text-[var(--color-text-primary)]">{overview?.total_week ?? 0}</b> kegiatan pekan ini.
          </p>
          {(overview?.new_surat_week?.length ?? 0) > 0 && (
            <MiniBlock label={`Surat masuk baru pekan ini — ${overview?.new_surat_week?.length ?? 0}`}>
              {(overview?.new_surat_week ?? []).slice(0, 5).map((s) => (
                <li key={s.id} className="truncate">
                  {s.nomor ? `No. ${s.nomor} — ` : ''}
                  {s.acara || s.perihal || '(tanpa perihal)'}
                </li>
              ))}
            </MiniBlock>
          )}
        </Panel>
      </div>

      {/* Tautan kalender publik */}
      {shareUrl && (
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-4">
          <span className="text-sm text-[var(--color-text-secondary)]">Tautan publik pekan ini:</span>
          <SecondaryButton onClick={() => copy(shareUrl, 'Tautan kalender')} className="!py-1.5 text-sm">
            Salin tautan
          </SecondaryButton>
          <a href={shareUrl} target="_blank" rel="noopener noreferrer">
            <SecondaryButton className="!py-1.5 text-sm">Buka</SecondaryButton>
          </a>
        </div>
      )}
    </Card>
  );
}

/* --------------------------- subkomponen tampilan -------------------------- */

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="mb-2">
        <p className="font-bold text-[var(--color-text-primary)]">{title}</p>
        {subtitle && <p className="text-xs text-[var(--color-text-secondary)]">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function AgendaList({ items, empty }: { items: BriefItem[]; empty: string }) {
  if (items.length === 0) return <Empty text={empty} />;
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.id} className="flex items-baseline gap-3">
          <span className="w-14 shrink-0 text-xs font-semibold tabular-nums text-[var(--color-primary)]">
            {it.start_time ? it.start_time.replace(':', '.') : 'Seharian'}
          </span>
          <span className="min-w-0 text-sm text-[var(--color-text-primary)]">
            <span className="block">
              {it.title}
              {it.location && <span className="text-[var(--color-text-secondary)]"> · {it.location}</span>}
            </span>
            {it.petugas && (
              <span className="block text-xs text-[var(--color-text-secondary)]">Petugas: {it.petugas}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MiniBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-[var(--color-text-secondary)] mb-1">{label}</p>
      <ul className="text-sm text-[var(--color-text-primary)] list-disc pl-5 space-y-0.5">{children}</ul>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-[var(--color-text-secondary)]">{text}</p>;
}
