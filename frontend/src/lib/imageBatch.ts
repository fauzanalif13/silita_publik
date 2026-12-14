// ============================================================================
// Unggah gambar massal — banyak berkas atau satu folder sekaligus.
//
// Admin kecamatan biasanya pulang dari kegiatan dengan satu folder foto. Sebelum
// ini mereka harus mengulang "pilih → atur → unggah" sepuluh kali. Berkas ini
// menyediakan logika murni (tanpa React) untuk:
//   1. mengumpulkan berkas gambar dari input berkas, input folder, atau
//      drag & drop folder;
//   2. memotong tiap gambar otomatis ke tengah sesuai rasio;
//   3. mengunggahnya beberapa sekaligus dengan batas paralel dan laporan
//      progres per berkas.
//
// Dipisah dari komponen agar bisa dipakai ulang oleh field mana pun (galeri
// berita, slide hero beranda, dan field media berikutnya) dan agar logikanya
// dapat diuji tanpa merender apa pun.
// ============================================================================

import { uploadApi, ApiError, type UploadCategory } from './api';
import { centerCoverRect, cropToJpegBlob } from './imageOutput';

/**
 * Jumlah unggahan yang berjalan bersamaan.
 *
 * Server membatasi laju permintaan. Nilai 3 mempercepat unggahan ±3× tanpa
 * langsung menabrak kuota; jika tetap kena 429, `uploadApi.upload` sudah
 * mencoba ulang dengan jeda menaik sehingga admin tidak melihat galat.
 */
const UPLOAD_CONCURRENCY = 3;

/** Batas jumlah berkas yang diproses dari satu folder — jaring pengaman. */
const MAX_BATCH_FILES = 200;

/** Ekstensi yang dianggap gambar saat MIME type tidak tersedia (beberapa OS). */
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i;

/** Apakah berkas ini gambar yang bisa diproses canvas? */
export function isImageFile(file: File): boolean {
  if (file.name.startsWith('.')) return false; // .DS_Store, thumbnail tersembunyi
  if (file.type) return file.type.startsWith('image/');
  return IMAGE_EXT.test(file.name);
}

/** Saring FileList (input berkas / input folder) menjadi daftar gambar urut nama. */
export function imagesFromFileList(list: FileList | null): File[] {
  if (!list) return [];
  return Array.from(list)
    .filter(isImageFile)
    .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))
    .slice(0, MAX_BATCH_FILES);
}

// --- Penelusuran folder yang di-drop ----------------------------------------
// `DataTransferItem.webkitGetAsEntry()` adalah SATU-SATUNYA cara membaca isi
// folder yang diseret ke halaman; `dataTransfer.files` untuk folder isinya
// kosong. API-nya berbasis callback dan `readEntries` hanya mengembalikan ±100
// entri per panggilan, jadi harus dibaca berulang sampai habis.

type FsEntry = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void, err: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: FsEntry[]) => void, err: (e: unknown) => void) => void;
  };
};

function entryToFile(entry: FsEntry): Promise<File | null> {
  return new Promise((resolve) => {
    if (!entry.file) return resolve(null);
    entry.file(
      (f) => resolve(f),
      () => resolve(null),
    );
  });
}

function readAllEntries(entry: FsEntry): Promise<FsEntry[]> {
  const reader = entry.createReader?.();
  if (!reader) return Promise.resolve([]);
  return new Promise((resolve) => {
    const all: FsEntry[] = [];
    const step = () => {
      reader.readEntries(
        (batch) => {
          if (batch.length === 0) return resolve(all);
          all.push(...batch);
          if (all.length >= MAX_BATCH_FILES * 2) return resolve(all);
          step();
        },
        () => resolve(all),
      );
    };
    step();
  });
}

async function walkEntry(entry: FsEntry, out: File[]): Promise<void> {
  if (out.length >= MAX_BATCH_FILES) return;
  if (entry.isFile) {
    const f = await entryToFile(entry);
    if (f && isImageFile(f)) out.push(f);
    return;
  }
  if (entry.isDirectory) {
    if (entry.name.startsWith('.')) return; // lewati folder tersembunyi
    for (const child of await readAllEntries(entry)) {
      await walkEntry(child, out);
    }
  }
}

/**
 * Kumpulkan berkas gambar dari peristiwa drop — menerima berkas lepas maupun
 * folder (termasuk subfolder). Jatuh kembali ke `dataTransfer.files` bila
 * peramban tidak mendukung penelusuran entri.
 */
export async function imagesFromDataTransfer(dt: DataTransfer): Promise<File[]> {
  const items = Array.from(dt.items ?? []);
  const entries = items
    .map((it) => (it.kind === 'file' ? (it as unknown as { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry?.() : null))
    .filter((e): e is FsEntry => Boolean(e));

  if (entries.length === 0) return imagesFromFileList(dt.files);

  const out: File[] = [];
  for (const entry of entries) await walkEntry(entry, out);
  return out
    .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))
    .slice(0, MAX_BATCH_FILES);
}

/** Ambil gambar dari papan klip (Ctrl+V tangkapan layar). */
export function imagesFromClipboard(dt: DataTransfer | null): File[] {
  if (!dt) return [];
  return Array.from(dt.items ?? [])
    .filter((it) => it.kind === 'file')
    .map((it) => it.getAsFile())
    .filter((f): f is File => Boolean(f) && isImageFile(f as File));
}

// --- Pemotongan otomatis -----------------------------------------------------

/** Muat berkas jadi elemen gambar; membebaskan object URL setelah selesai. */
function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gambar tidak dapat dibaca'));
    };
    img.src = url;
  });
}

/**
 * Potong satu berkas ke tengah sesuai rasio lalu kompres jadi JPEG.
 * Hasilnya identik dengan membuka dialog crop dan langsung menyetujuinya.
 */
export async function autoCropFile(file: File, aspect: number): Promise<Blob> {
  const img = await loadImage(file);
  const { sx, sy, sw, sh } = centerCoverRect(img.naturalWidth, img.naturalHeight, aspect);
  return cropToJpegBlob(img, sx, sy, sw, sh, aspect);
}

// --- Unggah massal -----------------------------------------------------------

export interface BatchFailure {
  name: string;
  message: string;
}

export interface BatchUploaded {
  url: string;
  /**
   * Berkas asal URL ini. Dipasangkan langsung (bukan lewat indeks) supaya
   * pemanggil tetap bisa memetakan URL → berkas meski sebagian unggahan gagal
   * atau ada dua berkas bernama sama.
   */
  file: File;
}

export interface BatchResult {
  /** Hasil unggah, urut sesuai urutan berkas masukan. */
  items: BatchUploaded[];
  /** URL saja — jalan pintas untuk pemanggil yang tidak butuh berkas asal. */
  urls: string[];
  /** Berkas yang gagal (nama + alasan) agar bisa ditampilkan ke admin. */
  failures: BatchFailure[];
}

export interface BatchOptions {
  aspect: number;
  category: UploadCategory;
  /** Dipanggil tiap satu berkas selesai (berhasil maupun gagal). */
  onProgress?: (done: number, total: number) => void;
  /** Batalkan sisa antrean, mis. saat komponen dilepas. */
  signal?: AbortSignal;
}

/**
 * Potong-otomatis lalu unggah banyak berkas dengan batas paralel.
 *
 * Kegagalan satu berkas TIDAK menghentikan sisanya — admin yang mengunggah 30
 * foto tidak ingin kehilangan 29 unggahan hanya karena satu berkas rusak.
 * Urutan hasil dijaga sesuai urutan masukan meski selesainya tidak berurutan.
 */
export async function uploadImageBatch(
  files: File[],
  { aspect, category, onProgress, signal }: BatchOptions,
): Promise<BatchResult> {
  const results: (BatchUploaded | null)[] = new Array(files.length).fill(null);
  const failures: BatchFailure[] = [];
  let done = 0;
  let cursor = 0;

  const worker = async () => {
    for (;;) {
      if (signal?.aborted) return;
      const index = cursor++;
      if (index >= files.length) return;
      const file = files[index];
      try {
        const blob = await autoCropFile(file, aspect);
        if (signal?.aborted) return;
        const upload = new File([blob], `${category}.jpg`, { type: 'image/jpeg' });
        results[index] = { url: await uploadApi.upload(upload, category), file };
      } catch (err) {
        failures.push({
          name: file.name,
          message: err instanceof ApiError ? err.message : 'Gagal diproses',
        });
      } finally {
        done++;
        onProgress?.(done, files.length);
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(UPLOAD_CONCURRENCY, files.length) }, worker),
  );

  const items = results.filter((r): r is BatchUploaded => r !== null);
  return { items, urls: items.map((r) => r.url), failures };
}

export { MAX_BATCH_FILES };
