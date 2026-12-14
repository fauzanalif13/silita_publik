import { Field, inputClass } from '../../../components/ui';
import SectionCard from './SectionCard';
import type { ProfilHeroSetting } from '../../../types';

/**
 * Seksi 1 — teks header halaman Profil (judul besar, judul sorot, pengantar).
 *
 * Gambar latar headernya tidak lagi di sini: ia pindah ke panel tersembunyi di
 * bawah judul halaman (`PageHeader`), seragam dengan menu CMS lainnya.
 */
export default function HeaderSection({
  value,
  onChange,
}: {
  value: ProfilHeroSetting;
  onChange: (next: ProfilHeroSetting) => void;
}) {
  const set = <K extends keyof ProfilHeroSetting>(key: K, v: ProfilHeroSetting[K]) =>
    onChange({ ...value, [key]: v });

  return (
    <SectionCard
      anchorId="seksi-header"
      title="1. Header halaman"
      description="Judul besar & kalimat pengantar paling atas halaman Profil."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Judul" hint="Bagian pertama judul (putih).">
          <input
            className={inputClass}
            value={value.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Profil"
          />
        </Field>
        <Field label="Judul sorot" hint="Bagian yang diwarnai gradasi amber.">
          <input
            className={inputClass}
            value={value.title_accent}
            onChange={(e) => set('title_accent', e.target.value)}
            placeholder="Kecamatan Tamalanrea"
          />
        </Field>
      </div>

      <Field label="Kalimat pengantar">
        <textarea
          className={`${inputClass} min-h-20`}
          value={value.subtitle}
          onChange={(e) => set('subtitle', e.target.value)}
        />
      </Field>
    </SectionCard>
  );
}
