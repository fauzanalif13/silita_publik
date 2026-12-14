import { ACTIVITY_CATEGORIES, type Activity, type ActivityCategory } from '../../types';

/* -------------------------------------------------------------------------- */
/* Util tanggal & kalender (berbasis string ISO YYYY-MM-DD, bebas zona waktu)  */
/* -------------------------------------------------------------------------- */

export const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
export const todayISO = () => {
  const t = new Date();
  return toISO(t.getFullYear(), t.getMonth(), t.getDate());
};

/** Susun matriks minggu (6x7) untuk bulan tertentu; sel di luar bulan = null. */
export function buildMonthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1);
  const startWeekday = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toISO(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export const categoryMeta = (value: ActivityCategory) =>
  ACTIVITY_CATEGORIES.find((c) => c.value === value) ?? ACTIVITY_CATEGORIES[1];

// Pilihan tahun: 2 tahun ke belakang s/d 4 tahun ke depan (mencakup rentang
// sinkronisasi hari libur 3 tahun ke depan).
const CURRENT_YEAR = new Date().getFullYear();
export const YEAR_OPTIONS = Array.from({ length: 7 }, (_, i) => CURRENT_YEAR - 2 + i);

/** Format tanggal ISO → "7 Januari 2026". */
export function fmtLongDate(iso?: string) {
  if (!iso || iso.length !== 10) return '';
  const d = Number(iso.slice(8, 10));
  const m = Number(iso.slice(5, 7)) - 1;
  return `${d} ${MONTHS[m]} ${iso.slice(0, 4)}`;
}

/** Label "Sen, 7" dari tanggal ISO. */
export const isoWeekdayDay = (iso: string) => {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7)) - 1;
  const d = Number(iso.slice(8, 10));
  return `${WEEKDAYS[new Date(y, m, d).getDay()]}, ${d}`;
};

export const byDateTime = (a: Activity, b: Activity) =>
  a.start_date === b.start_date
    ? (a.start_time ?? '').localeCompare(b.start_time ?? '')
    : a.start_date.localeCompare(b.start_date);
