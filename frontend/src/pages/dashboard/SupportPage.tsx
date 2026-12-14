// ============================================================================
// Tiket Support — pengguna mengajukan kendala/usulan; Superadmin menindaklanjuti
// (ubah status & beri catatan). Pengguna biasa hanya melihat tiketnya sendiri.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { supportApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  inputClass,
  Loading,
  Modal,
  PrimaryButton,
  SecondaryButton,
} from '../../components/ui';
import {
  TICKET_CATEGORY_LABEL,
  TICKET_PRIORITY_LABEL,
  TICKET_STATUS_LABEL,
  type SupportTicket,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '../../types';

const STATUS_TONE: Record<TicketStatus, 'success' | 'info' | 'warning' | 'neutral'> = {
  open: 'warning',
  in_progress: 'info',
  resolved: 'success',
  closed: 'neutral',
};
const PRIORITY_TONE: Record<TicketPriority, 'error' | 'warning' | 'neutral'> = {
  high: 'error',
  normal: 'warning',
  low: 'neutral',
};

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function SupportPage() {
  const { isSuperadmin } = useAuth();
  const { toast, showToast } = useToast();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    supportApi
      .list({ status: statusFilter || undefined })
      .then((r) => setTickets(r.data ?? []))
      .catch(() => showToast('Gagal memuat tiket', 'error'))
      .finally(() => setLoading(false));
  }, [statusFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      {toast}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Tiket Support</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            {isSuperadmin
              ? 'Tindak lanjuti kendala & usulan dari seluruh pegawai.'
              : 'Ajukan kendala atau usulan — akan ditangani oleh Superadmin.'}
          </p>
        </div>
        <PrimaryButton onClick={() => setCreateOpen(true)}>+ Buat Tiket</PrimaryButton>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          className={`${inputClass} w-auto`}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Semua status</option>
          <option value="open">Baru</option>
          <option value="in_progress">Ditangani</option>
          <option value="resolved">Selesai</option>
          <option value="closed">Ditutup</option>
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : tickets.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            title="Belum ada tiket"
            subtitle="Buat tiket pertama untuk menyampaikan kendala atau usulan."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <TicketCard key={t.id} ticket={t} canManage={isSuperadmin} onChanged={load} showToast={showToast} />
          ))}
        </div>
      )}

      <CreateTicketModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          showToast('Tiket support terkirim');
          load();
        }}
        onError={(m) => showToast(m, 'error')}
      />
    </div>
  );
}

function TicketCard({
  ticket,
  canManage,
  onChanged,
  showToast,
}: {
  ticket: SupportTicket;
  canManage: boolean;
  onChanged: () => void;
  showToast: (m: string, tone?: 'success' | 'error') => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [note, setNote] = useState(ticket.admin_note ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await supportApi.update(ticket.id, { status, admin_note: note });
      showToast('Tiket diperbarui');
      onChanged();
      setOpen(false);
    } catch {
      showToast('Gagal memperbarui tiket', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm('Hapus tiket ini?')) return;
    try {
      await supportApi.remove(ticket.id);
      showToast('Tiket dihapus');
      onChanged();
    } catch {
      showToast('Gagal menghapus tiket', 'error');
    }
  };

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-[var(--color-text-primary)]">{ticket.subject}</p>
            <Badge tone={STATUS_TONE[ticket.status]}>{TICKET_STATUS_LABEL[ticket.status]}</Badge>
            <Badge tone={PRIORITY_TONE[ticket.priority]}>{TICKET_PRIORITY_LABEL[ticket.priority]}</Badge>
          </div>
          <p className="text-[11px] text-[var(--color-text-secondary)] mt-1">
            {TICKET_CATEGORY_LABEL[ticket.category]} · {ticket.created_by_name} · {fmtDate(ticket.created_at)}
          </p>
        </div>
        <button
          className="text-sm font-medium text-[var(--color-primary)] hover:underline cursor-pointer shrink-0"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? 'Tutup' : 'Detail'}
        </button>
      </div>

      {open && (
        <div className="mt-3 pt-3 border-t border-[var(--color-border)] space-y-3">
          <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-wrap break-words">
            {ticket.description}
          </p>

          {ticket.admin_note && (
            <div className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-3">
              <p className="text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                Tanggapan{ticket.handled_by_name ? ` · ${ticket.handled_by_name}` : ''}
              </p>
              <p className="text-sm text-[var(--color-text-primary)] whitespace-pre-wrap break-words">
                {ticket.admin_note}
              </p>
            </div>
          )}

          {canManage && (
            <div className="rounded-lg border border-[var(--color-border)] p-3 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
                Tindak lanjut
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Status">
                  <select
                    className={inputClass}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TicketStatus)}
                  >
                    <option value="open">Baru</option>
                    <option value="in_progress">Ditangani</option>
                    <option value="resolved">Selesai</option>
                    <option value="closed">Ditutup</option>
                  </select>
                </Field>
              </div>
              <Field label="Catatan / Tanggapan">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Tulis tanggapan atau langkah penyelesaian…"
                />
              </Field>
              <div className="flex justify-end gap-2">
                <button className="text-sm text-red-600 dark:text-red-300 hover:underline cursor-pointer" onClick={remove}>
                  Hapus tiket
                </button>
                <PrimaryButton onClick={save} disabled={busy} className="!px-3 !py-1.5 text-sm">
                  {busy ? 'Menyimpan…' : 'Simpan'}
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function CreateTicketModal({
  open,
  onClose,
  onSaved,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  onError: (m: string) => void;
}) {
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('bug');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setSubject('');
    setCategory('bug');
    setPriority('normal');
    setDescription('');
  };

  const save = async () => {
    if (!subject.trim() || !description.trim()) return onError('Judul & deskripsi wajib diisi');
    setBusy(true);
    try {
      await supportApi.create({ subject: subject.trim(), category, priority, description: description.trim() });
      reset();
      onSaved();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Gagal mengirim tiket');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="Buat Tiket Support" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Judul">
          <input
            className={inputClass}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="mis. Tidak bisa unggah PDF surat"
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Kategori">
            <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
              <option value="bug">Ada yang Error</option>
              <option value="feature">Usulan Fitur</option>
              <option value="account">Akun & Akses</option>
              <option value="other">Lainnya</option>
            </select>
          </Field>
          <Field label="Prioritas">
            <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
              <option value="low">Rendah</option>
              <option value="normal">Normal</option>
              <option value="high">Tinggi</option>
            </select>
          </Field>
        </div>
        <Field label="Deskripsi" hint="Jelaskan kendala/usulan sedetail mungkin (langkah, halaman, waktu kejadian).">
          <textarea
            className={inputClass}
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ceritakan apa yang terjadi…"
          />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Batal</SecondaryButton>
        <PrimaryButton onClick={save} disabled={busy}>
          {busy ? 'Mengirim…' : 'Kirim Tiket'}
        </PrimaryButton>
      </div>
    </Modal>
  );
}
