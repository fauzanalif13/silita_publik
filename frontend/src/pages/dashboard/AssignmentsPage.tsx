// ============================================================================
// Penugasan — Superadmin, Admin Kepegawaian, & Atasan menetapkan petugas atas
// kegiatan yang muncul dari surat masuk. Setelah ditetapkan, disposisi surat
// diperbarui sehingga Kalender Kegiatan & Briefing otomatis menampilkan petugas.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { assignmentApi } from '../../lib/api';
import type { StaffOption, TaskAssignment } from '../../types';
import { CalendarIcon, MapPinIcon, UserIcon } from '../../components/icons';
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

export default function AssignmentsPage() {
  const [rows, setRows] = useState<TaskAssignment[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [status, setStatus] = useState('pending');
  // Urutan default: surat terbaru (registrasi paling akhir) di paling atas.
  const [sort, setSort] = useState<'terbaru' | 'terlama' | 'kegiatan'>('terbaru');
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState<TaskAssignment | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2400);
  };

  const load = useCallback(() => {
    setLoading(true);
    assignmentApi
      .list(status || undefined)
      .then((r) => setRows(r.data ?? []))
      .catch(() => notify('Gagal memuat penugasan', 'error'))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    assignmentApi.staff().then((r) => setStaff(r.data ?? [])).catch(() => {});
  }, []);

  // Terapkan pengurutan di sisi klien (default: terbaru di atas).
  const sortedRows = useMemo(() => {
    const arr = [...rows];
    arr.sort((a, b) => {
      if (sort === 'kegiatan') return (a.event_date || '').localeCompare(b.event_date || '');
      const cmp = (a.created_at || '').localeCompare(b.created_at || '');
      return sort === 'terlama' ? cmp : -cmp;
    });
    return arr;
  }, [rows, sort]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Penugasan</h1>
        <p className="text-[var(--color-text-secondary)] mt-1 text-sm">
          Tetapkan petugas untuk kegiatan yang masuk dari surat. Petugas yang ditunjuk otomatis
          diberi tahu, dan tampil di Kalender Kegiatan serta Briefing.
        </p>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <select className={`${inputClass} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">Menunggu penetapan</option>
            <option value="assigned">Sudah ditetapkan</option>
            <option value="">Semua</option>
          </select>
          <select
            className={`${inputClass} w-auto`}
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            title="Urutkan"
          >
            <option value="terbaru">Surat terbaru dulu</option>
            <option value="terlama">Surat terlama dulu</option>
            <option value="kegiatan">Tanggal kegiatan terdekat</option>
          </select>
        </div>

        {loading ? (
          <Loading />
        ) : sortedRows.length === 0 ? (
          <EmptyState title="Tidak ada penugasan" subtitle="Penugasan muncul otomatis saat ada surat berisi kegiatan." />
        ) : (
          <div className="space-y-3">
            {sortedRows.map((a) => (
              <div key={a.id} className="rounded-xl border border-[var(--color-border)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-[var(--color-text-primary)]">{a.title}</p>
                      {a.status === 'pending' ? (
                        <Badge tone="warning">Menunggu</Badge>
                      ) : (
                        <Badge tone="success">Ditetapkan</Badge>
                      )}
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)]">
                      <CalendarIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />{a.event_date}
                      {a.lokasi && (
                          <>
                            {' · '}
                            <MapPinIcon className="mr-0.5 inline-block h-3.5 w-3.5 align-[-2px]" />
                            {a.lokasi}
                          </>
                        )}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                      {a.nomor && <>Surat No. {a.nomor} · </>}
                      {a.asal_instansi || ''}
                    </p>
                    {a.status === 'assigned' && (
                      <p className="text-sm text-[var(--color-text-primary)] mt-1">
                        <UserIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />Petugas: <b>{a.assigned_user_name}</b>
                        {a.note && <span className="text-[var(--color-text-secondary)]"> — {a.note}</span>}
                      </p>
                    )}
                  </div>
                  {a.status === 'pending' && (
                    <PrimaryButton onClick={() => setAssigning(a)}>Tetapkan Petugas</PrimaryButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {assigning && (
        <AssignModal
          item={assigning}
          staff={staff}
          onClose={() => setAssigning(null)}
          onDone={(msg) => {
            notify(msg);
            setAssigning(null);
            load();
          }}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}

function AssignModal({
  item,
  staff,
  onClose,
  onDone,
  onError,
}: {
  item: TaskAssignment;
  staff: StaffOption[];
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [userId, setUserId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!userId) return onError('Pilih pegawai yang ditugaskan');
    setBusy(true);
    try {
      await assignmentApi.assign(item.id, Number(userId), note);
      onDone(`Petugas ditetapkan untuk "${item.title}"`);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Gagal menetapkan petugas');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title="Tetapkan Petugas" onClose={onClose}>
      <div className="space-y-3">
        <div className="rounded-lg bg-[var(--color-surface)] p-3 text-sm">
          <p className="font-semibold text-[var(--color-text-primary)]">{item.title}</p>
          <p className="text-[var(--color-text-secondary)]">
            <CalendarIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />{item.event_date}
            {item.lokasi && (
                        <>
                          {' · '}
                          <MapPinIcon className="mr-0.5 inline-block h-3.5 w-3.5 align-[-2px]" />
                          {item.lokasi}
                        </>
                      )}
          </p>
        </div>
        <Field label="Pegawai yang ditugaskan">
          <select className={inputClass} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">— Pilih Pegawai —</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.position ? ` — ${s.position}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Uraian tugas / catatan (opsional)">
          <textarea className={inputClass} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Mewakili Camat, membawa laporan bulanan." />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Batal</SecondaryButton>
        <PrimaryButton onClick={submit} disabled={busy}>
          {busy ? 'Menyimpan…' : 'Tetapkan & Beri Tahu'}
        </PrimaryButton>
      </div>
    </Modal>
  );
}
