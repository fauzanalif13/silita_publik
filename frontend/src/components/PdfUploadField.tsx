import { useRef, useState } from 'react';
import { uploadApi, ApiError } from '../lib/api';
import { SecondaryButton } from './ui';

interface PdfUploadFieldProps {
  label: string;
  /** URL PDF saat ini. Kosong = belum ada lampiran. */
  value: string;
  onChange: (url: string) => void;
  hint?: string;
  /** Dilaporkan ke induk agar tombol Simpan bisa dikunci selagi mengunggah. */
  onBusyChange?: (busy: boolean) => void;
  onError?: (message: string) => void;
}

/**
 * Field unggah berkas PDF (Maklumat, Kode Etik, laporan SKM, dsb.).
 *
 * Sebelumnya alur ini disalin ulang di tiap kartu pengaturan. Dijadikan satu
 * komponen agar validasi jenis berkas, penanganan galat, dan tampilan tautan
 * "Lihat / Ganti / Hapus" konsisten di seluruh CMS.
 */
export default function PdfUploadField({
  label,
  value,
  onChange,
  hint,
  onBusyChange,
  onError,
}: PdfUploadFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const setBusy = (busy: boolean) => {
    setUploading(busy);
    onBusyChange?.(busy);
  };

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') {
      onError?.('Berkas harus berformat PDF.');
      return;
    }
    setBusy(true);
    try {
      onChange(await uploadApi.upload(file, 'document'));
    } catch (err) {
      onError?.(err instanceof ApiError ? err.message : 'Gagal mengunggah PDF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="block">
      <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">{label}</span>

      <div className="flex flex-wrap items-center gap-2">
        <SecondaryButton type="button" onClick={() => input.current?.click()} disabled={uploading}>
          {uploading ? 'Mengunggah…' : value ? 'Ganti PDF' : 'Unggah PDF'}
        </SecondaryButton>

        {value && (
          <>
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-[var(--color-primary)] hover:underline"
            >
              Lihat PDF
            </a>
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-sm font-medium text-[var(--color-text-secondary)] hover:text-red-600 cursor-pointer"
            >
              Hapus
            </button>
          </>
        )}
      </div>

      <input ref={input} type="file" accept="application/pdf" className="hidden" onChange={onPick} />

      {hint && <span className="block text-xs text-[var(--color-text-secondary)] mt-1">{hint}</span>}
      {!value && (
        <span className="block text-xs text-[var(--color-text-secondary)] mt-1">
          Belum ada berkas — tombol unduh disembunyikan di website publik.
        </span>
      )}
    </div>
  );
}
