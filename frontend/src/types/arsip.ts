// Tipe domain Kearsipan — kode klasifikasi (SE Setda Makassar 2026 /
// Permendagri 83/2022), daur hidup arsip dinamis & penyusutan
// (UU 43/2009, PP 28/2012, Permendagri 20/2024).

/** Satu kode klasifikasi arsip hierarkis, mis. 000.5.1. */
export interface ArsipKlasifikasi {
  id: number;
  kode: string;
  label: string;
  parent_kode?: string;
  level: number;
  is_seed: boolean;
}

/** Status daur hidup arsip dinamis. */
export type ArsipStatus =
  | 'aktif'
  | 'inaktif'
  | 'usul_musnah'
  | 'usul_serah'
  | 'dimusnahkan'
  | 'diserahkan';

export const ARSIP_STATUS_LABELS: Record<ArsipStatus, string> = {
  aktif: 'Aktif',
  inaktif: 'Inaktif',
  usul_musnah: 'Usul Musnah',
  usul_serah: 'Usul Serah',
  dimusnahkan: 'Dimusnahkan',
  diserahkan: 'Diserahkan',
};

/** Opsi enumerasi form kearsipan (GET /arsip-options). */
export interface ArsipOptions {
  status: { value: ArsipStatus; label: string }[];
  keamanan: string[];
  tingkat_perkembangan: string[];
  satuan: string[];
  nasib_akhir: { value: string; label: string }[];
  singkatan_kecamatan: string;
}

/** Ringkasan arsip (GET /arsip-summary). */
export interface ArsipSummary {
  counts: Partial<Record<ArsipStatus, number>>;
  due_aktif: number;
  due_inaktif: number;
}

/** Riwayat perubahan status arsip. */
export interface ArsipLog {
  id: number;
  surat_id: number;
  dari_status: string;
  ke_status: string;
  catatan?: string;
  oleh?: string;
  created_at: string;
}

/** Payload transisi status daur hidup arsip. */
export interface ArsipStatusPayload {
  ke: ArsipStatus;
  catatan?: string;
  nomor_boks?: string;
  lokasi_simpan?: string;
  nomor_berita_acara?: string;
  ids?: number[];
}

/** Jenis daftar arsip yang dapat diekspor ke Excel. */
export type ArsipExportJenis =
  | 'berkas'
  | 'usul_pindah'
  | 'usul_musnah'
  | 'usul_serah'
  | 'pemusnahan'
  | 'penyerahan';
