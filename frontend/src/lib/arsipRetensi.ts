// Utilitas countdown retensi arsip (JRA) — dihitung di sisi klien dari
// metadata arsip. Surat TIDAK berpindah status otomatis: bila jatuh tempo,
// barisnya di-highlight agar admin memindahkannya secara sadar.

import type { Surat } from '../types';

export interface RetensiInfo {
  /** Label countdown, mis. "1 th 2 bln lagi", "Lewat 3 bln", "Permanen". */
  label: string;
  /** true bila sudah jatuh tempo (perlu dipindah ke status berikutnya). */
  due: boolean;
  /** Status tujuan yang disarankan bila jatuh tempo. */
  nextLabel?: string;
}

/** Tambah n tahun ke sebuah tanggal. */
function addYears(d: Date, years: number): Date {
  const out = new Date(d);
  out.setFullYear(out.getFullYear() + years);
  return out;
}

/** Selisih dua tanggal → teks "X th Y bln" / "Z hari". */
function humanDiff(from: Date, to: Date): string {
  let months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (months <= 0) {
    const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000));
    return `${days} hari`;
  }
  const th = Math.floor(months / 12);
  const bln = months % 12;
  if (th > 0 && bln > 0) return `${th} th ${bln} bln`;
  if (th > 0) return `${th} th`;
  return `${bln} bln`;
}

/**
 * Menghitung countdown retensi sebuah surat/arsip sesuai statusnya.
 * - Arsip bernasib akhir PERMANEN (statis) → langsung berlabel "Permanen".
 * - Aktif: jatuh tempo = tanggal surat + retensi aktif → pindah Inaktif.
 * - Inaktif: jatuh tempo = tanggal inaktif + retensi inaktif → Usul Musnah/Serah.
 * - Status usul/final → tidak ada countdown.
 */
export function hitungRetensi(s: Surat): RetensiInfo {
  const status = s.status_arsip || 'aktif';

  if (status === 'dimusnahkan') return { label: 'Selesai (musnah)', due: false };
  if (status === 'diserahkan') return { label: 'Selesai (diserahkan)', due: false };
  if (status === 'usul_musnah') return { label: 'Menunggu Berita Acara', due: false, nextLabel: 'Dimusnahkan' };
  if (status === 'usul_serah') return { label: 'Menunggu Berita Acara', due: false, nextLabel: 'Diserahkan' };

  // Arsip permanen/statis — tidak dimusnahkan, diserahkan ke lembaga kearsipan.
  if (s.nasib_akhir === 'permanen' && status === 'aktif' && !s.retensi_aktif) {
    return { label: 'Permanen (statis)', due: false };
  }

  const now = new Date();
  const base = s.tanggal_surat ? new Date(s.tanggal_surat) : s.created_at ? new Date(s.created_at) : null;

  if (status === 'aktif') {
    if (!s.retensi_aktif || !base || Number.isNaN(base.getTime())) {
      return { label: s.nasib_akhir === 'permanen' ? 'Permanen (statis)' : 'Retensi belum diatur', due: false };
    }
    const dueAt = addYears(base, s.retensi_aktif);
    if (now >= dueAt) {
      return { label: `Lewat ${humanDiff(dueAt, now)}`, due: true, nextLabel: 'Inaktif' };
    }
    return { label: `${humanDiff(now, dueAt)} lagi`, due: false, nextLabel: 'Inaktif' };
  }

  // status === 'inaktif'
  const baseInaktif = s.tanggal_inaktif ? new Date(s.tanggal_inaktif) : base;
  if (!s.retensi_inaktif || !baseInaktif || Number.isNaN(baseInaktif.getTime())) {
    return { label: s.nasib_akhir === 'permanen' ? 'Permanen (statis)' : 'Retensi belum diatur', due: false };
  }
  const dueAt = addYears(baseInaktif, s.retensi_inaktif);
  const next = s.nasib_akhir === 'permanen' ? 'Usul Serah' : 'Usul Musnah';
  if (now >= dueAt) {
    return { label: `Lewat ${humanDiff(dueAt, now)}`, due: true, nextLabel: next };
  }
  return { label: `${humanDiff(now, dueAt)} lagi`, due: false, nextLabel: next };
}
