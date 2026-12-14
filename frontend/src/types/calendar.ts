import type { EmployeeProfile } from './user';
import type { News } from './website';

export interface Comment {
  id: number;
  news_slug: string;
  name: string;
  email?: string;
  message: string;
  is_approved: boolean;
  admin_reply?: string;
  replied_by?: string;
  replied_at?: string;
  reply_notified?: boolean;
  created_at: string;
}

/** Kategori kegiatan pada Kalender Kegiatan Kecamatan. */
export type ActivityCategory =
  | 'rapat'
  | 'kegiatan'
  | 'ulang_tahun'
  | 'libur'
  | 'peringatan'
  | 'kunjungan'
  | 'lainnya';

/** Metadata kategori kegiatan (label + warna) untuk kalender. */
export const ACTIVITY_CATEGORIES: {
  value: ActivityCategory;
  label: string;
  color: string;
}[] = [
  { value: 'rapat', label: 'Rapat / Koordinasi', color: '#2563EB' },
  { value: 'kegiatan', label: 'Kegiatan Kantor', color: '#F5A623' },
  { value: 'ulang_tahun', label: 'Ulang Tahun Staf', color: '#EC4899' },
  { value: 'kunjungan', label: 'Kunjungan / Tamu', color: '#10B981' },
  { value: 'libur', label: 'Libur / Cuti Bersama', color: '#EF4444' },
  { value: 'peringatan', label: 'Hari Peringatan Nasional', color: '#7C3AED' },
  { value: 'lainnya', label: 'Lainnya', color: '#64748B' },
];

/**
 * Kategori yang boleh dipilih manual sebagai KEGIATAN pada Kalender.
 * Ulang tahun, libur, dan hari peringatan nasional adalah EVENT otomatis
 * (bukan kegiatan) sehingga tidak ditawarkan saat menambah/menyunting kegiatan.
 */
export const KEGIATAN_CATEGORY_VALUES: ActivityCategory[] = ['rapat', 'kegiatan', 'kunjungan'];

export const KEGIATAN_CATEGORIES = ACTIVITY_CATEGORIES.filter((c) =>
  KEGIATAN_CATEGORY_VALUES.includes(c.value),
);

/** Satu agenda/kegiatan pada Kalender Kegiatan Kecamatan. */
export interface Activity {
  id: number;
  title: string;
  description?: string;
  category: ActivityCategory;
  /** Tanggal ISO YYYY-MM-DD. */
  start_date: string;
  end_date?: string;
  all_day: boolean;
  /** Agenda tahunan (ulang tahun, libur/peringatan tetap) — berulang tiap tahun. */
  recurring?: boolean;
  start_time?: string;
  end_time?: string;
  location?: string;
  /** Data tambahan JSON (mis. ulang tahun: jabatan, unit, seksi, atasan). */
  meta?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

/** Usulan agenda dari pengguna biasa untuk Kalender Kegiatan. */
export interface CalendarSuggestion {
  id: number;
  title: string;
  description?: string;
  category?: ActivityCategory | string;
  proposed_date?: string;
  proposed_time?: string;
  location?: string;
  suggested_by?: string;
  suggested_by_name?: string;
  status: string;
  created_at?: string;
}

/** Ringkasan ulang tahun pegawai pada satu bulan (untuk summary Kalender). */
export interface BirthdayEntry {
  name: string;
  origin: string;
  section: string;
  position: string;
  is_atasan: boolean;
  month: number;
  day: number;
}

export interface DashboardStats {
  news_total: number;
  news_published: number;
  news_draft: number;
  org_total: number;
  service_total: number;
  user_total: number;
  latest_news: News[];
}

// ---------------------------------------------------------------------------
// Kepegawaian — Kenaikan Gaji Berkala (KGB)
// ---------------------------------------------------------------------------

/** Jadwal KGB hasil perhitungan backend (paket kgb). */
export interface KGBSchedule {
  status: string; // PNS / PPPK
  period_years: number; // siklus (2 tahun)
  anchor_date: string; // ISO — dasar hitung
  anchor_source: 'kgb_last' | 'employee_tmt' | 'rank_tmt';
  /** true bila estimasi (TMT KGB terakhir belum tercatat). */
  estimated: boolean;
  next_date: string; // ISO — jadwal KGB berikutnya
  days_until: number;
  overdue: boolean;
  overdue_date?: string;
  upcoming: string[]; // 3 jadwal berikutnya
  requirements: string[];
  legal_basis: string[];
  notes: string[];
}

/** Respons GET /kepegawaian/kgb. */
export interface MyKGBResponse {
  schedule: KGBSchedule | null;
  reason?: string;
  profile?: EmployeeProfile;
}

/** Satu baris monitoring KGB pegawai (untuk Admin Kepegawaian). */
export interface EmployeeKGBRow {
  user_id: number;
  name: string;
  nip?: string;
  rank?: string;
  employee_status?: string;
  origin?: string;
  section?: string;
  job_title?: string;
  kgb_last_tmt?: string;
  schedule?: KGBSchedule | null;
  reason?: string;
}

/** Perkiraan jadwal Kenaikan Pangkat (KP) reguler. */
export interface KPSchedule {
  period_years: number;
  anchor_date: string; // TMT golongan (ISO)
  estimated: boolean;
  eligible_date: string; // tercapai 4 tahun MKG (ISO)
  next_date: string; // periode KP berikutnya (tanggal 1)
  days_until: number;
  overdue: boolean;
  current_rank?: string;
  next_rank?: string;
  at_ceiling: boolean;
  upcoming: string[];
  requirements: string[];
  legal_basis: string[];
  notes: string[];
}

/** Perhitungan Batas Usia Pensiun (BUP). */
export interface PensiunSchedule {
  bup_age: number;
  category: string;
  birth_date: string; // ISO
  pensiun_date: string; // TMT pensiun (ISO)
  age_now: number;
  days_until: number;
  months_until: number;
  retired: boolean;
  legal_basis: string[];
  notes: string[];
}

export interface MyKPResponse {
  schedule: KPSchedule | null;
  reason?: string;
  profile?: EmployeeProfile;
}

export interface MyPensiunResponse {
  schedule: PensiunSchedule | null;
  reason?: string;
  profile?: EmployeeProfile;
}

/** Satu baris monitoring KP pegawai. */
export interface EmployeeKPRow {
  user_id: number;
  name: string;
  nip?: string;
  rank?: string;
  employee_status?: string;
  origin?: string;
  job_title?: string;
  rank_tmt?: string;
  schedule?: KPSchedule | null;
  reason?: string;
}

/** Satu baris monitoring pensiun (BUP) pegawai. */
export interface EmployeePensiunRow {
  user_id: number;
  name: string;
  nip?: string;
  rank?: string;
  origin?: string;
  job_title?: string;
  schedule?: PensiunSchedule | null;
  reason?: string;
}

// ---------------------------------------------------------------------------
// Notifikasi internal
// ---------------------------------------------------------------------------
