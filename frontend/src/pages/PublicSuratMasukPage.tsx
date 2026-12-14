// ============================================================================
// Halaman PUBLIK Surat Masuk (tanpa login) — satu tautan yang dipakai template
// WhatsApp Asisten Notifikasi: /publik/surat-masuk.
//
// Surat masuk terverifikasi dikelompokkan per hari, mirip briefing kalender:
// tiap baris menampilkan label kegiatan, jam, dan perihal singkat, dengan
// tautan sendiri ke halaman detail surat (/publik/surat-masuk/:id) yang
// menampilkan berkas PDF aslinya. Naskah Rahasia/Terbatas sudah disaring di
// backend sehingga tidak pernah tampil di sini.
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { publicApi } from '../lib/api';
import type { PublicSuratMasukRow } from '../types';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** "2026-12-14" → { hari: "Senin", label: "14 Desember 2026" }. */
function uraiTanggal(iso: string): { hari: string; label: string } {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return { hari: '', label: iso };
  return {
    hari: HARI[d.getDay()],
    label: `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`,
  };
}

export default function PublicSuratMasukPage() {
  const [rows, setRows] = useState<PublicSuratMasukRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    publicApi
      .suratMasuk()
      .then((res) => {
        if (!alive) return;
        setRows(res.data ?? []);
        setErr('');
      })
      .catch(() => alive && setErr('Gagal memuat surat masuk. Coba muat ulang halaman.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  // Kelompokkan per tanggal; urutan sudah terbaru lebih dulu dari API.
  const perHari = useMemo(() => {
    const map = new Map<string, PublicSuratMasukRow[]>();
    for (const row of rows) {
      const key = row.tanggal || 'lainnya';
      const list = map.get(key);
      if (list) list.push(row);
      else map.set(key, [row]);
    }
    return [...map.entries()];
  }, [rows]);

  return (
    <div className="min-h-[100svh] bg-[#F6F8FD] px-safe pb-safe text-[#1E293B]">
      <header className="bg-gradient-to-br from-[#141E66] via-[#1E2A8C] to-[#3A4BC4] pt-safe text-white shadow-md">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-5 sm:py-6">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-white p-1 shadow-sm sm:h-11 sm:w-11">
            <img
              src="/icons/logo-kct-256.png"
              alt="Logo Kecamatan Tamalanrea"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base leading-tight font-extrabold tracking-tight sm:text-lg">
              Surat Masuk
            </p>
            <p className="text-[11px] text-white/75 sm:text-xs">
              Kecamatan Tamalanrea · Kota Makassar
            </p>
          </div>
          <Link
            to="/publik/buku-surat"
            className="hidden shrink-0 rounded-xl border border-white/25 px-3 py-2 text-xs font-medium transition hover:bg-white/10 sm:inline-block"
          >
            Lihat Buku Surat
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-5 sm:px-4 sm:py-6">
        <div className="mb-5 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <p className="text-sm text-[#475569]">
            Daftar surat masuk terverifikasi, dikelompokkan per hari. Ketuk salah satu surat
            untuk membuka berkas dan rinciannya. Naskah bersifat Rahasia/Terbatas dikecualikan
            sesuai UU 14/2008.
          </p>
        </div>

        {loading && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
            Memuat surat masuk…
          </div>
        )}
        {err && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {err}
          </div>
        )}

        {!loading && !err && rows.length === 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
            Belum ada surat masuk terverifikasi.
          </div>
        )}

        <div className="space-y-6">
          {perHari.map(([tanggal, list]) => {
            const t = uraiTanggal(tanggal);
            return (
              <section key={tanggal}>
                <div className="mb-2 flex items-baseline gap-2">
                  <h2 className="text-sm font-extrabold tracking-tight text-[#1E2A8C] sm:text-base">
                    {t.hari}
                  </h2>
                  <span className="text-xs text-[#64748B] sm:text-sm">{t.label}</span>
                  <span className="ml-auto rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E2A8C]">
                    {list.length} surat
                  </span>
                </div>
                <div className="space-y-2">
                  {list.map((s) => (
                    <Link
                      key={s.id}
                      to={`/publik/surat-masuk/${s.id}`}
                      className="block rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition hover:border-[#1E2A8C]/40 hover:shadow"
                    >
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
                        {s.nomor && (
                          <span className="text-[11px] text-[#94A3B8]">{s.nomor}</span>
                        )}
                      </div>
                      <p className="mt-1.5 font-semibold leading-snug text-[#0F172A]">
                        {s.perihal || 'Surat masuk'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {s.asal_instansi || 'Instansi pengirim tidak tercatat'}
                        {s.lokasi ? ` · ${s.lokasi}` : ''}
                      </p>
                      <span className="mt-2 inline-block text-xs font-semibold text-[#1E2A8C]">
                        Buka surat →
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <div className="mt-8 text-center">
          <Link
            to="/login"
            className="inline-block rounded-xl bg-[#1E2A8C] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#141E66]"
          >
            Login ke SILITA
          </Link>
        </div>
      </main>
    </div>
  );
}
