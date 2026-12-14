import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { activityApi, ApiError } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import {
  Card,
  Field,
  Loading,
  Modal,
  PrimaryButton,
  ScrollX,
  SecondaryButton,
  inputClass,
} from '../../components/ui';
import {
  KEGIATAN_CATEGORIES,
  type Activity,
  type ActivityCategory,
  type BirthdayEntry,
  type CalendarSuggestion,
} from '../../types';
import BriefingCard from '../../components/BriefingCard';

import {
  WEEKDAYS,
  MONTHS,
  toISO,
  todayISO,
  buildMonthGrid,
  categoryMeta,
  YEAR_OPTIONS,
  fmtLongDate,
} from './calendarUtils';
import { TagLegend, MonthSummary } from './CalendarSummary';
import CalendarDayModal from './CalendarDayModal';
import { ChevronDownIcon } from '../../components/icons';

const emptyForm = {
  title: '',
  category: 'kegiatan' as ActivityCategory,
  start_date: todayISO(),
  end_date: '',
  all_day: true,
  recurring: false,
  start_time: '',
  end_time: '',
  location: '',
  description: '',
};

const emptySuggest = {
  title: '',
  category: 'kegiatan' as ActivityCategory,
  proposed_date: todayISO(),
  proposed_time: '',
  location: '',
  description: '',
};

/** Kalender Kegiatan Kecamatan — agenda internal (rapat, ulang tahun staf, dll). */
export default function CalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [activities, setActivities] = useState<Activity[]>([]);
  const [birthdays, setBirthdays] = useState<BirthdayEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast, showToast } = useToast();

  const { canManageCalendar: canEdit } = useAuth();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  // Saat kegiatan dibuat dari sebuah saran, id saran disimpan agar bisa
  // ditandai selesai (dihapus dari kotak saran) setelah berhasil disimpan.
  const [fromSuggestionId, setFromSuggestionId] = useState<number | null>(null);

  // Saran agenda (usulan pengguna)
  const [suggestions, setSuggestions] = useState<CalendarSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestForm, setSuggestForm] = useState(emptySuggest);
  const [savingSuggest, setSavingSuggest] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(true);

  // Tanggal yang sedang dibuka pop-up rincian hariannya (gaya Google Calendar).
  const [dayModalDate, setDayModalDate] = useState<string | null>(null);

  const monthStart = toISO(year, month, 1);
  const monthEnd = toISO(year, month, new Date(year, month + 1, 0).getDate());

  const load = useCallback(() => {
    setLoading(true);
    activityApi
      .list({ from: monthStart, to: monthEnd })
      .then((res) => setActivities(res.data ?? []))
      .catch(() => showToast('Gagal memuat kegiatan', 'error'))
      .finally(() => setLoading(false));
  }, [monthStart, monthEnd, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  // Ulang tahun pegawai untuk bulan aktif (untuk summary bulan).
  useEffect(() => {
    activityApi
      .birthdays(month + 1)
      .then((res) => setBirthdays(res.data ?? []))
      .catch(() => setBirthdays([]));
  }, [month]);

  const weeks = useMemo(() => buildMonthGrid(year, month), [year, month]);

  /** Kelompokkan kegiatan per tanggal untuk render cepat di grid. */
  const byDate = useMemo(() => {
    const map: Record<string, Activity[]> = {};
    for (const a of activities) (map[a.start_date] ??= []).push(a);
    return map;
  }, [activities]);

  const goMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  // Muat saran (khusus pengelola kalender).
  const loadSuggestions = useCallback(() => {
    if (!canEdit) return;
    activityApi
      .listSuggestions('pending')
      .then((res) => setSuggestions(res.data ?? []))
      .catch(() => {});
  }, [canEdit]);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  const openCreate = (dateISO?: string, time?: string) => {
    setEditing(null);
    setFromSuggestionId(null);
    setForm({
      ...emptyForm,
      start_date: dateISO ?? todayISO(),
      all_day: !time,
      start_time: time ?? '',
    });
    setModalOpen(true);
  };

  // Buka form kegiatan yang diprefill dari sebuah saran.
  const applySuggestion = (s: CalendarSuggestion) => {
    setEditing(null);
    setFromSuggestionId(s.id);
    setForm({
      ...emptyForm,
      title: s.title,
      category: (s.category as ActivityCategory) || 'kegiatan',
      start_date: s.proposed_date || todayISO(),
      all_day: !s.proposed_time,
      start_time: s.proposed_time || '',
      location: s.location || '',
      description: s.description || '',
    });
    setModalOpen(true);
  };

  const dismissSuggestion = async (s: CalendarSuggestion) => {
    if (!window.confirm(`Hapus saran "${s.title}"?`)) return;
    try {
      await activityApi.removeSuggestion(s.id);
      showToast('Saran dihapus');
      loadSuggestions();
    } catch {
      showToast('Gagal menghapus saran', 'error');
    }
  };

  const openSuggest = (dateISO?: string) => {
    setSuggestForm({ ...emptySuggest, proposed_date: dateISO ?? todayISO() });
    setSuggestOpen(true);
  };

  const onSubmitSuggest = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSuggest(true);
    try {
      await activityApi.createSuggestion({
        title: suggestForm.title,
        category: suggestForm.category,
        proposed_date: suggestForm.proposed_date || undefined,
        proposed_time: suggestForm.proposed_time || undefined,
        location: suggestForm.location || undefined,
        description: suggestForm.description || undefined,
      });
      showToast('Saran terkirim ke pengelola kalender');
      setSuggestOpen(false);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengirim saran', 'error');
    } finally {
      setSavingSuggest(false);
    }
  };

  const openEdit = (a: Activity) => {
    setEditing(a);
    setFromSuggestionId(null);
    setForm({
      title: a.title,
      category: a.category,
      start_date: a.start_date,
      end_date: a.end_date ?? '',
      all_day: a.all_day,
      recurring: a.recurring ?? false,
      start_time: a.start_time ?? '',
      end_time: a.end_time ?? '',
      location: a.location ?? '',
      description: a.description ?? '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload: Partial<Activity> = {
      ...form,
      end_date: form.recurring ? undefined : form.end_date || undefined,
      start_time: form.all_day ? undefined : form.start_time || undefined,
      end_time: form.all_day ? undefined : form.end_time || undefined,
    };
    try {
      if (editing) await activityApi.update(editing.id, payload);
      else await activityApi.create(payload);
      showToast(editing ? 'Kegiatan diperbarui' : 'Kegiatan ditambahkan');
      // Bila dibuat dari saran, tandai saran selesai (hapus dari kotak masuk).
      if (fromSuggestionId) {
        try {
          await activityApi.removeSuggestion(fromSuggestionId);
        } catch {
          /* abaikan */
        }
        setFromSuggestionId(null);
        loadSuggestions();
      }
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan kegiatan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (a: Activity) => {
    if (!window.confirm(`Hapus kegiatan "${a.title}"?`)) return;
    try {
      await activityApi.remove(a.id);
      showToast('Kegiatan dihapus');
      setModalOpen(false);
      load();
    } catch {
      showToast('Gagal menghapus kegiatan', 'error');
    }
  };

  const today = todayISO();

  return (
    <div className="space-y-5">
      {toast}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
            Kalender Kegiatan Kecamatan
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Agenda internal kecamatan: rapat, kegiatan kantor, ulang tahun staf, dan lainnya.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <TagLegend />
          {canEdit ? (
            <PrimaryButton onClick={() => openCreate()}>+ Tambah Kegiatan</PrimaryButton>
          ) : (
            <PrimaryButton onClick={() => openSuggest()}>Beri Saran</PrimaryButton>
          )}
        </div>
      </div>

      {/* Briefing Kegiatan — kartu besar di atas Ringkasan Bulan */}
      <BriefingCard />

      {/* Ringkasan bulan yang sedang ditampilkan */}
      <MonthSummary
        month={month}
        year={year}
        activities={activities}
        birthdays={birthdays}
        loading={loading}
      />

      <Card className="p-4 sm:p-5">
        {/* Navigasi bulan: panah + pemilih bulan & tahun */}
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/*
            SATU KONTROL: "{Nama bulan} {Tahun}".

            Sebelumnya bulan dan tahun adalah DUA dropdown berdampingan. Di
            ponsel keduanya berebut ruang dengan dua tombol panah pada baris yang
            sama: kotak tahun menuntut lebarnya sendiri, nama bulan tersisa
            sepotong ("Septemb…"), dan barisnya ikut mendorong kartu melebar.

            Digabung jadi satu daftar yang isinya langsung terbaca sebagaimana
            orang menyebut tanggal — "September 2026" — dikelompokkan per tahun.
            Satu kontrol berarti satu-satunya elemen lentur di baris ini, jadi ia
            menyusut mengikuti sisa ruang berapa pun lebar layarnya.
          */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => goMonth(-1)}
              className="grid h-10 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--color-border)] text-lg leading-none transition hover:bg-[var(--color-surface)] sm:w-10"
              aria-label="Bulan sebelumnya"
            >
              ‹
            </button>
            <select
              value={`${year}-${month}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split('-').map(Number);
                setYear(y);
                setMonth(m);
              }}
              className={`${inputClass} min-w-0 flex-1 px-2 text-center font-semibold sm:w-auto sm:flex-none sm:px-3 sm:text-left`}
              aria-label="Pilih bulan & tahun"
            >
              {/* Tombol panah boleh melangkah ke tahun di luar daftar pilihan.
                  Bila itu terjadi, tahun tersebut disisipkan lebih dulu supaya
                  kontrol ini tidak pernah tampil kosong. */}
              {(YEAR_OPTIONS.includes(year) ? YEAR_OPTIONS : [year, ...YEAR_OPTIONS]).map((y) => (
                <optgroup key={y} label={String(y)}>
                  {MONTHS.map((m, i) => (
                    <option key={`${y}-${i}`} value={`${y}-${i}`}>
                      {m} {y}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              type="button"
              onClick={() => goMonth(1)}
              className="grid h-10 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--color-border)] text-lg leading-none transition hover:bg-[var(--color-surface)] sm:w-10"
              aria-label="Bulan berikutnya"
            >
              ›
            </button>
          </div>

          <button
              type="button"
              onClick={() => {
                const t = new Date();
                setYear(t.getFullYear());
                setMonth(t.getMonth());
              }}
            className="self-start rounded-lg px-1 text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer sm:self-auto"
          >
            Hari ini
          </button>
        </div>

        {loading ? (
          <Loading />
        ) : (
          /*
            Grid kalender BOLEH digeser mendatar — tetapi hanya DIRINYA SENDIRI,
            di dalam batas kartunya (lihat ScrollX & blok "KEBIJAKAN GULIR
            MENDATAR" di index.css). Halaman di sekitarnya tidak ikut bergeser.

            `min-w-[27rem]` hanya berlaku di ponsel: tujuh kolom yang dipaksa
            muat pada layar 360px menyisakan ±38px per hari — cukup untuk angka
            tanggal, tetapi keterangan kegiatan langsung terpotong. 27rem memberi
            ±56px per hari sehingga keterangan singkat tetap terbaca, dan
            gesernya pendek (±1 ibu jari). Mulai breakpoint `sm` lebar kartu
            sudah cukup, jadi lebar minimum dilepas dan gulirnya hilang sendiri.

            `touch-action: pan-x pan-y` pada wadahnya (lihat `table-scroll`)
            memastikan gesekan di area ini hanya menggulir — tidak pernah
            berubah menjadi cubitan yang memperbesar halaman.
          */
          <ScrollX label="Grid kalender — dapat digeser ke samping">
            <div className="grid grid-cols-7 gap-1 min-w-[27rem] sm:min-w-0">
            {WEEKDAYS.map((w, idx) => (
              <div
                key={w}
                className={`text-center text-[11px] font-semibold py-1 ${
                  idx === 0 ? 'text-red-500 dark:text-red-300' : 'text-[var(--color-text-secondary)]'
                }`}
              >
                {w}
              </div>
            ))}
            {weeks.flat().map((dateISO, i) => {
              const isSunday = i % 7 === 0;
              if (!dateISO)
                return (
                  <div
                    key={`empty-${i}`}
                    className={`min-h-20 rounded-lg ${isSunday ? 'bg-red-50/40 dark:bg-red-500/10' : ''}`}
                  />
                );
              const items = byDate[dateISO] ?? [];
              const dayNum = Number(dateISO.slice(-2));
              const isToday = dateISO === today;
              return (
                <div
                  key={dateISO}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDayModalDate(dateISO)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setDayModalDate(dateISO);
                  }}
                  className={`group relative min-h-20 cursor-pointer rounded-lg border p-1.5 text-left align-top transition hover:border-[var(--color-primary)] ${
                    isToday
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]'
                      : isSunday
                        ? 'border-red-100 bg-red-50/50 dark:border-red-500/25 dark:bg-red-500/10'
                        : 'border-[var(--color-border)]'
                  }`}
                >
                  <span
                    className={`text-xs font-semibold ${
                      isToday
                        ? 'text-[var(--color-primary)]'
                        : isSunday
                          ? 'text-red-500 dark:text-red-300'
                          : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    {dayNum}
                  </span>
                  <div className="mt-1 space-y-1">
                    {items.slice(0, 3).map((a) => {
                      const meta = categoryMeta(a.category);
                      return (
                        <span
                          key={a.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDayModalDate(dateISO);
                          }}
                          className="block truncate rounded px-1.5 py-0.5 text-[10px] font-medium text-white cursor-pointer"
                          style={{ backgroundColor: meta.color }}
                          title={a.title}
                        >
                          {!a.all_day && a.start_time ? `${a.start_time} ` : ''}
                          {a.title}
                        </span>
                      );
                    })}
                    {items.length > 3 && (
                      <span className="block text-[10px] text-[var(--color-text-secondary)]">
                        +{items.length - 3} lagi
                      </span>
                    )}
                  </div>

                  {/* Tombol "+" pojok kanan bawah — buat kegiatan pada tanggal ini.
                      HANYA untuk pengelola kalender (Superadmin & Admin Surat);
                      akun tanpa akses tidak melihat ikon ini. Muncul saat
                      hover/fokus sel; ukuran proporsional terhadap sel. */}
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={`Tambah kegiatan ${dateISO}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openCreate(dateISO);
                      }}
                      className="absolute bottom-1 right-1 w-5 h-5 rounded-full gradient-accent text-white text-sm leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 shadow transition-opacity cursor-pointer"
                    >
                      +
                    </button>
                  )}
                </div>
              );
            })}
            </div>
          </ScrollX>
        )}
      </Card>

      {/* Kotak saran — di paling bawah; hanya Superadmin & Admin Surat */}
      {canEdit && (
        <Card className="p-5">
          <button
            type="button"
            onClick={() => setInboxOpen((o) => !o)}
            className="w-full flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span className="text-lg font-extrabold text-[var(--color-text-primary)]">
                Saran dari Staf
              </span>
              <span className="text-xs font-semibold text-[var(--color-text-secondary)] bg-[var(--color-surface)] rounded-full px-2 py-0.5">
                {suggestions.length}
              </span>
            </span>
            <ChevronDownIcon
              className={`h-4 w-4 text-[var(--color-text-secondary)] transition-transform duration-200 ${
                inboxOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          {inboxOpen &&
            (suggestions.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)] mt-3">
                Belum ada saran masuk dari staf.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {suggestions.map((s) => (
                  <li key={s.id} className="rounded-xl border border-[var(--color-border)] p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--color-text-primary)]">{s.title}</p>
                        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                          {[
                            fmtLongDate(s.proposed_date),
                            s.proposed_time,
                            s.location,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Tanpa tanggal spesifik'}
                        </p>
                        {s.description && (
                          <p className="text-sm text-[var(--color-text-primary)] mt-1">
                            {s.description}
                          </p>
                        )}
                        <p className="text-[11px] text-[var(--color-text-secondary)] mt-1">
                          Dari: {s.suggested_by_name || s.suggested_by || '—'}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => applySuggestion(s)}
                          className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Jadikan Kegiatan
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissSuggestion(s)}
                          className="text-xs font-medium text-red-600 dark:text-red-300 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
        </Card>
      )}

      {/* Pop-up rincian harian (gaya Google Calendar) */}
      {dayModalDate && (
        <CalendarDayModal
          dateISO={dayModalDate}
          activities={byDate[dayModalDate] ?? []}
          canEdit={canEdit}
          onClose={() => setDayModalDate(null)}
          onCreate={(d, time) => {
            setDayModalDate(null);
            openCreate(d, time);
          }}
          onEdit={(a) => {
            setDayModalDate(null);
            openEdit(a);
          }}
          onSuggest={(d) => {
            setDayModalDate(null);
            openSuggest(d);
          }}
        />
      )}

      {/* Modal tambah/ubah kegiatan */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Ubah Kegiatan' : 'Tambah Kegiatan'}
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Judul kegiatan">
            <input
              className={inputClass}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="mis. Rapat Koordinasi Bulanan"
              required
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kategori">
              <select
                className={inputClass}
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as ActivityCategory }))}
              >
                {KEGIATAN_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Lokasi (opsional)">
              <input
                className={inputClass}
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="mis. Aula Kecamatan"
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tanggal mulai">
              <input
                className={inputClass}
                type="date"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                required
              />
            </Field>
            <Field label="Tanggal selesai (opsional)">
              <input
                className={inputClass}
                type="date"
                value={form.end_date}
                min={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                checked={form.all_day}
                onChange={(e) => setForm((f) => ({ ...f, all_day: e.target.checked }))}
              />
              Sepanjang hari
            </label>
            <label className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                checked={form.recurring}
                onChange={(e) => setForm((f) => ({ ...f, recurring: e.target.checked }))}
              />
              Berulang setiap tahun
            </label>
          </div>
          {!form.all_day && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Jam mulai">
                <input
                  className={inputClass}
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
                />
              </Field>
              <Field label="Jam selesai">
                <input
                  className={inputClass}
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
                />
              </Field>
            </div>
          )}
          <Field label="Keterangan (opsional)">
            <textarea
              className={`${inputClass} min-h-20`}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </Field>
          <div className="flex flex-wrap gap-3 pt-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Batal
            </SecondaryButton>
            {editing && (
              <button
                type="button"
                onClick={() => onDelete(editing)}
                className="ml-auto text-sm font-medium text-red-600 dark:text-red-300 hover:underline cursor-pointer"
              >
                Hapus
              </button>
            )}
          </div>
        </form>
      </Modal>

      {/* Modal beri saran (pengguna biasa) */}
      <Modal open={suggestOpen} onClose={() => setSuggestOpen(false)} title="Beri Saran Agenda">
        <form onSubmit={onSubmitSuggest} className="space-y-4">
          <Field label="Judul saran">
            <input
              className={inputClass}
              value={suggestForm.title}
              onChange={(e) => setSuggestForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="mis. Usulan rapat evaluasi seksi"
              required
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kategori">
              <select
                className={inputClass}
                value={suggestForm.category}
                onChange={(e) =>
                  setSuggestForm((f) => ({ ...f, category: e.target.value as ActivityCategory }))
                }
              >
                {KEGIATAN_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Usulan tanggal">
              <input
                className={inputClass}
                type="date"
                value={suggestForm.proposed_date}
                onChange={(e) => setSuggestForm((f) => ({ ...f, proposed_date: e.target.value }))}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Usulan jam (opsional)">
              <input
                className={inputClass}
                type="time"
                value={suggestForm.proposed_time}
                onChange={(e) => setSuggestForm((f) => ({ ...f, proposed_time: e.target.value }))}
              />
            </Field>
            <Field label="Lokasi (opsional)">
              <input
                className={inputClass}
                value={suggestForm.location}
                onChange={(e) => setSuggestForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="mis. Aula Kecamatan"
              />
            </Field>
          </div>
          <Field label="Keterangan (opsional)">
            <textarea
              className={`${inputClass} min-h-20`}
              value={suggestForm.description}
              onChange={(e) => setSuggestForm((f) => ({ ...f, description: e.target.value }))}
            />
          </Field>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Saran ini dikirim ke pengelola kalender (Superadmin &amp; Admin Surat) untuk ditinjau.
          </p>
          <div className="flex gap-3 pt-1">
            <PrimaryButton type="submit" disabled={savingSuggest}>
              {savingSuggest ? 'Mengirim…' : 'Kirim Saran'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setSuggestOpen(false)}>
              Batal
            </SecondaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/**
 * TagLegend — tombol ikon di header kalender yang memunculkan daftar jenis tag
 * kegiatan beserta warnanya (popover), agar legenda tak memenuhi layar.
 */
