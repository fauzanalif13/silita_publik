import { NEWS_ASPECT_RATIOS, type NewsAspectValue } from '../types';

interface NewsAspectFieldProps {
  value: NewsAspectValue;
  onChange: (value: NewsAspectValue) => void;
  /** True bila berita sudah punya gambar — memunculkan peringatan pemotongan ulang. */
  hasImages?: boolean;
  disabled?: boolean;
}

/** Tinggi pratinjau rasio (px) — dipakai menghitung lebar agar bentuknya akurat. */
const PREVIEW_H = 44;

/**
 * Pemilih RASIO GAMBAR berita. Rasio berlaku untuk SELURUH gambar pada satu
 * berita supaya galeri di website publik tampil seragam.
 *
 * Rasio dipilih SEBELUM mengunggah gambar karena nilainya dipakai sebagai
 * bingkai pemotongan (crop) di ImageCropper. Mengubahnya setelah ada gambar
 * tidak memotong ulang berkas yang sudah diunggah — karena itu peringatan
 * ditampilkan agar admin sadar dan bisa mengunggah ulang bila perlu.
 */
export default function NewsAspectField({
  value,
  onChange,
  hasImages = false,
  disabled = false,
}: NewsAspectFieldProps) {
  return (
    <div className="block">
      <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">
        Rasio gambar
      </span>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {NEWS_ASPECT_RATIOS.map((a) => {
          const active = a.value === value;
          return (
            <button
              key={a.value}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(a.value)}
              className={`flex items-center gap-3 rounded-xl border p-3 text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                active
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/5 ring-2 ring-[var(--color-primary)]/20'
                  : 'border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-border-focus)]'
              }`}
            >
              {/* Pratinjau bentuk rasio — tinggi tetap, lebar mengikuti rasio. */}
              <span
                aria-hidden
                className={`shrink-0 rounded-md border-2 ${
                  active
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                }`}
                style={{
                  height: PREVIEW_H,
                  width: Math.round((PREVIEW_H * a.width) / a.height),
                }}
              />
              <span className="min-w-0">
                <span
                  className={`block text-sm font-semibold ${
                    active ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-primary)]'
                  }`}
                >
                  {a.label}
                </span>
                <span className="block text-[11px] leading-snug text-[var(--color-text-secondary)] mt-0.5">
                  {a.hint}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <span className="block text-xs text-[var(--color-text-secondary)] mt-2">
        Berlaku untuk semua gambar berita ini, baik di kartu daftar maupun galeri
        halaman detail.
      </span>

      {hasImages && (
        <p className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-400/25 text-amber-800 dark:text-amber-200 text-xs px-3 py-2">
          Gambar yang sudah diunggah dipotong memakai rasio sebelumnya. Mengubah
          rasio di sini hanya mengubah bingkai tampilan — unggah ulang gambar bila
          hasil potongannya kurang pas.
        </p>
      )}
    </div>
  );
}
