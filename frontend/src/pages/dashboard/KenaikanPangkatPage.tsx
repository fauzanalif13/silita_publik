// ============================================================================
// Halaman "Kenaikan Pangkat (KP)":
//   1) Semua pegawai  → perkiraan jadwal KP reguler pribadi (siklus 4 tahun dari
//      TMT Golongan): tanggal periode berikutnya, hitung mundur, pangkat tujuan,
//      syarat, & dasar hukum.
//   2) Superadmin & Admin Kepegawaian → tabel monitoring KP seluruh pegawai.
// Perhitungan murni di backend (paket karier).
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Card, EmptyState, Loading } from '../../components/ui';
import { kepegawaianApi } from '../../lib/api';
import type { EmployeeKPRow, KPSchedule, MyKPResponse } from '../../types';
import { CheckIcon, FileTextIcon, LightbulbIcon } from '../../components/icons';

/** Format tanggal ISO → "1 April 2027". */
function formatTanggal(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function KPBadge({ sch }: { sch: KPSchedule }) {
  if (sch.at_ceiling) return <Badge tone="neutral">Pangkat puncak</Badge>;
  if (sch.overdue) return <Badge tone="error">Perlu tindak lanjut</Badge>;
  if (sch.days_until <= 180) return <Badge tone="warning">≤ {sch.days_until} hari lagi</Badge>;
  return <Badge tone="success">Terjadwal</Badge>;
}

function MyKPSection() {
  const [data, setData] = useState<MyKPResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    kepegawaianApi
      .myKP()
      .then((res) => setData(res.data ?? null))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading label="Menghitung perkiraan KP…" />;
  if (error) return <EmptyState title="Gagal memuat jadwal KP" subtitle={error} />;

  const sch = data?.schedule;
  if (!sch) {
    return (
      <EmptyState
        title="Perkiraan KP belum dapat dihitung"
        subtitle={data?.reason ?? 'TMT Golongan Anda belum tercatat.'}
      />
    );
  }

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Perkiraan KP Berikutnya (reguler)
            </p>
            <p className="text-3xl font-extrabold text-[var(--color-text-primary)] mt-1">
              {formatTanggal(sch.next_date)}
            </p>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              {sch.overdue ? 'Sudah jatuh tempo' : `± ${sch.days_until} hari lagi`} • Siklus{' '}
              {sch.period_years} tahun
            </p>
          </div>
          <KPBadge sch={sch} />
        </div>

        {(sch.current_rank || sch.next_rank) && (
          <div className="mt-5 flex items-center gap-3 flex-wrap">
            <span className="rounded-lg bg-[var(--color-surface)] px-3 py-1.5 text-sm font-bold text-[var(--color-text-primary)]">
              {sch.current_rank || '—'}
            </span>
            <span className="text-[var(--color-text-secondary)]">→</span>
            <span className="rounded-lg gradient-accent text-white px-3 py-1.5 text-sm font-bold">
              {sch.at_ceiling ? 'Pangkat puncak (IV/e)' : sch.next_rank || '—'}
            </span>
          </div>
        )}
        <p className="text-[11px] text-[var(--color-text-secondary)] mt-3">
          Dasar hitung: TMT Golongan {formatTanggal(sch.anchor_date)} • Jatuh tempo 4 tahun:{' '}
          {formatTanggal(sch.eligible_date)}
        </p>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
            Syarat KP Reguler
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

        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
            Proyeksi Periode
          </p>
          <ol className="space-y-2.5">
            {sch.upcoming.map((d, i) => (
              <li key={d} className="flex items-center gap-3 text-sm">
                <span
                  className={`shrink-0 w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                    i === 0 ? 'gradient-accent text-white' : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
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

function KPMonitoringSection() {
  const [rows, setRows] = useState<EmployeeKPRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [onlyDueSoon, setOnlyDueSoon] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    kepegawaianApi
      .kpEmployees()
      .then((res) => setRows(res.data ?? []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const filtered = useMemo(() => {
    let out = rows;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      out = out.filter((r) => r.name.toLowerCase().includes(needle) || (r.nip ?? '').includes(needle));
    }
    if (onlyDueSoon) {
      out = out.filter((r) => r.schedule && !r.schedule.at_ceiling && (r.schedule.overdue || r.schedule.days_until <= 180));
    }
    return [...out].sort((a, b) => {
      if (!a.schedule) return 1;
      if (!b.schedule) return -1;
      return a.schedule.days_until - b.schedule.days_until;
    });
  }, [rows, q, onlyDueSoon]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Monitoring KP Pegawai</h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Perkiraan dari TMT Golongan — untuk menyiapkan berkas usul KP tepat waktu.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama / NIP…"
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-base sm:text-sm w-56 min-h-[44px]"
          />
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyDueSoon}
              onChange={(e) => setOnlyDueSoon(e.target.checked)}
              className="accent-[var(--color-primary)]"
            />
            Hanya ≤ 180 hari / perlu tindak lanjut
          </label>
        </div>
      </div>

      {loading ? (
        <Loading label="Memuat monitoring KP…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="Tidak ada data" subtitle="Ubah kata kunci / filter." />
      ) : (
        <Card className="table-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                <th className="px-4 py-3">Pegawai</th>
                <th className="px-4 py-3">Gol.</th>
                <th className="px-4 py-3">TMT Golongan</th>
                <th className="px-4 py-3">KP Berikutnya</th>
                <th className="px-4 py-3">Ket.</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.user_id} className="border-b border-[var(--color-border)] last:border-b-0 hover:bg-[var(--color-surface)]">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[var(--color-text-primary)]">{r.name}</p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">{r.nip || '—'} • {r.origin || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">
                    {r.rank || '—'}
                    {r.schedule?.next_rank && !r.schedule.at_ceiling && (
                      <span className="text-[var(--color-text-secondary)]"> → {r.schedule.next_rank}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">{formatTanggal(r.rank_tmt)}</td>
                  <td className="px-4 py-3">
                    {r.schedule ? (
                      <>
                        <p className="text-[var(--color-text-primary)] font-medium">{formatTanggal(r.schedule.next_date)}</p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          {r.schedule.overdue ? 'jatuh tempo' : `± ${r.schedule.days_until} hari`}
                        </p>
                      </>
                    ) : (
                      <span className="text-[var(--color-text-secondary)] italic">{r.reason}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{r.schedule && <KPBadge sch={r.schedule} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export default function KenaikanPangkatPage() {
  const { canManageKepegawaian } = useAuth();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Kenaikan Pangkat (KP)</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-2xl">
          KP reguler diberikan setiap 4 tahun masa kerja golongan bagi PNS yang memenuhi syarat kinerja.
          Perkiraan di bawah dihitung otomatis dari TMT Golongan Anda — verifikasi ke SK & data SIASN/BKN.
        </p>
      </div>

      <MyKPSection />

      {canManageKepegawaian && (
        <>
          <hr className="border-[var(--color-border)]" />
          <KPMonitoringSection />
        </>
      )}
    </div>
  );
}
