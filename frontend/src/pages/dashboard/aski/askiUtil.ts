// ============================================================================
// Pembantu murni modul Audit Kearsipan — tanpa React & tanpa API, supaya mudah
// dipakai ulang dan diuji.
// ============================================================================

import type { AskiInstrumen, AskiPernyataan, AskiStatusButir } from '../../../types';

/** Id elemen DOM sebuah kartu butir — dipakai untuk menggulir ke butir. */
export const idButir = (kode: string) => `aski-butir-${kode.replace(/\./g, '-')}`;

/** Id elemen DOM sebuah seksi sub-aspek. */
export const idSub = (kode: string) => `aski-sub-${kode.replace(/\./g, '-')}`;

/**
 * Ringkasan bantuan sebuah butir: bagian "bukti dukung" pada definisi
 * operasional bila ada, karena itulah yang paling sering dicari auditor
 * ("saya harus melampirkan apa?"). Bila tidak ada, dipakai kalimat pertama
 * definisinya.
 */
export function ringkasBantuan(p: AskiPernyataan, maks = 320): string {
  const def = (p.definisi ?? '').replace(/\s+/g, ' ').trim();
  if (!def) return '';
  const cocok = /bukti dukung[^.]*\.(?:[^.]*\.)?/i.exec(def);
  const inti = cocok ? cocok[0] : def;
  return inti.length > maks ? `${inti.slice(0, inti.lastIndexOf(' ', maks))}…` : inti;
}

/** Ringkasan status pengisian sebuah sub-aspek, untuk lencana accordion. */
export interface RingkasSub {
  berlaku: number;
  dijawab: number;
  butuhPrasyarat: number;
}

/** Hitung ringkasan pengisian per sub-aspek dari peta keberlakuan backend. */
export function ringkasPerSub(
  instrumen: AskiInstrumen,
  keberlakuan: Record<string, AskiStatusButir>,
): Map<string, RingkasSub> {
  const out = new Map<string, RingkasSub>();
  for (const aspek of instrumen.aspek) {
    for (const sub of aspek.sub) {
      const r: RingkasSub = { berlaku: 0, dijawab: 0, butuhPrasyarat: 0 };
      for (const bagian of sub.bagian) {
        for (const p of bagian.pernyataan) {
          const st = keberlakuan[p.kode];
          if (!st?.berlaku) continue;
          r.berlaku++;
          if (st.dijawab) r.dijawab++;
          if (st.butuh_prasyarat) r.butuhPrasyarat++;
        }
      }
      out.set(sub.kode, r);
    }
  }
  return out;
}

/** Satu butir yang masih menunggu tindakan auditor. */
export interface ButirTertunda {
  kode: string;
  teks: string;
  subKode: string;
  subNama: string;
  /** Apa yang harus dilakukan auditor pada butir ini. */
  tindakan: string;
}

/**
 * Daftar butir yang belum selesai, berurutan sesuai formulir.
 *
 * Butir yang gugur TIDAK masuk daftar — memintanya diisi hanya akan membuat
 * auditor mengejar sesuatu yang tidak pernah dihitung.
 */
export function butirTertunda(
  instrumen: AskiInstrumen,
  keberlakuan: Record<string, AskiStatusButir>,
): ButirTertunda[] {
  const out: ButirTertunda[] = [];
  for (const aspek of instrumen.aspek) {
    for (const sub of aspek.sub) {
      for (const bagian of sub.bagian) {
        for (const p of bagian.pernyataan) {
          const st = keberlakuan[p.kode];
          if (!st?.berlaku || st.dijawab) continue;
          out.push({
            kode: p.kode,
            teks: p.teks,
            subKode: sub.kode,
            subNama: sub.nama.replace(/^SUB-ASPEK\s*/i, ''),
            tindakan: st.butuh_prasyarat
              ? 'Jawab prasyaratnya (YA/TIDAK) lebih dulu, lalu pilih level a–e.'
              : 'Pilih salah satu level a–e sesuai keadaan sebenarnya, lalu lampirkan bukti dukungnya.',
          });
        }
      }
    }
  }
  return out;
}

/** Format jam "HH.MM" untuk penanda waktu penyimpanan. */
export function jamSingkat(d: Date): string {
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}
