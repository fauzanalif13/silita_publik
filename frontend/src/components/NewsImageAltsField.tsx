// ============================================================================
// TEKS ALTERNATIF (ALT) PER GAMBAR BERITA
// ----------------------------------------------------------------------------
// Satu baris masukan per gambar galeri, ditampilkan berdampingan dengan
// pratinjau gambarnya supaya jelas keterangan mana untuk foto mana.
//
// MENGAPA FITUR INI ADA:
// Sebelum ada kolom `image_alts`, SELURUH gambar galeri di website publik
// memakai judul berita sebagai atribut `alt`. Untuk berita dengan 10 foto,
// kesepuluhnya beralt sama. Dua akibatnya: Google Images tidak bisa membedakan
// satu foto dari lainnya, dan pengguna pembaca layar hanya mendengar judul yang
// sama sepuluh kali tanpa tahu isi tiap foto.
//
// SENGAJA OPSIONAL. Gambar yang alt-nya dibiarkan kosong tetap aman — website
// publik jatuh ke judul berita seperti perilaku lama. Jadi berita lama tidak
// perlu disentuh dan admin tidak dipaksa mengisi 10 kotak sebelum bisa menyimpan.
// ============================================================================

import { inputClass } from './ui';

/** Panjang alt yang wajar. Lebih dari ini biasanya sudah jadi kalimat berita. */
const ALT_MAX = 125;

interface NewsImageAltsFieldProps {
  /** URL gambar galeri — menentukan jumlah & urutan baris. */
  images: string[];
  /** Nilai alt saat ini, sejajar indeks dengan `images`. */
  value: string[];
  onChange: (alts: string[]) => void;
  /** Judul berita, ditampilkan sebagai contoh nilai cadangan. */
  fallback: string;
}

export default function NewsImageAltsField({
  images,
  value,
  onChange,
  fallback,
}: NewsImageAltsFieldProps) {
  // Tanpa gambar tidak ada yang perlu diberi keterangan.
  if (images.length === 0) return null;

  const setAt = (index: number, text: string) => {
    // Daftar SELALU dinormalisasi ke panjang `images` sebelum diubah. Tanpa ini,
    // mengisi kotak ke-5 lebih dulu akan menghasilkan array bercelah (`[,,,,"x"]`)
    // yang indeksnya bisa bergeser saat dikirim ke API.
    const next = images.map((_, i) => value[i] ?? '');
    next[index] = text;
    onChange(next);
  };

  const filled = value.filter((a) => a?.trim()).length;

  return (
    <div>
      <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">
        Teks alternatif gambar{' '}
        <span className="font-normal text-[var(--color-text-secondary)]">
          (opsional — {filled}/{images.length} terisi)
        </span>
      </span>
      <p className="text-xs text-[var(--color-text-secondary)] mb-3">
        Jelaskan isi tiap foto dalam satu kalimat singkat, mis.{' '}
        <em>&ldquo;Camat Tamalanrea meninjau perbaikan drainase di Jalan Kapasa Raya&rdquo;</em>.
        Membantu foto ditemukan di Google Images dan dibacakan untuk pengunjung
        dengan gangguan penglihatan. Yang dibiarkan kosong otomatis memakai judul
        berita.
      </p>

      <div className="space-y-2">
        {images.map((src, i) => {
          const current = value[i] ?? '';
          const tooLong = current.trim().length > ALT_MAX;
          return (
            <div key={`${src}-${i}`} className="flex items-start gap-3">
              {/* Pratinjau kecil — sengaja <img> biasa: sumbernya subdomain
                  unggahan SILITA dan tidak perlu dioptimasi ulang. */}
              <img
                src={src}
                alt=""
                aria-hidden
                loading="lazy"
                decoding="async"
                className="h-12 w-16 shrink-0 rounded-lg border border-[var(--color-border)] object-cover"
              />
              <div className="min-w-0 flex-1">
                <input
                  className={inputClass}
                  value={current}
                  onChange={(e) => setAt(i, e.target.value)}
                  maxLength={200}
                  placeholder={
                    i === 0
                      ? `Gambar utama — mis. ${fallback.slice(0, 60) || 'isi foto'}`
                      : `Gambar ${i + 1}`
                  }
                  aria-label={`Teks alternatif gambar ${i + 1}`}
                />
                {tooLong && (
                  <span className="mt-1 block text-xs text-amber-600 dark:text-amber-300">
                    {current.trim().length} karakter — sebaiknya di bawah {ALT_MAX};
                    alt yang panjang dipotong pembaca layar.
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
