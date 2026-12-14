import { useState, type FormEvent } from 'react';
import { settingsApi } from '../lib/api';
import { DEFAULT_KODE_ETIK } from '../lib/kodeEtik';
import { useToast } from '../hooks/useToast';
import { useSettingDoc } from '../hooks/useSettingDoc';
import PdfUploadField from './PdfUploadField';
import StringListEditor from './StringListEditor';
import SaveBar from './SaveBar';
import { Card, Field, inputClass } from './ui';
import type { KodeEtikSetting } from '../types';

/**
 * Kartu pengelola Kode Etik Pelayanan pada dashboard Layanan.
 *
 * Sebelumnya seluruh isi kode etik tertanam langsung di komponen React website
 * publik, sehingga setiap perubahan redaksi butuh deploy ulang. Kini disimpan
 * pada setting `kode_etik` dan dibaca live oleh halaman Layanan.
 */
export default function KodeEtikCard() {
  const [uploading, setUploading] = useState(false);
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<KodeEtikSetting>({
    load: () => settingsApi.getKodeEtik(),
    save: (v, since) => settingsApi.saveKodeEtik(v, since),
    fallback: DEFAULT_KODE_ETIK,
    // Gabung dengan bawaan agar field baru tetap terisi pada data lama;
    // `items` dinormalisasi agar `.map()` saat menyimpan tidak pernah gagal
    // walau JSON setting sempat berisi `null`.
    normalize: (v: KodeEtikSetting) => ({
      ...DEFAULT_KODE_ETIK,
      ...v,
      items: v?.items ?? DEFAULT_KODE_ETIK.items,
    }),
    notify: showToast,
    label: 'Kode Etik Pelayanan',
  });
  const data = doc.value;
  const setData = doc.setValue;

  const set = <K extends keyof KodeEtikSetting>(key: K, value: KodeEtikSetting[K]) =>
    setData((d) => ({ ...d, [key]: value }));

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    // Buang butir kosong agar tidak muncul sebagai nomor hampa di website.
    const payload: KodeEtikSetting = {
      ...data,
      items: data.items.map((s) => s.trim()).filter(Boolean),
    };
    if (await doc.persist(payload)) showToast('Kode Etik Pelayanan disimpan');
  };

  return (
    <Card className="p-6 space-y-4">
      {toast}

      <div>
        <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Kode Etik Pelayanan</h2>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Tampil di halaman Layanan website publik pada bagian “Kode Etik Pelayanan”.
        </p>
      </div>

      <form onSubmit={onSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Judul bagian">
            <input
              className={inputClass}
              value={data.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="Kode Etik Pelayanan"
            />
          </Field>
          <Field label="Judul di dalam kartu">
            <input
              className={inputClass}
              value={data.heading}
              onChange={(e) => set('heading', e.target.value)}
              placeholder="Kode Etik Pegawai Aparatur Sipil Negara"
            />
          </Field>
        </div>

        <Field label="Deskripsi" hint="Paragraf pengantar di bawah judul bagian.">
          <textarea
            className={`${inputClass} min-h-20`}
            value={data.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>

        <StringListEditor
          label="Butir kode etik"
          value={data.items}
          onChange={(items) => set('items', items)}
          numbered
          multiline
          addLabel="Tambah butir kode etik"
          placeholder="mis. Melaksanakan tugas dengan cermat dan disiplin."
          hint="Ditampilkan sebagai daftar bernomor. Gunakan ↑ ↓ untuk mengatur urutan."
        />

        <PdfUploadField
          label="Berkas PDF Kode Etik"
          value={data.pdf_url ?? ''}
          onChange={(url) => set('pdf_url', url)}
          onBusyChange={setUploading}
          onError={(m) => showToast(m, 'error')}
          hint="Ditautkan pada tombol “Lihat” dan “Unduh” di website publik. Bila dikosongkan, website memakai berkas Kode Etik bawaan yang sudah terpasang di sana."
        />

        <SaveBar
          saving={doc.saving || uploading}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Kode Etik"
        />
      </form>
    </Card>
  );
}
