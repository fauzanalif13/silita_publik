export interface SuratKategoriKeyword {
  id: number;
  kategori_id: number;
  keyword: string;
  weight: number;
  source: 'seed' | 'learned';
}

/** Definisi satu form field dinamis milik kategori (sistem modular). */
export interface SuratFieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'date' | 'number' | 'select';
  options?: string[];
  required?: boolean;
  hint?: string;
}

/** Kategori surat + kamus kata kunci (bawaan/dipelajari) + field dinamis. */
export interface SuratKategori {
  id: number;
  nama: string;
  slug: string;
  deskripsi?: string;
  is_system: boolean;
  is_approved?: boolean;
  proposed_by?: string;
  /** Form field tambahan khusus kategori ini — form surat menyesuaikan otomatis. */
  fields?: SuratFieldDef[] | null;
  /** Default kearsipan kategori — autofill form surat (pola JRA). */
  default_klasifikasi_kode?: string;
  default_retensi_aktif?: number;
  default_retensi_inaktif?: number;
  default_nasib_akhir?: string;
  default_keamanan?: string;
  keywords?: SuratKategoriKeyword[];
  created_at?: string;
  updated_at?: string;
}

/** Satu surat masuk beserta hasil rekognisinya. */
export interface Surat {
  id: number;
  nomor: string;
  /** Arah surat: "masuk" (default) atau "keluar" (dari Buku Nomor Surat). */
  jenis?: 'masuk' | 'keluar';
  /** Tautan ke entri Buku Nomor Surat (khusus surat keluar otomatis). */
  letter_number_id?: number | null;
  perihal: string;
  asal_instansi: string;
  pengirim: string;
  tujuan: string;
  lampiran?: string;
  acara?: string;
  lokasi?: string;
  tanggal_surat?: string | null;
  tanggal_acara?: string | null;
  /** Jam acara "HH:MM" (opsional — agenda berjam di kalender). */
  jam_acara?: string;
  /** Metadata registrasi surat masuk (buku agenda). */
  tanggal_diterima?: string | null;
  sifat?: string;
  media?: string;
  ringkasan?: string;
  catatan?: string;
  disposisi_uker?: string;
  disposisi_seksi?: string;
  disposisi_staff?: string;
  disposisi_staff_id?: number | null;
  kategori_id?: number | null;
  kategori?: SuratKategori | null;
  /** Surat pengumuman/edaran — tampil sebagai Pengumuman, bukan agenda kalender. */
  is_pengumuman?: boolean;
  /** Nilai form field dinamis {key: value} sesuai skema kategori. */
  extra?: Record<string, string> | null;
  // ===== Metadata kearsipan (JRA & SKKAAD) =====
  klasifikasi_kode?: string;
  indeks_arsip?: string;
  tingkat_perkembangan?: string;
  jumlah_arsip?: number;
  satuan_arsip?: string;
  klasifikasi_keamanan?: string;
  retensi_aktif?: number;
  retensi_inaktif?: number;
  nasib_akhir?: string;
  status_arsip?: string;
  nomor_boks?: string;
  lokasi_simpan?: string;
  unit_pengolah?: string;
  tanggal_inaktif?: string | null;
  tanggal_penyusutan?: string | null;
  nomor_berita_acara?: string;
  file_url: string;
  file_name: string;
  extracted_text?: string;
  extract_method?: string;
  status: 'draft' | 'verified';
  uploaded_by?: string;
  created_at?: string;
  updated_at?: string;
}

/** Field hasil rekognisi otomatis (endpoint /surat-parse). */
export interface ParsedSuratFields {
  nomor: string;
  perihal: string;
  /** Sifat naskah hasil rekognisi ("Biasa", "Segera", …). */
  sifat: string;
  asal_instansi: string;
  pengirim: string;
  tujuan: string;
  lampiran: string;
  acara: string;
  lokasi: string;
  /** Jam acara hasil rekognisi, format "HH:MM". */
  jam_acara: string;
  tanggal_surat?: string | null;
  tanggal_acara?: string | null;
  confidence: Record<string, boolean>;
}

/** Respons endpoint rekognisi surat. */
export interface SuratParseResult {
  fields: ParsedSuratFields;
  /** false = berkas tersimpan namun isinya tidak terbaca otomatis. */
  read_ok?: boolean;
  suggested_kategori_id: number;
  suggested_score: number;
  /** Saran: perlakukan surat sebagai Pengumuman (tanpa tanggal kegiatan). */
  suggested_pengumuman?: boolean;
  /** Rekognisi pengarsipan otomatis: saran kode klasifikasi arsip. */
  suggested_klasifikasi_kode?: string;
  suggested_klasifikasi_score?: number;
  /** Default metadata kearsipan otomatis (pola JRA) dari kode tersarankan. */
  suggested_defaults?: {
    retensi_aktif: number;
    retensi_inaktif: number;
    nasib_akhir: string;
    klasifikasi_keamanan: string;
    tingkat_perkembangan: string;
    satuan_arsip: string;
  };
  file_url: string;
  file_name: string;
  extract_method: string;
  extracted_text: string;
}

/** Payload simpan surat (form terverifikasi). */
export interface SuratPayload {
  nomor: string;
  perihal: string;
  asal_instansi: string;
  pengirim: string;
  tujuan: string;
  lampiran: string;
  acara?: string;
  lokasi?: string;
  tanggal_surat?: string | null;
  tanggal_acara?: string | null;
  jam_acara?: string;
  tanggal_diterima?: string | null;
  sifat?: string;
  media?: string;
  ringkasan?: string;
  catatan?: string;
  disposisi_uker?: string;
  disposisi_seksi?: string;
  disposisi_staff?: string;
  disposisi_staff_id?: number | null;
  kategori_id?: number | null;
  kategori_baru?: string;
  is_pengumuman?: boolean;
  extra?: Record<string, string>;
  // Metadata kearsipan (status daur hidup diatur via endpoint /arsip)
  klasifikasi_kode?: string;
  indeks_arsip?: string;
  tingkat_perkembangan?: string;
  jumlah_arsip?: number;
  satuan_arsip?: string;
  klasifikasi_keamanan?: string;
  retensi_aktif?: number;
  retensi_inaktif?: number;
  nasib_akhir?: string;
  unit_pengolah?: string;
  lokasi_simpan?: string;
  file_url: string;
  file_name: string;
  extracted_text?: string;
  extract_method?: string;
  confidence?: Record<string, boolean>;
}

/** Payload kategori surat (nama + deskripsi + field dinamis + default arsip). */
export interface SuratKategoriPayload {
  nama: string;
  deskripsi?: string;
  fields?: SuratFieldDef[] | null;
  default_klasifikasi_kode?: string;
  default_retensi_aktif?: number;
  default_retensi_inaktif?: number;
  default_nasib_akhir?: string;
  default_keamanan?: string;
}

/** Opsi disposisi bertingkat: unit kerja → seksi/bagian → staf. */
export interface DisposisiStaff {
  id: number;
  name: string;
  position: string;
}
export interface DisposisiSeksi {
  nama: string;
  staff: DisposisiStaff[];
}
export interface DisposisiUker {
  nama: string;
  seksi: DisposisiSeksi[];
}
export interface DisposisiOptions {
  ukers: DisposisiUker[];
}


// ============================================================================
// Register surat PUBLIK (tanpa login) — /publik/surat-keluar & /publik/buku-surat
// ============================================================================

/**
 * Baris tabel publik Buku Surat Keluar.
 *
 * `file_url` kosong berarti berkas TIDAK dapat dibuka publik — entah belum
 * diunggah, atau sengaja dikecualikan (`dikecualikan: true`) karena surat
 * bersifat Rahasia/Terbatas. Pada kedua kasus itu tombol Detail dinonaktifkan
 * dan tidak ada modal yang terbuka.
 */
export interface PublicNomorRow {
  id: number;
  seq: number;
  seq_suffix?: string;
  nomor: string;
  jenis_naskah?: string;
  hal?: string;
  tujuan?: string;
  unit_pengolah?: string;
  sifat?: string;
  pemohon?: string;
  tanggal?: string;
  status: 'reserved' | 'used' | 'void';
  file_url?: string;
  file_name?: string;
  dikecualikan: boolean;
}

/** Satu surat masuk pada halaman publik /publik/surat-masuk. */
export interface PublicSuratMasukRow {
  id: number;
  nomor?: string;
  perihal?: string;
  asal_instansi?: string;
  acara?: string;
  lokasi?: string;
  jam_acara?: string;
  tanggal_surat?: string;
  tanggal_acara?: string;
  tanggal_diterima?: string;
  /** Tanggal pengelompokan (diterima → surat → registrasi). */
  tanggal: string;
  file_url?: string;
  file_name?: string;
}

/** Detail publik satu surat masuk. */
export interface PublicSuratMasukDetail {
  surat: PublicSuratMasukRow;
  ringkasan?: string;
}

/** Baris tabel publik Daftar Buku Surat (masuk & keluar). */
export interface PublicSuratRow {
  id: number;
  jenis: 'masuk' | 'keluar';
  nomor?: string;
  perihal?: string;
  asal_instansi?: string;
  tujuan?: string;
  kategori?: string;
  sifat?: string;
  tanggal_surat?: string;
  tanggal_diterima?: string;
  file_url?: string;
  file_name?: string;
  dikecualikan: boolean;
}
