// ============================================================================
// Kompresi foto sisi klien (JPEG) — untuk hasil kamera HP agar ringan.
// Menurunkan kualitas bertahap, lalu menyusutkan dimensi bila masih terlalu
// besar, hingga di bawah target byte. Bekerja untuk foto portrait maupun
// landscape (mempertahankan rasio asli). Murni Canvas 2D, tanpa dependensi.
// ============================================================================

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** Salin canvas dengan skala tertentu (untuk menyusutkan dimensi). */
function scaledCanvas(src: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * scale));
  c.height = Math.max(1, Math.round(src.height * scale));
  const ctx = c.getContext('2d');
  ctx?.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export interface CompressOptions {
  /** Batas atas ukuran hasil (byte). Default ~700 KB. */
  maxBytes?: number;
  /** Kualitas JPEG minimum sebelum menyusutkan dimensi. */
  minQuality?: number;
  /** Skala minimum saat menyusutkan dimensi (0..1). */
  minScale?: number;
}

/**
 * Kompres isi canvas menjadi JPEG di bawah `maxBytes`. Mengembalikan Blob.
 * Strategi: turunkan kualitas dulu (menjaga resolusi), lalu susutkan dimensi
 * bila masih kebesaran. Cocok untuk foto kamera HP (target 500–700 KB).
 */
export async function compressCanvas(
  canvas: HTMLCanvasElement,
  { maxBytes = 700 * 1024, minQuality = 0.45, minScale = 0.4 }: CompressOptions = {},
): Promise<Blob> {
  let quality = 0.9;
  let blob = await toBlob(canvas, quality);
  while (blob && blob.size > maxBytes && quality > minQuality) {
    quality -= 0.08;
    blob = await toBlob(canvas, quality);
  }

  // Masih kebesaran → susutkan dimensi bertahap.
  let scale = 1;
  while (blob && blob.size > maxBytes && scale > minScale) {
    scale -= 0.15;
    const working = scaledCanvas(canvas, scale);
    quality = 0.82;
    blob = await toBlob(working, quality);
    while (blob && blob.size > maxBytes && quality > minQuality) {
      quality -= 0.08;
      blob = await toBlob(working, quality);
    }
  }

  if (!blob) throw new Error('Gagal memproses foto');
  return blob;
}
