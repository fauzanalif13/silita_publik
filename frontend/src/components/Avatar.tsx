import { useEffect, useState } from 'react';

interface AvatarProps {
  name: string;
  photoUrl?: string;
  size?: number;
  className?: string;
}

/**
 * Avatar bulat terpadu: foto profil bila ada, jatuh ke inisial nama bila
 * tidak — termasuk saat foto gagal dimuat (berkas terhapus/rusak), agar
 * tidak pernah menampilkan ikon gambar patah bawaan browser. Dipakai
 * bersama oleh topbar dashboard, Akun Saya, Manajemen Pengguna, dan daftar
 * Struktur Organisasi agar tampilannya konsisten di seluruh CMS.
 */
export default function Avatar({ name, photoUrl, size = 36, className = '' }: AvatarProps) {
  const initial = name.charAt(0).toUpperCase() || '?';
  const [broken, setBroken] = useState(false);

  // Reset status "patah" tiap kali URL foto berganti, mis. setelah user unggah ulang.
  useEffect(() => setBroken(false), [photoUrl]);

  const showPhoto = !!photoUrl && !broken;

  return (
    <div
      className={`rounded-full overflow-hidden flex items-center justify-center flex-shrink-0 font-bold ${
        showPhoto ? 'bg-[var(--color-surface)]' : 'gradient-accent text-white'
      } ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {showPhoto ? (
        <img src={photoUrl} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} />
      ) : (
        initial
      )}
    </div>
  );
}
