/* ============================================================================
   Peninjau Surat — tipe, keadaan buka/tutup, dan pengaturan tata letaknya.
   ----------------------------------------------------------------------------
   Dipisahkan dari PeninjauSurat.tsx dengan sengaja: berkas komponen hanya boleh
   mengekspor komponen agar penyegaran cepat (fast refresh) saat pengembangan
   tetap bekerja — mengekspor konstanta atau hook dari berkas yang sama membuat
   seluruh keadaan komponen ikut ter-reset setiap kali berkas itu disimpan.
   Polanya sama dengan `buku/barisSurat.ts` di modul Buku Surat.
   ========================================================================== */

import { useState } from 'react';

/** Satu kolom formulir yang dapat diisi dari teks surat yang disorot. */
export interface TargetIsi {
  /** Kunci yang diteruskan ke `onIsi` — biasanya nama field di form. */
  key: string;
  label: string;
  /** true = kolom bebas baris (ringkasan/catatan): pergantian baris dipertahankan. */
  multiline?: boolean;
}

/** Berkas surat yang sedang diintip (dipakai Buku Surat, yang tanpa formulir). */
export interface BerkasPeninjau {
  url: string;
  nama?: string;
  metode?: string;
  teks?: string;
}

/**
 * Lebar panel pada layar lebar.
 *
 * 26rem dipilih setelah dicoba: area isi dasbor dibatasi `max-w-6xl`, jadi
 * setiap rem yang diambil panel langsung memangkas lebar formulir. Pada layar
 * 1440px formulir menyisakan ±42rem — cukup lega untuk grid dua kolomnya —
 * sementara suratnya tetap terbaca tanpa digeser.
 */
export const LEBAR_PENINJAU = 'min(26rem, 34vw)';

/**
 * Kelas grid halaman saat peninjau terbuka di layar lebar.
 *
 * KENAPA GRID, BUKAN LAGI PADDING + PANEL MELAYANG. Sebagai lapisan `fixed`,
 * tepi atas panel berhenti persis di garis bawah topbar; begitu halaman digulir
 * batas itu terbaca sebagai potongan, dan panel tampak "menabrak" topbar.
 * Sebagai KOLOM NYATA di dalam area isi, panel hidup di dalam tata letak
 * halaman: ia tidak pernah bersinggungan dengan topbar, lebar kolom formulir
 * dihitung peramban (tidak ada lagi padding yang memakan jatah `max-w-3xl`),
 * dan `sticky` membuatnya tetap terlihat selagi formulir digulir.
 *
 * Dipakai begini:
 *
 *   <div className={terbuka && layarLebar ? KELAS_GRID_PENINJAU : ''}>
 *     <div className="min-w-0 max-w-3xl space-y-5"> …isi halaman… </div>
 *     {terbuka && layarLebar && (
 *       <aside className={KELAS_KOLOM_PENINJAU}> <PeninjauSurat mode="kolom" … /> </aside>
 *     )}
 *   </div>
 *
 * `items-start` wajib: tanpa itu kolom peninjau diregangkan setinggi grid dan
 * `sticky` di dalamnya tidak punya ruang untuk bergerak.
 */
export const KELAS_GRID_PENINJAU =
  'lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start lg:gap-5';

/**
 * Kelas kolom peninjau: menempel di bawah topbar dan setinggi sisa layar.
 *
 * `top-20` = tinggi topbar (4rem) + jarak 1rem, sehingga kolom berhenti sedikit
 * DI BAWAH topbar alih-alih menempel rapat padanya. Sisa tingginya menyisakan
 * jarak yang sama di tepi bawah.
 *
 * Garis bawah pada `calc(100vh_-_6.5rem)` WAJIB: di dalam nilai arbitrer
 * Tailwind, garis bawah ditulis sebagai spasi. Tanpa itu `calc(100vh-6.5rem)`
 * bukan CSS yang sah — tanda minus harus diapit spasi — dan kelasnya tidak
 * pernah ikut ter-generate sama sekali (terbukti: hilang dari CSS hasil build).
 */
export const KELAS_KOLOM_PENINJAU = 'sticky top-20 h-[calc(100vh_-_6.5rem)]';

/**
 * Keadaan buka/tutup peninjau — satu baris di halaman pemakai.
 *
 * Halaman pemakai menggambar panelnya secara bersyarat
 * (`{peninjau.terbuka && <PeninjauSurat … />}`). Itu disengaja: saat ditutup
 * komponennya benar-benar dilepas, sehingga tab, kata pencarian, dan sorotan
 * kembali bersih pada pembukaan berikutnya — dan kerangka PDF tidak tertinggal
 * hidup di latar belakang.
 */
export function usePeninjauSurat() {
  const [terbuka, setTerbuka] = useState(false);
  return {
    terbuka,
    buka: () => setTerbuka(true),
    tutup: () => setTerbuka(false),
    alih: () => setTerbuka((v) => !v),
  };
}

/** Pintasan pencarian: label baku naskah dinas yang paling sering dicocokkan. */
export const PINTASAN_CARI = [
  'Nomor',
  'Sifat',
  'Lampiran',
  'Hal',
  'Yth',
  'Hari/Tanggal',
  'Waktu',
  'Tempat',
  'Acara',
  'Tembusan',
];

/** Label cara isi surat terbaca — sejajar dengan badge di formulir. */
export const LABEL_METODE: Record<string, string> = {
  text: 'Teks digital',
  ocr: 'Hasil OCR',
};

/**
 * Alamat berkas PDF untuk kerangka peninjau.
 *
 * Fragmen `#toolbar=0&navpanes=0&view=FitH` adalah parameter pembaca PDF
 * bawaan peramban: bilah alat abu-abunya disembunyikan dan halaman dimuat
 * selebar panel. Tanpa ini, sepertiga tinggi panel habis untuk tombol-tombol
 * peramban (zoom, unduh, cetak) yang tidak ada gunanya di sini — dan itulah
 * yang membuat pratinjaunya terlihat janggal.
 *
 * Fragmen tidak pernah dikirim ke server, jadi berkasnya tetap diminta apa
 * adanya. Peramban yang tidak mengenali parameter ini mengabaikannya saja.
 */
export function srcPdfBersih(url: string): string {
  return `${url.split('#')[0]}#toolbar=0&navpanes=0&view=FitH`;
}

/** Apakah berkas ini PDF? (abaikan parameter query & fragmen pada URL) */
export function isPdf(url: string): boolean {
  const bersih = url.split('?')[0].split('#')[0].toLowerCase();
  return bersih.endsWith('.pdf');
}

/**
 * Pecah teks surat menjadi potongan bertanda hasil pencarian.
 *
 * Dipisah ke sini agar bisa diuji tanpa merender komponen, dan agar komponennya
 * tidak perlu memuat logika pencarian di dalam badan render.
 */
export function potongCocok(teks: string, kunci: string): { teks: string; cocok: boolean }[] {
  const cari = kunci.trim();
  if (cari === '' || teks === '') return [{ teks, cocok: false }];

  const hasil: { teks: string; cocok: boolean }[] = [];
  const low = teks.toLowerCase();
  const lowCari = cari.toLowerCase();
  let i = 0;
  for (;;) {
    const pos = low.indexOf(lowCari, i);
    if (pos === -1) {
      if (i < teks.length) hasil.push({ teks: teks.slice(i), cocok: false });
      break;
    }
    if (pos > i) hasil.push({ teks: teks.slice(i, pos), cocok: false });
    hasil.push({ teks: teks.slice(pos, pos + cari.length), cocok: true });
    i = pos + cari.length;
  }
  return hasil;
}
