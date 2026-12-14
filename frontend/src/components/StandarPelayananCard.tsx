import { useRef, useState, type FormEvent } from 'react';
import { settingsApi, uploadApi, ApiError } from '../lib/api';
import { DEFAULT_STANDAR_PELAYANAN } from '../lib/standarPelayanan';
import { useToast } from '../hooks/useToast';
import { useSettingDoc } from '../hooks/useSettingDoc';
import SaveBar from './SaveBar';
import { Card, Field, Modal, PrimaryButton, SecondaryButton, inputClass } from './ui';
import type { StandarPelayananService, StandarPelayananSetting } from '../types';

/** Definisi field daftar (baris) agar editor ringkas & modular. */
const LIST_FIELDS: { key: keyof StandarPelayananService; label: string }[] = [
  { key: 'persyaratan', label: 'Persyaratan' },
  { key: 'prosedur', label: 'Sistem, Mekanisme & Prosedur' },
  { key: 'pengaduan', label: 'Penanganan Pengaduan' },
  { key: 'dasar_hukum', label: 'Dasar Hukum' },
  { key: 'kompetensi', label: 'Kompetensi Pelaksana' },
  { key: 'pengawasan', label: 'Pengawasan Internal' },
  { key: 'sarana', label: 'Sarana, Prasarana & Fasilitas' },
  { key: 'jaminan_pelayanan', label: 'Jaminan Pelayanan' },
  { key: 'jaminan_keamanan', label: 'Jaminan Keamanan & Keselamatan' },
  { key: 'evaluasi', label: 'Evaluasi Kinerja Pelaksana' },
];

const TEXT_FIELDS: { key: keyof StandarPelayananService; label: string }[] = [
  { key: 'jangka_waktu', label: 'Jangka Waktu Pelayanan' },
  { key: 'biaya', label: 'Biaya / Tarif' },
  { key: 'produk', label: 'Produk Pelayanan' },
  { key: 'jumlah_pelaksana', label: 'Jumlah Pelaksana' },
];

const toText = (arr: string[] | undefined) => (arr ?? []).join('\n');
const toLines = (t: string) => t.split('\n').map((s) => s.trim()).filter(Boolean);

/**
 * Kartu pengelola Standar Pelayanan pada dashboard Layanan: memuat setting
 * `standar_pelayanan` (fallback ke default dari dokumen), lalu memungkinkan
 * admin mengedit KONTEKS (intro & dasar keputusan), mengganti BERKAS PDF yang
 * diunduh warga, serta menyunting tiap layanan beserta seluruh komponennya.
 * Isi kartu ini menjadi sumber langsung bagian "Layanan Kecamatan" di website
 * publik (tamalanreakec) beserta tautan unduh PDF-nya. Modular & mandiri.
 */
export default function StandarPelayananCard() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editIndex, setEditIndex] = useState(0);
  const [draft, setDraft] = useState<StandarPelayananService | null>(null);
  const [uploading, setUploading] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<StandarPelayananSetting>({
    load: () => settingsApi.getStandarPelayanan(),
    save: (v, since) => settingsApi.saveStandarPelayanan(v, since),
    fallback: DEFAULT_STANDAR_PELAYANAN,
    // Dokumen tanpa satu pun layanan dianggap belum diisi → pakai bawaan,
    // sehingga admin melihat isi yang memang sedang tayang di website publik.
    normalize: (v: StandarPelayananSetting) =>
      v?.services?.length ? { ...DEFAULT_STANDAR_PELAYANAN, ...v } : DEFAULT_STANDAR_PELAYANAN,
    notify: showToast,
    label: 'Standar Pelayanan',
  });
  const data = doc.value;
  const setData = doc.setValue;

  const openEdit = (index: number) => {
    setEditIndex(index);
    setDraft({ ...data.services[index] });
    setModalOpen(true);
  };

  const persist = (next: StandarPelayananSetting) => doc.persist(next);

  // ----- Konteks (intro & dasar keputusan) -----
  const onSaveContext = async (e: FormEvent) => {
    e.preventDefault();
    if (await persist(data)) showToast('Konteks Standar Pelayanan disimpan');
  };

  // ----- Berkas PDF (unduhan warga) -----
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
      if (await persist({ ...data, pdf_url: url })) {
        showToast('PDF Standar Pelayanan diunggah & disimpan');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengunggah PDF', 'error');
    } finally {
      setUploading(false);
    }
  };

  // ----- Layanan (per Standar Pelayanan) -----
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const next: StandarPelayananSetting = {
      ...data,
      services: data.services.map((s, i) => (i === editIndex ? draft : s)),
    };
    if (await persist(next)) {
      showToast('Standar Pelayanan disimpan');
      setModalOpen(false);
    }
  };

  const setDraftList = (key: keyof StandarPelayananService, text: string) =>
    setDraft((d) => (d ? { ...d, [key]: toLines(text) } : d));
  const setDraftText = (key: keyof StandarPelayananService, val: string) =>
    setDraft((d) => (d ? { ...d, [key]: val } : d));

  return (
    <Card className="p-6 space-y-5">
      {toast}
      <div>
        <h2 className="font-bold text-[var(--color-text-primary)]">Standar Pelayanan</h2>
        <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
          {data.services.length} standar pelayanan · menjadi isi <b>Layanan Kecamatan</b> di website publik &amp; dapat diunduh warga (PDF).
        </p>
      </div>

      {/* Konteks: pengantar & dasar keputusan (tampil di atas daftar Layanan Kecamatan) */}
      <form onSubmit={onSaveContext} className="space-y-4 rounded-xl border border-[var(--color-border)] p-4">
        <Field label="Kalimat pembuka (intro)" hint="Tampil sebagai deskripsi di bawah judul Layanan Kecamatan.">
          <textarea
            className={`${inputClass} min-h-20`}
            value={data.intro ?? ''}
            onChange={(e) => setData((d) => ({ ...d, intro: e.target.value }))}
          />
        </Field>
        <Field label="Dasar keputusan" hint="mis. nomor & tanggal Keputusan Camat tentang Standar Pelayanan.">
          <textarea
            className={`${inputClass} min-h-16`}
            value={data.keputusan ?? ''}
            onChange={(e) => setData((d) => ({ ...d, keputusan: e.target.value }))}
          />
        </Field>
        <SaveBar
          saving={doc.saving || uploading}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Konteks"
        />
      </form>

      {/* Berkas PDF unduhan warga */}
      <div className="rounded-xl border border-[var(--color-border)] p-4">
        <p className="text-sm font-medium text-[var(--color-text-primary)] mb-1">Berkas PDF (unduhan warga)</p>
        <p className="text-xs text-[var(--color-text-secondary)] mb-3">
          Berkas ini yang diunduh warga lewat tautan “Klik di sini untuk mengunduh file PDF” di halaman Layanan.
        </p>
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

      {/* Daftar layanan */}
      <ul className="divide-y divide-[var(--color-border)]">
        {data.services.map((s, i) => (
          <li key={s.id} className="py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">{s.title}</p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {s.persyaratan.length} persyaratan · {s.prosedur.length} langkah · {s.jangka_waktu}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openEdit(i)}
              className="shrink-0 text-[var(--color-primary)] text-sm font-medium hover:underline cursor-pointer"
            >
              Ubah
            </button>
          </li>
        ))}
      </ul>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Ubah Standar Pelayanan" wide>
        {draft && (
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Nama layanan">
              <input
                className={inputClass}
                value={draft.title}
                onChange={(e) => setDraftText('title', e.target.value)}
                required
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {TEXT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <input
                    className={inputClass}
                    value={(draft[f.key] as string) ?? ''}
                    onChange={(e) => setDraftText(f.key, e.target.value)}
                  />
                </Field>
              ))}
            </div>
            {LIST_FIELDS.map((f) => (
              <Field key={f.key} label={f.label} hint="Satu item per baris.">
                <textarea
                  className={`${inputClass} min-h-24`}
                  value={toText(draft[f.key] as string[])}
                  onChange={(e) => setDraftList(f.key, e.target.value)}
                />
              </Field>
            ))}
            <div className="flex gap-3 pt-2">
              <PrimaryButton type="submit" disabled={doc.saving || doc.loadFailed}>
                {doc.saving ? 'Menyimpan…' : 'Simpan'}
              </PrimaryButton>
              <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
                Batal
              </SecondaryButton>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
