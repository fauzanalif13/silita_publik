// ============================================================================
// Halaman "Pengingat Pensiun (BUP)":
//   1) Semua pegawai  → perhitungan Batas Usia Pensiun pribadi dari tanggal
//      lahir & jenis jabatan: TMT pensiun, usia sekarang, hitung mundur.
//   2) Superadmin & Admin Kepegawaian → tabel monitoring pensiun seluruh pegawai
//      (menyorot yang pensiun ≤ 2 tahun lagi).
// Perhitungan murni di backend (paket karier). Dasar: UU 20/2023 Pasal 55.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Card, EmptyState, Loading } from '../../components/ui';
import { kepegawaianApi } from '../../lib/api';
import type { EmployeePensiunRow, MyPensiunResponse, PensiunSchedule } from '../../types';
import { FileTextIcon, LightbulbIcon } from '../../components/icons';

function formatTanggal(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Hitung mundur → "3 tahun 2 bulan" (kasar, dari bulan). */
function sisaLabel(months: number): string {
  if (months <= 0) return 'sudah pensiun';
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y > 0 ? `${y} tahun` : '', m > 0 ? `${m} bulan` : ''].filter(Boolean).join(' ') || '< 1 bulan';
}

function PensiunBadge({ sch }: { sch: PensiunSchedule }) {
  if (sch.retired) return <Badge tone="neutral">Sudah pensiun</Badge>;
  if (sch.months_until <= 12) return <Badge tone="error">≤ 1 tahun lagi</Badge>;
  if (sch.months_until <= 24) return <Badge tone="warning">≤ 2 tahun lagi</Badge>;
  return <Badge tone="success">Terjadwal</Badge>;
}

function MyPensiunSection() {
  const [data, setData] = useState<MyPensiunResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    kepegawaianApi
      .myPensiun()
      .then((res) => setData(res.data ?? null))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading label="Menghitung BUP…" />;
  if (error) return <EmptyState title="Gagal memuat perhitungan pensiun" subtitle={error} />;

  const sch = data?.schedule;
  if (!sch) {
    return (
      <EmptyState
        title="Perhitungan pensiun belum tersedia"
        subtitle={data?.reason ?? 'Tanggal lahir Anda belum tercatat.'}
      />
    );
  }

  const progress = Math.min(100, Math.max(0, Math.round((sch.age_now / sch.bup_age) * 100)));

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
              TMT Pensiun (BUP {sch.bup_age} tahun)
            </p>
            <p className="text-3xl font-extrabold text-[var(--color-text-primary)] mt-1">
              {formatTanggal(sch.pensiun_date)}
            </p>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              {sch.retired ? 'Sudah memasuki masa pensiun' : `± ${sisaLabel(sch.months_until)} lagi`} • Usia
              sekarang {sch.age_now} tahun
            </p>
          </div>
          <PensiunBadge sch={sch} />
        </div>

        <div className="mt-5">
          <div className="h-2.5 rounded-full bg-[var(--color-surface)] overflow-hidden">
            <div className="h-full gradient-accent rounded-full transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="flex justify-between text-[11px] text-[var(--color-text-secondary)] mt-1.5">
            <span>Lahir: {formatTanggal(sch.birth_date)}</span>
            <span>{progress}% menuju BUP</span>
          </div>
        </div>
        <p className="text-[11px] text-[var(--color-text-secondary)] mt-3">
          Dasar usia BUP: {sch.category}
        </p>
      </Card>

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

function PensiunMonitoringSection() {
  const [rows, setRows] = useState<EmployeePensiunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [onlyDueSoon, setOnlyDueSoon] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    kepegawaianApi
      .pensiunEmployees()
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
      out = out.filter((r) => r.schedule && !r.schedule.retired && r.schedule.months_until <= 24);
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
          <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Monitoring Pensiun Pegawai</h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Dihitung dari tanggal lahir & jenis jabatan (UU 20/2023 Pasal 55).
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
            Hanya ≤ 2 tahun lagi
          </label>
        </div>
      </div>

      {loading ? (
        <Loading label="Memuat monitoring pensiun…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="Tidak ada data" subtitle="Ubah kata kunci / filter." />
      ) : (
        <Card className="table-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                <th className="px-4 py-3">Pegawai</th>
                <th className="px-4 py-3">Usia</th>
                <th className="px-4 py-3">BUP</th>
                <th className="px-4 py-3">TMT Pensiun</th>
                <th className="px-4 py-3">Ket.</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.user_id} className="border-b border-[var(--color-border)] last:border-b-0 hover:bg-[var(--color-surface)]">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[var(--color-text-primary)]">{r.name}</p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {r.nip || '—'} • {r.job_title || r.origin || '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">
                    {r.schedule ? `${r.schedule.age_now} th` : '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">
                    {r.schedule ? `${r.schedule.bup_age} th` : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {r.schedule ? (
                      <>
                        <p className="text-[var(--color-text-primary)] font-medium">{formatTanggal(r.schedule.pensiun_date)}</p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          {r.schedule.retired ? 'sudah pensiun' : `± ${sisaLabel(r.schedule.months_until)}`}
                        </p>
                      </>
                    ) : (
                      <span className="text-[var(--color-text-secondary)] italic">{r.reason}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{r.schedule && <PensiunBadge sch={r.schedule} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export default function PensiunPage() {
  const { canManageKepegawaian } = useAuth();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Pengingat Pensiun (BUP)</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-2xl">
          Batas Usia Pensiun (BUP) dihitung otomatis dari tanggal lahir & jenis jabatan sesuai UU No. 20
          Tahun 2023 tentang ASN — umumnya 58 tahun (pejabat administrasi), 60 tahun (pimpinan tinggi /
          fungsional madya), dan 65 tahun (ahli utama).
        </p>
      </div>

      <MyPensiunSection />

      {canManageKepegawaian && (
        <>
          <hr className="border-[var(--color-border)]" />
          <PensiunMonitoringSection />
        </>
      )}
    </div>
  );
}
