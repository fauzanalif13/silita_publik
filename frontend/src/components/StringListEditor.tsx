import { inputClass } from './ui';
import { CloseIcon } from './icons';

interface StringListEditorProps {
  label: string;
  value: string[];
  onChange: (items: string[]) => void;
  /** Tampilkan nomor urut (untuk daftar bernomor seperti butir kode etik). */
  numbered?: boolean;
  /** Gunakan textarea (butir panjang) alih-alih input satu baris. */
  multiline?: boolean;
  placeholder?: string;
  addLabel?: string;
  hint?: string;
}

/**
 * Editor daftar teks: tambah, hapus, dan geser urutan butir.
 *
 * Dipakai untuk butir Kode Etik dan daftar unsur pada laporan SKM. Dibuat
 * generik supaya pola "daftar yang bisa diurutkan" tidak ditulis ulang di
 * setiap kartu pengaturan.
 */
export default function StringListEditor({
  label,
  value,
  onChange,
  numbered = false,
  multiline = false,
  placeholder,
  addLabel = 'Tambah butir',
  hint,
}: StringListEditorProps) {
  const update = (i: number, text: string) =>
    onChange(value.map((v, idx) => (idx === i ? text : v)));

  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i));

  const add = () => onChange([...value, '']);

  /** Geser butir ke atas/bawah. `dir` = -1 (naik) atau +1 (turun). */
  const move = (i: number, dir: -1 | 1) => {
    const target = i + dir;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[i], next[target]] = [next[target], next[i]];
    onChange(next);
  };

  return (
    <div className="block">
      <div className="flex items-center justify-between mb-1">
        <span className="block text-sm font-medium text-[var(--color-text-primary)]">
          {label}
          <span className="ml-2 rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)] align-middle">
            {value.length}
          </span>
        </span>
      </div>

      <div className="space-y-2">
        {value.map((item, i) => (
          <div key={i} className="flex items-start gap-2">
            {numbered && (
              <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[11px] font-bold text-[var(--color-text-secondary)]">
                {i + 1}
              </span>
            )}

            {multiline ? (
              <textarea
                className={`${inputClass} min-h-16 flex-1`}
                value={item}
                placeholder={placeholder}
                onChange={(e) => update(i, e.target.value)}
              />
            ) : (
              <input
                className={`${inputClass} flex-1`}
                value={item}
                placeholder={placeholder}
                onChange={(e) => update(i, e.target.value)}
              />
            )}

            <div className="flex shrink-0 items-center gap-1 pt-1">
              <button
                type="button"
                title="Naikkan"
                aria-label={`Naikkan butir ${i + 1}`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                ↑
              </button>
              <button
                type="button"
                title="Turunkan"
                aria-label={`Turunkan butir ${i + 1}`}
                disabled={i === value.length - 1}
                onClick={() => move(i, 1)}
                className="rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                ↓
              </button>
              <button
                type="button"
                title="Hapus"
                aria-label={`Hapus butir ${i + 1}`}
                onClick={() => remove(i)}
                className="rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:text-red-600 hover:border-red-300 cursor-pointer"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}

        {value.length === 0 && (
          <p className="rounded-xl border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-xs text-[var(--color-text-secondary)]">
            Belum ada butir.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={add}
        className="mt-2 text-sm font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
      >
        + {addLabel}
      </button>

      {hint && <span className="block text-xs text-[var(--color-text-secondary)] mt-1">{hint}</span>}
    </div>
  );
}
