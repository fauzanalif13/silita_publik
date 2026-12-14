import PdfUploadField from './PdfUploadField';
import { inputClass } from './ui';
import type { DokumenLampiran } from '../types';
import { CloseIcon } from './icons';

interface DokumenLampiranFieldProps {
  label: string;
  value: DokumenLampiran[];
  onChange: (items: DokumenLampiran[]) => void;
  onBusyChange?: (busy: boolean) => void;
  onError?: (message: string) => void;
  hint?: string;
}

/**
 * Daftar lampiran PDF berlabel — tiap baris punya judul yang bisa disunting
 * dan satu berkas PDF.
 *
 * Dipakai untuk bagian yang merujuk lebih dari satu dokumen resmi (mis.
 * Pemilahan Sampah merujuk dua Instruksi Wali Kota sekaligus), sehingga admin
 * bisa menambah dokumen baru tanpa perlu perubahan kode.
 */
export default function DokumenLampiranField({
  label,
  value,
  onChange,
  onBusyChange,
  onError,
  hint,
}: DokumenLampiranFieldProps) {
  const update = (i: number, patch: Partial<DokumenLampiran>) =>
    onChange(value.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));

  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i));

  const add = () => onChange([...value, { label: '', url: '' }]);

  return (
    <div className="block">
      <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">
        {label}
        <span className="ml-2 rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)] align-middle">
          {value.length}
        </span>
      </span>

      <div className="space-y-3">
        {value.map((d, i) => (
          <div
            key={i}
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 space-y-3"
          >
            <div className="flex items-start gap-2">
              <input
                className={`${inputClass} flex-1`}
                value={d.label}
                placeholder="Judul dokumen, mis. Instruksi Wali Kota Nomor 1 Tahun 2026"
                onChange={(e) => update(i, { label: e.target.value })}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Hapus dokumen ${i + 1}`}
                className="mt-1 rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:text-red-600 hover:border-red-300 cursor-pointer"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <PdfUploadField
              label="Berkas PDF"
              value={d.url}
              onChange={(url) => update(i, { url })}
              onBusyChange={onBusyChange}
              onError={onError}
            />
          </div>
        ))}

        {value.length === 0 && (
          <p className="rounded-xl border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-xs text-[var(--color-text-secondary)]">
            Belum ada lampiran dokumen.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={add}
        className="mt-2 text-sm font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
      >
        + Tambah dokumen
      </button>

      {hint && <span className="block text-xs text-[var(--color-text-secondary)] mt-1">{hint}</span>}
    </div>
  );
}
