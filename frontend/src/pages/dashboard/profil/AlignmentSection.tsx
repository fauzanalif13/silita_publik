import { Field, Toggle, inputClass } from '../../../components/ui';
import SectionCard from './SectionCard';
import type { ProfilAlignmentSetting } from '../../../types';

/** Seksi 3 — kartu biru keselarasan dengan visi-misi Wali Kota. */
export default function AlignmentSection({
  value,
  onChange,
}: {
  value: ProfilAlignmentSetting;
  onChange: (next: ProfilAlignmentSetting) => void;
}) {
  const set = <K extends keyof ProfilAlignmentSetting>(key: K, v: ProfilAlignmentSetting[K]) =>
    onChange({ ...value, [key]: v });

  return (
    <SectionCard
      anchorId="seksi-keselarasan"
      title="3. Kartu keselarasan visi-misi Wali Kota"
      description="Kartu biru gelap di bawah kartu Visi & Misi."
    >
      <Toggle
        checked={value.enabled}
        onChange={(v) => set('enabled', v)}
        label="Tampilkan kartu ini di website publik"
        hint="Matikan untuk menyembunyikan tanpa menghapus isinya."
      />

      <Field label="Judul kartu">
        <input
          className={inputClass}
          value={value.title}
          onChange={(e) => set('title', e.target.value)}
        />
      </Field>

      <Field label="Paragraf pembuka" hint="Kalimat sebelum kutipan visi kota.">
        <textarea
          className={`${inputClass} min-h-24`}
          value={value.intro}
          onChange={(e) => set('intro', e.target.value)}
        />
      </Field>

      <Field label="Kutipan visi kota" hint="Ditampilkan menonjol dalam tanda kutip.">
        <input
          className={inputClass}
          value={value.quote}
          onChange={(e) => set('quote', e.target.value)}
          placeholder="MULIA — Makassar Unggul, Inklusif, Aman, dan Berkelanjutan."
        />
      </Field>

      <Field label="Paragraf penjelas">
        <textarea
          className={`${inputClass} min-h-28`}
          value={value.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Teks tautan sumber">
          <input
            className={inputClass}
            value={value.source_label}
            onChange={(e) => set('source_label', e.target.value)}
          />
        </Field>
        <Field label="URL sumber" hint="Kosongkan bila tidak ingin menampilkan tautan.">
          <input
            className={inputClass}
            type="url"
            value={value.source_url}
            onChange={(e) => set('source_url', e.target.value)}
            placeholder="https://makassarkota.go.id/visi-dan-misi/"
          />
        </Field>
      </div>
    </SectionCard>
  );
}
