import { useRef, useState, type FormEvent } from 'react';
import { settingsApi, uploadApi, ApiError } from '../lib/api';
import { DEFAULT_MAKLUMAT } from '../lib/maklumat';
import { useToast } from '../hooks/useToast';
import { useSettingDoc } from '../hooks/useSettingDoc';
import SaveBar from './SaveBar';
import { Card, Field, inputClass } from './ui';
import type { MaklumatSetting } from '../types';

const toText = (arr: string[]) => arr.join('\n');
const toLines = (t: string) => t.split('\n').map((s) => s.trim()).filter(Boolean);

/**
 * Kartu pengelola Maklumat Pelayanan pada dashboard Layanan: edit pernyataan
 * komitmen, penanda (Camat), dan lampiran PDF yang dapat diunduh warga.
 * Modular & mandiri; hanya tampil untuk peran pengelola konten (dipakai di
 * ServicesPage yang sudah dibatasi CONTENT_ROLES).
 */
export default function MaklumatCard() {
  const [uploading, setUploading] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<MaklumatSetting>({
    load: () => settingsApi.getMaklumat(),
    save: (v, since) => settingsApi.saveMaklumat(v, since),
    fallback: DEFAULT_MAKLUMAT,
    normalize: (v: MaklumatSetting) => ({ ...DEFAULT_MAKLUMAT, ...v }),
    notify: showToast,
    label: 'Maklumat Pelayanan',
  });
  const data = doc.value;
  const setData = doc.setValue;

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    if (await doc.persist()) showToast('Maklumat Pelayanan disimpan');
  };

  const onPickPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') {
      showToast('Berkas harus PDF', 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadApi.upload(file, 'document');
      // Simpan lewat `doc.persist` agar ikut terlindungi pemeriksaan bentrok &
      // penjagaan pemuatan-gagal, sekaligus menyegarkan penanda versi.
      if (await doc.persist({ ...data, pdf_url: url })) {
        showToast('PDF Maklumat diunggah & disimpan');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengunggah PDF', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="p-6 space-y-4">
      {toast}
      <div>
        <h2 className="font-bold text-[var(--color-text-primary)]">Maklumat Pelayanan</h2>
        <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
          Pernyataan komitmen pelayanan yang tampil di halaman Layanan &amp; dapat diunduh warga (PDF).
        </p>
      </div>

      <form onSubmit={onSave} className="space-y-4">
        <Field label="Kalimat pembuka">
          <textarea
            className={`${inputClass} min-h-20`}
            value={data.intro}
            onChange={(e) => setData((d) => ({ ...d, intro: e.target.value }))}
          />
        </Field>
        <Field label="Poin komitmen" hint="Satu poin per baris.">
          <textarea
            className={`${inputClass} min-h-28`}
            value={toText(data.commitments)}
            onChange={(e) => setData((d) => ({ ...d, commitments: toLines(e.target.value) }))}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Keterangan tempat/tanggal">
            <input className={inputClass} value={data.place} onChange={(e) => setData((d) => ({ ...d, place: e.target.value }))} />
          </Field>
          <Field label="Jabatan penanda tangan">
            <input className={inputClass} value={data.signer_title} onChange={(e) => setData((d) => ({ ...d, signer_title: e.target.value }))} />
          </Field>
          <Field label="Nama penanda tangan">
            <input className={inputClass} value={data.signer_name} onChange={(e) => setData((d) => ({ ...d, signer_name: e.target.value }))} />
          </Field>
          <Field label="Pangkat / NIP (opsional)">
            <input className={inputClass} value={data.signer_meta ?? ''} onChange={(e) => setData((d) => ({ ...d, signer_meta: e.target.value }))} />
          </Field>
        </div>

        {/* Lampiran PDF */}
        <div className="rounded-xl border border-[var(--color-border)] p-4">
          <p className="text-sm font-medium text-[var(--color-text-primary)] mb-1">Lampiran PDF (unduhan warga)</p>
          <div className="flex flex-wrap items-center gap-3">
            <input ref={pdfInput} type="file" accept="application/pdf" className="hidden" onChange={onPickPdf} />
            <button
              type="button"
              onClick={() => pdfInput.current?.click()}
              disabled={uploading}
              className="border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)] font-medium px-4 py-2 rounded-xl hover:bg-[var(--color-surface)] transition cursor-pointer disabled:opacity-50"
            >
              {uploading ? 'Mengunggah…' : data.pdf_url ? 'Ganti PDF' : 'Unggah PDF'}
            </button>
            {data.pdf_url ? (
              <a href={data.pdf_url} target="_blank" rel="noopener noreferrer" className="text-sm text-[var(--color-primary)] hover:underline">
                Lihat PDF saat ini ↗
              </a>
            ) : (
              <span className="text-xs text-[var(--color-text-secondary)]">Belum ada PDF terlampir.</span>
            )}
          </div>
        </div>

        <SaveBar
          saving={doc.saving || uploading}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Maklumat"
        />
      </form>
    </Card>
  );
}
