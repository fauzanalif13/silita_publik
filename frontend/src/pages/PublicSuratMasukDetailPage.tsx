// ============================================================================
// Detail PUBLIK satu surat masuk (tanpa login): /publik/surat-masuk/:id.
// Menampilkan metadata + berkas PDF aslinya. Naskah Rahasia/Terbatas tidak
// pernah sampai ke halaman ini (backend membalas 404).
// ============================================================================

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { publicApi } from '../lib/api';
import type { PublicSuratMasukDetail } from '../types';

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function tanggalPanjang(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

export default function PublicSuratMasukDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState<PublicSuratMasukDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    const n = Number(id);
    if (!n) {
      setErr('Surat tidak ditemukan.');
      setLoading(false);
      return;
    }
    let alive = true;
    publicApi
      .suratMasukDetail(n)
      .then((res) => {
        if (!alive) return;
        setData(res.data ?? null);
        setErr('');
      })
      .catch(() => alive && setErr('Surat tidak ditemukan atau tidak tersedia untuk publik.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id]);

  const s = data?.surat;

  return (
    <div className="min-h-[100svh] bg-[#F6F8FD] px-safe pb-safe text-[#1E293B]">
      <header className="bg-gradient-to-br from-[#141E66] via-[#1E2A8C] to-[#3A4BC4] pt-safe text-white shadow-md">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-5 sm:py-6">
          <Link
            to="/publik/surat-masuk"
            className="shrink-0 rounded-xl border border-white/25 px-3 py-2 text-xs font-medium transition hover:bg-white/10"
          >
            ← Surat Masuk
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base leading-tight font-extrabold tracking-tight sm:text-lg">
              Detail Surat Masuk
            </p>
            <p className="text-[11px] text-white/75 sm:text-xs">
              Kecamatan Tamalanrea · Kota Makassar
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-5 sm:px-4 sm:py-6">
        {loading && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
            Memuat surat…
          </div>
        )}
        {err && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {err}{' '}
            <Link to="/publik/surat-masuk" className="font-semibold underline">
              Kembali ke daftar
            </Link>
          </div>
        )}

        {s && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                {s.acara && (
                  <span className="rounded-full bg-[#FEF7E7] px-2 py-0.5 text-[11px] font-semibold text-[#7A5A12]">
                    {s.acara}
                  </span>
                )}
                {s.jam_acara && (
                  <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E2A8C]">
                    {s.jam_acara.replace(':', '.')} WITA
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-lg font-extrabold leading-snug text-[#0F172A] sm:text-xl">
                {s.perihal || 'Surat masuk'}
              </h1>
              <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-[#64748B]">Nomor</dt>
                  <dd className="font-medium">{s.nomor || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Asal instansi</dt>
                  <dd className="font-medium">{s.asal_instansi || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Tanggal surat</dt>
                  <dd className="font-medium">{tanggalPanjang(s.tanggal_surat)}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Diterima</dt>
                  <dd className="font-medium">{tanggalPanjang(s.tanggal_diterima)}</dd>
                </div>
                {s.tanggal_acara && (
                  <div>
                    <dt className="text-[#64748B]">Tanggal kegiatan</dt>
                    <dd className="font-medium">{tanggalPanjang(s.tanggal_acara)}</dd>
                  </div>
                )}
                {s.lokasi && (
                  <div>
                    <dt className="text-[#64748B]">Lokasi</dt>
                    <dd className="font-medium">{s.lokasi}</dd>
                  </div>
                )}
              </dl>
              {data?.ringkasan && (
                <p className="mt-4 rounded-xl bg-[#F8FAFC] p-3 text-sm text-[#475569]">
                  {data.ringkasan}
                </p>
              )}
            </div>

            {s.file_url ? (
              <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
                  <p className="truncate text-sm font-semibold">{s.file_name || 'Berkas surat'}</p>
                  <a
                    href={s.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl bg-[#1E2A8C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#141E66]"
                  >
                    Buka PDF di tab baru
                  </a>
                </div>
                <iframe
                  src={s.file_url}
                  title="Berkas surat"
                  className="h-[70svh] w-full bg-[#F8FAFC]"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 text-sm text-[#64748B]">
                Berkas surat tidak tersedia untuk publik.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
