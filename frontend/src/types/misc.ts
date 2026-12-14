import type { IconName } from '../components/icons';
import type { Role } from './roles';
import type { BriefingAnnouncement } from './letters';

export type NotifCategory = 'info' | 'penting' | 'kepegawaian' | 'agenda';
export type NotifTargetType = 'all' | 'role' | 'users';

/**
 * Metadata kategori notifikasi (label + ikon) untuk UI.
 *
 * `icon` menyimpan NAMA ikon, bukan emoji. Data tidak boleh mengimpor komponen
 * React, jadi yang disimpan hanya kuncinya; komponen penampil memanggil
 * `<Icon name={...} />` (lihat components/icons.tsx). Sebelumnya nilai ini
 * berupa emoji — bentuk & warnanya ditentukan font sistem, sehingga notifikasi
 * yang sama tampil berbeda di Android, iOS, dan Windows.
 */
export const NOTIF_CATEGORIES: { value: NotifCategory; label: string; icon: IconName }[] = [
  { value: 'info', label: 'Informasi', icon: 'info' },
  { value: 'penting', label: 'Penting', icon: 'alert' },
  { value: 'kepegawaian', label: 'Kepegawaian', icon: 'briefcase' },
  { value: 'agenda', label: 'Agenda', icon: 'calendar' },
];

/** Satu notifikasi internal (bentuk pengguna — dengan status baca). */
export interface Notification {
  id: number;
  title: string;
  body?: string;
  category: NotifCategory;
  target_type: NotifTargetType;
  target_role?: Role;
  target_user_ids?: number[];
  created_by: number;
  created_by_name?: string;
  created_at: string;
  is_read: boolean;
  read_at?: string;
}

/** Notifikasi pada halaman kelola (Admin) — dengan jumlah pembaca. */
export interface NotificationManageItem extends Omit<Notification, 'is_read' | 'read_at'> {
  read_count: number;
}

/** Format response standar backend SILITA */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message: string;
  error?: string;
  total?: number;
  page?: number;
  limit?: number;
}

// ============================================================================
// Briefing Kegiatan (WhatsApp) — task tambahan
// ============================================================================

/** Role yang boleh menyusun & menyalin pesan briefing. */
export const BRIEFING_ROLES: Role[] = ['superadmin', 'admin_surat', 'admin_kepegawaian'];

export interface BriefItem {
  id: number;
  title: string;
  category: string;
  start_date: string;
  end_date?: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  petugas?: string;
  description?: string;
}

export interface BriefDayGroup {
  date: string;
  label: string;
  items: BriefItem[];
}

export interface BriefSuratRingkas {
  id: number;
  nomor: string;
  perihal: string;
  asal_instansi: string;
  acara?: string;
  lokasi?: string;
  tanggal_acara?: string;
  jam_acara?: string;
  file_url?: string;
}

export interface BriefBirthday {
  name: string;
  position?: string;
  origin?: string;
  message: string;
}

export interface BriefingOverview {
  week_start: string;
  week_number: number;
  week_label: string;
  today: string;
  today_label: string;
  days: BriefDayGroup[];
  today_items: BriefItem[];
  changes: BriefItem[];
  new_surat: BriefSuratRingkas[];
  new_surat_week?: BriefSuratRingkas[];
  birthdays: BriefBirthday[];
  total_week: number;
  share_url: string;
  announcements?: BriefingAnnouncement[];
}

export interface BriefingMessages {
  weekly: string;
  daily: string;
  birthdays: BriefBirthday[];
  birthday_single: string;
  share_url: string;
  announcements?: BriefingAnnouncement[];
}

export interface PublicCalendarData {
  view: 'week' | 'month';
  title: string;
  week_start: string;
  from: string;
  to: string;
  activities: BriefItem[];
  new_surat?: BriefSuratRingkas[];
  announcements?: BriefingAnnouncement[];
  login_hint: string;
}

// ============================================================================
// Watermark & Absensi Acara Kegiatan
// ============================================================================

export type WatermarkPosition =
  | 'bottom-left'
  | 'bottom-right'
  | 'bottom-center'
  | 'top-left'
  | 'top-right';

export type WatermarkSize = 'small' | 'medium' | 'large';

/** Template watermark foto Absensi Acara Kegiatan (diatur Superadmin). */
export interface WatermarkSetting {
  /** Teks utama, mis. nama instansi. */
  text: string;
  /** Baris kedua opsional (mis. alamat/tagline). */
  subtext?: string;
  show_logo: boolean;
  /** Stempel otomatis tanggal & jam WITA. */
  show_datetime: boolean;
  /** Stempel otomatis lokasi/koordinat GPS. */
  show_location: boolean;
  /** Tampilkan nama acara/kegiatan yang diisi staf. */
  show_event: boolean;
  position: WatermarkPosition;
  size: WatermarkSize;
  /** Warna teks (hex). */
  color: string;
  /** Opasitas panel latar watermark (0..1). */
  bg_opacity: number;
}

// ============================================================================
// Dokumen Kantor non-surat (Fase 3 kearsipan)
// ============================================================================

/** Kategori (folder) dokumen kantor non-surat. */
export const DOC_CATEGORIES = [
  { value: 'sk', label: 'Surat Keputusan (SK)' },
  { value: 'mou', label: 'MoU / Kerja Sama' },
  { value: 'blanko', label: 'Blanko / Formulir' },
  { value: 'nota_dinas', label: 'Nota Dinas / Edaran' },
  { value: 'lainnya', label: 'Lainnya' },
] as const;

export interface OfficeDocumentVersion {
  id: number;
  document_id: number;
  version: number;
  file_url: string;
  file_name: string;
  note?: string;
  uploaded_by?: string;
  created_at: string;
}

export interface OfficeDocument {
  id: number;
  title: string;
  category: string;
  description?: string;
  /** Daftar role pemboleh akses (dipisah koma); kosong = semua. */
  access_roles?: string;
  current_version: number;
  file_url: string;
  file_name: string;
  uploaded_by?: string;
  created_at: string;
  updated_at: string;
  versions?: OfficeDocumentVersion[];
}

/** Payload simpan dokumen kantor. */
export interface OfficeDocumentPayload {
  title: string;
  category: string;
  description?: string;
  access_roles?: string[];
  file_url?: string;
  file_name?: string;
}

/** Satu catatan Eviden Hadir Acara (foto lokasi ter-watermark). */
export interface Attendance {
  id: number;
  event_name: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  note?: string;
  photo_url: string;
  taken_by: string;
  taken_by_name: string;
  taken_by_unit?: string;
  taken_at?: string;
  /** Status review admin (dibaca & dikonfirmasi valid). */
  reviewed?: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
  /** Kegiatan kalender yang dikonfirmasi dihadiri (bila ada). */
  activity_id?: number;
  confirmed_event?: string;
  created_at: string;
}

// ============================================================================
// Buku Nomor Surat
// ============================================================================
