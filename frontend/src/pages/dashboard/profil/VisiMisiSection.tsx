import StringListEditor from '../../../components/StringListEditor';
import { Field, inputClass } from '../../../components/ui';
import SectionCard from './SectionCard';
import type { ProfilVisiMisiSetting } from '../../../types';

/** Seksi 2 — dua kartu Visi & Misi beserta judul kartunya. */
export default function VisiMisiSection({
  titles,
  visi,
  misi,
  catatan,
  onTitlesChange,
  onVisiChange,
  onMisiChange,
  onCatatanChange,
}: {
  titles: ProfilVisiMisiSetting;
  visi: string;
  misi: string[];
  catatan: string;
  onTitlesChange: (next: ProfilVisiMisiSetting) => void;
  onVisiChange: (next: string) => void;
  onMisiChange: (next: string[]) => void;
  onCatatanChange: (next: string) => void;
}) {
  return (
    <SectionCard
      anchorId="seksi-visi-misi"
      title="2. Visi & Misi"
      description="Dua kartu berdampingan di bawah header."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Judul kartu Visi">
          <input
            className={inputClass}
            value={titles.visi_title}
            onChange={(e) => onTitlesChange({ ...titles, visi_title: e.target.value })}
          />
        </Field>
        <Field label="Judul kartu Misi">
          <input
            className={inputClass}
            value={titles.misi_title}
            onChange={(e) => onTitlesChange({ ...titles, misi_title: e.target.value })}
          />
        </Field>
      </div>

      <Field label="Visi" hint="Ditampilkan dalam tanda kutip.">
        <textarea
          className={`${inputClass} min-h-24`}
          value={visi}
          onChange={(e) => onVisiChange(e.target.value)}
          placeholder="Tulis visi kecamatan…"
        />
      </Field>

      <StringListEditor
        label="Butir Misi"
        value={misi}
        onChange={onMisiChange}
        numbered
        multiline
        placeholder="Tulis satu butir misi…"
        addLabel="Tambah butir misi"
        hint="Tiap butir tampil sebagai satu baris berikon centang."
      />

      <Field
        label="Catatan kecil di kartu Visi"
        hint="Opsional — teks miring kecil di bawah kalimat visi."
      >
        <input
          className={inputClass}
          value={catatan}
          onChange={(e) => onCatatanChange(e.target.value)}
          placeholder="Sejalan dengan Visi-Misi Wali Kota Makassar 2026."
        />
      </Field>
    </SectionCard>
  );
}
