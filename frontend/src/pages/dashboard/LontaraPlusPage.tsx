// ============================================================================
// Lontara+ — dashboard MONITORING & SINKRONISASI aduan Lontara+.
//
// Halaman terpisah (khusus Superadmin) yang isinya hanya keadaan sinkronisasi:
// status koneksi akun, waktu pemeriksaan terakhir, jumlah tiket terpantau,
// tombol "Sync sekarang", dan daftar tiket terbaru. Pengaturan akun tetap ada
// di halaman Asisten Notifikasi → Lontara+.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import { Card, Loading, PrimaryButton, SecondaryButton } from '../../components/ui';
import { useToast } from '../../hooks/useToast';
import { asistenApi } from '../../lib/api';
import type { AsistenHasilPeriksa, AsistenOverview, LontaraTiket } from '../../types';
import { Callout, KoneksiBadge, SectionTitle } from './asisten/shared';
import { pesanGalat, relatif } from './asisten/util';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function waktu(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function LontaraPlusPage() {
  const [data, setData] = useState<AsistenOverview | null>(null);
  const [tiket, setTiket] = useState<LontaraTiket[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<AsistenHasilPeriksa | null>(null);
  const { toast, showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const [o, t] = await Promise.all([asistenApi.overview(), asistenApi.lontaraTiket(100)]);
      setData(o.data ?? null);
      setTiket(t.data ?? []);
      setErr('');
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal memuat Lontara+'));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => {
      if (alive) void load();
    };
    run();
    const id = window.setInterval(run, 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [load]);

  const sync = async () => {
    setBusy(true);
    setHasil(null);
    try {
      const res = await asistenApi.lontaraPeriksa();
      setHasil(res.data ?? null);
      showToast(res.message || 'Sinkronisasi Lontara+ selesai');
      await load();
    } catch (e) {
      showToast(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Lontara+" description="Monitoring & sinkronisasi aduan Lontara+." />
        {err ? <Callout tone="error">{err}</Callout> : <Loading />}
      </div>
    );
  }

  const s = data.setting;
  const tersambung = data.lontara_sandi_tersimpan;
  const status = tersambung ? s.lontara_status : 'mati';
  const barisHasil = hasil
    ? `${hasil.total} aduan diperiksa, ${hasil.baru} baru${
        hasil.update ? `, ${hasil.update} pembaruan` : ''
      }${hasil.diluar ? `, ${hasil.diluar} di luar kecamatan` : ''}`
    : '';

  return (
    <div className="space-y-4">
      {toast}
      <PageHeader
        title="Lontara+"
        description="Sinkronisasi aduan warga Kecamatan Tamalanrea dari Lontara+. Halaman ini hanya memantau & menyinkronkan; pengaturan akun ada di Asisten Notifikasi → Lontara+."
        actions={
          <div className="flex flex-wrap gap-2">
            <PrimaryButton
              type="button"
              onClick={sync}
              disabled={busy || !tersambung}
              title="Periksa sumber aduan Lontara+ saat ini juga"
            >
              {busy ? 'Menyinkronkan…' : 'Sync sekarang'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => void load()} disabled={busy}>
              Muat ulang
            </SecondaryButton>
          </div>
        }
      />

      {err && <Callout tone="error">{err}</Callout>}
      {!tersambung && (
        <Callout tone="warning" title="Akun Lontara+ belum tersambung">
          Sambungkan email & kata sandi petugas Lontara+ di{' '}
          <Link to="/dashboard/asisten?tab=lontara" className="font-semibold underline">
            Asisten Notifikasi → Lontara+
          </Link>
          . Setelah itu sinkronisasi bisa dijalankan dari sini.
        </Callout>
      )}
      {hasil && (
        <Callout
          tone={hasil.galat ? 'warning' : 'success'}
          title={hasil.galat ? 'Sinkronisasi gagal' : 'Hasil sinkronisasi'}
        >
          {hasil.galat || barisHasil}
        </Callout>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Koneksi</p>
            <KoneksiBadge status={status} />
          </div>
          <p className="mt-1 truncate text-xs text-[var(--color-text-secondary)]">
            {tersambung ? s.lontara_email || 'Akun tersimpan' : 'Belum tersambung'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm font-semibold">Pemeriksaan terakhir</p>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            {relatif(s.lontara_cek_at)}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {waktu(s.lontara_cek_at)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm font-semibold">Interval</p>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Tiap {s.lontara_interval} menit selama asisten aktif
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Kecamatan: {s.lontara_kecamatan || '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm font-semibold">Tiket terpantau</p>
          <p className="mt-1 text-lg font-bold">{tiket.length}</p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Dari pemeriksaan terakhir
          </p>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle
          title="Tiket Lontara+ terpantau"
          hint="Daftar aduan yang tercatat pada pemeriksaan terakhir. Data pelapor tidak ditampilkan."
          right={
            tersambung ? (
              <SecondaryButton type="button" onClick={sync} disabled={busy}>
                Sync
              </SecondaryButton>
            ) : undefined
          }
        />
        {tiket.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
            Belum ada tiket tercatat. Tekan <strong>Sync sekarang</strong> setelah akun tersambung.
          </p>
        ) : (
          <div className="-mx-1 mt-3 overflow-x-auto px-1">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 pr-3 font-medium">Aduan</th>
                  <th className="py-2 pr-3 font-medium">Kelurahan</th>
                  <th className="py-2 pr-3 font-medium">Kategori</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Diperbarui</th>
                </tr>
              </thead>
              <tbody>
                {tiket.map((t) => (
                  <tr key={t.id} className="border-b border-[var(--color-border)]/60 align-top">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium">{t.judul || '—'}</p>
                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        #{t.id}
                        {t.prioritas ? ` · ${t.prioritas}` : ''}
                        {t.tautan && (
                          <>
                            {' · '}
                            <a
                              href={t.tautan}
                              target="_blank"
                              rel="noreferrer"
                              className="font-semibold text-[var(--color-primary)] hover:underline"
                            >
                              Buka di Lontara+
                            </a>
                          </>
                        )}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">{t.kelurahan || '—'}</td>
                    <td className="py-2.5 pr-3">{t.kategori || '—'}</td>
                    <td className="py-2.5 pr-3">
                      {t.status || '—'}
                      {t.status_lama && t.status_lama !== t.status && (
                        <span className="block text-[11px] text-[var(--color-text-secondary)]">
                          sebelumnya {t.status_lama}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-[var(--color-text-secondary)]">
                      {relatif(t.diperbarui)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
