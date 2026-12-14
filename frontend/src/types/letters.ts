import type { Role } from './roles';
import type { Surat } from './surat';

export type NomorStatus = 'reserved' | 'used' | 'void';

export interface LetterNumber {
  id: number;
  year: number;
  seq: number;
  seq_suffix?: string;
  nomor_lengkap: string;
  klasifikasi_kode?: string;
  klasifikasi_label?: string;
  jenis_naskah?: string;
  sifat?: string;
  hal?: string;
  tujuan?: string;
  unit_pengolah?: string;
  kode_unit?: string;
  keterangan?: string;
  /** Segmen kustom opsional yang disisipkan sebelum kode unit pada nomor. */
  kustom_nomor?: string;
  /** Metadata surat keluar (sejajar surat masuk) — diteruskan ke arsip. */
  kategori_id?: number | null;
  acara?: string;
  media?: string;
  status: NomorStatus;
  source: 'auto' | 'manual';
  requested_by_id: number;
  requested_by_name: string;
  surat_id?: number;
  surat?: Surat;
  tanggal: string;
  created_at: string;
  updated_at: string;
}

export interface NomorKlasifikasiOpt {
  kode: string;
  label: string;
}

export interface NomorOptions {
  kode_unit_default: string;
  jenis_naskah: string[];
  sifat: string[];
  klasifikasi: NomorKlasifikasiOpt[];
  status: string[];
}

// ============================================================================
// Cuti (Leave)
// ============================================================================

export type CutiStatus = 'pending' | 'approved' | 'rejected' | 'canceled';

export interface LeaveType {
  kode: string;
  label: string;
  deskripsi: string;
  deducts_annual: boolean;
  requires_file: boolean;
  max_days: number;
}

export interface LeaveRequest {
  id: number;
  user_id: number;
  user_name: string;
  nip?: string;
  jabatan?: string;
  unit_kerja?: string;
  jenis_cuti: string;
  start_date: string;
  end_date: string;
  days: number;
  year: number;
  reason?: string;
  address_during_leave?: string;
  phone?: string;
  supporting_file_url?: string;
  supporting_file_name?: string;
  status: CutiStatus;
  reviewed_by_id?: number;
  reviewed_by_name?: string;
  review_note?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface LeaveBalanceInfo {
  user_id: number;
  year: number;
  quota: number;
  carry_over: number;
  used: number;
  remaining: number;
  pending: number;
}

// ============================================================================
// Pengumuman & Arahan Briefing (manual + riwayat)
// ============================================================================

/** Role yang boleh mengelola pengumuman/arahan briefing. */
export const EDIT_BRIEFING_ROLES: Role[] = ['superadmin', 'admin_kepegawaian'];

export type AnnouncementKind = 'pengumuman' | 'arahan';

export interface BriefingAnnouncement {
  id: number;
  kind: AnnouncementKind;
  content: string;
  active: boolean;
  created_by_id: number;
  created_by_name: string;
  created_by_role?: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Penugasan dari surat masuk
// ============================================================================

/** Role yang boleh menetapkan petugas atas penugasan dari surat. */
export const ASSIGN_ROLES: Role[] = ['superadmin', 'admin_kepegawaian', 'atasan'];

export type AssignmentStatus = 'pending' | 'assigned';

export interface TaskAssignment {
  id: number;
  surat_id: number;
  nomor?: string;
  title: string;
  perihal?: string;
  asal_instansi?: string;
  event_date: string;
  lokasi?: string;
  status: AssignmentStatus;
  assigned_user_id?: number;
  assigned_user_name?: string;
  note?: string;
  assigned_by_id?: number;
  assigned_by_name?: string;
  assigned_at?: string;
  created_at: string;
  updated_at: string;
}

export interface StaffOption {
  id: number;
  name: string;
  position: string;
}

// ============================================================================
// Tiket Support
// ============================================================================

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high';
export type TicketCategory = 'bug' | 'feature' | 'account' | 'other';

export interface SupportTicket {
  id: number;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  description: string;
  status: TicketStatus;
  created_by_id: number;
  created_by_name: string;
  admin_note?: string;
  handled_by_id?: number;
  handled_by_name?: string;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
}

export interface SupportTicketPayload {
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  description: string;
}

export const TICKET_CATEGORY_LABEL: Record<TicketCategory, string> = {
  bug: 'Ada yang Error',
  feature: 'Usulan Fitur',
  account: 'Akun & Akses',
  other: 'Lainnya',
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Baru',
  in_progress: 'Ditangani',
  resolved: 'Selesai',
  closed: 'Ditutup',
};

export const TICKET_PRIORITY_LABEL: Record<TicketPriority, string> = {
  low: 'Rendah',
  normal: 'Normal',
  high: 'Tinggi',
};
