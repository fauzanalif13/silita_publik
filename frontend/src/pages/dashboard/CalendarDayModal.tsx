// ============================================================================
// CalendarDayModal — pop-up rincian satu hari bergaya Google Calendar.
// Muncul saat sebuah tanggal di Kalender Kegiatan diklik: menampilkan ringkasan
// kegiatan harian (hitungan per kategori), agenda sepanjang hari, serta linimasa
// per jam (00.00–23.00). Klik slot jam kosong → tambah kegiatan pada jam itu;
// klik kegiatan → sunting. Komponen presentasi murni (tanpa panggilan API).
// ============================================================================

import { useEffect, useMemo, useRef } from 'react';
import { Modal } from '../../components/ui';
import { ACTIVITY_CATEGORIES, type Activity } from '../../types';
import { categoryMeta, fmtLongDate } from './calendarUtils';
import { MapPinIcon } from '../../components/icons';

interface Props {
  dateISO: string;
  activities: Activity[]; // seluruh kegiatan pada tanggal ini
  canEdit: boolean;
  onClose: () => void;
  onCreate: (dateISO: string, time?: string) => void;
  onEdit: (a: Activity) => void;
  onSuggest: (dateISO: string) => void;
}

/** Jam mulai dari string "HH:MM" → angka jam (0–23), atau null bila tak valid. */
const hourOf = (t?: string): number | null => {
  if (!t || t.length < 2) return null;
  const h = Number(t.slice(0, 2));
  return Number.isFinite(h) ? h : null;
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const pad2 = (n: number) => String(n).padStart(2, '0');

export default function CalendarDayModal({
  dateISO,
  activities,
  canEdit,
  onClose,
  onCreate,
  onEdit,
  onSuggest,
}: Props) {
  const weekday = useMemo(() => {
    const y = Number(dateISO.slice(0, 4));
    const m = Number(dateISO.slice(5, 7)) - 1;
    const d = Number(dateISO.slice(8, 10));
    return ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][
      new Date(y, m, d).getDay()
    ];
  }, [dateISO]);

  // Pisahkan agenda sepanjang hari vs berjam.
  const allDay = activities.filter((a) => a.all_day || hourOf(a.start_time) === null);
  const timed = activities
    .filter((a) => !a.all_day && hourOf(a.start_time) !== null)
    .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));

  // Ringkasan per kategori (hanya kategori yang muncul).
  const perCategory = ACTIVITY_CATEGORIES.map((c) => ({
    ...c,
    count: activities.filter((a) => a.category === c.value).length,
  })).filter((c) => c.count > 0);

  const byHour = useMemo(() => {
    const map: Record<number, Activity[]> = {};
    for (const a of timed) {
      const h = hourOf(a.start_time)!;
      (map[h] ??= []).push(a);
    }
    return map;
  }, [timed]);

  // Auto-scroll linimasa ke jam kerja (07.00) atau jam kegiatan paling awal.
  const timelineRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const firstHour = timed.length ? hourOf(timed[0].start_time)! : 7;
    const el = timelineRef.current?.querySelector<HTMLElement>(`[data-hour="${firstHour}"]`);
    el?.scrollIntoView({ block: 'start' });
  }, [dateISO]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal open onClose={onClose} title="" wide>
      {/* Header tanggal */}
      <div className="-mt-2 mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          {weekday}
        </p>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold text-[var(--color-text-primary)]">
            {fmtLongDate(dateISO)}
          </h2>
          <button
            type="button"
            onClick={() => (canEdit ? onCreate(dateISO) : onSuggest(dateISO))}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl text-sm font-semibold px-3 py-2 cursor-pointer hover:opacity-90 transition ${
              canEdit
                ? 'gradient-accent text-white'
                : 'border border-[var(--color-border)] text-[var(--color-text-primary)]'
            }`}
          >
            {canEdit && <span className="text-base leading-none">+</span>}
            {canEdit ? 'Tambah' : 'Beri Saran'}
          </button>
        </div>

        {/* Ringkasan harian */}
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          {activities.length === 0
            ? 'Tidak ada kegiatan terjadwal.'
            : `${activities.length} kegiatan${allDay.length ? ` · ${allDay.length} sepanjang hari` : ''}`}
        </p>
        {perCategory.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
            {perCategory.map((c) => (
              <span key={c.value} className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-primary)]">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.label} · {c.count}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Agenda sepanjang hari */}
      {allDay.length > 0 && (
        <div className="mb-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-secondary)] mb-1.5">
            Sepanjang hari
          </p>
          <div className="space-y-1.5">
            {allDay.map((a) => {
              const meta = categoryMeta(a.category);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => canEdit && onEdit(a)}
                  className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left ${
                    canEdit ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                  }`}
                  style={{ backgroundColor: meta.color + '22' }}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                  <span className="min-w-0">
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">{a.title}</span>
                    {a.location && (
                      <span className="text-xs text-[var(--color-text-secondary)]"> · {a.location}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Linimasa per jam */}
      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-secondary)] mb-1.5">
        Linimasa
      </p>
      <div
        ref={timelineRef}
        className="max-h-[45vh] overflow-y-auto rounded-xl border border-[var(--color-border)] divide-y divide-[var(--color-border)]"
      >
        {HOURS.map((h) => {
          const items = byHour[h] ?? [];
          return (
            <div key={h} data-hour={h} className="flex items-stretch min-h-[44px]">
              <div className="w-14 shrink-0 py-1.5 px-2 text-right text-[11px] font-semibold text-[var(--color-text-secondary)] border-r border-[var(--color-border)]">
                {pad2(h)}.00
              </div>
              <div
                className={`flex-1 p-1.5 space-y-1 ${canEdit ? 'cursor-pointer hover:bg-[var(--color-surface)]' : ''}`}
                onClick={() => canEdit && items.length === 0 && onCreate(dateISO, `${pad2(h)}:00`)}
              >
                {items.map((a) => {
                  const meta = categoryMeta(a.category);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canEdit) onEdit(a);
                      }}
                      className={`w-full text-left rounded-lg px-2.5 py-1.5 ${
                        canEdit ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                      }`}
                      style={{ backgroundColor: meta.color + '22', borderLeft: `3px solid ${meta.color}` }}
                    >
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {a.start_time}
                        {a.end_time ? `–${a.end_time}` : ''}
                      </span>
                      <span className="text-sm text-[var(--color-text-primary)] ml-2">{a.title}</span>
                      {a.location && (
                        <span className="block text-[11px] text-[var(--color-text-secondary)]">
                        <MapPinIcon className="mr-1 inline-block h-3 w-3 align-[-1px]" />
                        {a.location}
                      </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {canEdit && (
        <p className="text-[11px] text-[var(--color-text-secondary)] mt-2">
          Klik slot jam kosong untuk menambah kegiatan pada jam tersebut · klik kegiatan untuk menyunting.
        </p>
      )}
    </Modal>
  );
}
