import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { uploadApi, ApiError, type UploadCategory } from '../lib/api';
import { uploadImageBatch, MAX_BATCH_FILES } from '../lib/imageBatch';
import { useMediaIntake } from '../hooks/useMediaIntake';
import ImageCropper from './ImageCropper';
import { StarIcon } from './icons';
import { PlusSquareIcon } from './icons';

interface MediaGalleryFieldProps {
  label: string;
  /** Daftar URL gambar (maks. `max`). Gambar pertama = utama. */
  value: string[];
  onChange: (urls: string[]) => void;
  max: number;
  /** Rasio lebar/tinggi (mis. 16/9) — dipakai bingkai crop & pratinjau. */
  aspect?: number;
  category?: UploadCategory;
  hint?: string;
  /** Tampilkan lencana "Utama" & tombol jadikan utama pada gambar pertama. */
  showPrimary?: boolean;
  /**
   * Dipanggil saat status pengunggahan berubah. Form induk memakainya untuk
   * menonaktifkan tombol Simpan selagi gambar masih diunggah.
   *
   * PENTING (pernah jadi bug): tanpa ini, admin bisa menekan "Simpan Berita"
   * saat unggahan belum selesai — berita tersimpan tanpa gambar terakhir,
   * seolah-olah unggahannya gagal.
   */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Field galeri gambar — inti dari seluruh unggah media banyak-gambar di CMS.
 *
 * Empat cara memasukkan gambar (lihat `useMediaIntake`): pilih berkas, pilih
 * folder, seret & lepas, tempel dari papan klip.
 *
 * ALUR PEMOTONGAN — dua jalur, sengaja berbeda:
 *   • SATU berkas  → dialog crop terbuka. Admin yang mengunggah satu foto
 *     hampir selalu ingin mengatur komposisinya.
 *   • BANYAK berkas → dipotong otomatis ke tengah lalu diunggah paralel.
 *     Menahan admin di depan 30 dialog crop berurutan adalah alasan utama
 *     fitur ini dibuat. Komposisi tiap gambar tetap bisa diperbaiki setelahnya
 *     lewat tombol "Atur" pada kartu gambar.
 *
 * Berkas asli disimpan sementara di memori (`sourceFiles`) agar "Atur" dapat
 * memotong ulang dari sumber beresolusi penuh — bukan dari URL hasil unggah,
 * yang akan mengotori canvas (CORS) dan menurunkan kualitas karena memotong
 * gambar yang sudah terkompresi. Gambar yang dimuat dari server (mis. saat
 * menyunting berita lama) karenanya tidak menampilkan tombol "Atur".
 *
 * Dialog crop dirender lewat portal agar tidak menjadi keturunan <form> induk —
 * tanpa itu, tombol di dalamnya ikut men-submit form.
 */
export default function MediaGalleryField({
  label,
  value,
  onChange,
  max,
  aspect = 16 / 9,
  category = 'news',
  hint,
  showPrimary = true,
  onBusyChange,
}: MediaGalleryFieldProps) {
  /**
   * Berkas sumber per URL, untuk "Atur" tanpa mengunduh ulang.
   *
   * Disimpan sebagai state (bukan ref) karena tombol "Atur" hanya boleh muncul
   * pada gambar yang sumbernya ada — dan itu keputusan saat render.
   */
  const [sources, setSources] = useState<Record<string, File>>({});
  /** Berkas yang menunggu hasil dialog crop; tidak pernah dibaca saat render. */
  const pendingFile = useRef<File | null>(null);
  /** Dibatalkan saat komponen dilepas agar antrean unggah berhenti. */
  const abort = useRef<AbortController | null>(null);

  const [crop, setCrop] = useState<{ src: string; replaceIndex: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');

  const remaining = Math.max(0, max - value.length);
  const full = remaining === 0;
  const frameStyle = { aspectRatio: String(aspect) };

  // Laporkan status sibuk ke form induk agar tombol Simpan bisa dikunci, dan
  // bebaskan kuncinya bila komponen dilepas saat masih mengunggah.
  //
  // Badan efek sengaja memakai kurung kurawal: bentuk ringkas
  // `useEffect(() => onBusyChange?.(busy), …)` MENGEMBALIKAN nilai balik
  // callback, dan React memperlakukan nilai balik efek sebagai fungsi
  // pembersih — pemanggil yang callback-nya mengembalikan sesuatu (mis.
  // `(b) => (ref.current = b)`) akan membuat React melempar galat saat efek
  // dibersihkan.
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    return () => onBusyChange?.(false);
  }, [onBusyChange]);

  useEffect(() => {
    return () => {
      abort.current?.abort();
    };
  }, []);

  const closeCropper = useCallback(() => setCrop(null), []);

  /**
   * Satu-satunya tempat object URL dialog crop dibebaskan — saat dialog
   * berganti gambar, ditutup, atau komponen dilepas. Menaruhnya di sini (bukan
   * juga di `closeCropper`) mencegah URL bocor pada jalur tutup mana pun.
   */
  useEffect(() => {
    if (!crop) return;
    const { src } = crop;
    return () => URL.revokeObjectURL(src);
  }, [crop]);

  /** Satu berkas → dialog crop. Banyak berkas → potong otomatis + unggah paralel. */
  const handleFiles = useCallback(
    async (files: File[]) => {
      if (busy) return;
      setError('');

      if (files.length === 0) {
        setError('Tidak ada berkas gambar yang bisa dipakai dari pilihan itu.');
        return;
      }
      if (full) {
        setError(`Maksimal ${max} gambar. Hapus salah satu untuk menambah yang baru.`);
        return;
      }

      const accepted = files.slice(0, remaining);
      const skipped = files.length - accepted.length;

      // Keputusan crop-manual vs potong-otomatis mengikuti apa yang DIPILIH
      // admin, bukan berapa yang muat. Kalau ia menyeret 5 foto sementara
      // tersisa 1 slot, membuka dialog crop terasa seperti aplikasi salah
      // membaca maksudnya — yang benar: proses 1 foto itu lalu beri tahu
      // sisanya dilewati.
      if (files.length === 1) {
        const file = accepted[0];
        pendingFile.current = file;
        setCrop({ src: URL.createObjectURL(file), replaceIndex: null });
        return;
      }

      abort.current = new AbortController();
      setBusy(true);
      setProgress({ done: 0, total: accepted.length });
      try {
        const { items, urls, failures } = await uploadImageBatch(accepted, {
          aspect,
          category,
          signal: abort.current.signal,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        if (abort.current.signal.aborted) return;

        setSources((prev) => {
          const next = { ...prev };
          for (const it of items) next[it.url] = it.file;
          return next;
        });
        onChange([...value, ...urls].slice(0, max));

        const notes: string[] = [];
        if (failures.length > 0) {
          const names = failures.slice(0, 3).map((f) => f.name).join(', ');
          notes.push(
            `${failures.length} gambar gagal (${names}${failures.length > 3 ? ', …' : ''}).`,
          );
        }
        if (skipped > 0) notes.push(`${skipped} gambar dilewati karena kuota ${max} sudah penuh.`);
        if (files.length >= MAX_BATCH_FILES) {
          notes.push(`Maksimal ${MAX_BATCH_FILES} berkas dibaca sekali jalan.`);
        }
        setError(notes.join(' '));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Gagal mengunggah gambar.');
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [aspect, busy, category, full, max, onChange, remaining, value],
  );

  const intake = useMediaIntake({ onFiles: (f) => void handleFiles(f), disabled: busy || full });

  /** Hasil dialog crop — gambar baru atau mengganti gambar yang sudah ada. */
  const onCropped = async (blob: Blob) => {
    if (!crop) return;
    const replaceIndex = crop.replaceIndex;
    const source = replaceIndex === null ? pendingFile.current : sources[value[replaceIndex]];

    setBusy(true);
    try {
      const file = new File([blob], `${category}.jpg`, { type: 'image/jpeg' });
      const url = await uploadApi.upload(file, category);
      if (source) setSources((prev) => ({ ...prev, [url]: source }));

      if (replaceIndex === null) {
        onChange([...value, url].slice(0, max));
      } else {
        onChange(value.map((u, i) => (i === replaceIndex ? url : u)));
      }
      pendingFile.current = null;
      closeCropper();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengunggah gambar');
      closeCropper();
    } finally {
      setBusy(false);
    }
  };

  const removeAt = (i: number) => {
    const gone = value[i];
    setSources((prev) => {
      const next = { ...prev };
      delete next[gone];
      return next;
    });
    onChange(value.filter((_, idx) => idx !== i));
  };

  const makePrimary = (i: number) => {
    if (i === 0) return;
    const next = [...value];
    const [picked] = next.splice(i, 1);
    onChange([picked, ...next]);
  };

  /** Buka dialog crop untuk memperbaiki komposisi gambar hasil potong otomatis. */
  const recrop = (i: number) => {
    const file = sources[value[i]];
    if (!file) return;
    setCrop({ src: URL.createObjectURL(file), replaceIndex: i });
  };

  return (
    <div className="block">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-text-primary)]">{label}</span>
        <span className="rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)]">
          {value.length}/{max}
        </span>
        {!full && (
          <button
            type="button"
            onClick={intake.openFolder}
            disabled={busy}
            className="ml-auto text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50 cursor-pointer"
          >
            Unggah satu folder
          </button>
        )}
      </div>

      <div
        {...intake.dropzoneProps}
        className={`rounded-2xl outline-none transition ${
          intake.dragging
            ? 'ring-2 ring-[var(--color-primary)] ring-offset-2 ring-offset-[var(--color-background)]'
            : ''
        }`}
      >
        {/* 5 kolom di layar lebar agar 10 gambar rapi dalam dua baris. */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {value.map((url, i) => (
            <div
              key={url + i}
              style={frameStyle}
              className="group relative overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]"
            >
              <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
              {showPrimary && i === 0 && (
                <span className="absolute left-1.5 top-1.5 rounded-md bg-[var(--color-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  Utama
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-black/50 px-2 py-1 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                <div className="flex items-center gap-2">
                  {showPrimary && i !== 0 && (
                    <button
                      type="button"
                      onClick={() => makePrimary(i)}
                      className="cursor-pointer text-[11px] font-medium text-white hover:text-[var(--color-secondary-light)]"
                    >
                      <span className="inline-flex items-center gap-1">
                        <StarIcon className="h-3 w-3" /> Utama
                      </span>
                    </button>
                  )}
                  {Boolean(sources[url]) && (
                    <button
                      type="button"
                      onClick={() => recrop(i)}
                      title="Atur posisi & zoom gambar ini"
                      className="cursor-pointer text-[11px] font-medium text-white hover:text-[var(--color-secondary-light)]"
                    >
                      Atur
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeAt(i)}
                  className="cursor-pointer text-[11px] font-medium text-white hover:text-red-300"
                >
                  Hapus
                </button>
              </div>
            </div>
          ))}

          {!full && (
            <button
              type="button"
              onClick={intake.openFiles}
              disabled={busy}
              style={frameStyle}
              className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-center text-[var(--color-text-secondary)] transition hover:border-[var(--color-border-focus)] hover:text-[var(--color-text-primary)] disabled:opacity-50"
            >
              {busy ? (
                <>
                  <span className="text-[11px] font-semibold">
                    {progress ? `${progress.done}/${progress.total}` : 'Mengunggah…'}
                  </span>
                  <span className="h-1 w-3/4 overflow-hidden rounded-full bg-[var(--color-border)]">
                    <span
                      className="block h-full rounded-full bg-[var(--color-primary)] transition-all"
                      style={{
                        width: progress ? `${(progress.done / progress.total) * 100}%` : '30%',
                      }}
                    />
                  </span>
                </>
              ) : (
                <>
                  <PlusSquareIcon className="h-6 w-6" />
                  <span className="text-[11px] font-medium leading-tight">Tambah Gambar</span>
                </>
              )}
            </button>
          )}
        </div>
        {intake.inputs}
      </div>

      <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
        {hint ? `${hint} ` : ''}
        Bisa pilih banyak berkas sekaligus, seret folder ke sini, atau tempel tangkapan layar.
        Lebih dari satu gambar dipotong otomatis ke tengah — klik <b>Atur</b> untuk memperbaiki.
      </p>
      {error && <p className="mt-1 text-xs text-red-600 dark:text-red-300">{error}</p>}

      {crop &&
        createPortal(
          <ImageCropper
            src={crop.src}
            aspect={aspect}
            busy={busy}
            onCancel={closeCropper}
            onCropped={onCropped}
          />,
          document.body,
        )}
    </div>
  );
}
