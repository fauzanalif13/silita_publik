// ============================================================================
// Cuti — halaman pegawai: saldo cuti tahunan, formulir pengajuan (mengikuti
// form 1C ASN), dan riwayat pengajuan milik sendiri. Direview oleh Admin
// Kepegawaian.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { cutiApi, uploadApi } from '../../lib/api';
import type { LeaveBalanceInfo, LeaveRequest, LeaveType } from '../../types';
import { CheckIcon } from '../../components/icons';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  inputClass,
  Loading,
  PrimaryButton,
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

function workingDays(a: string, b: string): number {
  if (!a || !b) return 0;
  const s = new Date(a + 'T00:00:00');
  const e = new Date(b + 'T00:00:00');
  if (e < s) return 0;
  let n = 0;
  for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const w = d.getDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

export default function CutiPage() {
  const year = new Date().getFullYear();
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [balance, setBalance] = useState<LeaveBalanceInfo | null>(null);
  const [mine, setMine] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const [f, setF] = useState({
    jenis_cuti: 'tahunan',
    start_date: '',
    end_date: '',
    reason: '',
    address_during_leave: '',
    phone: '',
    supporting_file_url: '',
    supporting_file_name: '',
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2600);
  };

  const reload = useCallback(async () => {
    try {
      const [b, m] = await Promise.all([cutiApi.balance(year), cutiApi.mine()]);
      setBalance(b.data ?? null);
      setMine(m.data ?? []);
    } catch {
      notify('Gagal memuat data cuti', 'error');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    cutiApi.types().then((r) => setTypes(r.data ?? []));
    reload();
  }, [reload]);

  const selectedType = useMemo(() => types.find((t) => t.kode === f.jenis_cuti), [types, f.jenis_cuti]);
  const days = useMemo(() => workingDays(f.start_date, f.end_date), [f.start_date, f.end_date]);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadApi.upload(file, 'document');
      setF((s) => ({ ...s, supporting_file_url: url, supporting_file_name: file.name }));
      notify('Dokumen pendukung terunggah');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal mengunggah dokumen', 'error');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!f.start_date || !f.end_date) return notify('Tanggal mulai & selesai wajib diisi', 'error');
    if (days < 1) return notify('Rentang tanggal tidak mencakup hari kerja', 'error');
    setBusy(true);
    try {
      await cutiApi.create(f);
      notify('Pengajuan cuti terkirim — menunggu persetujuan Admin Kepegawaian');
      setF({
        jenis_cuti: 'tahunan',
        start_date: '',
        end_date: '',
        reason: '',
        address_during_leave: '',
        phone: '',
        supporting_file_url: '',
        supporting_file_name: '',
      });
      reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal mengajukan cuti', 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: number) => {
    if (!confirm('Batalkan pengajuan cuti ini?')) return;
    try {
      await cutiApi.cancel(id);
      notify('Pengajuan dibatalkan');
      reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal membatalkan', 'error');
    }
  };

  if (loading) return <Loading label="Memuat data cuti…" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Cuti</h1>
        <p className="text-[var(--color-text-secondary)] mt-1 text-sm">
          Ajukan cuti secara mandiri. Pengajuan akan direview oleh Admin Kepegawaian.
        </p>
      </div>

      {/* Saldo cuti tahunan */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox label={`Jatah ${year}`} value={`${balance?.quota ?? 12}`} sub="hari kerja" />
        <StatBox label="Bawaan" value={`${balance?.carry_over ?? 0}`} sub="carry-over" />
        <StatBox label="Terpakai" value={`${balance?.used ?? 0}`} sub={`+${balance?.pending ?? 0} menunggu`} />
        <StatBox label="Sisa" value={`${balance?.remaining ?? 12}`} sub="hari kerja" highlight />
      </div>

      {/* Form pengajuan */}
      <Card className="p-5">
        <h2 className="font-bold text-[var(--color-text-primary)] mb-3">Ajukan Cuti</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Jenis Cuti">
            <select className={inputClass} value={f.jenis_cuti} onChange={(e) => setF({ ...f, jenis_cuti: e.target.value })}>
              {types.map((t) => (
                <option key={t.kode} value={t.kode}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            {selectedType && (
              <p className="text-xs text-[var(--color-text-secondary)]">{selectedType.deskripsi}</p>
            )}
          </div>
          <Field label="Tanggal Mulai">
            <input type="date" className={inputClass} value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
          </Field>
          <Field label="Tanggal Selesai">
            <input type="date" className={inputClass} value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
          </Field>
          <Field label="Alasan Cuti">
            <input className={inputClass} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="mis. Keperluan keluarga" />
          </Field>
          <Field label="Alamat Selama Cuti">
            <input className={inputClass} value={f.address_during_leave} onChange={(e) => setF({ ...f, address_during_leave: e.target.value })} />
          </Field>
          <Field label="No. Telepon/HP">
            <input className={inputClass} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field
            label="Dokumen Pendukung"
            hint={selectedType?.requires_file ? 'Wajib untuk jenis cuti ini (mis. surat dokter). PDF/JPG/PNG maks 5 MB.' : 'Opsional. PDF/JPG/PNG maks 5 MB.'}
          >
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className={inputClass}
              onChange={(e) => handleUpload(e.target.files?.[0])}
            />
            {f.supporting_file_name && (
              <span className="mt-1 block text-xs text-emerald-600 dark:text-emerald-300">
                      <CheckIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                      {f.supporting_file_name}
                    </span>
            )}
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <PrimaryButton onClick={submit} disabled={busy || uploading}>
            {busy ? 'Mengirim…' : 'Ajukan Cuti'}
          </PrimaryButton>
          {days > 0 && (
            <span className="text-sm text-[var(--color-text-secondary)]">
              Estimasi <span className="font-semibold text-[var(--color-text-primary)]">{days} hari kerja</span>{' '}
              (tidak termasuk Sabtu/Minggu)
            </span>
          )}
        </div>
      </Card>

      {/* Riwayat pengajuan */}
      <Card className="p-5">
        <h2 className="font-bold text-[var(--color-text-primary)] mb-3">Riwayat Pengajuan Saya</h2>
        {mine.length === 0 ? (
          <EmptyState title="Belum ada pengajuan" subtitle="Pengajuan cuti Anda akan muncul di sini." />
        ) : (
          <div className="space-y-3">
            {mine.map((r) => (
              <div key={r.id} className="rounded-xl border border-[var(--color-border)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {types.find((t) => t.kode === r.jenis_cuti)?.label ?? r.jenis_cuti}
                    </p>
                    <p className="text-sm text-[var(--color-text-secondary)]">
                      {r.start_date} s/d {r.end_date} · {r.days} hari kerja
                    </p>
                    {r.reason && <p className="text-sm text-[var(--color-text-secondary)] mt-1">Alasan: {r.reason}</p>}
                    {r.review_note && (
                      <p className="text-sm mt-1">
                        <span className="text-[var(--color-text-secondary)]">Catatan reviewer: </span>
                        {r.review_note}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge tone={STATUS_TONE[r.status] ?? 'neutral'}>{STATUS_LABEL[r.status] ?? r.status}</Badge>
                    {r.status === 'pending' && (
                      <button className="text-xs text-red-600 dark:text-red-300 hover:underline cursor-pointer" onClick={() => cancel(r.id)}>
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}

function StatBox({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${highlight ? 'border-amber-200 dark:border-amber-400/25 bg-amber-50 dark:bg-amber-500/12' : 'border-[var(--color-border)] bg-[var(--color-background)]'}`}>
      <p className="text-xs text-[var(--color-text-secondary)]">{label}</p>
      <p className="text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">{value}</p>
      {sub && <p className="text-xs text-[var(--color-text-secondary)]">{sub}</p>}
    </div>
  );
}
