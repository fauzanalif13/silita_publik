import { useCallback, useEffect, useState } from 'react';
import { absensiApi, activityApi } from '../../lib/api';
import type { Attendance, Activity } from '../../types';
import { CheckIcon, ClockIcon, MapPinIcon } from '../../components/icons';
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

const STATUS_TONE: Record<string, 'success' | 'warning'> = {
  pending: 'warning',
  reviewed: 'success',
};
const STATUS_LABEL: Record<string, string> = {
  pending: 'Menunggu Review',
  reviewed: 'Telah Direview',
};

export default function ReviewEvidenAcaraPage() {
  const [rows, setRows] = useState<Attendance[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  // Filter state
  const [status, setStatus] = useState<'pending' | 'reviewed'>('pending');
  const [q, setQ] = useState('');

  // Review modal state
  const [review, setReview] = useState<Attendance | null>(null);
  const [activityId, setActivityId] = useState<number | 'other' | ''>('');
  const [confirmedEvent, setConfirmedEvent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2400);
  };

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await absensiApi.list();
      setRows(res.data ?? []);
    } catch {
      notify('Gagal memuat daftar eviden', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadActivities = useCallback(async () => {
    try {
      // Ambil aktivitas hari ini dan besok (sebagai buffer)
      const now = new Date();
      const todayIso = now.toISOString().split('T')[0];
      const tomorrow = new Date(now.getTime() + 86400000);
      const tomorrowIso = tomorrow.toISOString().split('T')[0];
      const res = await activityApi.list({ from: todayIso, to: tomorrowIso });
      setActivities(res.data ?? []);
    } catch {
      // Ignore if failed
    }
  }, []);

  useEffect(() => {
    loadRecords();
    loadActivities();
  }, [loadRecords, loadActivities]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!review) return;
    
    // Validasi input
    if (activityId === '' || (activityId === 'other' && !confirmedEvent.trim())) {
      notify('Pilih acara atau isi nama acara dengan valid', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload: { activity_id?: number; confirmed_event?: string } = {};
      if (activityId !== 'other') {
        payload.activity_id = Number(activityId);
      }
      if (activityId === 'other') {
        payload.confirmed_event = confirmedEvent.trim();
      }

      await absensiApi.review(review.id, payload);
      notify('Eviden berhasil direview', 'success');
      setReview(null);
      loadRecords();
    } catch (err: any) {
      notify(err.response?.data?.message || 'Gagal menyimpan konfirmasi', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openReviewModal = (r: Attendance) => {
    setReview(r);
    // Autofill with the event name from the device
    setActivityId('other');
    setConfirmedEvent(r.event_name || '');
  };

  // Filter rows
  const filteredRows = rows.filter((r) => {
    const isReviewed = r.reviewed || false;
    if (status === 'pending' && isReviewed) return false;
    if (status === 'reviewed' && !isReviewed) return false;
    
    if (q) {
      const lowerQ = q.toLowerCase();
      const matchName = r.taken_by_name?.toLowerCase().includes(lowerQ);
      const matchEvent = r.event_name?.toLowerCase().includes(lowerQ);
      return matchName || matchEvent;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Review Eviden Acara</h1>
        <p className="text-[var(--color-text-secondary)] mt-1 text-sm">
          Tinjau foto bukti kehadiran acara dari pegawai dan konfirmasi ke Kalender Kegiatan.
        </p>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <select 
            className={`${inputClass} w-auto`} 
            value={status} 
            onChange={(e) => setStatus(e.target.value as 'pending' | 'reviewed')}
          >
            <option value="pending">Menunggu Review</option>
            <option value="reviewed">Riwayat (Telah Direview)</option>
          </select>
          <input
            className={`${inputClass} w-auto flex-1 min-w-[200px]`}
            placeholder="Cari nama pegawai / kegiatan…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {loading ? (
          <Loading />
        ) : filteredRows.length === 0 ? (
          <EmptyState 
            title="Tidak ada eviden" 
            subtitle={status === 'pending' ? "Semua absen kegiatan sudah direview atau belum ada absen masuk." : "Belum ada riwayat review."} 
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRows.map((r) => (
              <div key={r.id} className="rounded-xl border border-[var(--color-border)] overflow-hidden flex flex-col bg-[var(--color-bg-elevated)]">
                {/* Image Section */}
                <div className="bg-black/5 aspect-[3/4] sm:aspect-video md:aspect-[3/4] relative overflow-hidden flex items-center justify-center">
                  <a href={r.photo_url} target="_blank" rel="noopener noreferrer" className="w-full h-full">
                    <img 
                      src={r.photo_url} 
                      alt="Eviden" 
                      className="w-full h-full object-contain"
                      loading="lazy"
                    />
                  </a>
                </div>
                
                {/* Details Section */}
                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--color-text-primary)] truncate" title={r.taken_by_name}>
                        {r.taken_by_name}
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)] truncate">
                        {r.taken_by_unit || 'Pegawai'}
                      </p>
                    </div>
                    <Badge tone={r.reviewed ? STATUS_TONE.reviewed : STATUS_TONE.pending}>
                      {r.reviewed ? STATUS_LABEL.reviewed : STATUS_LABEL.pending}
                    </Badge>
                  </div>
                  
                  <div className="space-y-1 mt-2 text-sm">
                    <p className="text-[var(--color-text-primary)] line-clamp-2" title={r.event_name}>
                      <span className="font-semibold">Acara (dari HP):</span> {r.event_name}
                    </p>
                    {r.location && (
                      <p className="text-[var(--color-text-secondary)] line-clamp-2 text-xs" title={r.location}>
                        <MapPinIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />{r.location}
                      </p>
                    )}
                    {r.taken_at && (
                      <p className="text-[var(--color-text-secondary)] text-xs">
                        <ClockIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />{new Date(r.taken_at).toLocaleString('id-ID')}
                      </p>
                    )}
                  </div>
                  
                  {r.reviewed && (
                    <div className="mt-3 pt-3 border-t border-[var(--color-border)] text-xs">
                      <p className="text-[var(--color-text-primary)]">
                        <span className="font-semibold text-green-600 dark:text-green-300">
                        <CheckIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                        Dikonfirmasi:
                      </span> {r.confirmed_event}
                      </p>
                      <p className="text-[var(--color-text-secondary)] mt-1">
                        Oleh: {r.reviewed_by}
                      </p>
                    </div>
                  )}

                  {!r.reviewed && (
                    <div className="mt-auto pt-4">
                      <PrimaryButton className="w-full" onClick={() => openReviewModal(r)}>
                        Review & Konfirmasi
                      </PrimaryButton>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={!!review} onClose={() => !submitting && setReview(null)} title="Konfirmasi Eviden Hadir">
        {review && (
          <form onSubmit={handleReviewSubmit} className="space-y-4">
            <div className="bg-[var(--color-bg-subtle)] p-3 rounded-lg text-sm mb-4">
              <p><strong>Pegawai:</strong> {review.taken_by_name}</p>
              <p><strong>Acara dari HP:</strong> {review.event_name}</p>
            </div>
            
            <Field label="Kaitkan dengan Kegiatan Kalender">
              <select 
                className={inputClass}
                value={activityId}
                onChange={(e) => {
                  const val = e.target.value;
                  setActivityId(val === 'other' || val === '' ? val : Number(val));
                }}
                required
              >
                <option value="" disabled>-- Pilih Kegiatan --</option>
                {activities.length > 0 && (
                  <optgroup label="Kegiatan Aktif Hari Ini">
                    {activities.map(act => (
                      <option key={act.id} value={act.id}>{act.title}</option>
                    ))}
                  </optgroup>
                )}
                <option value="other">Lainnya (Tidak ada di kalender / input manual)</option>
              </select>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                Bila dikaitkan ke kalender, pegawai akan ditandai hadir pada rincian kegiatan tersebut.
              </p>
            </Field>

            {activityId === 'other' && (
              <Field label="Nama Acara Dikonfirmasi">
                <input 
                  type="text" 
                  className={inputClass}
                  value={confirmedEvent}
                  onChange={(e) => setConfirmedEvent(e.target.value)}
                  placeholder="Ketik nama acara yang valid"
                  required
                />
              </Field>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <SecondaryButton type="button" onClick={() => setReview(null)} disabled={submitting}>
                Batal
              </SecondaryButton>
              <PrimaryButton type="submit" disabled={submitting}>
                {submitting ? 'Konfirmasi...' : 'Konfirmasi'}
              </PrimaryButton>
            </div>
          </form>
        )}
      </Modal>

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}
