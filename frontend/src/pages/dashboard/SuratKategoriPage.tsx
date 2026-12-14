import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { suratApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import {
  Card,
  Field,
  PrimaryButton,
  SecondaryButton,
  Badge,
  Modal,
  Loading,
  EmptyState,
  inputClass,
} from '../../components/ui';
import KlasifikasiPicker from '../../components/KlasifikasiPicker';
import type { SuratFieldDef, SuratKategori } from '../../types';
import { ArchiveIcon, PuzzleIcon } from '../../components/icons';

const NASIB_AKHIR_OPTS = [
  { value: '', label: '— Belum ditentukan —' },
  { value: 'musnah', label: 'Musnah' },
  { value: 'permanen', label: 'Permanen (diserahkan)' },
  { value: 'dinilai_kembali', label: 'Dinilai Kembali' },
];
const KEAMANAN_OPTS = ['', 'Biasa/Terbuka', 'Terbatas', 'Rahasia'];

/** Baris editor field dinamis (options ditulis dipisah koma). */
interface FieldRow {
  key: string;
  label: string;
  type: SuratFieldDef['type'];
  optionsText: string;
  required: boolean;
  hint: string;
}

const FIELD_TYPES: { value: SuratFieldDef['type']; label: string }[] = [
  { value: 'text', label: 'Teks' },
  { value: 'textarea', label: 'Teks panjang' },
  { value: 'date', label: 'Tanggal' },
  { value: 'number', label: 'Angka' },
  { value: 'select', label: 'Pilihan (dropdown)' },
];

const toRows = (fields?: SuratFieldDef[] | null): FieldRow[] =>
  (Array.isArray(fields) ? fields : []).map((f) => ({
    key: f.key, label: f.label, type: f.type,
    optionsText: (f.options ?? []).join(', '),
    required: f.required ?? false, hint: f.hint ?? '',
  }));

const toDefs = (rows: FieldRow[]): SuratFieldDef[] =>
  rows
    .filter((r) => r.label.trim())
    .map((r) => ({
      key: r.key, label: r.label.trim(), type: r.type,
      options: r.type === 'select'
        ? r.optionsText.split(',').map((o) => o.trim()).filter(Boolean)
        : undefined,
      required: r.required || undefined,
      hint: r.hint.trim() || undefined,
    }));

/**
 * Kelola kategori surat & kamus kata kuncinya. Kategori "belajar sendiri":
 * kata kunci bertanda "dipelajari" ditambahkan otomatis saat admin
 * mengonfirmasi kategori sebuah surat.
 */
export default function SuratKategoriPage() {
  const nav = useNavigate();
  const { toast, showToast } = useToast();
  const [items, setItems] = useState<SuratKategori[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SuratKategori | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [nama, setNama] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [fields, setFields] = useState<FieldRow[]>([]);
  // Default kearsipan kategori (autofill form surat)
  const [defKode, setDefKode] = useState('');
  const [defRetAktif, setDefRetAktif] = useState('');
  const [defRetInaktif, setDefRetInaktif] = useState('');
  const [defNasib, setDefNasib] = useState('');
  const [defKeamanan, setDefKeamanan] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    suratApi
      .listKategori()
      .then((r) => setItems(r.data ?? []))
      .catch(() => showToast('Gagal memuat kategori', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openCreate = () => {
    setEditing(null);
    setNama('');
    setDeskripsi('');
    setFields([]);
    setDefKode(''); setDefRetAktif(''); setDefRetInaktif(''); setDefNasib(''); setDefKeamanan('');
    setModalOpen(true);
  };

  const openEdit = (k: SuratKategori) => {
    setEditing(k);
    setNama(k.nama);
    setDeskripsi(k.deskripsi ?? '');
    setFields(toRows(k.fields));
    setDefKode(k.default_klasifikasi_kode ?? '');
    setDefRetAktif(k.default_retensi_aktif ? String(k.default_retensi_aktif) : '');
    setDefRetInaktif(k.default_retensi_inaktif ? String(k.default_retensi_inaktif) : '');
    setDefNasib(k.default_nasib_akhir ?? '');
    setDefKeamanan(k.default_keamanan ?? '');
    setModalOpen(true);
  };

  const addField = () =>
    setFields((rows) => [...rows, { key: '', label: '', type: 'text', optionsText: '', required: false, hint: '' }]);
  const setField = (i: number, patch: Partial<FieldRow>) =>
    setFields((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const removeField = (i: number) => setFields((rows) => rows.filter((_, idx) => idx !== i));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    setSaving(true);
    try {
      const payload = {
        nama, deskripsi, fields: toDefs(fields),
        default_klasifikasi_kode: defKode.trim(),
        default_retensi_aktif: defRetAktif ? Number(defRetAktif) : 0,
        default_retensi_inaktif: defRetInaktif ? Number(defRetInaktif) : 0,
        default_nasib_akhir: defNasib,
        default_keamanan: defKeamanan,
      };
      if (editing) await suratApi.updateKategori(editing.id, payload);
      else await suratApi.createKategori(payload);
      showToast('Kategori berhasil disimpan');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kategori', 'error');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (k: SuratKategori) => {
    if (!confirm(`Hapus kategori "${k.nama}"? Surat yang memakainya akan menjadi tanpa kategori.`)) return;
    try {
      await suratApi.removeKategori(k.id);
      showToast('Kategori berhasil dihapus');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus kategori', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {toast}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button onClick={() => nav('/dashboard/nomor-surat')} className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] cursor-pointer mb-2">
            ← Kembali ke daftar surat
          </button>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Kategori Jenis Surat</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Sistem menambah kata kunci sendiri saat Anda mengonfirmasi kategori sebuah surat.
          </p>
        </div>
        <PrimaryButton onClick={openCreate}>+ Kategori Baru</PrimaryButton>
      </div>

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <Card className="p-6">
          <EmptyState title="Belum ada kategori" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((k) => {
            const keywords = k.keywords ?? [];
            const learned = keywords.filter((w) => w.source === 'learned').length;
            return (
              <Card key={k.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-[var(--color-text-primary)]">{k.nama}</h2>
                      {k.is_system && <Badge tone="neutral">Bawaan</Badge>}
                    </div>
                    {k.deskripsi && <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">{k.deskripsi}</p>}
                    {Array.isArray(k.fields) && k.fields.length > 0 && (
                      <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                        <PuzzleIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                        {k.fields.length} form field tambahan
                      </p>
                    )}
                    {(k.default_klasifikasi_kode || k.default_retensi_aktif || k.default_nasib_akhir) && (
                      <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                        <ArchiveIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                        {k.default_klasifikasi_kode && <>Kode <b>{k.default_klasifikasi_kode}</b></>}
                        {(k.default_retensi_aktif || k.default_retensi_inaktif) ? <> · retensi {k.default_retensi_aktif ?? 0}+{k.default_retensi_inaktif ?? 0} th</> : null}
                        {k.default_nasib_akhir ? <> · {k.default_nasib_akhir === 'musnah' ? 'Musnah' : k.default_nasib_akhir === 'permanen' ? 'Permanen' : 'Dinilai Kembali'}</> : null}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 sm:shrink-0">
                    <button onClick={() => nav(`/dashboard/surat?kategori=${k.id}`)} className="text-sm text-[var(--color-primary)] hover:underline cursor-pointer">Lihat surat</button>
                    <button onClick={() => openEdit(k)} className="text-sm text-[var(--color-primary)] hover:underline cursor-pointer">Edit</button>
                    {!k.is_system && (
                      <button onClick={() => onDelete(k)} className="text-sm text-red-600 dark:text-red-300 hover:underline cursor-pointer">Hapus</button>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
                    Kata kunci ({keywords.length}) · {learned} dipelajari
                  </p>
                  {keywords.length === 0 ? (
                    <p className="text-xs text-[var(--color-text-secondary)] italic">Belum ada kata kunci.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {keywords.map((w) => (
                        <span
                          key={w.id}
                          title={w.source === 'learned' ? 'Dipelajari otomatis' : 'Bawaan'}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${
                            w.source === 'learned'
                              ? 'bg-amber-50 dark:bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-400/25'
                              : 'bg-[var(--color-surface-alt)] text-[var(--color-text-secondary)] border-[var(--color-border)]'
                          }`}
                        >
                          {w.keyword}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit Kategori' : 'Kategori Baru'} onClose={() => setModalOpen(false)}>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Nama kategori">
            <input className={inputClass} value={nama} onChange={(e) => setNama(e.target.value)} placeholder="mis. Surat Undangan" autoFocus />
          </Field>
          <Field label="Deskripsi (opsional)">
            <input className={inputClass} value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} />
          </Field>

          {/* Default kearsipan kategori — autofill form surat (pola JRA) */}
          <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <ArchiveIcon className="h-4 w-4 text-[var(--color-primary)]" /> Default Kearsipan
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] -mt-2">
              Terisi otomatis di form surat saat kategori ini dipilih (tetap bisa diubah per surat).
            </p>
            <Field label="Kode klasifikasi arsip default">
              <KlasifikasiPicker value={defKode} onChange={(kode) => setDefKode(kode)} />
            </Field>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Field label="Retensi aktif (th)">
                <input type="number" min={0} className={inputClass} value={defRetAktif} onChange={(e) => setDefRetAktif(e.target.value)} />
              </Field>
              <Field label="Retensi inaktif (th)">
                <input type="number" min={0} className={inputClass} value={defRetInaktif} onChange={(e) => setDefRetInaktif(e.target.value)} />
              </Field>
              <Field label="Nasib akhir">
                <select className={inputClass} value={defNasib} onChange={(e) => setDefNasib(e.target.value)}>
                  {NASIB_AKHIR_OPTS.map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
                </select>
              </Field>
              <Field label="Keamanan">
                <select className={inputClass} value={defKeamanan} onChange={(e) => setDefKeamanan(e.target.value)}>
                  {KEAMANAN_OPTS.map((o) => (<option key={o} value={o}>{o || '— Pilih —'}</option>))}
                </select>
              </Field>
            </div>
          </div>

          {/* Form field dinamis — sistem modular: form surat menyesuaikan otomatis */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">Form field tambahan ({fields.length})</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Field ini muncul otomatis di form surat saat kategori ini dipilih.
                </p>
              </div>
              <SecondaryButton type="button" onClick={addField}>+ Field</SecondaryButton>
            </div>
            {fields.map((f, i) => (
              <div key={i} className="rounded-xl border border-[var(--color-border)] p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    className={inputClass}
                    value={f.label}
                    onChange={(e) => setField(i, { label: e.target.value })}
                    placeholder="Label field, mis. Nomor Agenda"
                  />
                  <select className={inputClass} value={f.type} onChange={(e) => setField(i, { type: e.target.value as SuratFieldDef['type'] })}>
                    {FIELD_TYPES.map((t) => (<option key={t.value} value={t.value}>{t.label}</option>))}
                  </select>
                </div>
                {f.type === 'select' && (
                  <input
                    className={inputClass}
                    value={f.optionsText}
                    onChange={(e) => setField(i, { optionsText: e.target.value })}
                    placeholder="Pilihan dipisah koma, mis. Biasa, Segera, Sangat Segera"
                  />
                )}
                <input
                  className={inputClass}
                  value={f.hint}
                  onChange={(e) => setField(i, { hint: e.target.value })}
                  placeholder="Petunjuk singkat (opsional)"
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] cursor-pointer">
                    <input type="checkbox" className="h-4 w-4 accent-[var(--color-primary)]" checked={f.required} onChange={(e) => setField(i, { required: e.target.checked })} />
                    Wajib diisi
                  </label>
                  <button type="button" onClick={() => removeField(i)} className="text-sm text-red-600 dark:text-red-300 hover:underline cursor-pointer">Hapus field</button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <PrimaryButton type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</PrimaryButton>
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>Batal</SecondaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
