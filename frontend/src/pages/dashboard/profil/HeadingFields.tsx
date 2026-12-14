import { Field, inputClass } from '../../../components/ui';
import type { ProfilSectionHeading } from '../../../types';

/**
 * Trio field badge + judul + subjudul.
 *
 * Tiga seksi halaman Profil (Wilayah, Struktur Organisasi, Kantor Kelurahan)
 * memakai pola header yang sama persis di website publik, jadi form-nya pun
 * satu komponen — bukan tiga salinan yang berpotensi menyimpang.
 */
export default function HeadingFields({
  value,
  onChange,
  badgeHint,
  titlePlaceholder,
}: {
  value: ProfilSectionHeading;
  onChange: (next: ProfilSectionHeading) => void;
  badgeHint?: string;
  titlePlaceholder?: string;
}) {
  const set = <K extends keyof ProfilSectionHeading>(key: K, v: ProfilSectionHeading[K]) =>
    onChange({ ...value, [key]: v });

  return (
    <>
      <Field label="Label kecil (badge)" hint={badgeHint ?? 'Teks pil kecil di atas judul seksi.'}>
        <input
          className={inputClass}
          value={value.badge}
          onChange={(e) => set('badge', e.target.value)}
          placeholder="mis. Aparatur Kecamatan"
        />
      </Field>
      <Field label="Judul seksi">
        <input
          className={inputClass}
          value={value.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder={titlePlaceholder}
        />
      </Field>
      <Field label="Subjudul">
        <textarea
          className={`${inputClass} min-h-20`}
          value={value.subtitle}
          onChange={(e) => set('subtitle', e.target.value)}
        />
      </Field>
    </>
  );
}
