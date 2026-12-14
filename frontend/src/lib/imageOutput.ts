// ============================================================================
// Aturan keluaran gambar CMS — dipakai bersama oleh pemotong manual
// (ImageCropper) dan pemotongan otomatis massal (imageBatch).
//
// Sebelumnya angka-angka ini hanya hidup di dalam ImageCropper. Begitu unggah
// massal ikut menghasilkan gambar, dua jalur berbeda berisiko memakai resolusi
// atau batas byte yang tidak sama — gambar dari unggah massal bisa tampak lebih
// buram atau justru terlalu berat untuk pratinjau WhatsApp. Menaruhnya di satu
// berkas membuat kedua jalur mustahil menyimpang.
// ============================================================================

import { compressCanvas } from './imageCompress';

/**
 * Sisi terpanjang hasil crop (px).
 *
 * Gambar berita dipakai sebagai `og:image` — thumbnail saat berita dibagikan ke
 * WhatsApp/Facebook. Facebook menganjurkan 1200×630 dan memerlukan LEBAR
 * minimal 600 px agar pratinjau tampil sebagai kartu besar; di bawah itu
 * pratinjau menyusut jadi ikon kecil atau tidak muncul sama sekali.
 *
 * Nilai 1440 membuat SEMUA rasio aman:
 *     16:9 → 1440×810     4:5 → 1152×1440     9:16 → 810×1440
 */
export const OUT_LONG_SIDE = 1440;

/**
 * Target ukuran keluaran (byte).
 *
 * Dibatasi 600 KB — bukan karena server (batasnya 5 MB), melainkan karena
 * crawler WhatsApp melewatkan gambar pratinjau yang terlalu besar.
 */
export const MAX_OUTPUT_BYTES = 600 * 1024;

/**
 * Lantai resolusi saat kompresi menyusutkan dimensi: 0,7 × 1440 ≈ 1008 px sisi
 * panjang — masih di atas ambang 600 px milik pratinjau WhatsApp.
 */
export const MIN_OUTPUT_SCALE = 0.7;

/** Jenis berkas gambar yang diterima seluruh field media CMS. */
export const ACCEPT_IMAGE = 'image/jpeg,image/png,image/webp,image/gif';

/** Dimensi keluaran (px) untuk rasio tertentu, mempertahankan sisi terpanjang. */
export function outputSize(aspect: number): { width: number; height: number } {
  return aspect >= 1
    ? { width: OUT_LONG_SIDE, height: Math.round(OUT_LONG_SIDE / aspect) }
    : { width: Math.round(OUT_LONG_SIDE * aspect), height: OUT_LONG_SIDE };
}

/**
 * Gambar potongan sumber ke canvas berukuran keluaran, lalu kompres jadi JPEG.
 *
 * `sx/sy/sw/sh` memakai koordinat piksel asli gambar sumber — sama seperti
 * parameter `drawImage`. Pemanggil yang memotong secara manual (ImageCropper)
 * menghitungnya dari posisi geser & zoom; pemotong otomatis menghitungnya dari
 * aturan "cover" di tengah.
 */
export async function cropToJpegBlob(
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  aspect: number,
): Promise<Blob> {
  const { width, height } = outputSize(aspect);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Peramban tidak mendukung pemrosesan gambar (canvas).');
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, width, height);
  return compressCanvas(canvas, { maxBytes: MAX_OUTPUT_BYTES, minScale: MIN_OUTPUT_SCALE });
}

/**
 * Hitung kotak potong "cover" di TENGAH gambar untuk rasio target.
 *
 * Inilah perilaku yang sama dengan posisi awal ImageCropper saat dialog dibuka —
 * sehingga hasil unggah massal identik dengan hasil admin yang membuka dialog
 * lalu langsung menekan "Gunakan" tanpa menggeser apa pun.
 */
export function centerCoverRect(
  naturalWidth: number,
  naturalHeight: number,
  aspect: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const srcAspect = naturalWidth / naturalHeight;
  if (srcAspect > aspect) {
    // Sumber lebih lebar → pangkas kiri-kanan.
    const sw = naturalHeight * aspect;
    return { sx: (naturalWidth - sw) / 2, sy: 0, sw, sh: naturalHeight };
  }
  // Sumber lebih tinggi → pangkas atas-bawah.
  const sh = naturalWidth / aspect;
  return { sx: 0, sy: (naturalHeight - sh) / 2, sw: naturalWidth, sh };
}
