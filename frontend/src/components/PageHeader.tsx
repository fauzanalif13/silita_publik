import { useId, useState, type ReactNode } from 'react';
import HeroImageField from './HeroImageField';
import { ChevronDownIcon, ImageIcon } from './icons';

export interface PageHeaderHero {
  /** Nama halaman untuk label, mis. "Berita". */
  pageName: string;
  value: string;
  onChange: (url: string) => void;
  /**
   * True bila perubahan langsung tersimpan ke server (Berita, Layanan). Pada
   * halaman berbentuk formulir (Beranda, Profil, FAQ, Kontak) gambar baru ikut
   * tersimpan saat tombol Simpan ditekan — perbedaan ini disebut di panel agar
   * admin tidak menutup halaman mengira sudah tersimpan.
   */
  autoSaved?: boolean;
}

/**
 * Judul halaman dashboard + pengaturan gambar header yang tersembunyi.
 *
 * MASALAH YANG DIPECAHKAN: tiap menu CMS (Beranda, Profil, Berita, Layanan,
 * FAQ, Kontak) punya gambar latar header halaman publik. Sebelumnya masing-
 * masing menampilkannya sebagai kartu besar tepat di bawah judul — sebuah
 * pengaturan yang disentuh mungkin sekali setahun, tetapi setiap hari mendorong
 * pekerjaan sebenarnya (menulis berita, menyunting layanan) ke bawah layar.
 *
 * Sekarang pengaturan itu menjadi tautan kecil di bawah deskripsi judul dan
 * terbuka di tempat saat diklik. Lencana "Terpasang" memberi tahu keadaan
 * sekarang tanpa perlu membukanya, sehingga menyembunyikannya tidak berarti
 * menyembunyikan informasi.
 *
 * Dipakai oleh SEMUA menu agar letak dan cara kerjanya identik di mana pun.
 */
export default function PageHeader({
  title,
  description,
  actions,
  hero,
}: {
  title: string;
  description?: ReactNode;
  /** Tombol utama di kanan judul, mis. "+ Tulis Berita". */
  actions?: ReactNode;
  /** Bila diisi, tautan pengaturan gambar header ikut ditampilkan. */
  hero?: PageHeaderHero;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const installed = Boolean(hero?.value);

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
            {title}
          </h1>
          {description && (
            <p className="mt-1 break-words text-sm text-[var(--color-text-secondary)]">
              {description}
            </p>
          )}

          {hero && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={panelId}
              className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg text-xs font-medium text-[var(--color-primary)] transition hover:underline"
            >
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{open ? 'Sembunyikan gambar header' : 'Atur gambar header halaman'}</span>
              {installed && (
                <span className="rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-secondary)]">
                  Terpasang
                </span>
              )}
              <ChevronDownIcon
                className={`h-3 w-3 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </div>

        {actions && <div className="shrink-0">{actions}</div>}
      </div>

      {hero && open && (
        <div
          id={panelId}
          className="mt-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
        >
          <HeroImageField
            pageName={hero.pageName}
            value={hero.value}
            onChange={hero.onChange}
          />
          {!hero.autoSaved && (
            <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
              Gambar ikut tersimpan saat menekan <b>Simpan</b> di halaman ini.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
