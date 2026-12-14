// ============================================================================
// PANDUAN SEO BERITA — fungsi murni, dipakai form & daftar berita
// ----------------------------------------------------------------------------
// Berisi ambang batas & pemeriksaan kelengkapan yang dipakai bersama oleh
// `NewsFormPage` (penghitung karakter saat menulis) dan `NewsListPage` (badge
// kelengkapan per baris). Dipisah ke satu berkas agar ambangnya tidak pernah
// berbeda antara kedua tempat.
//
// SEMUANYA HANYA PANDUAN, BUKAN VALIDASI KERAS. Tidak ada satu pun aturan di
// sini yang boleh memblokir penyimpanan berita: admin sering perlu menerbitkan
// pengumuman mendesak lebih dulu dan merapikannya kemudian. Yang diberikan
// hanyalah tanda visual.
// ============================================================================

import type { News } from '../types';

/* -------------------------------------------------------------------------- */
/* Ambang batas                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Google memotong `<title>` di sekitar 60 karakter pada hasil pencarian.
 * Judul website publik = judul berita + " - Kecamatan Tamalanrea", jadi bagian
 * judulnya sendiri sebaiknya di bawah angka ini agar tidak terpotong.
 */
export const TITLE_MAX = 60;

/** Batas keras kolom `title` di database (varchar 255). */
export const TITLE_HARD_MAX = 255;

/**
 * Ringkasan menjadi `<meta description>` dan teks pratinjau saat tautan
 * dibagikan ke WhatsApp. Google menampilkan ±155–160 karakter; di bawah 120
 * biasanya terlalu tipis untuk meyakinkan orang mengklik.
 */
export const SUMMARY_MIN = 120;
export const SUMMARY_MAX = 160;

/* -------------------------------------------------------------------------- */
/* Status per field (untuk penghitung karakter di form)                       */
/* -------------------------------------------------------------------------- */

export type SeoLevel = 'kosong' | 'kurang' | 'ideal' | 'lebih';

export interface SeoStatus {
  level: SeoLevel;
  count: number;
  message: string;
}

/** Warna kelas Tailwind per tingkat status — dipakai bersama agar konsisten. */
export const SEO_LEVEL_CLASS: Record<SeoLevel, string> = {
  kosong: 'text-[var(--color-text-secondary)]',
  kurang: 'text-amber-600',
  ideal: 'text-emerald-600',
  lebih: 'text-red-600',
};

/** Status panjang judul berita. */
export function titleStatus(title: string): SeoStatus {
  const count = title.trim().length;
  if (count === 0) return { level: 'kosong', count, message: 'Judul wajib diisi' };
  if (count > TITLE_MAX)
    return {
      level: 'lebih',
      count,
      message: `Lebih ${count - TITLE_MAX} karakter — Google akan memotongnya di hasil pencarian`,
    };
  if (count < 20)
    return { level: 'kurang', count, message: 'Terlalu singkat — tambahkan konteks wilayah/kegiatan' };
  return { level: 'ideal', count, message: 'Panjang judul ideal' };
}

/** Status panjang ringkasan berita. */
export function summaryStatus(summary: string): SeoStatus {
  const count = summary.trim().length;
  if (count === 0)
    return {
      level: 'kosong',
      count,
      message: 'Bila dikosongkan, website publik membuatnya otomatis dari paragraf pertama',
    };
  if (count < SUMMARY_MIN)
    return {
      level: 'kurang',
      count,
      message: `Sebaiknya ${SUMMARY_MIN}–${SUMMARY_MAX} karakter agar pratinjau pencarian terisi penuh`,
    };
  if (count > SUMMARY_MAX)
    return {
      level: 'lebih',
      count,
      message: `Lebih ${count - SUMMARY_MAX} karakter — kelebihannya terpotong di tengah kalimat`,
    };
  return { level: 'ideal', count, message: 'Panjang ringkasan ideal' };
}

/* -------------------------------------------------------------------------- */
/* Kelengkapan SEO satu berita (untuk badge di daftar berita)                 */
/* -------------------------------------------------------------------------- */

export interface SeoIssue {
  /** Label singkat untuk badge. */
  label: string;
  /** Penjelasan lengkap, dipakai sebagai tooltip. */
  detail: string;
}

/**
 * Daftar kekurangan SEO sebuah berita.
 *
 * MENGAPA ADA DI DAFTAR BERITA, BUKAN HANYA DI FORM: dengan berita yang sudah
 * banyak, memeriksa kelengkapan satu per satu dengan membuka tiap berita tidak
 * praktis — dan itulah yang membuat berita lama tidak pernah dirapikan. Badge
 * per baris membuat yang perlu diperbaiki langsung terlihat.
 */
export function newsSeoIssues(n: News): SeoIssue[] {
  const issues: SeoIssue[] = [];
  const images = n.images?.length ? n.images : n.image_url ? [n.image_url] : [];

  if (images.length === 0) {
    issues.push({
      label: 'Tanpa gambar',
      detail:
        'Berita tanpa gambar tidak punya thumbnail di hasil pencarian maupun pratinjau ' +
        'saat dibagikan ke WhatsApp, sehingga jauh lebih sedikit diklik.',
    });
  }

  if (!n.summary?.trim()) {
    issues.push({
      label: 'Ringkasan kosong',
      detail:
        'Ringkasan menjadi meta description. Bila kosong, website publik membuatnya ' +
        'otomatis dari paragraf pertama — hasilnya jarang seideal ringkasan yang ditulis sendiri.',
    });
  } else {
    const s = summaryStatus(n.summary);
    if (s.level === 'lebih' || s.level === 'kurang') {
      issues.push({ label: `Ringkasan ${s.count} kar.`, detail: s.message });
    }
  }

  if (n.title.trim().length > TITLE_MAX) {
    issues.push({
      label: `Judul ${n.title.trim().length} kar.`,
      detail: `Judul lebih dari ${TITLE_MAX} karakter akan dipotong Google di hasil pencarian.`,
    });
  }

  if (!n.regions?.length) {
    issues.push({
      label: 'Tanpa wilayah',
      detail:
        'Tanpa tag wilayah, berita ini tidak muncul di halaman arsip wilayah mana pun ' +
        '(mis. /semua-berita/wilayah/kapasa) dan kehilangan tautan internal ke sana.',
    });
  }

  // Alt gambar hanya diperiksa bila ada lebih dari satu gambar: untuk gambar
  // tunggal, memakai judul berita sebagai alt sudah cukup wajar.
  if (images.length > 1) {
    const filled = (n.image_alts ?? []).filter((a) => a?.trim()).length;
    if (filled === 0) {
      issues.push({
        label: 'Alt gambar kosong',
        detail:
          `Berita ini punya ${images.length} gambar tapi belum ada yang diberi teks ` +
          'alternatif, sehingga semuanya memakai judul berita sebagai alt — Google Images ' +
          'tidak bisa membedakannya.',
      });
    }
  }

  return issues;
}

/* -------------------------------------------------------------------------- */
/* Konversi tanggal untuk input datetime-local                                */
/* -------------------------------------------------------------------------- */

/**
 * Ubah ISO 8601 dari API menjadi nilai `<input type="datetime-local">`
 * ("YYYY-MM-DDTHH:mm") dalam ZONA WAKTU LOKAL peramban.
 *
 * PENTING: `toISOString()` TIDAK boleh dipakai di sini — ia mengubah ke UTC,
 * sehingga admin di WITA (UTC+8) akan melihat jam yang mundur 8 jam dari yang
 * ia isi sendiri. Karena itu komponen tanggal diambil satu per satu dengan
 * getter lokal (`getHours`, bukan `getUTCHours`).
 */
export function isoToDatetimeLocal(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // Zero-value Go (0001-01-01) diperlakukan sebagai "belum diisi".
  if (d.getFullYear() < 1990) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Ubah nilai `<input type="datetime-local">` menjadi ISO 8601 untuk dikirim ke
 * API. Mengembalikan `undefined` bila kosong, sehingga backend memakai aturan
 * cadangannya (pertahankan tanggal tersimpan, atau waktu sekarang untuk berita
 * baru — lihat `resolvePublishedAt` di backend).
 *
 * `new Date("YYYY-MM-DDTHH:mm")` tanpa akhiran Z diurai sebagai waktu LOKAL,
 * jadi zona waktu admin ikut terbawa dengan benar.
 */
export function datetimeLocalToIso(value: string): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
