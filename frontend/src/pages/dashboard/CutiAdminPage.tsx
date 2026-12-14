// ============================================================================
// Cuti — halaman Admin Kepegawaian: meninjau (setuju/tolak) pengajuan cuti
// pegawai, serta menyetel jatah & saldo bawaan cuti tahunan.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { cutiApi } from '../../lib/api';
import type { LeaveRequest, LeaveType } from '../../types';
import { ExternalLinkIcon, PaperclipIcon } from '../../components/icons';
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
  Toast,
} from '../../components/ui';

const STATUS_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'error'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  canceled: 'neutral',
};
const STATUS_LABEL: Record<string, string> = {
  pending: 'Menunggu',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  canceled: 'Dibatalkan',
};

export default function CutiAdminPage() {
  const year = new Date().getFullYear();
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [rows, setRows] = useState<LeaveRequest[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const [status, setStatus] = useState('pending');
  const [q, setQ] = useState('');

  const [review, setReview] = useState<LeaveRequest | null>(null);
  const [balanceFor, setBalanceFor] = useState<LeaveRequest | null>(null);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2400);
  };

  const typeLabel = (kode: string) => types.find((t) => t.kode === kode)?.label ?? kode;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cutiApi.listAll({ status: status || undefined, q: q || undefined, page, limit: 25 });
      setRows(res.data ?? []);
      setTotal(res.total ?? 0);
    } catch {
      notify('Gagal memuat pengajuan cuti', 'error');
    } finally {
      setLoading(false);
    }
  }, [status, q, page]);

  useEffect(() => {
    cutiApi.types().then((r) => setTypes(r.data ?? []));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Review Pengajuan Cuti</h1>
        <p className="text-[var(--color-text-secondary)] mt-1 text-sm">
          Tinjau dan setujui/tolak pengajuan cuti pegawai. Persetujuan cuti tahunan memotong saldo otomatis.
        </p>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <select className={`${inputClass} w-auto`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">Semua status</option>
            <option value="pending">Menunggu</option>
            <option value="approved">Disetujui</option>
            <option value="rejected">Ditolak</option>
            <option value="canceled">Dibatalkan</option>
          </select>
          <input
            className={`${inputClass} w-auto flex-1 min-w-[180px]`}
            placeholder="Cari nama / NIP / unit…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
          />
        </div>

        {loading ? (
          <Loading />
        ) : rows.length === 0 ? (
          <EmptyState title="Tidak ada pengajuan" subtitle="Belum ada pengajuan cuti pada filter ini." />
        ) : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.id} className="rounded-xl border border-[var(--color-border)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-[var(--color-text-primary)]">{r.user_name}</p>
                      <Badge tone={STATUS_TONE[r.status] ?? 'neutral'}>{STATUS_LABEL[r.status] ?? r.status}</Badge>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {r.nip && <>NIP {r.nip} · </>}
                      {r.unit_kerja || '—'}
                    </p>
                    <p className="text-sm text-[var(--color-text-primary)] mt-1">
                      {typeLabel(r.jenis_cuti)} · {r.start_date} s/d {r.end_date} · {r.days} hari kerja
                    </p>
                    {r.reason && <p className="text-sm text-[var(--color-text-secondary)]">Alasan: {r.reason}</p>}
                    {r.supporting_file_url && (
                      <a href={r.supporting_file_url} target="_blank" rel="noopener noreferrer" className="text-sm text-[var(--color-primary)] hover:underline">
                        <PaperclipIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />Dokumen pendukung
                        <ExternalLinkIcon className="ml-0.5 inline-block h-3 w-3 align-[-1px]" />
                      </a>
                    )}
                    {r.review_note && (
                      <p className="text-sm mt-1 text-[var(--color-text-secondary)]">Catatan: {r.review_note}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    {r.status === 'pending' ? (
                      <PrimaryButton onClick={() => setReview(r)}>Tinjau</PrimaryButton>
                    ) : (
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        {r.reviewed_by_name ? `oleh ${r.reviewed_by_name}` : ''}
                      </span>
                    )}
                    <button className="text-xs text-[var(--color-primary)] hover:underline cursor-pointer" onClick={() => setBalanceFor(r)}>
                      Atur saldo
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 text-sm">
            <span className="text-[var(--color-text-secondary)]">
              Halaman {page} dari {totalPages} · {total} pengajuan
            </span>
            <div className="flex gap-2">
              <SecondaryButton onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                ‹ Sebelumnya
              </SecondaryButton>
              <SecondaryButton onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                Berikutnya ›
              </SecondaryButton>
            </div>
          </div>
        )}
      </Card>

      {review && (
        <ReviewModal
          req={review}
          typeLabel={typeLabel}
          onClose={() => setReview(null)}
          onDone={(msg) => {
            notify(msg);
            setReview(null);
            load();
          }}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      {balanceFor && (
        <BalanceModal
          req={balanceFor}
          year={year}
          onClose={() => setBalanceFor(null)}
          onDone={(msg) => {
            notify(msg);
            setBalanceFor(null);
          }}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}

function ReviewModal({
  req,
  typeLabel,
  onClose,
  onDone,
  onError,
}: {
  req: LeaveRequest;
  typeLabel: (k: string) => string;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (action: 'approve' | 'reject') => {
    setBusy(true);
    try {
      await cutiApi.review(req.id, action, note);
      onDone(action === 'approve' ? 'Pengajuan disetujui' : 'Pengajuan ditolak');
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Gagal memproses');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title="Tinjau Pengajuan Cuti" onClose={onClose}>
      <div className="space-y-2 text-sm">
        <p className="font-semibold text-[var(--color-text-primary)]">{req.user_name}</p>
        <p className="text-[var(--color-text-secondary)]">
          {typeLabel(req.jenis_cuti)} · {req.start_date} s/d {req.end_date} · {req.days} hari kerja
        </p>
        {req.reason && <p>Alasan: {req.reason}</p>}
        {req.address_during_leave && <p>Alamat selama cuti: {req.address_during_leave}</p>}
        {req.phone && <p>Kontak: {req.phone}</p>}
        {req.supporting_file_url && (
          <a href={req.supporting_file_url} target="_blank" rel="noopener noreferrer" className="text-[var(--color-primary)] hover:underline">
            <PaperclipIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />Lihat dokumen pendukung
                    <ExternalLinkIcon className="ml-0.5 inline-block h-3 w-3 align-[-1px]" />
          </a>
        )}
        <Field label="Catatan (opsional)">
          <textarea className={inputClass} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={() => act('reject')} disabled={busy}>
          Tolak
        </SecondaryButton>
        <PrimaryButton onClick={() => act('approve')} disabled={busy}>
          {busy ? 'Memproses…' : 'Setujui'}
        </PrimaryButton>
      </div>
    </Modal>
  );
}

function BalanceModal({
  req,
  year,
  onClose,
  onDone,
  onError,
}: {
  req: LeaveRequest;
  year: number;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [quota, setQuota] = useState('12');
  const [carry, setCarry] = useState('0');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await cutiApi.setBalance({
        user_id: req.user_id,
        year,
        quota: Number(quota),
        carry_over: Number(carry),
      });
      onDone(`Saldo cuti ${req.user_name} diperbarui`);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Gagal menyimpan saldo');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Atur Saldo Cuti — ${req.user_name}`} onClose={onClose}>
      <p className="text-sm text-[var(--color-text-secondary)] mb-3">
        Menyetel jatah & saldo bawaan cuti tahunan untuk tahun {year}.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Jatah (hari kerja)">
          <input className={inputClass} value={quota} onChange={(e) => setQuota(e.target.value)} />
        </Field>
        <Field label="Bawaan / carry-over">
          <input className={inputClass} value={carry} onChange={(e) => setCarry(e.target.value)} />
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
