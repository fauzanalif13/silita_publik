// ============================================================================
// Tipe data bersama SILITA — memetakan response API backend Go
// ============================================================================

export type Role =
  | 'superadmin'
  | 'admin'
  | 'admin_website'
  | 'admin_surat'
  | 'admin_kepegawaian'
  | 'atasan'
  | 'staff';

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: 'Superadmin',
  admin: 'Admin',
  admin_website: 'Admin Website',
  admin_surat: 'Admin Kearsipan',
  admin_kepegawaian: 'Admin Kepegawaian',
  atasan: 'Atasan',
  staff: 'Staff',
};

/**
 * Deskripsi tiap role — dipakai pada form assign role (Manajemen Pengguna)
 * agar Superadmin paham "tanggung jawab" apa yang dibuka tiap role.
 */
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  superadmin: 'Akses penuh: seluruh menu + manajemen pengguna.',
  admin: 'Administrator umum (cadangan pengembangan).',
  admin_website: 'Mengelola konten website publik tamalanrea (berita, profil, layanan, dll).',
  admin_surat:
    'Mengelola Buku Surat (surat masuk & keluar), arsip & penyusutan, kategori, serta audit kearsipan ASKI.',
  admin_kepegawaian:
    'Mengelola modul Kepegawaian (monitoring KGB, TMT) & mengirim notifikasi internal ke pegawai.',
  atasan: 'Pejabat struktural (Camat, Sekcam, Kasubag, Kasi, Lurah).',
  staff: 'Status dasar setiap pegawai — akses menu umum.',
};

/** Prioritas role (tinggi → rendah) untuk menentukan role utama tampilan. */
export const ROLE_PRIORITY: Record<Role, number> = {
  superadmin: 100,
  admin: 80,
  admin_website: 60,
  admin_surat: 55,
  admin_kepegawaian: 50,
  atasan: 40,
  staff: 20,
};

/** Role yang boleh mengelola konten CMS website tamalanreakec */
export const CONTENT_ROLES: Role[] = ['superadmin', 'admin_website'];

/**
 * Role yang boleh mengelola modul Kearsipan (Admin Kearsipan).
 *
 * Nilai penyimpanannya tetap `admin_surat`: nama itu sudah tertanam di basis
 * data, pemeriksaan hak akses backend, dan token yang beredar. Yang berganti
 * hanyalah LABEL yang dilihat pengguna.
 */
export const SURAT_ROLES: Role[] = ['superadmin', 'admin_surat'];

/** Role yang boleh mengelola modul Kepegawaian & mengirim notifikasi. */
export const KEPEGAWAIAN_ROLES: Role[] = ['superadmin', 'admin_kepegawaian'];

