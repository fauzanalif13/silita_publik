// Tipe domain Audit Sistem Kearsipan Internal (ASKI) — formulir resmi ANRI
// untuk pengawasan kearsipan internal pada Unit Pengolah & Unit Kearsipan.
// Bentuknya mengikuti respons backend (internal/aski) agar tidak ada
// penerjemahan bentuk di tengah jalan.

/** Objek pengawasan. */
export type AskiUnit = 'up' | 'uk';

export const ASKI_UNIT_LABELS: Record<AskiUnit, string> = {
  up: 'Unit Pengolah',
  uk: 'Unit Kearsipan',
};

/** Skor baku per level (REFERENSI NILAI DAN LEVEL pada formulir). */
export const ASKI_SKOR_LEVEL = [0, 20, 50, 70, 100] as const;

/** Keterangan singkat tiap level — membantu auditor memilih dengan cepat. */
export const ASKI_LEVEL_KETERANGAN = [
  'Belum dilaksanakan',
  'Direncanakan / diusulkan',
  'Sebagian dilaksanakan',
  'Sebagian besar dilaksanakan',
  'Dilaksanakan seluruhnya',
] as const;

// ---------------------------------------------------------------------------
// Instrumen
// ---------------------------------------------------------------------------

export interface AskiOpsi {
  huruf: string;
  level: number;
  skor: number;
  teks: string;
  keterangan?: string;
}

/** Ketergantungan sebuah butir pada jawaban butir lain. */
export interface AskiSyaratButir {
  kode: string;
  opsi: string;
}

export interface AskiPernyataan {
  kode: string;
  no: number;
  teks: string;
  definisi?: string;
  dasar_hukum?: string;
  /** Pernyataan pendahulu YA/TIDAK — bila TIDAK, butir gugur dari penilaian. */
  prasyarat?: string;
  /** Butir bertanda "-" pada formulir resmi — tidak pernah dinilai. */
  tidak_dinilai?: boolean;
  berlaku_bila?: AskiSyaratButir;
  catatan_penilaian?: string;
  opsi: AskiOpsi[];
}

export interface AskiBagian {
  kode: string;
  nama: string;
  media: 'elektronik' | 'konvensional' | 'umum';
  pernyataan: AskiPernyataan[];
}

export interface AskiSubAspek {
  kode: string;
  nama: string;
  bobot: number;
  bobot_elektronik: number;
  bagian: AskiBagian[];
}

export interface AskiAspek {
  kode: string;
  nama: string;
  bobot: number;
  sub: AskiSubAspek[];
}

export interface AskiInstrumen {
  unit: AskiUnit;
  nama: string;
  judul: string;
  tahun: number;
  aspek: AskiAspek[];
}

// ---------------------------------------------------------------------------
// Dokumen audit
// ---------------------------------------------------------------------------

export type AskiStatus = 'draft' | 'final';

/** Bentuk bukti dukung: berkas unggahan, tautan luar, atau catatan tertulis. */
export type AskiBuktiJenis = 'berkas' | 'tautan' | 'catatan';

export const ASKI_BUKTI_LABELS: Record<AskiBuktiJenis, string> = {
  berkas: 'Berkas',
  tautan: 'Tautan',
  catatan: 'Catatan',
};

/** Satu bukti dukung sebuah butir. */
export interface AskiBukti {
  id: number;
  jawaban_id: number;
  jenis: AskiBuktiJenis;
  file_url?: string;
  file_name?: string;
  tautan?: string;
  keterangan?: string;
  judul?: string;
  nomor?: string;
  perihal?: string;
  tanggal_surat?: string;
  surat_id?: number;
  extract_method?: string;
  created_at: string;
}

/** Isian auditor untuk satu butir. */
export interface AskiJawaban {
  id: number;
  audit_id: number;
  kode_butir: string;
  /** -1 = belum dijawab. */
  level: number;
  opsi?: string;
  prasyarat_terpenuhi?: boolean;
  kondisi_faktual?: string;
  catatan_pengawas?: string;
  rekomendasi?: string;
  auto_level: number;
  auto_ringkasan?: string;
  auto_sumber?: AskiSumber;
  sumber_jawaban: 'otomatis' | 'manual';
  bukti?: AskiBukti[];
  diisi_oleh?: string;
}

/** Kepala dokumen audit sekaligus DATA UMUM formulir. */
export interface AskiAudit {
  id: number;
  unit: AskiUnit;
  tahun_pengawasan: number;
  nama_unit: string;
  masa_audit: number;
  kurun_tahun: number;
  /** Menyaring data yang dibaca rekognisi ke satu unit pengolah. */
  lingkup_unit_pengolah?: string;

  alamat_unit?: string;
  perangkat_daerah?: string;
  penanggung_jawab?: string;
  jumlah_arsiparis: number;
  jumlah_pengelola: number;
  volume_arsip_aktif?: string;
  arsip_terdaftar?: string;
  jumlah_pengguna: number;
  tahun_arsip_tertua: number;
  narahubung?: string;
  nomor_hp?: string;
  arsip_vital?: string;
  arsip_terjaga?: string;
  arsip_non_tekstual?: string;
  naskah_khas?: string;

  konvensional: boolean;
  sepenuhnya_konvensional: boolean;
  naskah_konvensional: boolean;

  nilai_akhir: number;
  predikat?: string;
  dijawab: number;
  total_butir: number;

  status: AskiStatus;
  catatan?: string;
  ditetapkan_at?: string;
  dibuat_oleh?: string;
  jawaban?: AskiJawaban[];
  created_at: string;
  updated_at: string;
}

/** Payload buat/ubah dokumen audit. */
export type AskiAuditPayload = Partial<
  Omit<AskiAudit, 'id' | 'jawaban' | 'created_at' | 'updated_at' | 'nilai_akhir' | 'predikat' | 'dijawab' | 'total_butir' | 'status'>
> & { unit: AskiUnit; nama_unit: string; tahun_pengawasan: number };

/** Payload simpan jawaban satu butir. */
export interface AskiJawabanPayload {
  kode_butir: string;
  level: number;
  prasyarat_terpenuhi?: boolean;
  kondisi_faktual?: string;
  catatan_pengawas?: string;
  rekomendasi?: string;
  sumber_jawaban?: 'otomatis' | 'manual';
}

// ---------------------------------------------------------------------------
// Rekapitulasi
// ---------------------------------------------------------------------------

export interface AskiNilaiSubAspek {
  kode: string;
  nama: string;
  nilai_standar: number;
  nilai: number;
  bobot: number;
  nilai_sub_aspek: number;
  jumlah_butir: number;
  jumlah_dijawab: number;
}

export interface AskiNilaiAspek {
  kode: string;
  nama: string;
  bobot: number;
  sub: AskiNilaiSubAspek[];
  nilai_aspek: number;
  nilai_standar: number;
  nilai: number;
}

export interface AskiRekapitulasi {
  aspek: AskiNilaiAspek[];
  nilai_akhir: number;
  predikat: string;
  jumlah_butir: number;
  jumlah_dijawab: number;
}

// ---------------------------------------------------------------------------
// Rekognisi otomatis
// ---------------------------------------------------------------------------

/** Asal usulan level sebuah butir. */
export type AskiSumber = 'otomatis' | 'manual' | 'data_kurang';

export interface AskiMetrik {
  label: string;
  nilai: string;
}

export interface AskiRekognisi {
  kode: string;
  /** -1 bila sistem tidak menyarankan level. */
  level: number;
  opsi?: string;
  sumber: AskiSumber;
  ringkasan: string;
  metrik?: AskiMetrik[];
  catatan?: string;
}

/** Angka kearsipan SILITA yang menjadi dasar rekognisi. */
export interface AskiFakta {
  masa_audit: number;
  kurun_tahun: number;
  lingkup?: string;
  surat_keluar: number;
  surat_keluar_berkas: number;
  surat_masuk: number;
  surat_masuk_tindak: number;
  sampel_naskah: number;
  sampel_sesuai: number;
  sampel_temuan?: string[];
  kriteria_masuk?: string[];
  kriteria_keluar?: string[];
  arsip_aktif: number;
  arsip_aktif_berkas: number;
  arsip_aktif_keamanan: number;
  arsip_aktif_dalam_retensi: number;
  arsip_aktif_permanen: number;
  arsip_aktif_alih_media: number;
  arsip_inaktif: number;
  arsip_inaktif_tertata: number;
  arsip_inaktif_lengkap: number;
  arsip_inaktif_keamanan: number;
  arsip_inaktif_dalam_retensi: number;
  arsip_inaktif_permanen: number;
  arsip_inaktif_alih_media: number;
  dipindahkan: number;
  tahun_pemindahan?: number[];
  dimusnahkan: number;
  tahun_pemusnahan?: number[];
  ba_pemusnahan: number;
  diserahkan: number;
  tahun_penyerahan?: number[];
  ba_penyerahan: number;
  daftar_arsip_tersedia: boolean;
}

export interface AskiRekognisiResponse {
  fakta: AskiFakta;
  rekognisi: Record<string, AskiRekognisi>;
  jumlah_otomatis: number;
  jumlah_manual: number;
}

/** Mengapa sebuah butir tidak ikut dinilai. */
export type AskiAlasanGugur = 'tidak_dinilai' | 'bagian' | 'prasyarat' | 'syarat_butir';

/**
 * Keadaan satu butir menurut backend. Aturan keberlakuan TIDAK ditiru di sisi
 * klien — daftar "butir belum terisi" membaca hasil ini agar tidak pernah
 * berbeda dari yang dihitung mesin penilaian.
 */
export interface AskiStatusButir {
  kode: string;
  berlaku: boolean;
  alasan?: AskiAlasanGugur;
  penjelasan?: string;
  dijawab: boolean;
  /** Butir berlaku yang baris prasyaratnya belum dijawab sama sekali. */
  butuh_prasyarat: boolean;
}

/** Respons GET /aski/:id. */
export interface AskiDetail {
  audit: AskiAudit;
  instrumen: AskiInstrumen;
  rekapitulasi: AskiRekapitulasi;
  keberlakuan: Record<string, AskiStatusButir>;
}

/** Pilihan lingkup audit (GET /aski-lingkup). */
export interface AskiLingkup {
  unit: { nama: string; jumlah_surat: number }[];
  surat_tanpa_unit: number;
}

/** Hasil rekognisi berkas bukti dukung (POST /aski-bukti-parse). */
export interface AskiBuktiParse {
  file_url: string;
  file_name: string;
  extract_method?: string;
  read_ok: boolean;
  nomor?: string;
  perihal?: string;
  tanggal_surat?: string;
  surat_id?: number;
}

/** Nada warna lencana per level — dipakai konsisten di seluruh halaman. */
export const ASKI_LEVEL_TONE: Record<number, 'error' | 'warning' | 'info' | 'success' | 'neutral'> = {
  0: 'error',
  1: 'warning',
  2: 'warning',
  3: 'info',
  4: 'success',
};

/** Nada warna predikat akhir. */
export function askiPredikatTone(nilai: number): 'success' | 'info' | 'warning' | 'error' {
  if (nilai > 80) return 'success';
  if (nilai > 60) return 'info';
  if (nilai > 30) return 'warning';
  return 'error';
}
