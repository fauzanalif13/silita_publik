import { NEWS_REGIONS, type NewsRegionKind } from '../types';

interface NewsRegionsFieldProps {
  /** Slug wilayah yang sedang terpilih. */
  value: string[];
  onChange: (slugs: string[]) => void;
}

/** Label kelompok per tingkat wilayah. */
const GROUP_LABEL: Record<NewsRegionKind, string> = {
  kecamatan: 'Tingkat Kecamatan',
  kelurahan: 'Tingkat Kelurahan',
};

const GROUPS: NewsRegionKind[] = ['kecamatan', 'kelurahan'];

/**
 * Pilihan WILAYAH TERKAIT berita — 1 kecamatan + 8 kelurahan. Berita boleh
 * dikaitkan ke lebih dari satu wilayah (mis. kegiatan gabungan Kecamatan
 * Tamalanrea bersama Kelurahan Bira), sehingga field ini berupa chip
 * multi-pilih, bukan dropdown tunggal.
 *
 * Nilai yang disimpan adalah slug (lihat NEWS_REGIONS) — sengaja diselaraskan
 * dengan slug halaman /kelurahan/[slug] di website publik agar berita bisa
 * ditautkan langsung dari halaman kelurahan terkait.
 */
export default function NewsRegionsField({ value, onChange }: NewsRegionsFieldProps) {
  const toggle = (slug: string) =>
    onChange(value.includes(slug) ? value.filter((s) => s !== slug) : [...value, slug]);

  const clear = () => onChange([]);

  return (
    <div className="block">
      <div className="flex items-center justify-between mb-1">
        <span className="block text-sm font-medium text-[var(--color-text-primary)]">
          Wilayah terkait
          <span className="ml-2 rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)] align-middle">
            {value.length} dipilih
          </span>
        </span>
        {value.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-red-600 cursor-pointer"
          >
            Kosongkan
          </button>
        )}
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 space-y-3">
        {GROUPS.map((kind) => {
          const options = NEWS_REGIONS.filter((r) => r.kind === kind);
          if (options.length === 0) return null;
          return (
            <div key={kind}>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)] mb-1.5">
                {GROUP_LABEL[kind]}
              </p>
              <div className="flex flex-wrap gap-2">
                {options.map((r) => {
                  const active = value.includes(r.slug);
                  return (
                    <button
                      key={r.slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggle(r.slug)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                        active
                          ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
                          : 'bg-[var(--color-background)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-focus)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <span className="block text-xs text-[var(--color-text-secondary)] mt-1">
        Menandai berita ini berasal dari wilayah mana. Pengunjung website dapat
        menyaring berita per kelurahan. Boleh dikosongkan bila tidak spesifik.
      </span>
    </div>
  );
}
