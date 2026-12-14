// Tipe Asisten Notifikasi (Srikandi & Lontara+ → WhatsApp).

export type AsistenSumber = 'srikandi' | 'lontara' | 'sistem';
export type KoneksiStatus = 'mati' | 'ok' | 'perlu_sambung' | 'galat';
export type ModeKirim = 'langsung' | 'berkala' | 'jadwal';

export interface AsistenSetting {
  aktif: boolean;
  /** Aktif tetapi pengiriman kabar WhatsApp ditahan sementara. */
  dijeda: boolean;
  srikandi_aktif: boolean;
  /** Daftarkan otomatis surat Srikandi baru ke Buku Surat + Kalender. */
  srikandi_auto_daftar: boolean;
  srikandi_interval: number;
  srikandi_akun: string;
  srikandi_tersambung_at: string | null;
  srikandi_password_at: string | null;
  srikandi_password_hari: number;
  srikandi_mfa_hari: number;
  srikandi_status: KoneksiStatus;
  srikandi_pesan: string;
  srikandi_cek_at: string | null;
  lontara_aktif: boolean;
  lontara_interval: number;
  lontara_url: string;
  lontara_email: string;
  lontara_kecamatan: string;
  lontara_kolom: string;
  lontara_status: KoneksiStatus;
  lontara_pesan: string;
  lontara_cek_at: string | null;
  kop_pesan: string;
  maks_item: number;
  jam_tenang_aktif: boolean;
  jam_tenang_mulai: string;
  jam_tenang_selesai: string;
  notif_internal: boolean;
  ai_aktif: boolean;
  ai_model: string;
  updated_at: string;
  srikandi_mode: ModeKirim;
  srikandi_kirim_tiap: number;
  srikandi_jadwal: string;
  srikandi_lampiran: boolean;
  srikandi_kirim_at: string | null;
  lontara_sumber: 'tugas' | 'tiket';
  lontara_mode: ModeKirim;
  lontara_kirim_tiap: number;
  lontara_jadwal: string;
  lontara_lampiran: boolean;
  lontara_maks_foto: number;
  lontara_update: boolean;
  lontara_update_tiap: number;
  lontara_kirim_at: string | null;
}

export interface LontaraKolom {
  id: number;
  judul: number;
  tag: number;
  skpd: number;
  status: number;
  prioritas: number;
  balasan: number;
  tanggal: number;
  kecamatan: number;
  kelurahan: number;
}

export interface WASession {
  state: 'off' | 'starting' | 'qr' | 'connecting' | 'connected' | 'logged_out' | 'banned' | 'error';
  lastError?: string;
  device?: string;
  phone?: string;
  name?: string;
  since?: string;
  qr?: string;
  qrExpires?: string;
}

export interface WAQueueResult {
  at: string;
  to: string;
  key?: string;
  ok: boolean;
  error?: string;
}

export interface WAQueue {
  pending: number;
  sent: number;
  failed: number;
  lastError?: string;
  lastHour: number;
  perHour: number;
  recent: WAQueueResult[];
}

export interface WAStatus {
  session: WASession;
  queue: WAQueue;
}

/** Tiket Lontara+ yang dipantau (halaman monitoring Lontara+). */
export interface LontaraTiket {
  id: string;
  judul: string;
  kategori?: string;
  kelurahan?: string;
  kecamatan?: string;
  status?: string;
  status_lama?: string;
  prioritas?: string;
  tanggal?: string;
  tautan?: string;
  diperbarui: string;
}

export interface WAGroup {
  id: string;
  name: string;
  members: number;
  adminsOnly: boolean;
  isAdmin: boolean;
  canSend: boolean;
}

export interface AsistenPenerima {
  id: number;
  nama: string;
  jenis: 'pribadi' | 'grup';
  sumber: AsistenSumber[];
  aktif: boolean;
  tujuan_samar: string;
  created_at: string;
}

/** Pratinjau singkat satu kabar yang belum dikirim. */
export interface AsistenKabarPreview {
  id: number;
  sumber: AsistenSumber;
  jenis: 'baru' | 'update';
  judul: string;
  dibuat_at: string;
  tautan?: string;
}

export interface AsistenOverview {
  setting: AsistenSetting;
  srikandi_tersambung: boolean;
  lontara_sandi_tersimpan: boolean;
  ai_key_tersimpan: boolean;
  lontara_kolom_bawaan: LontaraKolom;
  jatuh_tempo: { mfa: string | null; sandi: string | null };
  pengingat: string[];
  jam_tenang_sekarang: boolean;
  tertunda: Partial<Record<AsistenSumber, number>>;
  tertunda_items: AsistenKabarPreview[];
  penerima: AsistenPenerima[];
  wa: { enabled: boolean; status?: WAStatus; error?: string };
  template: Record<string, string>;
  template_bawaan: Record<string, string>;
  template_isian: Record<string, string[]>;
  kirim_berikutnya: { srikandi: string | null; lontara: string | null };
}

export interface AsistenHasilPeriksa {
  total: number;
  baru: number;
  update?: number;
  diluar?: number;
  baseline: boolean;
  contoh?: Record<string, unknown>[];
  galat?: string;
}

export interface AsistenLog {
  id: number;
  waktu: string;
  sumber: AsistenSumber;
  jenis: string;
  status: 'ok' | 'gagal' | 'info';
  ringkasan: string;
}

export interface AsistenKabar {
  id: number;
  sumber: AsistenSumber;
  jenis: 'baru' | 'update';
  ref_id: string;
  judul: string;
  terkirim: boolean;
  dibuat_at: string;
  kirim_at: string | null;
  catatan?: string;
}

export type AsistenConfigPayload = Partial<
  Pick<
    AsistenSetting,
    | 'aktif'
    | 'dijeda'
    | 'srikandi_aktif'
    | 'srikandi_auto_daftar'
    | 'srikandi_interval'
    | 'srikandi_akun'
    | 'srikandi_password_hari'
    | 'srikandi_mfa_hari'
    | 'lontara_aktif'
    | 'lontara_interval'
    | 'kop_pesan'
    | 'maks_item'
    | 'jam_tenang_aktif'
    | 'jam_tenang_mulai'
    | 'jam_tenang_selesai'
    | 'notif_internal'
    | 'ai_aktif'
    | 'ai_model'
    | 'srikandi_mode'
    | 'srikandi_kirim_tiap'
    | 'srikandi_jadwal'
    | 'srikandi_lampiran'
    | 'lontara_sumber'
    | 'lontara_mode'
    | 'lontara_kirim_tiap'
    | 'lontara_jadwal'
    | 'lontara_lampiran'
    | 'lontara_maks_foto'
    | 'lontara_update'
    | 'lontara_update_tiap'
  >
> & { srikandi_password_at?: string; ai_key?: string; template?: Record<string, string> };

export type BentukPratinjau = 'satuan' | 'gabungan' | 'update';

export interface PenerimaPayload {
  nama: string;
  jenis: 'pribadi' | 'grup';
  tujuan?: string;
  sumber: AsistenSumber[];
  aktif?: boolean;
}
