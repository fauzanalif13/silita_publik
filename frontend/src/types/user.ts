import type { Role } from './roles';
import { ROLE_PRIORITY } from './roles';

export const ASSIGNABLE_ROLES: Role[] = [
  'admin_website',
  'admin_surat',
  'admin_kepegawaian',
  'atasan',
  'admin',
  'superadmin',
];

/** Role utama (prioritas tertinggi) dari daftar role. */
export function primaryRole(roles?: Role[]): Role {
  if (!roles || roles.length === 0) return 'staff';
  return [...roles].sort((a, b) => ROLE_PRIORITY[b] - ROLE_PRIORITY[a])[0];
}

/** Data kepegawaian lengkap (relasi 1:1 dengan User), diimpor dari spreadsheet. */
export interface EmployeeProfile {
  user_id?: number;
  nip?: string;
  birth_place?: string;
  birth_date?: string;
  work_unit?: string;
  /** Asal penempatan: Kecamatan Tamalanrea / Kelurahan X. */
  origin?: string;
  /** Bagian / Seksi ringkas (mis. "Pemerintahan"). */
  section?: string;
  rank?: string;
  rank_tmt?: string;
  eselon?: string;
  job_title?: string;
  job_tmt?: string;
  employee_status?: string; // PNS / PPPK
  employee_tmt?: string;
  /** TMT Kenaikan Gaji Berkala terakhir (sesuai SK). Kosong = estimasi. */
  kgb_last_tmt?: string;
  service_years?: string;
  service_months?: string;
  gender?: string;
  religion?: string;
  marital_status?: string;
  education_first?: string;
  education_last?: string;
  askes?: string;
  npwp?: string;
  ktp?: string;
  address?: string;
  phone?: string;
  mobile?: string;
}

export interface User {
  id: number;
  username: string;
  name: string;
  email?: string;
  position?: string;
  photo_url?: string;
  /** Role utama (prioritas tertinggi) — untuk badge & kompatibilitas. */
  role: Role;
  /** Kumpulan role yang dipegang (multi-role, additive). */
  roles: Role[];
  is_active: boolean;
  /** Akun sistem (superadmin utama) — tidak bisa dihapus/dinonaktifkan */
  is_protected?: boolean;
  last_login_at?: string;
  created_at?: string;
  /** Data kepegawaian lengkap (di-preload pada detail & login). */
  profile?: EmployeeProfile;
}
