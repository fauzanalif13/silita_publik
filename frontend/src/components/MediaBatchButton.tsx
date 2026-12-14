import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type UploadCategory } from '../lib/api';
import { uploadImageBatch } from '../lib/imageBatch';
import { useMediaIntake } from '../hooks/useMediaIntake';

/**
 * Tombol "unggah beberapa gambar sekaligus" untuk field yang BUKAN galeri.
 *
 * Sebagian field media tidak berbentuk kisi galeri — slide hero Beranda,
 * misalnya, tiap slide punya pemilih tipe (gambar/video/YouTube) sendiri
 * sehingga tidak bisa digantikan `MediaGalleryField`. Komponen ini memberi
 * mereka kemampuan yang sama (banyak berkas, satu folder, seret-lepas) tanpa
 * mengubah bentuk field: ia hanya mengunggah, lalu menyerahkan daftar URL siap
 * pakai ke pemanggil lewat `onUploaded`.
 *
 * Semua gambar dipotong otomatis ke tengah sesuai `aspect` — sama seperti
 * unggah massal di galeri.
 */
export default function MediaBatchButton({
  label = 'Unggah banyak gambar',
  aspect,
  category,
  max,
  disabled = false,
  onUploaded,
  onBusyChange,
}: {
  label?: string;
  aspect: number;
  category: UploadCategory;
  /** Batas jumlah gambar yang boleh diterima sekali jalan. */
  max: number;
  disabled?: boolean;
  onUploaded: (urls: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const abort = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');

  // Kurung kurawal wajib: nilai balik efek diperlakukan React sebagai fungsi
  // pembersih, sehingga callback yang mengembalikan sesuatu akan memicu galat.
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    return () => onBusyChange?.(false);
  }, [onBusyChange]);
  useEffect(() => {
    return () => abort.current?.abort();
  }, []);

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (busy || max <= 0) return;
      setError('');
      const accepted = files.slice(0, max);
      const skipped = files.length - accepted.length;

      abort.current = new AbortController();
      setBusy(true);
      setProgress({ done: 0, total: accepted.length });
      try {
        const { urls, failures } = await uploadImageBatch(accepted, {
          aspect,
          category,
          signal: abort.current.signal,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        if (abort.current.signal.aborted) return;
        if (urls.length > 0) onUploaded(urls);

        const notes: string[] = [];
        if (failures.length > 0) notes.push(`${failures.length} gambar gagal diunggah.`);
        if (skipped > 0) notes.push(`${skipped} gambar dilewati karena slot penuh.`);
        setError(notes.join(' '));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Gagal mengunggah gambar.');
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [aspect, busy, category, max, onUploaded],
  );

  const intake = useMediaIntake({
    onFiles: (f) => void handleFiles(f),
    disabled: disabled || busy || max <= 0,
  });

  const off = disabled || busy || max <= 0;

  return (
    <div {...intake.dropzoneProps} className="inline-block outline-none">
      <div
        className={`inline-flex items-center gap-2 rounded-xl border border-dashed px-3 py-2 transition-colors ${
          intake.dragging
            ? 'border-[var(--color-primary)] bg-[var(--color-surface)]'
            : 'border-[var(--color-border)]'
        }`}
      >
        <button
          type="button"
          onClick={intake.openFiles}
          disabled={off}
          className="cursor-pointer text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-primary)] disabled:opacity-50"
        >
          {busy
            ? `Mengunggah ${progress?.done ?? 0}/${progress?.total ?? 0}…`
            : `${label} (${max} slot)`}
        </button>
        <span className="text-[var(--color-border)]">|</span>
        <button
          type="button"
          onClick={intake.openFolder}
          disabled={off}
          className="cursor-pointer text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50"
        >
          Folder
        </button>
      </div>
      {intake.inputs}
      {error && <p className="mt-1 text-xs text-red-600 dark:text-red-300">{error}</p>}
    </div>
  );
}
