/**
 * Batas jumlah gambar per berita (galeri).
 *
 * SATU-SATUNYA sumber kebenaran di frontend CMS — dipakai NewsImagesField
 * (tombol tambah, label hitungan) dan NewsFormPage (teks label). Nilainya
 * WAJIB sama dengan `maxNewsImages` pada backend/internal/handler/news.go;
 * bila backend lebih kecil, kelebihan gambar dipangkas diam-diam saat simpan.
 */
export const MAX_NEWS_IMAGES = 10;

export interface News {
  id: number;
  title: string;
  slug: string;
  content: string;
  summary: string;
  category: string;
  author: string;
  image_url?: string;
  /** Galeri gambar berita (hingga MAX_NEWS_IMAGES). Gambar pertama = utama (image_url). */
  images?: string[];
  /**
   * Teks alternatif (alt) tiap gambar galeri, SEJAJAR INDEKS dengan `images`.
   * Entri kosong berarti website publik memakai judul berita sebagai alt.
   *
   * Opsional agar aman terhadap berita lama (kolom `image_alts` bernilai NULL
   * pada seluruh baris yang sudah ada) dan terhadap backend yang belum
   * diperbarui — keduanya menghasilkan `undefined` di sini, bukan galat.
   */
  image_alts?: string[];
  /** Slug wilayah terkait berita (1 kecamatan + 8 kelurahan). Boleh lebih dari satu. */
  regions?: string[];
  /** Rasio tampil gambar berita di website publik. */
  aspect_ratio?: NewsAspectValue;
  is_published: boolean;
  is_pinned?: boolean;
  pin_order?: number;
  published_at: string;
  created_at?: string;
  updated_at?: string;
}

export const NEWS_CATEGORIES = [
  'pengumuman',
  'kegiatan',
  'pelayanan',
  'pembangunan',
  'pemberdayaan',
] as const;

// ---------------------------------------------------------------------------
// Taksonomi berita — wilayah & rasio gambar
// ---------------------------------------------------------------------------
// Cerminan dari backend/internal/model/news_taxonomy.go. Bila daftar di sini
// berubah, perbarui juga berkas Go tersebut (di SILITA maupun di backend
// publik tamalanreakec_web) serta tamalanreakec_web/frontend/src/lib/newsTaxonomy.ts.

/** Tingkat wilayah — dipakai untuk mengelompokkan pilihan di CMS. */
export type NewsRegionKind = 'kecamatan' | 'kelurahan';

export interface NewsRegion {
  /** Nilai tersimpan. Selaras dengan slug halaman publik /kelurahan/[slug]. */
  slug: string;
  label: string;
  kind: NewsRegionKind;
}

/** Daftar resmi wilayah Kecamatan Tamalanrea: 1 kecamatan + 8 kelurahan. */
export const NEWS_REGIONS: readonly NewsRegion[] = [
  { slug: 'kecamatan-tamalanrea', label: 'Kecamatan Tamalanrea', kind: 'kecamatan' },
  { slug: 'tamalanrea', label: 'Kelurahan Tamalanrea', kind: 'kelurahan' },
  { slug: 'tamalanrea-indah', label: 'Kelurahan Tamalanrea Indah', kind: 'kelurahan' },
  { slug: 'tamalanrea-jaya', label: 'Kelurahan Tamalanrea Jaya', kind: 'kelurahan' },
  { slug: 'buntusu', label: 'Kelurahan Buntusu', kind: 'kelurahan' },
  { slug: 'kapasa', label: 'Kelurahan Kapasa', kind: 'kelurahan' },
  { slug: 'kapasa-raya', label: 'Kelurahan Kapasa Raya', kind: 'kelurahan' },
  { slug: 'bira', label: 'Kelurahan Bira', kind: 'kelurahan' },
  { slug: 'parangloe', label: 'Kelurahan Parangloe', kind: 'kelurahan' },
] as const;

/** Cari label wilayah dari slug. Mengembalikan slug apa adanya bila tak dikenal. */
export function regionLabel(slug: string): string {
  return NEWS_REGIONS.find((r) => r.slug === slug)?.label ?? slug;
}

export type NewsAspectValue = '16:9' | '4:5' | '9:16';

export interface NewsAspectRatio {
  value: NewsAspectValue;
  label: string;
  /** Rasio numerik lebar/tinggi — dipakai cropper & CSS aspect-ratio. */
  width: number;
  height: number;
  hint: string;
}

/** Rasio bawaan untuk berita yang belum menyimpan pilihan (termasuk berita lama). */
export const DEFAULT_NEWS_ASPECT: NewsAspectValue = '16:9';

export const NEWS_ASPECT_RATIOS: readonly NewsAspectRatio[] = [
  {
    value: '16:9',
    label: 'Lanskap 16:9',
    width: 16,
    height: 9,
    hint: 'Rasio standar untuk sampul berita & tampilan desktop.',
  },
  {
    value: '4:5',
    label: 'Feed Instagram 4:5',
    width: 4,
    height: 5,
    hint: 'Setara 1080 × 1350 px — cocok untuk gambar yang juga diunggah ke Instagram.',
  },
  {
    value: '9:16',
    label: 'Potret 9:16',
    width: 9,
    height: 16,
    hint: 'Potret tinggi ala story/reels. Paling nyaman dibaca di ponsel.',
  },
] as const;

/** Ubah nilai rasio menjadi angka lebar/tinggi untuk cropper (mis. 16/9). */
export function aspectToNumber(value: string | undefined): number {
  const found = NEWS_ASPECT_RATIOS.find((a) => a.value === value);
  const fallback = NEWS_ASPECT_RATIOS[0];
  return found ? found.width / found.height : fallback.width / fallback.height;
}

/** Pastikan nilai rasio valid — jatuh ke default bila kosong/tak dikenal. */
export function normalizeAspect(value: string | undefined): NewsAspectValue {
  return NEWS_ASPECT_RATIOS.some((a) => a.value === value)
    ? (value as NewsAspectValue)
    : DEFAULT_NEWS_ASPECT;
}

export interface OrgMember {
  id: number;
  name: string;
  position: string;
  nip?: string;
  photo_url?: string;
  level: number;
  parent_id?: number | null;
  description?: string;
  order_no: number;
  /**
   * Kelompok jabatan eksplisit — lihat `lib/organization.ts`. Boleh kosong pada
   * data lama; kelompoknya lalu ditebak dari level & jabatan seperti dulu.
   */
  member_type?: string;
  children?: OrgMember[];
}

export interface ServiceItem {
  id: number;
  category_id: number;
  slug: string;
  title: string;
  requirements: string[];
  notes?: string[];
  estimate?: string;
  location?: string;
  order_no: number;
  is_active: boolean;
}

export interface ServiceCategory {
  id: number;
  slug: string;
  group: 'kecamatan' | 'kelurahan';
  title: string;
  description: string;
  icon: string;
  order_no: number;
  is_active: boolean;
  items: ServiceItem[];
}

export interface KontakSetting {
  address: string;
  phone: string;
  whatsapp_number: string;
  whatsapp_display: string;
  email: string;
  office_hours: { day: string; hours: string }[];
  monitoring_url: string;
  /** Gambar hero halaman Kontak (lanskap). */
  hero_image?: string;
}

/* -------------------------------------------------------------------------- */
/* Halaman Profil (website publik)                                            */
/* -------------------------------------------------------------------------- */

/**
 * Pasangan label–nilai. Dipakai untuk "Data Wilayah" (Luas wilayah → 31,84 km²)
 * dan "Batas Wilayah" (Utara → Kecamatan Biringkanaya). Bentuknya sengaja
 * generik supaya admin bebas menambah/menghapus baris tanpa perubahan kode.
 */
export interface ProfilFact {
  label: string;
  value: string;
}

/** Header halaman Profil (judul besar + kalimat pengantar di bawah breadcrumb). */
export interface ProfilHeroSetting {
  title: string;
  /** Bagian judul yang disorot gradient amber, mis. "Kecamatan Tamalanrea". */
  title_accent: string;
  subtitle: string;
}

/** Judul, badge, dan subjudul sebuah seksi — dipakai ulang oleh beberapa seksi. */
export interface ProfilSectionHeading {
  badge: string;
  title: string;
  subtitle: string;
}

/**
 * Kartu biru "Sejalan dengan Visi-Misi Wali Kota Makassar" di bawah kartu
 * Visi & Misi. Sebelumnya seluruh teksnya ditulis keras di komponen publik,
 * sehingga pergantian kepala daerah menuntut deploy ulang.
 */
export interface ProfilAlignmentSetting {
  /** Bila false, kartu tidak dirender di website publik. */
  enabled: boolean;
  title: string;
  /** Paragraf pembuka sebelum kutipan visi. */
  intro: string;
  /** Kutipan visi (ditampilkan bergaya tebal berwarna). */
  quote: string;
  /** Paragraf penjelas di bawah kutipan. */
  description: string;
  source_label: string;
  source_url: string;
}

/**
 * Seksi "Profil Wilayah" (narasi SEO + Data Wilayah + Batas Wilayah + tautan
 * kelurahan). Seluruh isinya kini dikelola dari CMS.
 */
export interface ProfilWilayahSetting {
  enabled: boolean;
  badge: string;
  title: string;
  /** Paragraf narasi; satu entri = satu paragraf <p>. */
  paragraphs: string[];
  facts_title: string;
  facts: ProfilFact[];
  boundaries_title: string;
  /** label = arah mata angin ("Utara"), value = wilayah yang berbatasan. */
  boundaries: ProfilFact[];
  kelurahan_title: string;
}

/** Kartu Visi & kartu Misi — judulnya pun bisa disesuaikan admin. */
export interface ProfilVisiMisiSetting {
  visi_title: string;
  misi_title: string;
}

export interface ProfilSetting {
  visi: string;
  misi: string[];
  catatan?: string;
  /** Gambar hero halaman Profil (lanskap). */
  hero_image?: string;
  /** Bagian di bawah ini opsional demi kompatibilitas mundur data lama. */
  hero?: ProfilHeroSetting;
  visi_misi?: ProfilVisiMisiSetting;
  alignment?: ProfilAlignmentSetting;
  wilayah?: ProfilWilayahSetting;
  /** Judul seksi bagan Struktur Organisasi. */
  organisasi?: ProfilSectionHeading;
  /** Judul seksi grid Kantor Kelurahan. */
  kelurahan_section?: ProfilSectionHeading;
}

/** Konten halaman Berita (website publik) — saat ini hanya gambar hero. */
export interface BeritaSetting {
  hero_image?: string;
}

/** Konten halaman Layanan (website publik) — saat ini hanya gambar hero. */
export interface LayananSetting {
  hero_image?: string;
}

/**
 * Satu Standar Pelayanan (SP) sesuai format Permenpan/PermenWalikota:
 * komponen penyampaian layanan (service delivery) + komponen pengelolaan
 * internal (manufacturing).
 */
export interface StandarPelayananService {
  id: string;
  title: string;
  // --- Service delivery ---
  persyaratan: string[];
  prosedur: string[];
  jangka_waktu: string;
  biaya: string;
  produk: string;
  pengaduan: string[];
  // --- Manufacturing (pengelolaan internal) ---
  dasar_hukum: string[];
  kompetensi: string[];
  pengawasan: string[];
  sarana: string[];
  jumlah_pelaksana: string;
  jaminan_pelayanan: string[];
  jaminan_keamanan: string[];
  evaluasi: string[];
}

export interface StandarPelayananSetting {
  /** Nomor & tanggal keputusan camat, dsb. */
  keputusan?: string;
  intro?: string;
  services: StandarPelayananService[];
  /** URL berkas PDF Standar Pelayanan (unduhan). */
  pdf_url?: string;
}

/** Maklumat Pelayanan — pernyataan komitmen resmi + berkas PDF unduhan. */
export interface MaklumatSetting {
  intro: string;
  commitments: string[];
  place: string;
  signer_title: string;
  signer_name: string;
  signer_meta?: string;
  /** URL berkas PDF Maklumat (unduhan dari website publik). */
  pdf_url?: string;
}

/**
 * Kode Etik Pelayanan ASN — tampil di halaman Layanan website publik
 * (setting `kode_etik`).
 */
export interface KodeEtikSetting {
  /** Judul section, mis. "Kode Etik Pelayanan". */
  title: string;
  /** Paragraf pengantar di bawah judul. */
  description: string;
  /** Judul di dalam kartu, mis. "Kode Etik Pegawai Aparatur Sipil Negara". */
  heading: string;
  /** Butir-butir kode etik, ditampilkan sebagai daftar bernomor. */
  items: string[];
  /** URL berkas PDF resmi (tampil & unduh). Kosong = tombol disembunyikan. */
  pdf_url?: string;
}

/**
 * Laporan Survei Kepuasan Masyarakat — tampil di halaman Berita website
 * publik (setting `skm`).
 */
export interface SkmSetting {
  title: string;
  description: string;
  /** Judul laporan, mis. "Laporan Semester II Tahun 2025". */
  report_title: string;
  /** Narasi laporan. Kata "{responden}" diganti jumlah responden bila ada. */
  report_body: string;
  /** Nilai konversi SKM (0–100), mis. "90.25". Disimpan sebagai teks agar format apa adanya. */
  nilai_konversi: string;
  /** Nilai indeks (0–4), mis. "3.61". */
  nilai_indeks: string;
  /** Predikat mutu pelayanan, mis. "Sangat Baik". */
  mutu: string;
  /** Jumlah responden survei. */
  responden: string;
  /** Unsur dengan nilai tertinggi. */
  unsur_tertinggi: string[];
  /** Unsur yang masih perlu ditingkatkan. */
  unsur_terendah: string[];
  /** URL berkas PDF laporan (tampil & unduh). Kosong = tombol disembunyikan. */
  pdf_url?: string;
}

/**
 * Satu jenis sampah pada panduan pemilahan (organik, anorganik, B3, residu).
 */
export interface JenisSampah {
  /** Kunci internal untuk memilih warna & ikon di website (organik|anorganik|b3|residu). */
  key: 'organik' | 'anorganik' | 'b3' | 'residu';
  label: string;
  /** Penjelasan jenis sampah sesuai Instruksi Wali Kota. */
  description: string;
  /** Contoh konkret, mis. "sisa makanan", "botol plastik". */
  examples: string[];
  /** Cara pengolahan yang diwajibkan untuk jenis ini. */
  handling: string;
}

/** Satu lampiran dokumen (Instruksi/Surat Edaran) beserta labelnya. */
export interface DokumenLampiran {
  label: string;
  url: string;
}

/**
 * Satu titik Bank Sampah Unit (BSU) di wilayah Kecamatan Tamalanrea.
 *
 * Hanya `id`, `name`, dan `kelurahan` yang wajib — sisanya dilengkapi admin
 * bertahap dan disembunyikan otomatis di website publik bila kosong.
 */
export interface BankSampahUnit {
  /** ID stabil (dipakai sebagai key React & acuan penyuntingan). */
  id: string;
  name: string;
  /** Slug kelurahan — WAJIB salah satu dari NEWS_REGIONS berjenis 'kelurahan'. */
  kelurahan: string;
  address?: string;
  /** Nomor RT, mis. "001". Sebagian titik tidak punya RT — biarkan kosong. */
  rt?: string;
  /** Nomor RW, mis. "005". */
  rw?: string;
  /** Nama koordinator/pengelola BSU. */
  manager?: string;
  /** Nomor telepon/WhatsApp pengelola. */
  phone?: string;
  /** Koordinat Google Maps. Disimpan sebagai teks agar format admin apa adanya. */
  map_lat?: string;
  map_lng?: string;
  /** Tautan Maps kustom — menimpa tautan hasil koordinat bila diisi. */
  map_url?: string;
}

/**
 * Direktori Bank Sampah Unit (BSU) — setting `bank_sampah`, dikelola lewat
 * submenu Berita → Bank Sampah dan ditampilkan pada halaman Berita website
 * publik.
 *
 * Berdiri sendiri, terpisah dari `pemilahan_sampah`: daftarnya berubah jauh
 * lebih sering daripada panduan pemilahan, dan setiap penyimpanan setting
 * menimpa seluruh dokumen JSON-nya.
 */
export interface BankSampahSetting {
  /** Judul bagian di website publik, mis. "Direktori Bank Sampah". */
  title: string;
  /** Paragraf pengantar di bawah judul. */
  description: string;
  /** Titik BSU seluruh kelurahan. Kosong = bagian disembunyikan di website. */
  units: BankSampahUnit[];
}

/**
 * Panduan Gerakan Pemilahan Sampah — tampil di halaman Berita website publik
 * (setting `pemilahan_sampah`). Disusun mengikuti Instruksi Wali Kota Makassar
 * Nomor 1 dan Nomor 3 Tahun 2026.
 */
export interface PemilahanSampahSetting {
  title: string;
  description: string;
  /** Teks sorotan tenggat, mis. "Mulai 1 Agustus 2026". */
  deadline_badge: string;
  /** Kalimat tenggat yang ditonjolkan di kartu peringatan. */
  deadline_text: string;
  /** Empat jenis sampah beserta cara pengolahannya. */
  jenis: JenisSampah[];
  /** Judul bagian kewajiban. */
  kewajiban_title: string;
  /** Butir kewajiban bagi ASN, RT/RW, dan pelaku usaha. */
  kewajiban: string[];
  /** Judul bagian sanksi. */
  sanksi_title: string;
  /** Keterangan sanksi atas pelanggaran. */
  sanksi_text: string;
  /** Dasar hukum yang dirujuk. */
  dasar_hukum: string[];
  /**
   * WARISAN — direktori BSU kini punya setting sendiri (`bank_sampah`,
   * submenu Berita → Bank Sampah). Ketiga field di bawah hanya dibaca sekali
   * untuk memigrasi dokumen lama, lalu tidak lagi ditulis. Jangan dipakai
   * untuk fitur baru.
   */
  bank_sampah_title?: string;
  /** WARISAN — lihat `bank_sampah_title`. */
  bank_sampah_description?: string;
  /** WARISAN — lihat `bank_sampah_title`. */
  bank_sampah?: BankSampahUnit[];
  /** Lampiran PDF (Instruksi Wali Kota, Surat Edaran, dsb.). */
  dokumen: DokumenLampiran[];
}

/** Jenis media satu slide hero: gambar, video (mp4), atau video YouTube. */
export type HeroMediaType = 'image' | 'video' | 'youtube';

/**
 * Satu slide hero. `src` berisi URL gambar, URL video (mp4), atau URL/ID
 * YouTube tergantung `type`. Video & YouTube diputar tanpa suara dan dibatasi
 * durasinya (lihat MAX_HERO_CLIP_SECONDS di situs publik).
 */
export interface HeroSlide {
  type: HeroMediaType;
  src: string;
}

export interface BerandaHero {
  /** Slide media hero (gambar/video/youtube). Menggantikan `images`. */
  slides?: HeroSlide[];
  /** Kompatibilitas lama: daftar URL gambar. Dipakai bila `slides` kosong. */
  images: string[];
  badge: string;
  /**
   * Judul hero dengan markup ringan agar admin bisa menaruh garis bawah &
   * warna aksen pada kata mana saja (atau tidak sama sekali):
   *   [u]...[/u]  → garis bawah (aksen amber)
   *   [c]...[/c]  → warna aksen (gradien amber)
   * Mis. "Melayani Warga [u]dengan[/u] [c]Sepenuh Hati[/c]".
   * Bila kosong, judul disusun dari title_line1/title_highlight/title_line2.
   */
  title?: string;
  /** Kompatibilitas lama: judul 3 bagian (baris1 + kata bergaris bawah + aksen). */
  title_line1: string;
  title_highlight: string;
  title_line2: string;
  subtitle: string;
  cta_primary_label: string;
  cta_primary_href: string;
  cta_secondary_label: string;
  cta_secondary_href: string;
}

export interface BerandaNewsSection {
  title: string;
  subtitle: string;
}

export interface BerandaCommitmentItem {
  title: string;
  description: string;
}

export interface BerandaCommitments {
  badge: string;
  title: string;
  subtitle: string;
  items: BerandaCommitmentItem[];
}

export interface BerandaStatItem {
  label: string;
  value: number;
  suffix: string;
}

export interface BerandaStats {
  items: BerandaStatItem[];
}

export interface BerandaCta {
  title: string;
  subtitle: string;
  button_label: string;
  button_href: string;
}

export interface BerandaSetting {
  hero: BerandaHero;
  news_section: BerandaNewsSection;
  commitments: BerandaCommitments;
  stats: BerandaStats;
  cta: BerandaCta;
}

/** Satu Kantor Kelurahan: foto gedung & informasi lengkap kelurahan. */
export interface KelurahanOffice {
  id: string;
  /** Slug URL halaman publik /kelurahan/[slug] (mis. "tamalanrea"). */
  slug?: string;
  name: string;
  lurah?: string;
  address?: string;
  postal_code?: string;
  phone?: string;
  email?: string;
  photo_url?: string;
  /** Deskripsi "Tentang Kelurahan" pada halaman detail publik. */
  description?: string;
  /** Titik koordinat Google Maps — dipakai untuk peta embed & tautan. */
  map_lat?: string;
  map_lng?: string;
  /** Tautan Google Maps kustom (opsional — menimpa tautan hasil koordinat). */
  map_url?: string;
  order_no: number;
}

export interface KelurahanSetting {
  offices: KelurahanOffice[];
}

export interface FooterLink {
  label: string;
  href: string;
}

export interface FooterSocial {
  facebook: string;
  instagram: string;
  tiktok: string;
  youtube: string;
}

export interface FooterSetting {
  about_text: string;
  social: FooterSocial;
  quick_links: FooterLink[];
  service_links: FooterLink[];
  copyright_text: string;
}

/* -------------------------------------------------------------------------- */
/* Tanya Jawab (FAQ) — halaman /faq website publik                            */
/* -------------------------------------------------------------------------- */

/**
 * Kategori pengelompokan pertanyaan. Nilainya bebas (string) agar admin bisa
 * menambah kategori baru tanpa perubahan kode; empat nilai di bawah hanyalah
 * saran yang ditawarkan di dropdown CMS.
 */
export const FAQ_CATEGORY_SUGGESTIONS = [
  'Lokasi & Jam',
  'Layanan',
  'Wilayah',
  'Kontak',
] as const;

export interface FaqItem {
  /** Pertanyaan — persis seperti yang diketikkan warga di Google. */
  question: string;
  /**
   * Jawaban. Kalimat PERTAMA sebaiknya sudah menjawab tuntas: bagian itulah
   * yang dikutip Google sebagai kotak jawaban di atas hasil pencarian.
   */
  answer: string;
  category: string;
  /** Urutan tampil dalam kategori (kecil = lebih dulu). */
  order_no: number;
  /**
   * Bila true, butir ini TIDAK ditampilkan di website publik dan tidak ikut
   * dikirim sebagai structured data FAQ ke Google. Berguna untuk menyiapkan
   * jawaban lebih dulu, atau menyembunyikan sementara informasi yang sedang
   * berubah — tanpa perlu menghapus teksnya.
   */
  hidden?: boolean;
}

export interface FaqSetting {
  title: string;
  description: string;
  items: FaqItem[];
  /** Gambar latar header halaman /faq (lanskap) — seragam dengan menu lain. */
  hero_image?: string;
}
