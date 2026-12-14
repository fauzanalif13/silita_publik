import { inputClass } from './ui';
import { CloseIcon } from './icons';

export interface LabeledPair {
  label: string;
  value: string;
}

interface PairListEditorProps {
  title: string;
  items: LabeledPair[];
  onChange: (items: LabeledPair[]) => void;
  labelPlaceholder?: string;
  valuePlaceholder?: string;
  /** Awalan tetap di depan label saat ditampilkan publik, mis. "Sebelah ". */
  labelPrefix?: string;
  addLabel?: string;
  hint?: string;
}

/**
 * Editor daftar pasangan label–nilai (mis. "Luas wilayah" → "31,84 km²").
 *
 * Saudara dari `StringListEditor`, tetapi untuk data dua kolom. Dibuat generik
 * supaya "Data Wilayah" dan "Batas Wilayah" — dan tabel serupa di masa depan —
 * memakai satu implementasi yang sama, bukan disalin per halaman.
 *
 * Catatan tata letak: tiap baris memakai `min-w-0` pada kolom input. Tanpa itu,
 * input dalam flex/grid memiliki lebar minimum bawaan (ukuran `size`) sehingga
 * baris menolak menyusut dan seluruh halaman ikut melebar ke kanan di layar
 * ponsel — persis gejala "view memanjang ke kanan" yang sering dilaporkan.
 */
export default function PairListEditor({
  title,
  items,
  onChange,
  labelPlaceholder = 'Label',
  valuePlaceholder = 'Isi',
  labelPrefix,
  addLabel = 'Tambah baris',
  hint,
}: PairListEditorProps) {
  const update = (i: number, patch: Partial<LabeledPair>) =>
    onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));

  const add = () => onChange([...items, { label: '', value: '' }]);

  const move = (i: number, dir: -1 | 1) => {
    const target = i + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[i], next[target]] = [next[target], next[i]];
    onChange(next);
  };

  return (
    <div className="block min-w-0">
      <div className="mb-1 flex items-center gap-2">
        <span className="block text-sm font-medium text-[var(--color-text-primary)]">{title}</span>
        <span className="rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)]">
          {items.length}
        </span>
      </div>

      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex min-w-0 items-start gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0">
                <input
                  className={`${inputClass} min-w-0`}
                  value={item.label}
                  placeholder={labelPlaceholder}
                  aria-label={`${title} — label baris ${i + 1}`}
                  onChange={(e) => update(i, { label: e.target.value })}
                />
                {labelPrefix && item.label.trim() !== '' && (
                  <span className="mt-1 block truncate text-[11px] text-[var(--color-text-secondary)]">
                    Tampil: “{labelPrefix}
                    {item.label}”
                  </span>
                )}
              </div>
              <input
                className={`${inputClass} min-w-0`}
                value={item.value}
                placeholder={valuePlaceholder}
                aria-label={`${title} — isi baris ${i + 1}`}
                onChange={(e) => update(i, { value: e.target.value })}
              />
            </div>

            <div className="flex shrink-0 items-center gap-1 pt-1">
              <button
                type="button"
                title="Naikkan"
                aria-label={`Naikkan baris ${i + 1}`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                title="Turunkan"
                aria-label={`Turunkan baris ${i + 1}`}
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
                className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                title="Hapus"
                aria-label={`Hapus baris ${i + 1}`}
                onClick={() => remove(i)}
                className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:border-red-300 hover:text-red-600"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}

        {items.length === 0 && (
          <p className="rounded-xl border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-xs text-[var(--color-text-secondary)]">
            Belum ada baris.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={add}
        className="mt-2 cursor-pointer text-sm font-medium text-[var(--color-primary)] hover:underline"
      >
        + {addLabel}
      </button>

      {hint && (
        <span className="mt-1 block text-xs text-[var(--color-text-secondary)]">{hint}</span>
      )}
    </div>
  );
}
