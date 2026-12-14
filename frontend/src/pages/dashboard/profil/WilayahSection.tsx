import PairListEditor from '../../../components/PairListEditor';
import StringListEditor from '../../../components/StringListEditor';
import { Field, Toggle, inputClass } from '../../../components/ui';
import SectionCard from './SectionCard';
import type { ProfilWilayahSetting } from '../../../types';

/** Seksi 4 — Profil Wilayah: narasi, Data Wilayah, Batas Wilayah. */
export default function WilayahSection({
  value,
  onChange,
}: {
  value: ProfilWilayahSetting;
  onChange: (next: ProfilWilayahSetting) => void;
}) {
  const set = <K extends keyof ProfilWilayahSetting>(key: K, v: ProfilWilayahSetting[K]) =>
    onChange({ ...value, [key]: v });

  return (
    <SectionCard
      anchorId="seksi-wilayah"
      title="4. Profil Wilayah"
      description="Narasi tentang kecamatan, tabel Data Wilayah, Batas Wilayah, dan daftar tautan kelurahan."
    >
      <Toggle
        checked={value.enabled}
        onChange={(v) => set('enabled', v)}
        label="Tampilkan seksi Profil Wilayah"
        hint="Seksi ini memuat teks yang dipakai Google sebagai cuplikan hasil pencarian."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Label kecil (badge)">
          <input
            className={inputClass}
            value={value.badge}
            onChange={(e) => set('badge', e.target.value)}
            placeholder="Profil Wilayah"
          />
        </Field>
        <Field label="Judul seksi">
          <input
            className={inputClass}
            value={value.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Tentang Kecamatan Tamalanrea"
          />
        </Field>
      </div>

      <StringListEditor
        label="Paragraf narasi"
        value={value.paragraphs}
        onChange={(items) => set('paragraphs', items)}
        multiline
        numbered
        placeholder="Tulis satu paragraf…"
        addLabel="Tambah paragraf"
        hint="Satu butir = satu paragraf. Tautan ke halaman Layanan & Kontak ditambahkan otomatis setelah paragraf terakhir."
      />

      <Field label="Judul tabel data wilayah">
        <input
          className={inputClass}
          value={value.facts_title}
          onChange={(e) => set('facts_title', e.target.value)}
        />
      </Field>

      <PairListEditor
        title="Data wilayah"
        items={value.facts}
        onChange={(items) => set('facts', items)}
        labelPlaceholder="mis. Luas wilayah"
        valuePlaceholder="mis. 31,84 km²"
        addLabel="Tambah data"
      />

      <Field label="Judul tabel batas wilayah">
        <input
          className={inputClass}
          value={value.boundaries_title}
          onChange={(e) => set('boundaries_title', e.target.value)}
        />
      </Field>

      <PairListEditor
        title="Batas wilayah"
        items={value.boundaries}
        onChange={(items) => set('boundaries', items)}
        labelPlaceholder="mis. Utara"
        valuePlaceholder="mis. Kecamatan Biringkanaya"
        labelPrefix="Sebelah "
        addLabel="Tambah batas"
      />

      <Field
        label="Judul daftar kelurahan"
        hint="Daftar tautannya diambil otomatis dari menu Profil → Kantor Kelurahan."
      >
        <input
          className={inputClass}
          value={value.kelurahan_title}
          onChange={(e) => set('kelurahan_title', e.target.value)}
        />
      </Field>
    </SectionCard>
  );
}
