// ============================================================================
// Konten bawaan & normalisasi setting `profil` (halaman Profil website publik)
// ----------------------------------------------------------------------------
// Setting `profil` awalnya hanya menyimpan visi, misi, dan catatan. Seluruh
// bagian lain halaman Profil — header, kartu keselarasan visi-misi Wali Kota,
// seksi "Profil Wilayah" beserta Data Wilayah & Batas Wilayah, serta judul
// seksi Struktur Organisasi dan Kantor Kelurahan — masih ditulis keras di
// komponen React website publik, sehingga perubahan sekecil apa pun menuntut
// deploy ulang.
//
// Nilai di bawah adalah SALINAN PERSIS teks yang selama ini tampil, sehingga:
//   1. admin langsung melihat konten nyata saat pertama membuka form, dan
//   2. data lama (yang hanya punya visi/misi/catatan) tetap valid — bagian
//      yang belum ada diisi bawaan lewat `normalizeProfil`.
//
// Nilai yang sama di-mirror pada tamalanreakec_web/frontend/src/lib/settings.ts
// sebagai cadangan bila backend tak terjangkau.
// ============================================================================

import type {
  ProfilAlignmentSetting,
  ProfilHeroSetting,
  ProfilSectionHeading,
  ProfilSetting,
  ProfilVisiMisiSetting,
  ProfilWilayahSetting,
} from '../types';

export const DEFAULT_PROFIL_HERO: ProfilHeroSetting = {
  title: 'Profil',
  title_accent: 'Kecamatan Tamalanrea',
  subtitle:
    'Mengenal lebih dekat struktur organisasi, visi, misi, dan komitmen pelayanan aparatur Pemerintah Kecamatan Tamalanrea Kota Makassar.',
};

export const DEFAULT_PROFIL_VISI_MISI: ProfilVisiMisiSetting = {
  visi_title: 'Visi',
  misi_title: 'Misi',
};

export const DEFAULT_PROFIL_ALIGNMENT: ProfilAlignmentSetting = {
  enabled: true,
  title: 'Sejalan dengan Visi-Misi Wali Kota Makassar 2026',
  intro:
    'Visi dan misi Kecamatan Tamalanrea mendukung visi Pemerintah Kota Makassar di bawah Wali Kota Munafri Arifuddin dan Wakil Wali Kota Aliyah Mustika Ilham (periode 2025–2030):',
  quote: 'MULIA — Makassar Unggul, Inklusif, Aman, dan Berkelanjutan.',
  description:
    'Visi MULIA dijabarkan ke dalam tujuh misi strategis, mencakup penguatan daya saing ekonomi dan lapangan kerja, peningkatan kualitas SDM dan pelayanan dasar, pemerataan infrastruktur dan tata ruang, pengembangan inovasi serta seni budaya dan pariwisata, tata kelola pemerintahan yang baik, layanan inklusif bagi perempuan, anak, disabilitas, dan pemuda, serta pelestarian lingkungan dan mitigasi bencana.',
  source_label: 'Sumber: Visi & Misi Pemerintah Kota Makassar',
  source_url: 'https://makassarkota.go.id/visi-dan-misi/',
};

export const DEFAULT_PROFIL_WILAYAH: ProfilWilayahSetting = {
  enabled: true,
  badge: 'Profil Wilayah',
  title: 'Tentang Kecamatan Tamalanrea',
  paragraphs: [
    'Kecamatan Tamalanrea adalah salah satu kecamatan di Kota Makassar, Provinsi Sulawesi Selatan. Wilayahnya terletak di bagian utara kota dengan luas 31,84 km², menjadikannya salah satu kecamatan terluas di Kota Makassar. Kecamatan Tamalanrea membawahi 8 kelurahan dan dihuni sekitar 117 ribu jiwa.',
    'Nama Tamalanrea berasal dari bahasa Makassar yang berarti "tidak pernah lelah". Nama tersebut diberikan oleh Dg. Nuntung, yang saat itu menjabat sebagai Camat Biringkanaya. Kecamatan Tamalanrea resmi terbentuk pada tahun 1998 sebagai hasil pemekaran wilayah Kecamatan Biringkanaya.',
    'Kecamatan Tamalanrea dikenal sebagai kawasan pendidikan Kota Makassar. Kampus utama Universitas Hasanuddin berada di wilayah ini, tepatnya di Kelurahan Tamalanrea Indah, bersama belasan perguruan tinggi lain. Selain itu wilayah Tamalanrea juga mencakup kawasan industri di sekitar Kelurahan Kapasa serta permukiman padat Bumi Tamalanrea Permai (BTP).',
    'Kantor Kecamatan Tamalanrea berada di Jl. Perintis Kemerdekaan KM. 10, Kota Makassar, dan melayani administrasi kependudukan, surat keterangan, serta rekomendasi bagi warga di seluruh kelurahan.',
  ],
  facts_title: 'Data Wilayah Kecamatan Tamalanrea',
  facts: [
    { label: 'Luas wilayah', value: '31,84 km²' },
    { label: 'Jumlah kelurahan', value: '8 kelurahan' },
    { label: 'Kode pos', value: '90241 – 90245' },
    { label: 'Terbentuk', value: 'Tahun 1998' },
    { label: 'Kota', value: 'Makassar, Sulawesi Selatan' },
    { label: 'Arti nama', value: '"Tidak pernah lelah" (bahasa Makassar)' },
  ],
  boundaries_title: 'Batas Wilayah',
  boundaries: [
    { label: 'Utara', value: 'Kecamatan Biringkanaya' },
    { label: 'Timur', value: 'Kecamatan Biringkanaya' },
    { label: 'Selatan', value: 'Kecamatan Panakkukang' },
    { label: 'Barat', value: 'Selat Makassar' },
  ],
  kelurahan_title: '8 Kelurahan di Kecamatan Tamalanrea',
};

export const DEFAULT_PROFIL_ORGANISASI: ProfilSectionHeading = {
  badge: 'Aparatur Kecamatan',
  title: 'Struktur Organisasi',
  subtitle:
    'Aparatur Pemerintah Kecamatan Tamalanrea yang berdedikasi tinggi dalam memberikan pelayanan terbaik kepada masyarakat.',
};

export const DEFAULT_PROFIL_KELURAHAN_SECTION: ProfilSectionHeading = {
  badge: '8 Kelurahan',
  title: 'Kantor Kelurahan',
  subtitle:
    'Klik salah satu kelurahan untuk melihat informasi lengkap: deskripsi, alamat, peta lokasi, dan kontak.',
};

export const DEFAULT_PROFIL: ProfilSetting = {
  visi:
    'Terwujudnya Kecamatan Tamalanrea sebagai pusat pelayanan publik yang modern, transparan, dan berkualitas menuju Makassar Kota Dunia.',
  misi: [
    'Memberikan pelayanan administrasi yang cepat, mudah, dan transparan kepada masyarakat.',
    'Mengoptimalkan pemanfaatan teknologi informasi (digitalisasi) dalam pelayanan publik.',
    'Mendorong partisipasi masyarakat dalam pembangunan wilayah dan menjaga ketertiban umum.',
    'Meningkatkan profesionalitas dan integritas aparatur kecamatan.',
    'Memperkuat sinergi dengan kelurahan dan instansi terkait di Kota Makassar.',
  ],
  catatan: 'Sejalan dengan Visi-Misi Wali Kota Makassar 2026.',
  hero_image: '',
  hero: DEFAULT_PROFIL_HERO,
  visi_misi: DEFAULT_PROFIL_VISI_MISI,
  alignment: DEFAULT_PROFIL_ALIGNMENT,
  wilayah: DEFAULT_PROFIL_WILAYAH,
  organisasi: DEFAULT_PROFIL_ORGANISASI,
  kelurahan_section: DEFAULT_PROFIL_KELURAHAN_SECTION,
};

/**
 * Lengkapi data yang dibaca dari API dengan nilai bawaan.
 *
 * Data lama hanya memuat `visi`, `misi`, `catatan`, dan `hero_image`; tanpa
 * pelengkapan ini form akan menampilkan field kosong dan — begitu disimpan —
 * MENGHAPUS konten yang selama ini tampil di website publik. Jadi fungsi ini
 * bukan sekadar kenyamanan, tetapi pengaman terhadap kehilangan konten.
 */
export function normalizeProfil(value?: Partial<ProfilSetting> | null): ProfilSetting {
  const v = value ?? {};
  return {
    visi: v.visi?.trim() ? v.visi : DEFAULT_PROFIL.visi,
    misi: v.misi?.length ? v.misi : DEFAULT_PROFIL.misi,
    catatan: v.catatan ?? DEFAULT_PROFIL.catatan,
    hero_image: v.hero_image ?? '',
    hero: { ...DEFAULT_PROFIL_HERO, ...(v.hero ?? {}) },
    visi_misi: { ...DEFAULT_PROFIL_VISI_MISI, ...(v.visi_misi ?? {}) },
    alignment: { ...DEFAULT_PROFIL_ALIGNMENT, ...(v.alignment ?? {}) },
    wilayah: {
      ...DEFAULT_PROFIL_WILAYAH,
      ...(v.wilayah ?? {}),
      // Array tidak boleh di-spread dangkal: bila admin sengaja mengosongkan
      // daftar, hormati pilihannya — hanya isi bawaan bila field belum ada.
      paragraphs: v.wilayah?.paragraphs ?? DEFAULT_PROFIL_WILAYAH.paragraphs,
      facts: v.wilayah?.facts ?? DEFAULT_PROFIL_WILAYAH.facts,
      boundaries: v.wilayah?.boundaries ?? DEFAULT_PROFIL_WILAYAH.boundaries,
    },
    organisasi: { ...DEFAULT_PROFIL_ORGANISASI, ...(v.organisasi ?? {}) },
    kelurahan_section: {
      ...DEFAULT_PROFIL_KELURAHAN_SECTION,
      ...(v.kelurahan_section ?? {}),
    },
  };
}

/** Buang spasi berlebih & butir kosong sebelum menyimpan ke API. */
export function cleanProfil(value: ProfilSetting): ProfilSetting {
  const trimList = (items: string[]) => items.map((s) => s.trim()).filter(Boolean);
  const trimPairs = (items: { label: string; value: string }[]) =>
    items
      .map((p) => ({ label: p.label.trim(), value: p.value.trim() }))
      .filter((p) => p.label !== '' || p.value !== '');

  return {
    ...value,
    visi: value.visi.trim(),
    misi: trimList(value.misi),
    catatan: value.catatan?.trim() ?? '',
    hero: {
      title: value.hero?.title.trim() ?? '',
      title_accent: value.hero?.title_accent.trim() ?? '',
      subtitle: value.hero?.subtitle.trim() ?? '',
    },
    visi_misi: {
      visi_title: value.visi_misi?.visi_title.trim() || DEFAULT_PROFIL_VISI_MISI.visi_title,
      misi_title: value.visi_misi?.misi_title.trim() || DEFAULT_PROFIL_VISI_MISI.misi_title,
    },
    alignment: value.alignment && {
      ...value.alignment,
      title: value.alignment.title.trim(),
      intro: value.alignment.intro.trim(),
      quote: value.alignment.quote.trim(),
      description: value.alignment.description.trim(),
      source_label: value.alignment.source_label.trim(),
      source_url: value.alignment.source_url.trim(),
    },
    wilayah: value.wilayah && {
      ...value.wilayah,
      badge: value.wilayah.badge.trim(),
      title: value.wilayah.title.trim(),
      paragraphs: trimList(value.wilayah.paragraphs),
      facts_title: value.wilayah.facts_title.trim(),
      facts: trimPairs(value.wilayah.facts),
      boundaries_title: value.wilayah.boundaries_title.trim(),
      boundaries: trimPairs(value.wilayah.boundaries),
      kelurahan_title: value.wilayah.kelurahan_title.trim(),
    },
  };
}
