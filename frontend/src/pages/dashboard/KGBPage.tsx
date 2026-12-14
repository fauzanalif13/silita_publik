// ============================================================================
// Halaman "Kenaikan Gaji Berkala (KGB)":
//   1) Semua pegawai  → jadwal KGB pribadi (dihitung backend, paket kgb):
//      tanggal KGB berikutnya, hitung mundur, syarat, & dasar hukum.
//   2) Superadmin & Admin Kepegawaian → tabel monitoring KGB seluruh pegawai
//      + pencatatan TMT KGB terakhir sesuai SK agar jadwal akurat.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Loading,
  Modal,
  PrimaryButton,
  SecondaryButton,
  Toast,
  inputClass,
} from '../../components/ui';
import { kepegawaianApi } from '../../lib/api';
import type { EmployeeKGBRow, KGBSchedule, MyKGBResponse } from '../../types';
import { CheckIcon, FileTextIcon, LightbulbIcon } from '../../components/icons';

/** Format tanggal ISO → "1 April 2027". */
function formatTanggal(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Label sumber perhitungan jadwal. */
const SOURCE_LABEL: Record<KGBSchedule['anchor_source'], string> = {
  kgb_last: 'TMT KGB terakhir (SK)',
  employee_tmt: 'TMT Pegawai (estimasi)',
  rank_tmt: 'TMT Golongan (estimasi)',
};

/** Badge status jadwal: lewat / segera (≤90 hari) / terjadwal. */
function ScheduleBadge({ sch }: { sch: KGBSchedule }) {
  if (sch.overdue) return <Badge tone="error">Perlu tindak lanjut</Badge>;
  if (sch.days_until <= 90) return <Badge tone="warning">≤ {sch.days_until} hari lagi</Badge>;
  return <Badge tone="success">Terjadwal</Badge>;
}

// ---------------------------------------------------------------------------
// Bagian 1 — Jadwal KGB pribadi
// ---------------------------------------------------------------------------

function MyKGBSection() {
  const [data, setData] = useState<MyKGBResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    kepegawaianApi
      .myKGB()
      .then((res) => setData(res.data ?? null))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Progres siklus 2 tahunan (0–100%) untuk bilah visual.
  const progress = useMemo(() => {
    const sch = data?.schedule;
    if (!sch) return 0;
    const totalDays = sch.period_years * 365;
    return Math.min(100, Math.max(0, Math.round(((totalDays - sch.days_until) / totalDays) * 100)));
  }, [data]);

  if (loading) return <Loading label="Menghitung jadwal KGB…" />;
  if (error) return <EmptyState title="Gagal memuat jadwal KGB" subtitle={error} />;

  const sch = data?.schedule;
  if (!sch) {
    return (
      <EmptyState
        title="Jadwal KGB belum dapat dihitung"
        subtitle={data?.reason ?? 'Data TMT Anda belum lengkap.'}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Kartu utama: KGB berikutnya */}
      <Card className="p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
              KGB Berikutnya {sch.estimated && '(estimasi)'}
            </p>
            <p className="text-3xl font-extrabold text-[var(--color-text-primary)] mt-1">
              {formatTanggal(sch.next_date)}
            </p>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              ± {sch.days_until} hari lagi • Status: <strong>{sch.status}</strong> • Siklus{' '}
              {sch.period_years} tahun
            </p>
          </div>
          <ScheduleBadge sch={sch} />
        </div>

        {/* Bilah progres siklus */}
        <div className="mt-5">
          <div className="h-2.5 rounded-full bg-[var(--color-surface-alt)] overflow-hidden">
            <div className="h-full gradient-accent rounded-full transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="flex justify-between text-[11px] text-[var(--color-text-secondary)] mt-1.5">
            <span>Dasar hitung: {formatTanggal(sch.anchor_date)} ({SOURCE_LABEL[sch.anchor_source]})</span>
            <span>{progress}%</span>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Syarat */}
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
            Syarat KGB ({sch.status})
          </p>
          <ul className="space-y-2.5">
            {sch.requirements.map((r, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-[var(--color-text-primary)]">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span className="leading-relaxed">{r}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Proyeksi jadwal berikutnya */}
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
            Proyeksi Jadwal
          </p>
          <ol className="space-y-2.5">
            {sch.upcoming.map((d, i) => (
              <li key={d} className="flex items-center gap-3 text-sm">
                <span
                  className={`shrink-0 w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                    i === 0
                      ? 'gradient-accent text-white'
                      : 'bg-[var(--color-surface-alt)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {i + 1}
                </span>
                <span className="text-[var(--color-text-primary)]">{formatTanggal(d)}</span>
                {i === 0 && <Badge tone="info">berikutnya</Badge>}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {/* Dasar hukum & catatan */}
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
          Dasar Hukum
        </p>
        <ul className="space-y-1.5 mb-4">
          {sch.legal_basis.map((l, i) => (
            <li key={i} className="text-sm text-[var(--color-text-primary)] flex items-start gap-2">
              <FileTextIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
        {sch.notes.length > 0 && (
          <div className="rounded-xl bg-[var(--color-primary-subtle)] border border-[var(--color-primary-light)] p-4 space-y-2">
            {sch.notes.map((n, i) => (
              <p key={i} className="text-xs text-[var(--color-primary-dark)] leading-relaxed">
                <LightbulbIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                {n}
              </p>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bagian 2 — Monitoring KGB seluruh pegawai (Superadmin & Admin Kepegawaian)
// ---------------------------------------------------------------------------

function KGBMonitoringSection() {
  const [rows, setRows] = useState<EmployeeKGBRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [onlyDueSoon, setOnlyDueSoon] = useState(false);
  const [editing, setEditing] = useState<EmployeeKGBRow | null>(null);
  const [tmtValue, setTmtValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const showToast = (message: string, tone: 'success' | 'error') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3000);
  };

  const load = useCallback(() => {
    setLoading(true);
    kepegawaianApi
      .employees()
      .then((res) => setRows(res.data ?? []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const filtered = useMemo(() => {
    let out = rows;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      out = out.filter(
        (r) => r.name.toLowerCase().includes(needle) || (r.nip ?? '').includes(needle),
      );
    }
    if (onlyDueSoon) {
      out = out.filter((r) => r.schedule && (r.schedule.overdue || r.schedule.days_until <= 90));
    }
    // Urutkan: paling dekat jadwalnya di atas; tanpa jadwal di bawah.
    return [...out].sort((a, b) => {
      if (!a.schedule) return 1;
      if (!b.schedule) return -1;
      return a.schedule.days_until - b.schedule.days_until;
    });
  }, [rows, q, onlyDueSoon]);

  const openEdit = (row: EmployeeKGBRow) => {
    setEditing(row);
    // Konversi nilai lama ke input date bila memungkinkan (format ISO).
    setTmtValue(/^\d{4}-\d{2}-\d{2}$/.test(row.kgb_last_tmt ?? '') ? row.kgb_last_tmt! : '');
  };

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await kepegawaianApi.setKGB(editing.user_id, tmtValue);
      const updated = res.data;
      if (updated) {
        setRows((prev) => prev.map((r) => (r.user_id === updated.user_id ? updated : r)));
      }
      showToast('TMT KGB tersimpan', 'success');
      setEditing(null);
    } catch (e) {
      showToast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
            Monitoring KGB Pegawai
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Khusus pengelola kepegawaian — catat TMT KGB sesuai SK agar jadwal akurat.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama / NIP…"
            className={`${inputClass} !w-56`}
          />
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyDueSoon}
              onChange={(e) => setOnlyDueSoon(e.target.checked)}
              className="accent-[var(--color-primary)]"
            />
            Hanya ≤ 90 hari / perlu tindak lanjut
          </label>
        </div>
      </div>

      {loading ? (
        <Loading label="Memuat monitoring KGB…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="Tidak ada data" subtitle="Ubah kata kunci pencarian / filter." />
      ) : (
        <Card className="table-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                <th className="px-4 py-3">Pegawai</th>
                <th className="px-4 py-3">Gol.</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">TMT KGB Terakhir</th>
                <th className="px-4 py-3">KGB Berikutnya</th>
                <th className="px-4 py-3">Ket.</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr
                  key={r.user_id}
                  className="border-b border-[var(--color-border)] last:border-b-0 hover:bg-[var(--color-surface)]"
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[var(--color-text-primary)]">{r.name}</p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {r.nip || '—'} • {r.origin || '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">{r.rank || '—'}</td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">
                    {r.employee_status || '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">
                    {r.kgb_last_tmt ? (
                      formatTanggal(r.kgb_last_tmt)
                    ) : (
                      <span className="text-[var(--color-text-secondary)] italic">belum dicatat</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.schedule ? (
                      <>
                        <p className="text-[var(--color-text-primary)] font-medium">
                          {formatTanggal(r.schedule.next_date)}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          ± {r.schedule.days_until} hari{r.schedule.estimated ? ' (estimasi)' : ''}
                        </p>
                      </>
                    ) : (
                      <span className="text-[var(--color-text-secondary)] italic">{r.reason}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{r.schedule && <ScheduleBadge sch={r.schedule} />}</td>
                  <td className="px-4 py-3 text-right">
                    <SecondaryButton className="!px-3 !py-1.5 text-xs" onClick={() => openEdit(r)}>
                      Catat TMT
                    </SecondaryButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={!!editing}
        title={`Catat TMT KGB — ${editing?.name ?? ''}`}
        onClose={() => setEditing(null)}
      >
        <div className="space-y-4">
          <Field
            label="TMT KGB Terakhir (sesuai SK KGB)"
            hint="Kosongkan lalu simpan untuk menghapus catatan (jadwal kembali diestimasi dari TMT Pegawai)."
          >
            <input
              type="date"
              value={tmtValue}
              onChange={(e) => setTmtValue(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setEditing(null)}>Batal</SecondaryButton>
            <PrimaryButton onClick={save} disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

export default function KGBPage() {
  const { canManageKepegawaian } = useAuth();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
          Kenaikan Gaji Berkala (KGB)
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-2xl">
          KGB diberikan setiap 2 tahun masa kerja golongan bagi PNS & PPPK yang memenuhi syarat
          kinerja. Jadwal di bawah dihitung otomatis dari data TMT Anda.
        </p>
      </div>

      <MyKGBSection />

      {canManageKepegawaian && (
        <>
          <hr className="border-[var(--color-border)]" />
          <KGBMonitoringSection />
        </>
      )}
    </div>
  );
}
