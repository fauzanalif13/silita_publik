import type { ReactNode } from 'react';
import { PrimaryButton, SecondaryButton } from './ui';

interface SaveBarProps {
  saving: boolean;
  /** Ada suntingan yang belum disimpan. */
  dirty: boolean;
  /** Pemuatan gagal — menyimpan diblokir agar dokumen lama tidak tertimpa. */
  loadFailed?: boolean;
  /** Muat ulang dokumen dari server (dipakai saat pemuatan gagal/bentrok). */
  onReload?: () => void;
  label?: string;
  /** Peringatan isi yang belum lengkap (tidak memblokir penyimpanan). */
  warnings?: string[];
  children?: ReactNode;
}

/**
 * Bilah simpan yang menempel di bawah layar untuk seluruh form konten CMS.
 *
 * Menyatukan tiga hal yang sebelumnya ditulis ulang (atau terlupa) di tiap
 * halaman: tombol simpan, daftar peringatan isi, dan — yang paling penting —
 * penanda "Belum disimpan". Penanda itu menggantikan pencegat navigasi:
 * perpindahan rute di dalam aplikasi tidak dapat dicegat tanpa mengganti
 * router, jadi keadaan tersebut dibuat selalu terlihat, bukan disembunyikan.
 */
export default function SaveBar({
  saving,
  dirty,
  loadFailed = false,
  onReload,
  label = 'Simpan',
  warnings = [],
  children,
}: SaveBarProps) {
  return (
    <>
      {loadFailed && (
        <div className="rounded-2xl border border-red-200 dark:border-red-400/25 bg-red-50 dark:bg-red-500/12 p-4">
          <p className="text-sm font-semibold text-red-800 dark:text-red-200">Konten gagal dimuat</p>
          <p className="mt-1 text-xs break-words text-red-800 dark:text-red-200">
            Menyimpan sementara dinonaktifkan agar isi yang tersimpan di server tidak tertimpa oleh
            tampilan kosong ini.
          </p>
          {onReload && (
            <SecondaryButton type="button" onClick={onReload} className="mt-3">
              Coba muat ulang
            </SecondaryButton>
          )}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-400/25 bg-amber-50 dark:bg-amber-500/12 p-4">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">Perlu diperiksa</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs break-words text-amber-800 dark:text-amber-200">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* `bottom` mengikuti tinggi navigasi bawah ponsel (0 di layar lebar),
          sehingga tombol Simpan berhenti TEPAT di atasnya — bukan di baliknya. */}
      <div
        className="sticky z-10 flex flex-wrap items-center gap-3 border-t border-[var(--color-border)] bg-[var(--color-background)]/95 py-3 backdrop-blur"
        style={{ bottom: 'var(--silita-bottom-nav, 0px)' }}
      >
        <PrimaryButton type="submit" disabled={saving || loadFailed}>
          {saving ? 'Menyimpan…' : label}
        </PrimaryButton>

        {dirty ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Belum disimpan
          </span>
        ) : (
          <span className="text-xs text-[var(--color-text-secondary)]">
            Perubahan langsung tampil di website publik.
          </span>
        )}

        {children}
      </div>
    </>
  );
}
