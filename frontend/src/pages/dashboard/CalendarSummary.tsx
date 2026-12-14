import { useState, type ReactNode } from 'react';
import { Card } from '../../components/ui';
import { ACTIVITY_CATEGORIES, type Activity, type BirthdayEntry } from '../../types';
import { MONTHS, toISO, isoWeekdayDay, byDateTime } from './calendarUtils';
import { AlertTriangleIcon, UserIcon } from '../../components/icons';
import { ChevronDownIcon, TagIcon } from '../../components/icons';

/**
 * Menafsirkan meta agenda: bila berasal dari Surat Penugasan (meta memuat
 * surat_id), kembalikan nama petugas yang ditugaskan (kosong = belum ditugaskan).
 */
function suratAssignment(a: Activity): { isSurat: boolean; assignee: string } {
  if (!a.meta || !a.meta.includes('surat_id')) return { isSurat: false, assignee: '' };
  try {
    const m = JSON.parse(a.meta);
    if (m && m.surat_id) return { isSurat: true, assignee: String(m.assignee ?? '').trim() };
  } catch {
    /* abaikan meta rusak */
  }
  return { isSurat: false, assignee: '' };
}

export function TagLegend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Jenis tag kegiatan"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2.5 text-sm font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-text-primary)] transition cursor-pointer"
      >
        <TagIcon className="h-4 w-4" />
        Jenis Tag
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-[var(--color-border)] bg-[var(--color-card,var(--color-background))] shadow-lg p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)] mb-2">
              Jenis Tag Kegiatan
            </p>
            <ul className="space-y-1.5">
              {ACTIVITY_CATEGORIES.map((c) => (
                <li key={c.value} className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  {c.label}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export function MonthSummary({
  month,
  year,
  activities,
  birthdays,
  loading,
}: {
  month: number;
  year: number;
  activities: Activity[];
  birthdays: BirthdayEntry[];
  loading: boolean;
}) {
  // Ulang tahun diambil dari SUMBER YANG SAMA dengan kalender (aktivitas
  // kategori ulang_tahun) agar selalu sinkron. Info lengkap (jabatan, unit,
  // seksi, penanda atasan) disematkan langsung pada Activity.meta; endpoint
  // birthdays hanya dipakai sebagai cadangan (pencocokan nama).
  const enrich = new Map(birthdays.map((b) => [b.name, b] as const));
  const ultahList = activities
    .filter((a) => a.category === 'ulang_tahun')
    .map((a) => {
      let meta: {
        name?: string;
        position?: string;
        origin?: string;
        section?: string;
        atasan?: boolean;
      } = {};
      if (a.meta && a.meta.trim().startsWith('{')) {
        try {
          meta = JSON.parse(a.meta);
        } catch {
          /* abaikan meta rusak */
        }
      }
      const nameFromDesc = (a.description || a.title || '')
        .replace(/^🎂\s*/, '')
        .replace(/^ulang tahun\s*/i, '')
        .trim();
      const name = meta.name || nameFromDesc || a.title;
      const en = enrich.get(name);
      return {
        name,
        day: Number(a.start_date.slice(8, 10)),
        position: meta.position ?? en?.position ?? '',
        origin: meta.origin ?? en?.origin ?? '',
        section: meta.section ?? en?.section ?? '',
        is_atasan: meta.atasan ?? en?.is_atasan ?? false,
      };
    })
    .sort((a, b) => a.day - b.day);

  const total = activities.length;

  return (
    <Card className="p-5">
      <div className="mb-4">
        <h2 className="text-lg font-extrabold text-[var(--color-text-primary)]">
          Ringkasan {MONTHS[month]} {year}
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)]">
          {total} kegiatan bulan ini — klik kategori untuk melihat rincian.
        </p>
      </div>

      {total === 0 ? (
        <p className="text-sm text-[var(--color-text-secondary)] py-4 text-center">
          {loading
            ? 'Memuat ringkasan…'
            : 'Belum ada agenda, hari libur, atau ulang tahun pada bulan ini.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6">
          {/* Tersusun per kategori (urutan ACTIVITY_CATEGORIES), lalu per tanggal. */}
          {ACTIVITY_CATEGORIES.map((c) => {
            // Ulang tahun: blok khusus dengan info lengkap, dapat dilipat.
            if (c.value === 'ulang_tahun') {
              if (ultahList.length === 0) return null;
              return (
                <SummaryBlock
                  key="ulang_tahun"
                  title={c.label}
                  count={ultahList.length}
                  color={c.color}
                  collapsible
                  defaultOpen={false}
                >
                  <ul className="space-y-1.5">
                    {ultahList.map((b, i) => (
                      <li
                        key={`${b.name}-${i}`}
                        className={`flex items-baseline gap-2 rounded-lg px-3 py-2 ${
                          b.is_atasan
                            ? 'bg-amber-50 border border-amber-200 dark:bg-amber-400/10 dark:border-amber-400/30'
                            : 'bg-[var(--color-surface)]'
                        }`}
                      >
                        <span className="text-xs font-semibold text-[var(--color-text-secondary)] w-16 shrink-0">
                          {isoWeekdayDay(toISO(year, month, b.day))}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                            {b.name}
                            {b.is_atasan && (
                              <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-400/20 px-1.5 py-0.5 rounded">
                                Atasan
                              </span>
                            )}
                          </p>
                          {[b.position, b.origin, b.section].filter(Boolean).length > 0 && (
                            <p className="text-xs text-[var(--color-text-secondary)] truncate">
                              {[b.position, b.origin, b.section].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </SummaryBlock>
              );
            }

            // Kategori lain: daftar item diurutkan berdasarkan tanggal (lalu jam).
            const items = activities.filter((a) => a.category === c.value).sort(byDateTime);
            if (items.length === 0) return null;
            return (
              <SummaryBlock
                key={c.value}
                title={c.label}
                count={items.length}
                color={c.color}
                collapsible
                defaultOpen={false}
              >
                <ul className="space-y-1.5">
                  {items.map((a) => {
                    const sa = suratAssignment(a);
                    return (
                      <li key={a.id} className="flex items-baseline gap-2 text-sm">
                        <span className="text-xs font-semibold text-[var(--color-text-secondary)] w-16 shrink-0">
                          {isoWeekdayDay(a.start_date)}
                        </span>
                        <span className="min-w-0">
                          <span className="text-[var(--color-text-primary)]">
                            {!a.all_day && a.start_time && (
                              <span className="font-semibold text-[var(--color-primary)] mr-1">
                                {a.start_time}
                                {a.end_time ? `–${a.end_time}` : ''}
                              </span>
                            )}
                            {a.title}
                            {a.location && (
                              <span className="text-[var(--color-text-secondary)]"> · {a.location}</span>
                            )}
                          </span>
                          {sa.isSurat && (
                            <span
                              className={`block text-xs mt-0.5 ${
                                sa.assignee
                                  ? 'text-[var(--color-text-secondary)]'
                                  : 'text-amber-600 dark:text-amber-400 font-medium'
                              }`}
                            >
                              {sa.assignee ? (
                          <>
                            <UserIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                            {sa.assignee}
                          </>
                        ) : (
                          <>
                            <AlertTriangleIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                            Belum ditugaskan ke Staff
                          </>
                        )}
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </SummaryBlock>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function SummaryBlock({
  title,
  count,
  children,
  color,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string;
  count: number;
  children: ReactNode;
  color?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  const heading = (
    <>
      {color && (
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      )}
      <span>{title}</span>
      <span className="text-[10px] font-semibold text-[var(--color-text-secondary)] bg-[var(--color-surface)] rounded-full px-2 py-0.5">
        {count}
      </span>
      {collapsible && (
        <ChevronDownIcon
          className={`h-3.5 w-3.5 text-[var(--color-text-secondary)] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      )}
    </>
  );

  return (
    <section>
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-full text-sm font-bold text-[var(--color-text-primary)] mb-2 flex items-center gap-2 cursor-pointer hover:opacity-80"
        >
          {heading}
        </button>
      ) : (
        <h3 className="text-sm font-bold text-[var(--color-text-primary)] mb-2 flex items-center gap-2">
          {heading}
        </h3>
      )}
      {(!collapsible || open) && children}
    </section>
  );
}
