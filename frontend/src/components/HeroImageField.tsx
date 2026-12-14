import ImageUploadField from './ImageUploadField';

/**
 * Pengunggah gambar latar header halaman publik.
 *
 * Satu komponen untuk SEMUA menu (Beranda, Profil, Berita, Layanan, Kontak,
 * FAQ) supaya label, rasio, dan penjelasannya tidak berbeda-beda per halaman.
 *
 * Penting untuk dipahami admin — dan karenanya ditulis di `hint`: gambar ini
 * dipasang di BELAKANG judul sebagai latar, bukan sebagai blok gambar
 * tersendiri. Header karenanya tetap ringkas dan tidak memakan layar pertama
 * pengunjung, berapa pun tinggi gambar yang diunggah.
 */
export default function HeroImageField({
  pageName,
  value,
  onChange,
}: {
  /** Nama halaman untuk label, mis. "Berita". */
  pageName: string;
  value: string;
  onChange: (url: string) => void;
}) {
  return (
    <ImageUploadField
      label={`Gambar latar header halaman ${pageName}`}
      value={value}
      onChange={onChange}
      category="beranda"
      aspect={16 / 9}
      showRatio
      hint="Dipasang di belakang judul sebagai latar — tidak menambah tinggi halaman. Kosongkan untuk memakai latar gradasi biru bawaan."
    />
  );
}
