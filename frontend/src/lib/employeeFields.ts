// ============================================================================
// Metadata field kepegawaian — sumber tunggal untuk form pembuatan/pengubahan
// pengguna dan tampilan detail (Manajemen Pengguna). Menjaga agar label &
// urutan konsisten di seluruh UI (modular, DRY).
// ============================================================================

import type { EmployeeProfile } from '../types';

export type ProfileKey = keyof Omit<EmployeeProfile, 'user_id'>;

export interface ProfileField {
  key: ProfileKey;
  label: string;
  /** Field alamat/keterangan panjang → tampil selebar penuh. */
  full?: boolean;
  /** Bila diisi, field dirender sebagai dropdown (select) pada form. */
  options?: readonly string[];
}

/** Pilihan asal penempatan (Kecamatan + 8 Kelurahan se-Tamalanrea). */
export const ORIGIN_OPTIONS = [
  'Kecamatan Tamalanrea',
  'Kelurahan Tamalanrea',
  'Kelurahan Tamalanrea Indah',
  'Kelurahan Tamalanrea Jaya',
  'Kelurahan Buntusu',
  'Kelurahan Kapasa',
  'Kelurahan Kapasa Raya',
  'Kelurahan Bira',
  'Kelurahan Parangloe',
] as const;

/** Pilihan Bagian / Seksi ringkas. */
export const SECTION_OPTIONS = [
  'Pimpinan',
  'Sekretariat',
  'Perencanaan & Keuangan',
  'Umum & Kepegawaian',
  'Pemerintahan',
  'Ketentraman & Ketertiban Umum',
  'Perekonomian & Pembangunan',
  'Pemberdayaan Masyarakat',
  'Pengelolaan Kebersihan & Pertamanan',
  'Lainnya',
] as const;

export interface ProfileGroup {
  title: string;
  fields: ProfileField[];
}

/** Kelompok field kepegawaian, sesuai kolom spreadsheet DATA PEGAWAI. */
export const PROFILE_GROUPS: ProfileGroup[] = [
  {
    title: 'Data Kepegawaian',
    fields: [
      { key: 'nip', label: 'NIP' },
      { key: 'employee_status', label: 'Status Pegawai' },
      { key: 'rank', label: 'Golongan / Pangkat' },
      { key: 'rank_tmt', label: 'TMT Golongan' },
      { key: 'eselon', label: 'Eselon' },
      { key: 'origin', label: 'Asal / Penempatan', options: ORIGIN_OPTIONS },
      { key: 'section', label: 'Bagian / Seksi', options: SECTION_OPTIONS },
      { key: 'job_title', label: 'Nama Jabatan' },
      { key: 'job_tmt', label: 'TMT Jabatan' },
      { key: 'work_unit', label: 'Unit Kerja (lengkap)', full: true },
      { key: 'employee_tmt', label: 'TMT Pegawai' },
      { key: 'kgb_last_tmt', label: 'TMT KGB Terakhir' },
      { key: 'service_years', label: 'Masa Kerja (Tahun)' },
      { key: 'service_months', label: 'Masa Kerja (Bulan)' },
    ],
  },
  {
    title: 'Data Pribadi',
    fields: [
      { key: 'birth_place', label: 'Tempat Lahir' },
      { key: 'birth_date', label: 'Tanggal Lahir' },
      { key: 'gender', label: 'Jenis Kelamin' },
      { key: 'religion', label: 'Agama' },
      { key: 'marital_status', label: 'Status Perkawinan' },
      { key: 'education_first', label: 'Pendidikan Awal' },
      { key: 'education_last', label: 'Pendidikan Akhir' },
    ],
  },
  {
    title: 'Kontak & Identitas',
    fields: [
      { key: 'phone', label: 'Telepon' },
      { key: 'mobile', label: 'HP / WhatsApp' },
      { key: 'ktp', label: 'No. KTP' },
      { key: 'npwp', label: 'No. NPWP' },
      { key: 'askes', label: 'No. Askes / BPJS' },
      { key: 'address', label: 'Alamat Rumah', full: true },
    ],
  },
];

/** Semua field profil (rata) — untuk inisialisasi state form. */
export const ALL_PROFILE_FIELDS: ProfileField[] = PROFILE_GROUPS.flatMap((g) => g.fields);

/** Bangun objek profil kosong (semua string kosong). */
export function emptyProfile(): Record<ProfileKey, string> {
  return Object.fromEntries(ALL_PROFILE_FIELDS.map((f) => [f.key, ''])) as Record<
    ProfileKey,
    string
  >;
}

/** Salin nilai profil user (fallback string kosong) ke bentuk form. */
export function profileToForm(p?: EmployeeProfile): Record<ProfileKey, string> {
  const base = emptyProfile();
  if (!p) return base;
  for (const f of ALL_PROFILE_FIELDS) base[f.key] = (p[f.key] as string) ?? '';
  return base;
}
