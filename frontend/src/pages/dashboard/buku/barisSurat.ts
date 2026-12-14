/* ============================================================================
   Baris Buku Surat — satu bentuk baris untuk dua sumber data.
   ----------------------------------------------------------------------------
   Buku Surat menyatukan dua hal yang selama ini terpisah:

     • SURAT KELUAR  — berasal dari Buku Nomor (`/nomor-surat`). Dapat dibaca
       SELURUH pegawai: siapa pun boleh mengambil nomor surat keluar.
     • SURAT MASUK   — berasal dari arsip surat (`/surat`). Hanya dapat dibaca
       pemegang hak Kearsipan; endpoint-nya memang dibatasi di backend.

   Keduanya punya bentuk data yang berbeda (LetterNumber vs Surat). Modul ini
   menormalkannya menjadi satu bentuk baris, sehingga tabelnya cukup ditulis
   sekali dan kolom "Status" (Masuk/Keluar) punya arti yang sama di kedua sisi.
   Data aslinya tetap dibawa serta (`nomor` / `surat`) untuk aksi yang memang
   khas masing-masing jenis.
   ========================================================================== */

import type { LetterNumber, Surat } from '../../../types';

export type JenisSurat = 'masuk' | 'keluar';

/** Tab yang tersedia di Buku Surat. `semua` menggabungkan kedua sumber. */
export type TabBuku = 'semua' | 'masuk' | 'keluar';

export interface BarisSurat {
  /** Unik lintas sumber — id saja tidak cukup karena keduanya mulai dari 1. */
  key: string;
  jenis: JenisSurat;
  /** ISO (YYYY-MM-DD) untuk pengurutan; string kosong = paling belakang. */
  urut: string;
  tanggal: string;
  nomor: string;
  perihal: string;
  /** "Dari" untuk surat masuk, "Kepada" untuk surat keluar. */
  pihakLabel: string;
  pihak: string;
  nomorRow?: LetterNumber;
  suratRow?: Surat;
  /** Berkas surat untuk peninjau — tidak ada berarti tombol intip tak digambar. */
  berkas?: BerkasBaris;
}

/**
 * Berkas yang bisa diintip dari satu baris Buku Surat.
 *
 * `teks` boleh kosong untuk baris surat keluar: daftar nomor sengaja tidak
 * membawa teks hasil rekognisi (lihat catatan pada handler List di backend), dan
 * teksnya baru diambil saat barisnya benar-benar dibuka.
 */
export interface BerkasBaris {
  url: string;
  nama?: string;
  metode?: string;
  teks?: string;
  /** id nomor surat — dipakai mengambil teks rekognisi saat dibuka. */
  idNomor?: number;
}

/** "2026-09-11" → "11 Sep 2026"; nilai kosong/rusak → em dash. */
export function tanggalRingkas(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Ambil bagian tanggal saja (YYYY-MM-DD) untuk pengurutan yang stabil. */
function kunciUrut(iso?: string | null): string {
  if (!iso) return '';
  return String(iso).slice(0, 10);
}

export function dariNomor(ln: LetterNumber): BarisSurat {
  return {
    key: `keluar-${ln.id}`,
    jenis: 'keluar',
    urut: kunciUrut(ln.tanggal),
    tanggal: tanggalRingkas(ln.tanggal),
    nomor: ln.nomor_lengkap,
    perihal: ln.hal || ln.jenis_naskah || '—',
    pihakLabel: 'Kepada',
    pihak: ln.tujuan || '—',
    nomorRow: ln,
    berkas: ln.surat?.file_url
      ? {
          url: ln.surat.file_url,
          nama: ln.surat.file_name,
          metode: ln.surat.extract_method,
          idNomor: ln.id,
        }
      : undefined,
  };
}

export function dariSurat(s: Surat): BarisSurat {
  return {
    key: `masuk-${s.id}`,
    jenis: 'masuk',
    urut: kunciUrut(s.tanggal_surat ?? s.tanggal_diterima ?? s.created_at),
    tanggal: tanggalRingkas(s.tanggal_surat ?? s.tanggal_diterima ?? s.created_at),
    nomor: s.nomor || '—',
    perihal: s.perihal || '—',
    pihakLabel: 'Dari',
    pihak: s.asal_instansi || s.pengirim || '—',
    suratRow: s,
    berkas: s.file_url
      ? { url: s.file_url, nama: s.file_name, metode: s.extract_method, teks: s.extracted_text }
      : undefined,
  };
}

/**
 * Gabungkan dua daftar yang MASING-MASING sudah urut menurun, lalu ambil
 * `jumlah` baris teratas.
 *
 * Backend sudah mengurutkan keduanya menurun (nomor: year+seq; surat: tanggal),
 * sehingga menggabungkan N baris teratas dari tiap sumber selalu menghasilkan N
 * baris teratas yang benar secara global — sifat baku penggabungan dua deret
 * terurut. Itulah sebabnya tab "Semua" tetap boleh memakai penomoran halaman
 * biasa: untuk halaman ke-p cukup diambil p×ukuran dari tiap sumber.
 */
export function gabungTerurut(a: BarisSurat[], b: BarisSurat[], jumlah: number): BarisSurat[] {
  return [...a, ...b]
    .sort((x, y) => (x.urut === y.urut ? x.key.localeCompare(y.key) : y.urut.localeCompare(x.urut)))
    .slice(0, jumlah);
}

/** Rentang tanggal satu tahun penuh — menyamakan filter tahun untuk kedua sumber. */
export function rentangTahun(year: number): { from: string; to: string } {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/* ----------------------------------------------------------------------------
   Mengambil N baris teratas dari sumber berpaginasi.

   BUG YANG DIPERBAIKI — tab "Semua" kosong mulai halaman 5.
   Penggabungan dua deret terurut di atas menuntut `p × ukuran` baris teratas
   dari MASING-MASING sumber. Sebelumnya jumlah itu diminta sebagai satu
   `limit` yang terus membesar: halaman 5 meminta limit=125, halaman 9 meminta
   225. Backend membatasi limit (surat maks. 100, nomor maks. 200) dan bila
   dilampaui ia DIAM-DIAM kembali ke nilai bawaan — bukan menolak. Akibatnya
   baris yang terkumpul jauh lebih sedikit daripada jendela halaman yang
   dipotong, sehingga tabel tampak kosong padahal datanya ada, dan penomoran
   halaman tetap menjanjikan halaman-halaman berikutnya.

   Helper ini mengambil baris secara bertahap dan MENGIKUTI `limit` yang benar-
   benar diterapkan server (dikembalikan pada respons), jadi batas backend tidak
   perlu ditulis ulang di frontend — kalau batas itu berubah, kode ini ikut
   menyesuaikan sendiri.
---------------------------------------------------------------------------- */

/** Bentuk minimal respons daftar berpaginasi dari API. */
export interface HalamanSumber<T> {
  data?: T[];
  total?: number;
  limit?: number;
}

/** Jaring pengaman: cegah permintaan berantai tanpa henti bila server aneh. */
const MAKS_PERMINTAAN_PER_SUMBER = 10;

export async function ambilTeratas<T>(
  butuh: number,
  minta: (page: number, limit: number) => Promise<HalamanSumber<T>>,
): Promise<{ data: T[]; total: number }> {
  const kumpul: T[] = [];
  let total = 0;
  let diminta = Math.max(1, butuh);

  for (let page = 1; page <= MAKS_PERMINTAAN_PER_SUMBER; page++) {
    const res = await minta(page, diminta);
    const rows = res.data ?? [];
    if (page === 1) total = res.total ?? rows.length;

    // `limit` pada respons = ukuran halaman yang BENAR-BENAR dipakai server.
    // Bila server memangkasnya, halaman berikutnya harus memakai ukuran itu
    // agar offset-nya tetap sinkron.
    const efektif = res.limit && res.limit > 0 ? res.limit : diminta;
    diminta = efektif;

    kumpul.push(...rows);
    if (kumpul.length >= Math.min(butuh, total) || rows.length < efektif) break;
  }

  return { data: kumpul.slice(0, butuh), total };
}
