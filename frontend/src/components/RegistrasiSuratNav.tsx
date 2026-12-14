/* ============================================================================
   RegistrasiSuratNav — pintasan beralih jenis registrasi surat.
   ----------------------------------------------------------------------------
   MASALAH YANG DIPECAHKAN: mendaftarkan surat masuk dan surat keluar adalah dua
   formulir berbeda di dua alamat berbeda. Sebelumnya satu-satunya jalan pindah
   di antara keduanya adalah kembali ke sidebar — di ponsel berarti membuka laci
   menu, menelusuri grup, lalu mengetuk item yang benar. Padahal petugas
   persuratan justru bolak-balik antara keduanya sepanjang hari.

   Dua kartu ini tampil di Buku Surat DAN di atas kedua formulir registrasi,
   sehingga berpindah jenis cukup satu ketukan dan jenis yang sedang dibuka
   selalu terlihat jelas. Polanya sengaja meniru PanduanTopicNav yang sudah
   dipakai di Panduan & Dasar Hukum: label tebal, satu baris penjelasan, dan
   kartu aktif ditandai warna — sudah dikenal pengguna, jadi tidak perlu
   dipelajari lagi.

   Kartu "Surat Masuk" hanya digambar untuk pemegang hak Kearsipan; bagi
   pengguna lain komponen ini menyusut menjadi satu kartu Surat Keluar.
   ========================================================================== */

import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon, type IconName } from './icons';

interface Pintasan {
  to: string;
  label: string;
  desc: string;
  ikon: IconName;
}

const KELUAR: Pintasan = {
  to: '/dashboard/nomor-surat/registrasi',
  label: 'Registrasi Surat Keluar',
  desc: 'Ambil nomor surat keluar — otomatis terindeks di Kearsipan.',
  ikon: 'send',
};

const MASUK: Pintasan = {
  to: '/dashboard/surat/baru',
  label: 'Registrasi Surat Masuk',
  desc: 'Unggah surat masuk, isinya dibaca otomatis, lalu diarsipkan.',
  ikon: 'inbox',
};

export default function RegistrasiSuratNav({ className = '' }: { className?: string }) {
  const { canManageSurat } = useAuth();
  const pintasan = canManageSurat ? [MASUK, KELUAR] : [KELUAR];

  return (
    <nav
      aria-label="Registrasi surat"
      className={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${className}`}
    >
      {pintasan.map((p) => (
        <NavLink
          key={p.to}
          to={p.to}
          className={({ isActive }) =>
            `flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
              isActive
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]'
                : 'border-[var(--color-border)] hover:bg-[var(--color-surface)]'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                  isActive
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                }`}
              >
                <Icon name={p.ikon} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[var(--color-text-primary)]">
                  {p.label}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-[var(--color-text-secondary)]">
                  {p.desc}
                </span>
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
