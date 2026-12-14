import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { uploadApi, ApiError, type UploadCategory } from '../lib/api';
import ImageCropper from './ImageCropper';
import { ImageIcon } from './icons';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  category: UploadCategory;
  /** Rasio lebar/tinggi area crop, mis. 3/4 untuk foto potret, 16/9 untuk gambar lanskap. */
  aspect?: number;
  hint?: string;
  /** Tampilkan label rasio (mis. "Rasio 16:9") di dekat pratinjau. */
  showRatio?: boolean;
}

/** Ubah rasio desimal jadi teks ramah, mis. 1.777… → "16:9", 1 → "1:1". */
function ratioLabel(aspect: number): string {
  const known: Array<[number, string]> = [
    [1, '1:1'],
    [4 / 3, '4:3'],
    [3 / 4, '3:4'],
    [16 / 9, '16:9'],
    [3 / 2, '3:2'],
    [2 / 3, '2:3'],
    [21 / 9, '21:9'],
  ];
  for (const [val, text] of known) {
    if (Math.abs(aspect - val) < 0.02) return text;
  }
  // Fallback: cari pembagi bilangan bulat terdekat.
  const round = (n: number) => Math.round(n * 100) / 100;
  return `${round(aspect)}:1`;
}

/**
 * Field gambar terpadu: pilih dari perangkat → atur posisi/zoom (crop) →
 * unggah ke server SILITA. Tidak menampilkan URL mentah — itu detail teknis,
 * admin cukup melihat pratinjau. Dipakai bersama oleh Struktur Organisasi,
 * Berita, dan Beranda agar perilaku unggah & pemotongan gambar konsisten di
 * seluruh CMS.
 *
 * Penting: komponen ini TIDAK dibungkus <label>. Membungkus input file dan
 * dialog crop di dalam <label> membuat klik apa pun (termasuk saat menggeser
 * gambar di dialog crop) ikut memicu pemilih berkas. Dialog crop juga
 * dirender lewat portal ke document.body agar tidak menjadi keturunan <form>
 * — mencegah tombol di dalamnya mengirim (submit) form induk.
 */
export default function ImageUploadField({
  label,
  value,
  onChange,
  category,
  aspect = 1,
  hint,
  showRatio = false,
}: ImageUploadFieldProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [previewBroken, setPreviewBroken] = useState(false);

  // Reset status "gambar patah" tiap kali URL berganti (unggah baru/berbeda).
  useEffect(() => setPreviewBroken(false), [value]);

  // Bersihkan object URL jika komponen dilepas saat dialog crop masih terbuka.
  useEffect(() => {
    return () => {
      if (cropSrc) URL.revokeObjectURL(cropSrc);
    };
  }, [cropSrc]);

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // izinkan memilih file yang sama lagi
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Berkas harus berupa gambar.');
      return;
    }
    setError('');
    setCropSrc(URL.createObjectURL(file));
  };

  const closeCropper = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  };

  const onCropped = async (blob: Blob) => {
    setUploading(true);
    try {
      const file = new File([blob], `${category}.jpg`, { type: 'image/jpeg' });
      const url = await uploadApi.upload(file, category);
      onChange(url);
      closeCropper();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengunggah gambar');
      closeCropper();
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="block">
      <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">
        {label}
        {showRatio && (
          <span className="ml-2 rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)] align-middle">
            Rasio {ratioLabel(aspect)}
          </span>
        )}
      </span>

      <div className="space-y-2">
        <div
          className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-center"
          style={{ width: aspect >= 1 ? 128 : Math.round(128 * aspect), height: aspect >= 1 ? Math.round(128 / aspect) : 128 }}
        >
          {value && !previewBroken ? (
            <img src={value} alt="" className="w-full h-full object-cover" onError={() => setPreviewBroken(true)} />
          ) : (
            <div className="flex flex-col items-center gap-1 px-2 text-center text-[var(--color-text-secondary)]">
              <ImageIcon className="h-7 w-7 opacity-60" />
              <span className="text-[10px] leading-tight">{previewBroken ? 'Gagal memuat' : 'Belum ada foto'}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={onPickFile} />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
            className="border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)] font-medium px-4 py-2 rounded-xl hover:bg-[var(--color-surface)] active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
          >
            {uploading ? 'Mengunggah…' : value ? 'Ganti Gambar' : 'Unggah Gambar'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-xs text-red-600 dark:text-red-300 hover:underline cursor-pointer"
            >
              Hapus
            </button>
          )}
        </div>
        {hint && <span className="block text-xs text-[var(--color-text-secondary)]">{hint}</span>}
        {error && <p className="text-xs text-red-600 dark:text-red-300">{error}</p>}
      </div>

      {cropSrc &&
        createPortal(
          <ImageCropper
            src={cropSrc}
            aspect={aspect}
            busy={uploading}
            onCancel={closeCropper}
            onCropped={onCropped}
          />,
          document.body,
        )}
    </div>
  );
}
