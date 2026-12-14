// ============================================================================
// BANK SAMPAH — direktori titik Bank Sampah Unit (BSU) Kecamatan Tamalanrea
// ----------------------------------------------------------------------------
// Satu berkas untuk SEMUA logika direktori bank sampah: isi bawaan,
// normalisasi, pengelompokan per kelurahan, dan pembentukan tautan Maps.
//
// Sejak 2026 direktori ini berdiri sendiri pada setting `bank_sampah`, terpisah
// dari panduan `pemilahan_sampah`. Alasannya: isinya (59 titik, 8 kelurahan)
// jauh lebih sering berubah daripada panduannya, dan menyimpan keduanya dalam
// satu dokumen JSON berarti setiap penyuntingan direktori menimpa seluruh
// panduan — sumber bentrok antar-admin. Field `bank_sampah*` pada
// `pemilahan_sampah` dipertahankan sebagai warisan untuk migrasi otomatis.
//
// Kelurahan mengacu pada slug NEWS_REGIONS — satu-satunya daftar wilayah resmi
// di aplikasi ini. Menambah/mengubah kelurahan cukup dilakukan di sana.
// ============================================================================

import {
  NEWS_REGIONS,
  regionLabel,
  type BankSampahSetting,
  type BankSampahUnit,
} from '../types';

/** Judul & pengantar bawaan bagian direktori pada website publik. */
export const DEFAULT_BANK_SAMPAH_TITLE = 'Direktori Bank Sampah';
export const DEFAULT_BANK_SAMPAH_DESCRIPTION =
  'Titik Bank Sampah Unit (BSU) tempat warga menyetorkan sampah anorganik bernilai ekonomi, ' +
  'bersumber dari Daftar Bank Sampah Unit (BSU) 2026 Kecamatan Tamalanrea. ' +
  'Pilih kelurahan untuk melihat daftar titiknya.';

/**
 * 59 titik BSU Kecamatan Tamalanrea sesuai Daftar Bank Sampah Unit (BSU) 2026
 * yang diterbitkan Kecamatan Tamalanrea.
 *
 * Urutan larik mengikuti urutan kelurahan pada daftar resmi. Tampilan publik
 * maupun CMS mengelompokkannya ulang per kelurahan mengikuti urutan
 * NEWS_REGIONS, jadi urutan di sini tidak menentukan tata letak halaman.
 *
 * Catatan data:
 *   • Daftar resmi menyebut "60 bank sampah", tetapi BSU Cinta Damai
 *     (Kel. Tamalanrea) tercantum dua kali dengan isi identik. Di sini dimuat
 *     sekali saja, sehingga jumlah titik uniknya 59.
 *   • Kolom yang pada daftar resmi kosong (mis. RW di Buntusu, alamat BSU
 *     Sehati) sengaja tidak diisi — bagian tersebut disembunyikan otomatis di
 *     website, dan admin dapat melengkapinya lewat CMS.
 *
 * Dipakai sebagai isi awal saat setting `bank_sampah` belum pernah disimpan.
 */
export const DEFAULT_BANK_SAMPAH: BankSampahUnit[] = [
  // --- Kelurahan Bira (6 titik) ---
  {
    id: 'bira-mulia-bersama',
    name: 'Bank Sampah Mulia Bersama',
    kelurahan: 'bira',
    address: 'Jl. Prof. Dr. Ir. Sutami',
    rt: '005',
    rw: '001',
    manager: 'Muliyanti',
    phone: '',
  },
  {
    id: 'bira-beroangin',
    name: 'Bank Sampah Beroangin',
    kelurahan: 'bira',
    address: 'Jl. Abdullah Dg. Nojeng',
    rt: '003',
    rw: '003',
    manager: 'Saenab',
    phone: '',
  },
  {
    id: 'bira-batugaronggong',
    name: 'Bank Sampah Batugaronggong',
    kelurahan: 'bira',
    address: 'Jl. Bontojai',
    rt: '004',
    rw: '003',
    manager: 'Hj. Darmawati',
    phone: '',
  },
  {
    id: 'bira-mattoanging',
    name: 'Bank Sampah Mattoanging',
    kelurahan: 'bira',
    address: 'Jl. Mattoanging III',
    rt: '003',
    rw: '004',
    manager: 'H. Saharuddin',
    phone: '',
  },
  {
    id: 'bira-tunas-harapan',
    name: 'Bank Sampah Tunas Harapan',
    kelurahan: 'bira',
    address: 'Jl. Mula Baru',
    rt: '003',
    rw: '005',
    manager: 'Ir. H. Muh Saleh',
    phone: '',
  },
  {
    id: 'bira-ikal-bersinar',
    name: 'Bank Sampah Ikal Bersinar',
    kelurahan: 'bira',
    address: 'Lantebung',
    rt: '003',
    rw: '006',
    manager: 'Sahrul Saputra',
    phone: '',
  },

  // --- Kelurahan Tamalanrea Indah (6 titik) ---
  {
    id: 'tamalanrea-indah-taman-indah-23',
    name: 'Bank Sampah Taman Indah 23',
    kelurahan: 'tamalanrea-indah',
    address: 'Btn Hamzy Blok O No. 16',
    rt: '001',
    rw: '003',
    manager: 'Andi Nurhayati',
    phone: '',
  },
  {
    id: 'tamalanrea-indah-berkah',
    name: 'Bank Sampah Berkah',
    kelurahan: 'tamalanrea-indah',
    address: 'Btn Antara Blok B3 No. 3',
    rt: '001',
    rw: '004',
    manager: 'Hj. Diana Ramli, SE',
    phone: '',
  },
  {
    id: 'tamalanrea-indah-melati',
    name: 'Bank Sampah Melati',
    kelurahan: 'tamalanrea-indah',
    address: 'Btn Antara Blok C 11 No. 8',
    rt: '003',
    rw: '004',
    manager: 'Laela Suraedah Efendi',
    phone: '',
  },
  {
    id: 'tamalanrea-indah-mata-sehat',
    name: 'Bank Sampah Mata Sehat',
    kelurahan: 'tamalanrea-indah',
    address: 'Jl. Lingkar Barat Tallasa City',
    rt: '004',
    rw: '007',
    manager: 'Fitria Fatimah',
    phone: '',
  },
  {
    id: 'tamalanrea-indah-kemapertika',
    name: 'Bank Sampah Kemapertika',
    kelurahan: 'tamalanrea-indah',
    address: 'Jl. Perintis Kemerdekaan 9',
    rw: '008',
    manager: 'Suriani',
    phone: '',
  },
  {
    id: 'tamalanrea-indah-mawar-51',
    name: 'Bank Sampah Mawar 51',
    kelurahan: 'tamalanrea-indah',
    address: 'Komp. Perum Citra Setya',
    rt: '005',
    rw: '002',
    manager: 'Salgawati Syam',
    phone: '',
  },

  // --- Kelurahan Tamalanrea (11 titik) ---
  {
    id: 'tamalanrea-bontoramba-bersinar',
    name: 'Bank Sampah Bontoramba Bersinar',
    kelurahan: 'tamalanrea',
    address: 'Jl. P. Kemerdekaan 18 Lr. 10 No. 15',
    rt: '005',
    rw: '001',
    manager: 'Rahmawati',
    phone: '',
  },
  {
    id: 'tamalanrea-bersatu-tamalanrea',
    name: 'Bank Sampah Bersatu Tamalanrea',
    kelurahan: 'tamalanrea',
    address: 'Jl. Perintis Kemerdekaan 11 Lr. 9',
    rt: '001',
    rw: '003',
    manager: 'Dahlia',
    phone: '',
  },
  {
    id: 'tamalanrea-hidayah-geneva',
    name: 'Bank Sampah Hidayah Geneva',
    kelurahan: 'tamalanrea',
    address: 'Bontoramba',
    rt: '003',
    rw: '001',
    manager: 'Suarni',
    phone: '',
  },
  {
    id: 'tamalanrea-dewi-sri-lucerne',
    name: 'Bank Sampah Dewi Sri Lucerne',
    kelurahan: 'tamalanrea',
    address: 'Kompleks Wesabbe Blok A 4',
    rt: '001',
    rw: '005',
    manager: 'Asria Rahman',
    phone: '',
  },
  {
    id: 'tamalanrea-cokro-indah',
    name: 'Bank Sampah Cokro Indah',
    kelurahan: 'tamalanrea',
    address: 'Jl. Perintis Kemerdekaan 12',
    rt: '003',
    rw: '004',
    manager: 'Basir Hamzah',
    phone: '',
  },
  {
    id: 'tamalanrea-bahagia',
    name: 'Bank Sampah Bahagia',
    kelurahan: 'tamalanrea',
    address: 'Jl. Kebahagiaan Utara 2 No. A/233',
    rt: '001',
    rw: '007',
    manager: 'Hj. Mangindara',
    phone: '',
  },
  {
    id: 'tamalanrea-al-bayan',
    name: 'Bank Sampah Al Bayan',
    kelurahan: 'tamalanrea',
    address: 'Jl. Tamalanrea Raya Poros Btp No. 26',
    rw: '008',
    manager: 'Habib Abdul Latif, S.PD',
    phone: '',
  },
  {
    id: 'tamalanrea-wakunsar',
    name: 'Bank Sampah Wakunsar',
    kelurahan: 'tamalanrea',
    address: 'Tamalanrea',
    rt: '002',
    rw: '006',
    manager: 'Wahyuddin',
    phone: '',
  },
  {
    id: 'tamalanrea-cinta-damai',
    name: 'Bank Sampah Cinta Damai',
    kelurahan: 'tamalanrea',
    address: 'Btp Blok M',
    rt: '006',
    rw: '008',
    manager: 'Hj. Wati Pata',
    phone: '',
  },
  {
    id: 'tamalanrea-kejayaan-indah',
    name: 'Bank Sampah Kejayaan Indah',
    kelurahan: 'tamalanrea',
    address: 'Btp Blok L, Lapangan Balla Ronda',
    rt: '007',
    rw: '009',
    manager: 'Fatmawati',
    phone: '',
  },
  {
    id: 'tamalanrea-asera',
    name: 'Bank Sampah Asera',
    kelurahan: 'tamalanrea',
    address: 'Kejayaan Utara 4',
    rt: '006',
    rw: '009',
    manager: 'Mustamal',
    phone: '',
  },

  // --- Kelurahan Tamalanrea Jaya (13 titik) ---
  {
    id: 'tamalanrea-jaya-sahabat',
    name: 'Bank Sampah Sahabat',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Bung Lr. 9 No. 4',
    rt: '001',
    rw: '001',
    manager: 'Iskandar Sani',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-borong-taipa',
    name: 'Bank Sampah Borong Taipa',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Perintis Kemerdekaan IV No. 32',
    rt: '002',
    rw: '002',
    manager: 'Henny Silviany Arifin',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-mandiri',
    name: 'Bank Sampah Mandiri',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Perintis Kemerdekaan 8 Lr. 2',
    rt: '003',
    rw: '003',
    manager: 'Siti Aisyah Teha',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-waskita',
    name: 'Bank Sampah Waskita',
    kelurahan: 'tamalanrea-jaya',
    address: 'Asrama Griya P. Kemerdekaan 8',
    rt: '003',
    rw: '003',
    manager: 'Fitri Mitha Angreyni',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-karakter-unhas',
    name: 'Bank Sampah Karakter Unhas',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Prof. Mattulada Perdos',
    rt: '004',
    rw: '004',
    manager: 'Nancy R Batara',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-kaveleri',
    name: 'Bank Sampah Kaveleri',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Asrama Yonkav',
    rt: '005',
    rw: '005',
    manager: 'Saudi',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-jama-bercahaya',
    name: 'Bank Sampah Jama Bercahaya',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Tamabasa II No. 14',
    rt: '006',
    rw: '006',
    manager: 'Dewi Nirwanti',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-kampar-bersinar',
    name: 'Bank Sampah Kampar Bersinar',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Muh Ilyas Kampung Parang',
    rt: '006',
    rw: '006',
    manager: 'Nurdewi',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-gemesapalas',
    name: 'Bank Sampah Gemesapalas',
    kelurahan: 'tamalanrea-jaya',
    address: 'Bumi Bung Permai No. A10/10',
    rt: '007',
    rw: '007',
    manager: 'Ramayana',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-sedekah',
    name: 'Bank Sampah Sedekah',
    kelurahan: 'tamalanrea-jaya',
    address: 'Komp. Perdos Unhas BG No. 36',
    rt: '008',
    rw: '008',
    manager: 'Andi Sarafah',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-panrita-hijau',
    name: 'Bank Sampah Panrita Hijau',
    kelurahan: 'tamalanrea-jaya',
    address: 'Komp. Perdos Unhas GB No. 18',
    rt: '009',
    rw: '009',
    manager: 'Andi Nur Hasanah',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-masagena',
    name: 'Bank Sampah Masagena',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Isaac Newton Perdos Unhas',
    rt: '010',
    rw: '010',
    manager: 'Siti Zuryarti',
    phone: '',
  },
  {
    id: 'tamalanrea-jaya-barakka-berjaya',
    name: 'Bank Sampah Barakka Berjaya',
    kelurahan: 'tamalanrea-jaya',
    address: 'Jl. Al-Ikhlas No. 2 (Kantor Lurah)',
    manager: 'Nasaruddin',
    phone: '',
  },

  // --- Kelurahan Buntusu (8 titik) ---
  {
    id: 'buntusu-padaelo',
    name: 'Bank Sampah Padaelo',
    kelurahan: 'buntusu',
    address: 'Jl. Kerukunan 10 Timur Blok G',
    rt: '005',
    manager: 'Alamsyah',
    phone: '',
  },
  {
    id: 'buntusu-padaidi',
    name: 'Bank Sampah Padaidi',
    kelurahan: 'buntusu',
    address: 'Jl. Kesejahteraan Selatan Blok C',
    rt: '001',
    manager: 'Fatmawati Rachman',
    phone: '',
  },
  {
    id: 'buntusu-kesenangan-mandiri',
    name: 'Bank Sampah Kesenangan Mandiri',
    kelurahan: 'buntusu',
    address: 'Jl. Kesenangan Blok E',
    rt: '002',
    manager: 'Iwan Wahyudi',
    phone: '',
  },
  {
    id: 'buntusu-bersatu',
    name: 'Bank Sampah Bersatu',
    kelurahan: 'buntusu',
    address: 'Jl. Kedamaian Selatan Blok F',
    rt: '004',
    manager: 'Luluk Sriwilujeng',
    phone: '',
  },
  {
    id: 'buntusu-padat-karya',
    name: 'Bank Sampah Padat Karya',
    kelurahan: 'buntusu',
    address: 'Jl. Kejayaan 12 Timur X Blok I/185',
    rt: '004',
    manager: 'Mumun Romadiah',
    phone: '',
  },
  {
    id: 'buntusu-seroja',
    name: 'Bank Sampah Seroja',
    kelurahan: 'buntusu',
    address: 'Jl. Kejayaan Selatan Blok K',
    rt: '006',
    manager: 'Andi Emilda, SP',
    phone: '',
  },
  {
    id: 'buntusu-rukun-sejahtera',
    name: 'Bank Sampah Rukun Sejahtera',
    kelurahan: 'buntusu',
    address: 'Jl. Kerukunan 11 Timur Blok H Lama',
    rt: '008',
    manager: 'Idrus Maming',
    phone: '',
  },
  {
    id: 'buntusu-sahabat-bulaeng',
    name: 'Bank Sampah Sahabat Bulaeng',
    kelurahan: 'buntusu',
    address: 'Jl. Kerukunan Barat BTP Blok J',
    rt: '008',
    manager: 'Oti Triwahyuni',
    phone: '',
  },

  // --- Kelurahan Kapasa (7 titik) ---
  {
    id: 'kapasa-nti-ceria',
    name: 'Bank Sampah Nti Ceria',
    kelurahan: 'kapasa',
    address: 'Jl. Durian Nusa Tamalanrea Indah',
    rt: '001',
    rw: '001',
    manager: 'Hartadi',
    phone: '',
  },
  {
    id: 'kapasa-cemara',
    name: 'Bank Sampah Cemara',
    kelurahan: 'kapasa',
    address: 'Jl. Cemara',
    rt: '007',
    rw: '002',
    manager: 'M. Fajar',
    phone: '',
  },
  {
    id: 'kapasa-griya-alam-permai',
    name: 'Bank Sampah Griya Alam Permai',
    kelurahan: 'kapasa',
    address: 'Perum Griya Alam Permai',
    rt: '001',
    rw: '003',
    manager: 'Ahmadin',
    phone: '',
  },
  {
    id: 'kapasa-nur-yhala-bhakti',
    name: 'Bank Sampah Nur Yhala Bhakti',
    kelurahan: 'kapasa',
    address: 'Btn Tni AL',
    rt: '001',
    rw: '004',
    manager: 'Nurbaety R',
    phone: '',
  },
  {
    id: 'kapasa-azalea',
    name: 'Bank Sampah Azalea',
    kelurahan: 'kapasa',
    address: 'Jl. Biring Romang Lr. 8',
    rt: '004',
    rw: '005',
    manager: 'Nur Annisa',
    phone: '',
  },
  {
    id: 'kapasa-bahagia-bersama',
    name: 'Bank Sampah Bahagia Bersama',
    kelurahan: 'kapasa',
    address: 'Biring Romang Baru Lr. 3',
    rt: '002',
    rw: '006',
    manager: 'Masniah',
    phone: '',
  },
  {
    id: 'kapasa-sipakainge',
    name: 'Bank Sampah Sipakainge',
    kelurahan: 'kapasa',
    address: 'Jl. Biring Romang Baru Lr. 2',
    rt: '003',
    rw: '007',
    manager: 'Alimin Beddu',
    phone: '',
  },

  // --- Kelurahan Kapasa Raya (6 titik) ---
  {
    id: 'kapasa-raya-sipakalabbiri',
    name: 'Bank Sampah Sipakalabbiri',
    kelurahan: 'kapasa-raya',
    address: 'Jl. Kapasa Baru',
    rt: '006',
    rw: '006',
    manager: 'Nur Aisyah',
    phone: '',
  },
  {
    id: 'kapasa-raya-bontoloe',
    name: 'Bank Sampah Bontoloe',
    kelurahan: 'kapasa-raya',
    address: 'Jl. Bontoloe Lr. 3',
    rt: '002',
    rw: '007',
    manager: 'Fatimah',
    phone: '',
  },
  {
    id: 'kapasa-raya-resky-wahyu',
    name: 'Bank Sampah Resky Wahyu',
    kelurahan: 'kapasa-raya',
    address: 'Jl. Kapasa Baru',
    rt: '004',
    rw: '001',
    manager: 'Bahar Ali',
    phone: '',
  },
  {
    id: 'kapasa-raya-maju-sejahtera',
    name: 'Bank Sampah Maju Sejahtera',
    kelurahan: 'kapasa-raya',
    address: 'Jl. Kapasa Baru',
    rt: '002',
    rw: '002',
    manager: 'Abdul Maulid',
    phone: '',
  },
  {
    id: 'kapasa-raya-batudoang',
    name: 'Bank Sampah Batudoang',
    kelurahan: 'kapasa-raya',
    address: 'Jl. Batudoang I No. 8',
    rt: '003',
    rw: '003',
    manager: 'Abd. Hamid',
    phone: '',
  },
  {
    id: 'kapasa-raya-paraidi',
    name: 'Bank Sampah Paraidi',
    kelurahan: 'kapasa-raya',
    address: 'Jl. Bontoloe Lr. 9',
    rt: '002',
    rw: '005',
    manager: 'Kasmawati',
    phone: '',
  },

  // --- Kelurahan Parangloe (2 titik) ---
  {
    id: 'parangloe-sehati',
    name: 'Bank Sampah Sehati',
    kelurahan: 'parangloe',
    rt: '001',
    rw: '004',
    manager: 'Parawansah',
    phone: '',
  },
  {
    id: 'parangloe-buccu-alloa',
    name: 'Bank Sampah Buccu Alloa',
    kelurahan: 'parangloe',
    address: 'Bontoa Selatan',
    rt: '002',
    rw: '002',
    manager: 'Abd. Aziz',
    phone: '',
  },
];

/** Isi awal setting `bank_sampah` saat belum pernah disimpan admin. */
export const DEFAULT_BANK_SAMPAH_SETTING: BankSampahSetting = {
  title: DEFAULT_BANK_SAMPAH_TITLE,
  description: DEFAULT_BANK_SAMPAH_DESCRIPTION,
  units: DEFAULT_BANK_SAMPAH,
};

/**
 * Rapikan satu dokumen setting `bank_sampah` dari API.
 *
 * `site_settings.value` menerima JSON bebas, jadi field bisa hilang atau
 * bernilai `null`. Judul/pengantar kosong jatuh ke bawaan (bagian tanpa judul
 * terlihat rusak di website), sedangkan `units` kosong DIHORMATI sebagai
 * pilihan admin untuk menyembunyikan bagian ini.
 */
export function normalizeBankSampahSetting(raw: unknown): BankSampahSetting {
  const v = (raw ?? {}) as Partial<BankSampahSetting>;
  return {
    title: (v.title ?? '').trim() || DEFAULT_BANK_SAMPAH_TITLE,
    description: (v.description ?? '').trim() || DEFAULT_BANK_SAMPAH_DESCRIPTION,
    units: normalizeBankSampah(v.units),
  };
}

/** Satu kelurahan beserta titik BSU di dalamnya. */
export interface BankSampahGroup {
  /** Slug kelurahan, atau '' untuk titik yang belum diberi kelurahan. */
  slug: string;
  label: string;
  units: BankSampahUnit[];
}

/** Daftar slug kelurahan resmi, mengikuti urutan NEWS_REGIONS. */
export const KELURAHAN_SLUGS: readonly string[] = NEWS_REGIONS.filter(
  (r) => r.kind === 'kelurahan',
).map((r) => r.slug);

/**
 * Kelompokkan titik BSU per kelurahan, mengikuti urutan resmi NEWS_REGIONS.
 *
 * Kelurahan tanpa titik dihilangkan. Titik dengan kelurahan kosong atau tak
 * dikenal tetap dikembalikan pada grup terakhir "Belum berkelurahan" — data
 * admin tidak boleh hilang dari tampilan hanya karena slug-nya salah tulis.
 */
export function groupBankSampah(units: readonly BankSampahUnit[]): BankSampahGroup[] {
  const groups: BankSampahGroup[] = [];

  for (const slug of KELURAHAN_SLUGS) {
    const found = units.filter((u) => u.kelurahan === slug);
    if (found.length) groups.push({ slug, label: regionLabel(slug), units: found });
  }

  const orphans = units.filter((u) => !KELURAHAN_SLUGS.includes(u.kelurahan));
  if (orphans.length) groups.push({ slug: '', label: 'Belum berkelurahan', units: orphans });

  return groups;
}

/**
 * Bersihkan daftar BSU dari nilai yang tidak bisa dirender.
 *
 * `site_settings.value` menerima JSON bebas, jadi penyuntingan langsung di
 * database bisa menghasilkan `null`, field hilang, atau id ganda. Semuanya
 * dinormalisasi di sini sehingga komponen boleh berasumsi datanya utuh.
 */
export function normalizeBankSampah(raw: unknown): BankSampahUnit[] {
  if (!Array.isArray(raw)) return [];

  const seen = new Set<string>();
  /** Cari `bsu-N` pertama yang belum terpakai. */
  const nextFreeId = (): string => {
    let n = seen.size + 1;
    while (seen.has(`bsu-${n}`)) n += 1;
    return `bsu-${n}`;
  };

  return raw
    .filter((u): u is Partial<BankSampahUnit> => Boolean(u) && typeof u === 'object')
    .map((u) => {
      const name = (u.name ?? '').trim();
      // id kosong/ganda diberi pengganti agar key React tetap unik. Penggantinya
      // dicari sampai benar-benar bebas — memakai indeks larik saja bisa
      // bertabrakan dengan id `bsu-N` yang sudah ada di data.
      let id = (u.id ?? '').trim();
      if (!id || seen.has(id)) id = nextFreeId();
      seen.add(id);
      return {
        id,
        name,
        kelurahan: (u.kelurahan ?? '').trim(),
        address: (u.address ?? '').trim(),
        rt: (u.rt ?? '').trim(),
        rw: (u.rw ?? '').trim(),
        manager: (u.manager ?? '').trim(),
        phone: (u.phone ?? '').trim(),
        map_lat: (u.map_lat ?? '').trim(),
        map_lng: (u.map_lng ?? '').trim(),
        map_url: (u.map_url ?? '').trim(),
      };
    })
    // Titik tanpa nama tidak ada gunanya ditampilkan maupun disunting.
    .filter((u) => u.name !== '');
}

/** Buat id baru yang belum terpakai untuk titik BSU yang ditambahkan admin. */
export function newBankSampahId(existing: readonly BankSampahUnit[]): string {
  let n = existing.length + 1;
  const taken = new Set(existing.map((u) => u.id));
  while (taken.has(`bsu-${n}`)) n += 1;
  return `bsu-${n}`;
}
