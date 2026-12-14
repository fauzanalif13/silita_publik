import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { dokumenApi, uploadApi, ApiError } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Loading,
  Modal,
  PrimaryButton,
  SecondaryButton,
  inputClass,
} from '../../components/ui';
import { DOC_CATEGORIES, ROLE_LABELS, type OfficeDocument, type Role } from '../../types';

const CAT_LABEL: Record<string, string> = Object.fromEntries(DOC_CATEGORIES.map((c) => [c.value, c.label]));

/** Role yang bisa dipilih sebagai pemboleh akses (superadmin selalu boleh). */
const ACCESS_ROLES = (Object.keys(ROLE_LABELS) as Role[]).filter((r) => r !== 'superadmin');

const emptyForm = {
  title: '',
  category: 'sk',
  description: '',
  access_roles: [] as string[],
  file_url: '',
  file_name: '',
};

function fmtDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Dokumen Kantor (Fase 3 kearsipan) — dokumen non-surat (SK, MoU, blanko, nota
 * dinas) dengan folder kategori, hak akses per role, pratinjau berkas, & versi.
 * Semua pengguna melihat dokumen sesuai haknya; pengelolaan khusus Admin Surat.
 */
export default function DokumenKantorPage() {
  const { canManageSurat } = useAuth();
  const { toast, showToast } = useToast();
  const [docs, setDocs] = useState<OfficeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OfficeDocument | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Tambah versi
  const verInput = useRef<HTMLInputElement>(null);
  const [verFor, setVerFor] = useState<number | null>(null);
  const [verNote, setVerNote] = useState('');
  const [verBusy, setVerBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    dokumenApi
      .list(activeCat || undefined)
      .then((r) => setDocs(r.data ?? []))
      .catch(() => showToast('Gagal memuat dokumen', 'error'))
      .finally(() => setLoading(false));
  }, [activeCat, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };
  const openEdit = (d: OfficeDocument) => {
    setEditing(d);
    setForm({
      title: d.title,
      category: d.category,
      description: d.description ?? '',
      access_roles: (d.access_roles ?? '').split(',').map((s) => s.trim()).filter(Boolean),
      file_url: d.file_url,
      file_name: d.file_name,
    });
    setModalOpen(true);
  };

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>, forVersion = false) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    forVersion ? setVerBusy(true) : setUploading(true);
    try {
      const url = await uploadApi.upload(file, 'document');
      if (forVersion && verFor != null) {
        await dokumenApi.addVersion(verFor, { file_url: url, file_name: file.name, note: verNote.trim() });
        showToast('Versi baru tersimpan');
        setVerFor(null);
        setVerNote('');
        load();
      } else {
        setForm((f) => ({ ...f, file_url: url, file_name: file.name }));
        showToast('Berkas terunggah');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengunggah berkas', 'error');
    } finally {
      forVersion ? setVerBusy(false) : setUploading(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      category: form.category,
      description: form.description.trim() || undefined,
      access_roles: form.access_roles,
      file_url: form.file_url,
      file_name: form.file_name,
    };
    try {
      if (editing) await dokumenApi.update(editing.id, payload);
      else await dokumenApi.create(payload);
      showToast(editing ? 'Dokumen diperbarui' : 'Dokumen ditambahkan');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan dokumen', 'error');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (d: OfficeDocument) => {
    if (!window.confirm(`Hapus dokumen "${d.title}" beserta seluruh versinya?`)) return;
    try {
      await dokumenApi.remove(d.id);
      showToast('Dokumen dihapus');
      load();
    } catch {
      showToast('Gagal menghapus', 'error');
    }
  };

  const toggleRole = (r: string) =>
    setForm((f) => ({
      ...f,
      access_roles: f.access_roles.includes(r) ? f.access_roles.filter((x) => x !== r) : [...f.access_roles, r],
    }));

  const openVersionHistory = async (d: OfficeDocument) => {
    if (expanded === d.id) {
      setExpanded(null);
      return;
    }
    // Muat versi lengkap bila belum ada.
    if (!d.versions) {
      const res = await dokumenApi.get(d.id).catch(() => null);
      if (res?.data) {
        const updated = res.data;
        setDocs((prev) => prev.map((x) => (x.id === d.id ? updated : x)));
      }
    }
    setExpanded(d.id);
  };

  const accessLabel = (d: OfficeDocument) => {
    const roles = (d.access_roles ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (roles.length === 0) return 'Semua pengguna';
    return roles.map((r) => ROLE_LABELS[r as Role] ?? r).join(', ');
  };

  return (
    <div className="space-y-5">
      {toast}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Dokumen Kantor</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Arsip dokumen non-surat (SK, MoU, blanko, nota dinas) dengan folder kategori, hak akses per peran, &amp; riwayat versi.
          </p>
        </div>
        {canManageSurat && <PrimaryButton onClick={openCreate}>+ Tambah Dokumen</PrimaryButton>}
      </div>

      {/* Folder kategori */}
      <div className="flex flex-wrap gap-2">
        {[{ value: '', label: 'Semua' }, ...DOC_CATEGORIES].map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setActiveCat(c.value)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition cursor-pointer ${
              activeCat === c.value
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Card><Loading /></Card>
      ) : docs.length === 0 ? (
        <Card><EmptyState title="Belum ada dokumen" subtitle="Dokumen kantor yang dapat Anda akses akan muncul di sini." /></Card>
      ) : (
        <div className="space-y-3">
          {docs.map((d) => (
            <Card key={d.id} className="p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-[var(--color-text-primary)]">{d.title}</h3>
                    <Badge tone="info">{CAT_LABEL[d.category] ?? d.category}</Badge>
                    <span className="text-xs text-[var(--color-text-secondary)]">v{d.current_version}</span>
                  </div>
                  {d.description && <p className="text-sm text-[var(--color-text-secondary)] mt-1">{d.description}</p>}
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                    Akses: {accessLabel(d)} · diperbarui {fmtDate(d.updated_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {d.file_url && (
                    <a
                      href={d.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Lihat / Unduh
                    </a>
                  )}
                  <button type="button" onClick={() => openVersionHistory(d)} className="text-sm text-[var(--color-text-secondary)] hover:underline cursor-pointer">
                    Versi ({d.current_version})
                  </button>
                </div>
              </div>

              {/* Riwayat versi */}
              {expanded === d.id && (
                <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
                  <ul className="space-y-1.5">
                    {(d.versions ?? []).map((v) => (
                      <li key={v.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-[var(--color-text-secondary)]">
                          v{v.version} · {fmtDate(v.created_at)} {v.note ? `· ${v.note}` : ''}
                        </span>
                        {v.file_url && (
                          <a href={v.file_url} target="_blank" rel="noopener noreferrer" className="text-[var(--color-primary)] hover:underline shrink-0">
                            Buka
                          </a>
                        )}
                      </li>
                    ))}
                    {(d.versions ?? []).length === 0 && (
                      <li className="text-sm text-[var(--color-text-secondary)]">Belum ada riwayat versi.</li>
                    )}
                  </ul>
                </div>
              )}

              {/* Aksi pengelolaan */}
              {canManageSurat && (
                <div className="mt-3 pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center gap-4">
                  <button type="button" onClick={() => openEdit(d)} className="text-sm font-medium text-[var(--color-primary)] hover:underline cursor-pointer">
                    Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVerFor(d.id);
                      setVerNote('');
                    }}
                    className="text-sm font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    Tambah Versi
                  </button>
                  <button type="button" onClick={() => onDelete(d)} className="text-sm font-medium text-red-600 dark:text-red-300 hover:underline cursor-pointer">
                    Hapus
                  </button>

                  {verFor === d.id && (
                    <div className="w-full mt-2 flex flex-wrap items-center gap-2">
                      <input
                        className={`${inputClass} flex-1 min-w-[160px]`}
                        placeholder="Catatan versi (opsional)"
                        value={verNote}
                        onChange={(e) => setVerNote(e.target.value)}
                      />
                      <input ref={verInput} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => pickFile(e, true)} />
                      <SecondaryButton type="button" onClick={() => verInput.current?.click()} disabled={verBusy}>
                        {verBusy ? 'Mengunggah…' : 'Pilih Berkas & Simpan'}
                      </SecondaryButton>
                      <button type="button" onClick={() => setVerFor(null)} className="text-sm text-[var(--color-text-secondary)] hover:underline cursor-pointer">
                        Batal
                      </button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Modal tambah/ubah dokumen */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Ubah Dokumen' : 'Tambah Dokumen'}>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Judul dokumen">
            <input className={inputClass} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kategori / folder">
              <select className={inputClass} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                {DOC_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Berkas (PDF / gambar)">
              <div className="flex items-center gap-2">
                <input ref={fileInput} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => pickFile(e)} />
                <SecondaryButton type="button" onClick={() => fileInput.current?.click()} disabled={uploading}>
                  {uploading ? 'Mengunggah…' : form.file_url ? 'Ganti Berkas' : 'Unggah Berkas'}
                </SecondaryButton>
                {form.file_name && <span className="text-xs text-[var(--color-text-secondary)] truncate">{form.file_name}</span>}
              </div>
            </Field>
          </div>
          <Field label="Deskripsi (opsional)">
            <textarea className={`${inputClass} min-h-20`} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </Field>
          <Field label="Hak akses (siapa yang boleh melihat)" hint="Kosongkan = semua pengguna. Superadmin selalu boleh.">
            <div className="grid grid-cols-2 gap-2">
              {ACCESS_ROLES.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
                  <input type="checkbox" checked={form.access_roles.includes(r)} onChange={() => toggleRole(r)} />
                  {ROLE_LABELS[r]}
                </label>
              ))}
            </div>
          </Field>
          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</PrimaryButton>
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>Batal</SecondaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
