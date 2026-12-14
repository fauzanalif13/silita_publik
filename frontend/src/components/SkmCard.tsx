import { useState, type FormEvent } from 'react';
import { settingsApi } from '../lib/api';
import { DEFAULT_SKM } from '../lib/skm';
import { useToast } from '../hooks/useToast';
import { useSettingDoc } from '../hooks/useSettingDoc';
import PdfUploadField from './PdfUploadField';
import StringListEditor from './StringListEditor';
import SaveBar from './SaveBar';
import { Card, Field, inputClass } from './ui';
import type { SkmSetting } from '../types';

/**
 * Kartu pengelola laporan Survei Kepuasan Masyarakat pada dashboard Berita.
 *
 * Sebelumnya angka SKM tertanam langsung di komponen React website publik,
 * sehingga laporan periode berikutnya butuh deploy ulang. Kini disimpan pada
 * setting `skm` dan dibaca live oleh halaman Berita.
 */
export default function SkmCard() {
  const [uploading, setUploading] = useState(false);
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<SkmSetting>({
    load: () => settingsApi.getSkm(),
    save: (v, since) => settingsApi.saveSkm(v, since),
    fallback: DEFAULT_SKM,
    // Larik dinormalisasi agar `.map()` saat menyimpan tidak pernah gagal walau
    // JSON setting sempat berisi `null`.
    normalize: (v: SkmSetting) => ({
      ...DEFAULT_SKM,
      ...v,
      unsur_tertinggi: v?.unsur_tertinggi ?? DEFAULT_SKM.unsur_tertinggi,
      unsur_terendah: v?.unsur_terendah ?? DEFAULT_SKM.unsur_terendah,
    }),
    notify: showToast,
    label: 'laporan SKM',
  });
  const data = doc.value;
  const setData = doc.setValue;

  const set = <K extends keyof SkmSetting>(key: K, value: SkmSetting[K]) =>
    setData((d) => ({ ...d, [key]: value }));

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    const payload: SkmSetting = {
      ...data,
      unsur_tertinggi: data.unsur_tertinggi.map((s) => s.trim()).filter(Boolean),
      unsur_terendah: data.unsur_terendah.map((s) => s.trim()).filter(Boolean),
    };
    if (await doc.persist(payload)) showToast('Laporan SKM disimpan');
  };

  return (
    <Card className="p-6 space-y-4">
      {toast}

      <form onSubmit={onSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Judul bagian">
            <input
              className={inputClass}
              value={data.title}
              onChange={(e) => set('title', e.target.value)}
            />
          </Field>
          <Field label="Judul laporan" hint="mis. Laporan Semester II Tahun 2025">
            <input
              className={inputClass}
              value={data.report_title}
              onChange={(e) => set('report_title', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Deskripsi bagian">
          <textarea
            className={`${inputClass} min-h-16`}
            value={data.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>

        {/* --- Angka hasil survei --- */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Field label="Nilai konversi" hint="Skala 0–100">
            <input
              className={inputClass}
              value={data.nilai_konversi}
              onChange={(e) => set('nilai_konversi', e.target.value)}
              placeholder="90.25"
              inputMode="decimal"
            />
          </Field>
          <Field label="Nilai indeks" hint="Skala 0–4">
            <input
              className={inputClass}
              value={data.nilai_indeks}
              onChange={(e) => set('nilai_indeks', e.target.value)}
              placeholder="3.61"
              inputMode="decimal"
            />
          </Field>
          <Field label="Mutu pelayanan">
            <input
              className={inputClass}
              value={data.mutu}
              onChange={(e) => set('mutu', e.target.value)}
              placeholder="Sangat Baik"
            />
          </Field>
          <Field label="Jumlah responden">
            <input
              className={inputClass}
              value={data.responden}
              onChange={(e) => set('responden', e.target.value)}
              placeholder="281"
              inputMode="numeric"
            />
          </Field>
        </div>

        <Field
          label="Narasi laporan"
          hint="Tulis {responden} untuk menyisipkan jumlah responden secara otomatis."
        >
          <textarea
            className={`${inputClass} min-h-28`}
            value={data.report_body}
            onChange={(e) => set('report_body', e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <StringListEditor
            label="Unsur tertinggi"
            value={data.unsur_tertinggi}
            onChange={(v) => set('unsur_tertinggi', v)}
            addLabel="Tambah unsur"
            placeholder="mis. Biaya/Tarif (Gratis)"
          />
          <StringListEditor
            label="Unsur yang perlu ditingkatkan"
            value={data.unsur_terendah}
            onChange={(v) => set('unsur_terendah', v)}
            addLabel="Tambah unsur"
            placeholder="mis. Waktu Penyelesaian"
          />
        </div>

        <PdfUploadField
          label="Berkas PDF laporan SKM"
          value={data.pdf_url ?? ''}
          onChange={(url) => set('pdf_url', url)}
          onBusyChange={setUploading}
          onError={(m) => showToast(m, 'error')}
          hint="Ditautkan pada tombol “Lihat Laporan” dan “Unduh Laporan” di website publik. Bila dikosongkan, website memakai berkas laporan bawaan yang sudah terpasang di sana."
        />

        <SaveBar
          saving={doc.saving || uploading}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Laporan SKM"
        />
      </form>
    </Card>
  );
}
