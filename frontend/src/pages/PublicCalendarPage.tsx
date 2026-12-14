// ============================================================================
// Halaman publik Kalender Kegiatan (tanpa login) — dibuka dari tautan briefing
// WhatsApp. Responsif & mobile-friendly, memakai palet warna dashboard internal
// (navy #1E2A8C + amber #F5A623). Menampilkan agenda & petugas; detail lengkap
// mendorong login ke SILITA. Bisa beralih tampilan Pekan ↔ Bulan.
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { publicApi } from '../lib/api';
import type { BriefItem, BriefSuratRingkas, PublicCalendarData } from '../types';
import { CloseIcon, MapPinIcon, UserIcon } from '../components/icons';

const ANN_LABEL: Record<string, string> = { pengumuman: 'Pengumuman', arahan: 'Arahan' };

const WD_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Bangun 7 tanggal ISO satu pekan mulai dari week_start (fallback: pekan hari ini). */
function buildWeek(weekStart?: string): string[] {
  let start: Date;
  if (weekStart && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    start = new Date(weekStart + 'T00:00:00');
  } else {
    start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - start.getDay()); // Minggu pekan ini
  }
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  });
}

const todayISO = () => {
  const t = new Date();
  return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
};

const BULAN_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** Susun kalimat ringkasan satu surat masuk sesuai format yang diminta. */
function suratKalimat(s: BriefSuratRingkas): string {
  const nama = s.acara || s.perihal || 'Surat masuk';
  let out = nama;
  if (s.asal_instansi) out += ` oleh ${s.asal_instansi}`;
  if (s.tanggal_acara) {
    const d = new Date(s.tanggal_acara + 'T00:00:00');
    if (!Number.isNaN(d.getTime())) {
      out += `, pada ${HARI[d.getDay()]}, ${d.getDate()} ${BULAN_FULL[d.getMonth()]} ${d.getFullYear()}`;
    }
  }
  if (s.jam_acara) out += `, jam ${s.jam_acara.replace(':', '.')} WITA`;
  if (s.lokasi) out += `, di ${s.lokasi}`;
  return out;
}

function jam(it: BriefItem): string {
  if (!it.start_time) return 'Sepanjang hari';
  const s = it.start_time.replace(':', '.');
  return it.end_time ? `${s}–${it.end_time.replace(':', '.')}` : s;
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function tglLabel(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

const CAT_COLOR: Record<string, string> = {
  rapat: 'bg-[#1E2A8C]',
  kegiatan: 'bg-[#3A4BC4]',
  kunjungan: 'bg-[#0EA5E9]',
  ulang_tahun: 'bg-[#F5A623]',
  libur: 'bg-[#EF4444]',
  peringatan: 'bg-[#10B981]',
  lainnya: 'bg-slate-400',
};

export default function PublicCalendarPage() {
  const { token = '' } = useParams();
  const [view, setView] = useState<'week' | 'month'>('week');
  const [data, setData] = useState<PublicCalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [popupDate, setPopupDate] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    publicApi
      .calendar(token, view)
      .then((r) => {
        if (alive) {
          setData(r.data ?? null);
          setError('');
        }
      })
      .catch(() => alive && setError('Tautan kalender tidak ditemukan atau sudah tidak berlaku.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [token, view]);

  const byDate: Record<string, BriefItem[]> = {};
  (data?.activities ?? []).forEach((it) => {
    (byDate[it.start_date] ??= []).push(it);
  });
  const dates = Object.keys(byDate).sort();
  const weekDays = useMemo(() => buildWeek(data?.week_start), [data?.week_start]);
  const today = todayISO();
  const popupItems = popupDate ? (byDate[popupDate] ?? []) : [];

  return (
    <div className="min-h-[100svh] bg-[#F6F8FD] px-safe pb-safe text-[#1E293B]">
      {/* Header — gradient navy dashboard */}
      <header className="bg-gradient-to-br from-[#141E66] via-[#1E2A8C] to-[#3A4BC4] pt-safe text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-5 sm:py-6 flex items-center gap-3">
          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-white rounded-xl p-1 shrink-0 shadow-sm">
            <img src="/icons/logo-kct-256.png" alt="Logo Kecamatan Tamalanrea" className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold tracking-tight text-base sm:text-lg leading-tight">Kalender Kegiatan</p>
            <p className="text-[11px] sm:text-xs text-white/75">Kecamatan Tamalanrea</p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-4 py-5 sm:py-6">
        {/* Ajakan login — aksen amber */}
        <div className="rounded-2xl border border-[#F5A623]/40 bg-[#FEF7E7] p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#7A5A12]">
            {data?.login_hint ?? 'Masuk ke SILITA untuk melihat briefing lengkap & detail kegiatan.'}
          </p>
          <Link
            to="/login"
            className="shrink-0 text-center bg-[#1E2A8C] hover:bg-[#141E66] text-white text-sm font-semibold px-4 py-2 rounded-xl transition shadow-sm"
          >
            Login ke SILITA
          </Link>
        </div>

        {/* Judul + switch tampilan */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h1 className="text-lg font-bold text-[#1E2A8C]">{data?.title ?? 'Memuat…'}</h1>
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-0.5 text-sm self-start sm:self-auto">
            <button
              onClick={() => setView('week')}
              className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                view === 'week' ? 'bg-[#1E2A8C] text-white shadow-sm' : 'text-[#64748B] hover:text-[#1E2A8C]'
              }`}
            >
              Pekan Ini
            </button>
            <button
              onClick={() => setView('month')}
              className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                view === 'month' ? 'bg-[#1E2A8C] text-white shadow-sm' : 'text-[#64748B] hover:text-[#1E2A8C]'
              }`}
            >
              Bulan Ini
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-[#64748B]">
            <div className="w-6 h-6 border-[3px] border-[#E7EBFA] border-t-[#1E2A8C] rounded-full animate-spin" />
            <span className="text-sm">Memuat kalender…</span>
          </div>
        ) : error ? (
          <div className="text-center py-16">
            <p className="font-semibold text-[#1E293B]">{error}</p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Preview grid pekan ini — klik tanggal untuk melihat agenda harian */}
            {view === 'week' && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm p-3 sm:p-4">
                <p className="text-xs font-semibold text-[#64748B] mb-2">
                  Pekan ini — ketuk tanggal untuk rincian harian
                </p>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {weekDays.map((iso) => {
                    const items = byDate[iso] ?? [];
                    const dnum = Number(iso.slice(8, 10));
                    const wd = new Date(iso + 'T00:00:00').getDay();
                    const isToday = iso === today;
                    return (
                      <button
                        key={iso}
                        onClick={() => setPopupDate(iso)}
                        className={`flex flex-col items-center rounded-xl border px-0.5 py-2 transition cursor-pointer min-h-[64px] ${
                          isToday
                            ? 'border-[#1E2A8C] bg-[#1E2A8C]/5'
                            : 'border-[#E2E8F0] hover:border-[#1E2A8C]'
                        }`}
                      >
                        <span className={`text-[10px] font-semibold ${wd === 0 ? 'text-[#EF4444]' : 'text-[#64748B]'}`}>
                          {WD_SHORT[wd]}
                        </span>
                        <span className={`text-base font-extrabold leading-tight ${isToday ? 'text-[#1E2A8C]' : 'text-[#1E293B]'}`}>
                          {dnum}
                        </span>
                        {items.length > 0 ? (
                          <span className="mt-1 inline-flex items-center gap-0.5">
                            {items.slice(0, 3).map((it) => (
                              <span
                                key={it.id}
                                className={`w-1.5 h-1.5 rounded-full ${CAT_COLOR[it.category] ?? 'bg-slate-400'}`}
                              />
                            ))}
                            {items.length > 3 && (
                              <span className="text-[9px] font-bold text-[#64748B]">+{items.length - 3}</span>
                            )}
                          </span>
                        ) : (
                          <span className="mt-1 h-1.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Daftar agenda per tanggal */}
            {dates.length === 0 ? (
              <div className="text-center py-14 text-[#64748B]">
                <p className="font-medium">Belum ada agenda pada periode ini.</p>
              </div>
            ) : (
              <div className="space-y-3 sm:space-y-4">
                {dates.map((d) => (
                  <div key={d} className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden shadow-sm">
                    <button
                      onClick={() => setPopupDate(d)}
                      className="w-full text-left bg-[#F1F5F9] px-4 py-2 border-b border-[#E2E8F0] font-semibold text-sm text-[#1E2A8C] hover:bg-[#E8EEF9] transition cursor-pointer flex items-center justify-between"
                    >
                      <span>{tglLabel(d)}</span>
                      <span className="text-[11px] font-medium text-[#64748B]">{byDate[d].length} agenda ›</span>
                    </button>
                    <div className="divide-y divide-[#EEF2F7]">
                      {byDate[d].map((it) => (
                        <div key={`${d}-${it.id}`} className="px-4 py-3 flex flex-col sm:flex-row sm:gap-3">
                          <div className="flex items-center gap-2 sm:w-28 sm:shrink-0 sm:pt-0.5 mb-1 sm:mb-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${CAT_COLOR[it.category] ?? 'bg-slate-400'}`} />
                            <span className="text-xs font-medium text-[#64748B] tabular-nums">{jam(it)}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-[#1E293B] break-words">{it.title}</p>
                            {it.location && <p className="text-xs text-[#64748B] mt-0.5">Lokasi: {it.location}</p>}
                            {it.petugas && <p className="text-xs text-[#64748B]">Petugas: {it.petugas}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pengumuman & Arahan aktif */}
            {(data?.announcements?.length ?? 0) > 0 && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm p-4">
                <p className="text-sm font-bold text-[#1E2A8C] mb-2.5">Pengumuman &amp; Arahan</p>
                <ul className="space-y-2">
                  {data!.announcements!.map((a) => (
                    <li key={a.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
                      <span
                        className={`inline-block text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded mb-1 ${
                          a.kind === 'arahan'
                            ? 'bg-[#1E2A8C]/10 text-[#1E2A8C]'
                            : 'bg-[#F5A623]/15 text-[#9A6A0E]'
                        }`}
                      >
                        {ANN_LABEL[a.kind] ?? a.kind}
                      </span>
                      <p className="text-sm text-[#1E293B] whitespace-pre-wrap break-words">{a.content}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Surat masuk terbaru pada periode ini */}
            {(data?.new_surat?.length ?? 0) > 0 && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm p-4">
                <p className="text-sm font-bold text-[#1E2A8C] mb-2.5">
                  Surat Terbaru {view === 'month' ? 'Bulan Ini' : 'Pekan Ini'}
                </p>
                <ul className="space-y-2.5">
                  {(data?.new_surat ?? []).map((s) => (
                    <li key={s.id} className="flex gap-2 text-sm text-[#1E293B]">
                      <span className="text-[#F5A623] leading-5">•</span>
                      <span className="min-w-0">
                        {suratKalimat(s)}
                        {s.file_url && (
                          <>
                            , surat dapat dilihat pada{' '}
                            <a
                              href={s.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#1E2A8C] font-semibold underline hover:text-[#141E66] break-words"
                            >
                              link ini
                            </a>
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Pop-up rincian hari (ketuk tanggal) */}
        {popupDate && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
            onClick={() => setPopupDate(null)}
          >
            <div
              className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 bg-gradient-to-br from-[#1E2A8C] to-[#3A4BC4] text-white px-5 py-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-white/70">Agenda Harian</p>
                  <p className="font-bold">{tglLabel(popupDate)}</p>
                </div>
                <button
                  onClick={() => setPopupDate(null)}
                  aria-label="Tutup"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="p-4">
                {popupItems.length === 0 ? (
                  <p className="text-sm text-[#64748B] text-center py-8">Tidak ada agenda pada hari ini.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {popupItems
                      .slice()
                      .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))
                      .map((it) => (
                        <li
                          key={it.id}
                          className="rounded-xl border border-[#E2E8F0] p-3"
                          style={{ borderLeftWidth: 4 }}
                        >
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className={`w-2 h-2 rounded-full ${CAT_COLOR[it.category] ?? 'bg-slate-400'}`} />
                            <span className="text-xs font-semibold text-[#64748B] tabular-nums">{jam(it)}</span>
                          </div>
                          <p className="font-medium text-[#1E293B] break-words">{it.title}</p>
                          {it.location && <p className="mt-0.5 text-xs text-[#64748B]">
                    <MapPinIcon className="mr-1 inline-block h-3 w-3 align-[-1px]" />
                    {it.location}
                  </p>}
                          {it.petugas && <p className="text-xs text-[#64748B]">
                    <UserIcon className="mr-1 inline-block h-3 w-3 align-[-1px]" />
                    {it.petugas}
                  </p>}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        <p className="text-center text-xs text-[#94A3B8] mt-8 leading-relaxed">
          Ditampilkan real-time melalui SILITA — Sistem Informasi Internal Kecamatan Tamalanrea.
          <br />
          Ingin melihat petugas, disposisi, dan detail lengkap?{' '}
          <Link to="/login" className="text-[#1E2A8C] font-semibold hover:underline">
            Masuk di sini
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
