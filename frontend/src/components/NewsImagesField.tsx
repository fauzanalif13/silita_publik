import { MAX_NEWS_IMAGES } from '../types';
import MediaGalleryField from './MediaGalleryField';

interface NewsImagesFieldProps {
  label: string;
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  aspect?: number;
  hint?: string;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Galeri gambar berita — gambar pertama menjadi "Utama" (sampul & `og:image`).
 *
 * Kini hanya pembungkus tipis di atas `MediaGalleryField`, komponen galeri
 * bersama yang menangani unggah banyak berkas, unggah folder, seret-lepas, dan
 * tempel papan klip. Nama berkas ini dipertahankan agar halaman berita tidak
 * perlu diubah, sekaligus menjadi tempat menaruh setelan khas berita (batas 10
 * gambar, kategori unggahan `news`).
 */
export default function NewsImagesField({
  label,
  value,
  onChange,
  max = MAX_NEWS_IMAGES,
  aspect = 16 / 9,
  hint,
  onBusyChange,
}: NewsImagesFieldProps) {
  return (
    <MediaGalleryField
      label={label}
      value={value}
      onChange={onChange}
      max={max}
      aspect={aspect}
      category="news"
      hint={hint}
      showPrimary
      onBusyChange={onBusyChange}
    />
  );
}
