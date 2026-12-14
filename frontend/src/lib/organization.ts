// ============================================================================
// Pengelompokan anggota struktur organisasi — SATU sumber kebenaran.
// ----------------------------------------------------------------------------
// Bagan di website publik menampilkan lima kelompok: Camat, Sekretaris,
// Sub-bagian, Seksi (Kasi), dan Lurah. Sebelumnya kelompok itu DITEBAK dari
// teks jabatan (`position.startsWith('Lurah ')`) — aturan yang ditulis ulang
// di CMS maupun di website publik, dan peka terhadap huruf besar-kecil serta
// spasi. Jabatan "lurah Kapasa" atau "Lurah" tanpa spasi masuk kelompok yang
// keliru, dan admin tidak pernah diberi tahu.
//
// Kini kelompok disimpan eksplisit pada kolom `member_type`. Berkas ini
// menjadi satu-satunya tempat aturan itu didefinisikan di sisi CMS; berkas
// kembarannya ada di tamalanreakec_web/frontend/src/lib/organization.ts dan
// HARUS dijaga tetap sama.
// ============================================================================

import type { OrgMember } from '../types';

export const ORG_MEMBER_TYPES = [
  'camat',
  'sekretaris',
  'kasubag',
  'kasi',
  'lurah',
  'staf',
] as const;

export type OrgMemberType = (typeof ORG_MEMBER_TYPES)[number];

export const ORG_MEMBER_TYPE_LABELS: Record<OrgMemberType, string> = {
  camat: 'Camat',
  sekretaris: 'Sekretaris Camat',
  kasubag: 'Sub-bagian (Kasubag)',
  kasi: 'Seksi (Kasi)',
  lurah: 'Lurah',
  staf: 'Staf (belum tampil di bagan publik)',
};

/** Anggota apa pun yang punya cukup field untuk ditentukan kelompoknya. */
interface Classifiable {
  level: number;
  position: string;
  parent_id?: number | null;
  member_type?: string;
}

/**
 * Tentukan kelompok jabatan.
 *
 * `member_type` yang terisi selalu menang. Bila kosong (data yang dibuat
 * sebelum kolom ini ada), dipakai aturan tebakan LAMA agar tampilan tidak
 * berubah sebelum admin sempat menyunting satu per satu — hanya saja kini
 * pencocokan jabatan dilakukan tanpa peduli huruf besar-kecil dan spasi
 * berlebih, sehingga lebih jarang salah daripada versi sebelumnya.
 */
export function resolveMemberType(
  m: Classifiable,
  ctx: { camatId?: number; sekretarisId?: number },
): OrgMemberType {
  const explicit = (m.member_type ?? '').trim().toLowerCase();
  if ((ORG_MEMBER_TYPES as readonly string[]).includes(explicit)) {
    return explicit as OrgMemberType;
  }

  if (m.level === 1) return 'camat';
  if (m.level === 2) return 'sekretaris';
  if (m.level === 3) {
    if (/^lurah\b/i.test(m.position.trim())) return 'lurah';
    if (ctx.sekretarisId !== undefined && m.parent_id === ctx.sekretarisId) return 'kasubag';
    if (ctx.camatId !== undefined && m.parent_id === ctx.camatId) return 'kasi';
    return 'kasi';
  }
  return 'staf';
}

/** Konteks pengelompokan: siapa Camat & Sekretaris pada daftar ini. */
export function memberTypeContext(members: OrgMember[]): {
  camatId?: number;
  sekretarisId?: number;
} {
  return {
    camatId: members.find((m) => m.level === 1)?.id,
    sekretarisId: members.find((m) => m.level === 2)?.id,
  };
}

/**
 * Anggota yang TIDAK akan tampil pada bagan website publik.
 *
 * Bagan publik hanya merender lima kelompok di atas, masing-masing dengan satu
 * Camat dan satu Sekretaris. Anggota di luar pola itu tersimpan rapi di basis
 * data namun LENYAP dari bagan tanpa pesan apa pun — karena itu CMS
 * menampilkannya sebagai peringatan.
 */
export function findHiddenMembers(members: OrgMember[]): OrgMember[] {
  const ctx = memberTypeContext(members);
  return members.filter((m) => {
    const type = resolveMemberType(m, ctx);
    if (type === 'staf') return true;
    // Hanya satu Camat & satu Sekretaris yang dirender; sisanya terabaikan.
    if (type === 'camat') return m.id !== ctx.camatId;
    if (type === 'sekretaris') return m.id !== ctx.sekretarisId;
    // Kasubag/Kasi/Lurah wajib punya atasan, kalau tidak tak masuk kelompok mana pun.
    return m.parent_id === null || m.parent_id === undefined;
  });
}
