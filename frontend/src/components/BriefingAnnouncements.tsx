// ============================================================================
// BriefingAnnouncements — bagian "Pengumuman & Arahan" pada kartu Briefing.
//
//  • Semua staf melihat pengumuman/arahan aktif (view only).
//  • Superadmin & Admin Kepegawaian dapat menambah, mengubah, menonaktifkan,
//    dan menghapus — serta membuka RIWAYAT seluruh arahan sebelumnya.
//  • Entri aktif otomatis ikut pada pesan briefing WhatsApp (lihat backend).
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { announcementApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import type { BriefingAnnouncement } from '../types';
import { Badge, Field, Modal, PrimaryButton, SecondaryButton, inputClass } from './ui';

const KIND_LABEL: Record<string, string> = { pengumuman: 'Pengumuman', arahan: 'Arahan' };
const KIND_TAG: Record<string, string> = {
  pengumuman: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  arahan: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300',
};

/** Label kecil (badge) penanda jenis catatan. */
function KindTag({ kind }: { kind: string }) {
  return (
    <span
      className={`inline-block text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${
        KIND_TAG[kind] ?? KIND_TAG.pengumuman
      }`}
    >
      {KIND_LABEL[kind] ?? kind}
    </span>
  );
}

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function BriefingAnnouncements() {
  const { canEditBriefing } = useAuth();
  const { toast, showToast } = useToast();

  const [items, setItems] = useState<BriefingAnnouncement[]>([]);
  const [history, setHistory] = useState<BriefingAnnouncement[] | null>(null);
  const [editor, setEditor] = useState<{ open: boolean; item: BriefingAnnouncement | null }>({
    open: false,
    item: null,
  });

  const load = useCallback(() => {
    announcementApi.list(false).then((r) => setItems(r.data ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openHistory = async () => {
    try {
      const r = await announcementApi.list(true);
      setHistory(r.data ?? []);
    } catch {
      showToast('Gagal memuat riwayat', 'error');
    }
  };

  const toggleActive = async (a: BriefingAnnouncement) => {
    try {
      await announcementApi.update(a.id, { active: !a.active });
      showToast(a.active ? 'Dinonaktifkan' : 'Diaktifkan');
      load();
    } catch {
      showToast('Gagal memperbarui', 'error');
    }
  };

  const remove = async (a: BriefingAnnouncement) => {
    if (!window.confirm('Hapus pengumuman ini dari riwayat?')) return;
    try {
      await announcementApi.remove(a.id);
      showToast('Dihapus');
      load();
      if (history) openHistory();
    } catch {
      showToast('Gagal menghapus', 'error');
    }
  };

  return (
    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      {toast}
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="font-bold text-[var(--color-text-primary)]">Pengumuman &amp; Arahan</p>
        {canEditBriefing && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openHistory}
              className="text-xs font-medium text-[var(--color-text-secondary)] hover:underline cursor-pointer"
            >
              Riwayat
            </button>
            <PrimaryButton onClick={() => setEditor({ open: true, item: null })} className="!px-3 !py-1 text-xs">
              + Tambah
            </PrimaryButton>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-[var(--color-text-secondary)]">
          {canEditBriefing ? 'Belum ada pengumuman aktif. Tambahkan bila ada arahan dari pimpinan.' : 'Belum ada pengumuman.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="flex items-start gap-2.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] p-2.5">
              <div className="flex-1 min-w-0">
                <div className="mb-1"><KindTag kind={a.kind} /></div>
                <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-wrap break-words">{a.content}</p>
                <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                  {a.created_by_name} · {fmtDate(a.created_at)}
                </p>
              </div>
              {canEditBriefing && (
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button className="text-xs text-[var(--color-primary)] hover:underline cursor-pointer" onClick={() => setEditor({ open: true, item: a })}>
                    Ubah
                  </button>
                  <button className="text-xs text-[var(--color-text-secondary)] hover:underline cursor-pointer" onClick={() => toggleActive(a)}>
                    Nonaktifkan
                  </button>
                  <button className="text-xs text-red-600 dark:text-red-300 hover:underline cursor-pointer" onClick={() => remove(a)}>
                    Hapus
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Editor tambah/ubah */}
      {editor.open && (
        <AnnouncementEditor
          item={editor.item}
          onClose={() => setEditor({ open: false, item: null })}
          onSaved={(msg) => {
            showToast(msg);
            setEditor({ open: false, item: null });
            load();
          }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {/* Riwayat */}
      <Modal open={history !== null} title="Riwayat Pengumuman & Arahan" onClose={() => setHistory(null)} wide>
        {history && history.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">Belum ada riwayat.</p>
        ) : (
          <ul className="space-y-2">
            {history?.map((a) => (
              <li key={a.id} className="rounded-lg border border-[var(--color-border)] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1"><KindTag kind={a.kind} /></div>
                    <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-wrap break-words">
                      {a.content}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                      {a.created_by_name} · {fmtDate(a.created_at)}
                    </p>
                  </div>
                  {a.active ? <Badge tone="success">Aktif</Badge> : <Badge tone="neutral">Arsip</Badge>}
                </div>
                {canEditBriefing && (
                  <div className="flex gap-3 mt-2">
                    <button className="text-xs text-[var(--color-text-secondary)] hover:underline cursor-pointer" onClick={() => toggleActive(a)}>
                      {a.active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button className="text-xs text-red-600 dark:text-red-300 hover:underline cursor-pointer" onClick={() => remove(a)}>
                      Hapus
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </section>
  );
}

function AnnouncementEditor({
  item,
  onClose,
  onSaved,
  onError,
}: {
  item: BriefingAnnouncement | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [kind, setKind] = useState<string>(item?.kind ?? 'pengumuman');
  const [content, setContent] = useState(item?.content ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!content.trim()) return onError('Isi pengumuman wajib diisi');
    setBusy(true);
    try {
      if (item) await announcementApi.update(item.id, { kind, content });
      else await announcementApi.create({ kind, content, active: true });
      onSaved(item ? 'Pengumuman diperbarui' : 'Pengumuman ditambahkan');
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={item ? 'Ubah Pengumuman' : 'Tambah Pengumuman / Arahan'} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Jenis">
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="pengumuman">Pengumuman</option>
            <option value="arahan">Arahan Pimpinan</option>
          </select>
        </Field>
        <Field label="Isi" hint="Akan tampil di kartu briefing & pesan WhatsApp saat aktif.">
          <textarea className={inputClass} rows={4} value={content} onChange={(e) => setContent(e.target.value)} placeholder="mis. Apel pagi Senin dimajukan pukul 07.30." />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Batal</SecondaryButton>
        <PrimaryButton onClick={save} disabled={busy}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </PrimaryButton>
      </div>
    </Modal>
  );
}
