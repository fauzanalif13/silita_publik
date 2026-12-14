// ============================================================================
// Halaman PUBLIK register surat (tanpa login):
//
//   /publik/surat-keluar → Buku Surat Keluar (nomor naskah dinas terbit)
//   /publik/buku-surat   → Daftar Buku Surat (surat masuk & keluar)
//
// Keduanya berbagi kerangka yang sama (header, filter, tabel, paginasi) dan
// hanya berbeda pada definisi kolom + sumber data, sehingga perilaku UI-nya
// konsisten dan pemeliharaannya satu tempat.
//
// Tombol "Detail" hanya aktif bila baris memiliki berkas yang boleh dibuka
// publik. Bila berkas tidak ada — atau dikecualikan karena surat bersifat
// Rahasia/Terbatas — tombol dinonaktifkan dan TIDAK ada modal yang muncul.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { publicApi } from '../lib/api';
import type { PublicNomorRow, PublicSuratRow } from '../types';
import { CloseIcon } from '../components/icons';

const PAGE_SIZE = 25;

const STATUS_LABEL: Record<string, string> = {
  reserved: 'Diambil',
  used: 'Terpakai',
  void: 'Batal',
};
const STATUS_CLASS: Record<string, string> = {
  reserved: 'bg-amber-50 text-amber-700 border-amber-200',
  used: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  void: 'bg-red-50 text-red-700 border-red-200',
};

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Format tanggal ISO "YYYY-MM-DD" → "20 Agu 2026" (em dash bila kosong). */
function tanggal(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/** Nilai teks siap tampil (em dash bila kosong). */
const teks = (v?: string) => (v && v.trim() !== '' ? v : '—');

// ---------------------------------------------------------------------------
// Baris yang sudah dinormalisasi — dipakai tabel & modal
// ---------------------------------------------------------------------------

interface ViewRow {
  key: string;
  /** Judul modal & kolom utama. */
  judul: string;
  /** Kolom tabel (sudah berupa teks siap tampil). */
  cells: React.ReactNode[];
  /** Ringkasan untuk kartu versi ponsel. */
  ringkas: { label: string; value: React.ReactNode }[];
  fileUrl?: string;
  fileName?: string;
  dikecualikan: boolean;
}

/** Lencana kecil (status / jenis surat). */
function Pill({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${className}`}>
      {children}
    </span>
  );
}

/** Alasan tombol Detail dinonaktifkan (dipakai sebagai tooltip). */
function alasanTanpaBerkas(dikecualikan: boolean): string {
  return dikecualikan
    ? 'Berkas dikecualikan dari informasi publik (surat bersifat Rahasia/Terbatas)'
    : 'Berkas surat tidak tersedia';
}

// ---------------------------------------------------------------------------
// Modal pratinjau berkas — layar penuh
// ---------------------------------------------------------------------------

function BerkasModal({ row, onClose }: { row: ViewRow; onClose: () => void }) {
  const isPdf = (row.fileUrl ?? '').toLowerCase().split('?')[0].endsWith('.pdf');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // Kunci scroll latar selama modal terbuka, lalu kembalikan nilai semula
    // (bukan string kosong) agar tidak menimpa gaya milik halaman lain.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Berkas surat: ${row.judul}`}
    >
      <div className="flex items-center gap-3 border-b border-white/10 bg-[#141E66] px-3 py-3 text-white sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold sm:text-base">{row.judul}</p>
          {row.fileName && <p className="truncate text-[11px] text-white/70">{row.fileName}</p>}
        </div>
        <a
          href={row.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-lg border border-white/25 px-3 py-1.5 text-xs font-medium transition hover:bg-white/10"
        >
          Buka di tab baru
        </a>
        <button
          ref={closeRef}
          onClick={onClose}
          className="shrink-0 cursor-pointer rounded-lg border border-white/25 px-3 py-1.5 text-xs font-medium transition hover:bg-white/10"
          aria-label="Tutup pratinjau berkas"
        >
          Tutup <CloseIcon className="ml-1 inline-block h-3.5 w-3.5 align-[-2px]" />
        </button>
      </div>

      <div className="flex-1 overflow-auto bg-slate-800 p-2 sm:p-4">
        {isPdf ? (
          <iframe
            src={row.fileUrl}
            title={`Pratinjau berkas ${row.judul}`}
            className="h-full min-h-[70vh] w-full rounded-xl bg-white"
          />
        ) : (
          <div className="flex min-h-[70vh] items-start justify-center">
            <img
              src={row.fileUrl}
              alt={`Pratinjau berkas ${row.judul}`}
              className="max-w-full rounded-xl bg-white shadow-lg"
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------

export default function PublicSuratPage({ variant }: { variant: 'keluar' | 'buku' }) {
  /*
    Filter awal dibaca dari ALAMAT halaman (?jenis=&q=&year=).

    Tautan publik ini dibagikan lewat WhatsApp: yang mengirim biasanya
    bermaksud menunjukkan sesuatu yang spesifik — "surat masuk tahun ini",
    "cari nama instansi X". Tanpa ini, penerima selalu mendarat di daftar
    lengkap dan harus mengatur filternya sendiri, padahal maksud pengirim
    sudah hilang di jalan.
  */
  const paramAwal = new URLSearchParams(window.location.search);
  const tahunAwal = Number(paramAwal.get('year'));

  const [rows, setRows] = useState<ViewRow[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(() => paramAwal.get('q') ?? '');
  const [year, setYear] = useState<number | ''>(() =>
    tahunAwal >= 2000 && tahunAwal <= 2100 ? tahunAwal : '',
  );
  const [jenis, setJenis] = useState(() => {
    const j = paramAwal.get('jenis');
    return j === 'masuk' || j === 'keluar' ? j : '';
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<ViewRow | null>(null);

  const isKeluar = variant === 'keluar';

  const headers = useMemo(
    () =>
      isKeluar
        ? ['No.', 'Nomor Surat', 'Tanggal', 'Jenis Naskah', 'Hal / Perihal', 'Tujuan', 'Status', 'Berkas']
        : ['Jenis', 'Nomor Surat', 'Tgl Surat', 'Perihal', 'Asal / Tujuan', 'Kategori', 'Berkas'],
    [isKeluar],
  );

  // Setiap filter berubah, kembali ke halaman 1 agar tidak "nyangkut" di
  // halaman kosong saat hasil menyusut. Reset dilakukan di handler (bukan
  // useEffect) supaya tidak memicu render berantai.
  const ubahQ = (v: string) => {
    setQ(v);
    setPage(1);
  };
  const ubahYear = (v: number | '') => {
    setYear(v);
    setPage(1);
  };
  const ubahJenis = (v: string) => {
    setJenis(v);
    setPage(1);
  };
  const resetFilter = () => {
    setQ('');
    setYear('');
    setJenis('');
    setPage(1);
  };

  useEffect(() => {
    let alive = true;
    publicApi
      .suratYears()
      .then((r) => alive && setYears(r.data ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const mapKeluar = useCallback((r: PublicNomorRow): ViewRow => {
    const status = (
      <Pill className={STATUS_CLASS[r.status] ?? 'border-slate-200 bg-slate-50 text-slate-600'}>
        {STATUS_LABEL[r.status] ?? r.status}
      </Pill>
    );
    return {
      key: `n-${r.id}`,
      judul: r.nomor || `Nomor ${r.seq}`,
      cells: [
        `${r.seq}${r.seq_suffix ?? ''}`,
        r.nomor,
        tanggal(r.tanggal),
        teks(r.jenis_naskah),
        teks(r.hal),
        teks(r.tujuan),
        status,
      ],
      ringkas: [
        { label: 'Tanggal', value: tanggal(r.tanggal) },
        { label: 'Jenis Naskah', value: teks(r.jenis_naskah) },
        { label: 'Hal', value: teks(r.hal) },
        { label: 'Tujuan', value: teks(r.tujuan) },
        { label: 'Status', value: status },
      ],
      fileUrl: r.file_url,
      fileName: r.file_name,
      dikecualikan: r.dikecualikan,
    };
  }, []);

  const mapBuku = useCallback((r: PublicSuratRow): ViewRow => {
    const jenisPill = (
      <Pill
        className={
          r.jenis === 'keluar'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-blue-200 bg-blue-50 text-blue-700'
        }
      >
        {r.jenis === 'keluar' ? 'Keluar' : 'Masuk'}
      </Pill>
    );
    const pihak = r.jenis === 'keluar' ? r.tujuan : r.asal_instansi;
    return {
      key: `s-${r.id}`,
      judul: r.perihal || r.nomor || 'Surat',
      cells: [
        jenisPill,
        teks(r.nomor),
        tanggal(r.tanggal_surat),
        teks(r.perihal),
        teks(pihak),
        teks(r.kategori),
      ],
      ringkas: [
        { label: 'Jenis', value: jenisPill },
        { label: 'Tgl Surat', value: tanggal(r.tanggal_surat) },
        { label: 'Perihal', value: teks(r.perihal) },
        { label: r.jenis === 'keluar' ? 'Tujuan' : 'Asal Instansi', value: teks(pihak) },
        { label: 'Kategori', value: teks(r.kategori) },
      ],
      fileUrl: r.file_url,
      fileName: r.file_name,
      dikecualikan: r.dikecualikan,
    };
  }, []);

  // Muat data — di-debounce agar pencarian tidak memanggil API tiap ketikan.
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setLoading(true);
      const params = {
        q: q.trim() || undefined,
        year: year || undefined,
        page,
        limit: PAGE_SIZE,
      };
      const req = isKeluar
        ? publicApi.suratKeluar(params).then((res) => ({
            rows: (res.data ?? []).map(mapKeluar),
            total: res.total ?? 0,
          }))
        : publicApi.bukuSurat({ ...params, jenis: jenis || undefined }).then((res) => ({
            rows: (res.data ?? []).map(mapBuku),
            total: res.total ?? 0,
          }));

      req
        .then(({ rows: mapped, total: t }) => {
          if (!alive) return;
          setRows(mapped);
          setTotal(t);
          setError('');
        })
        .catch(() => alive && setError('Gagal memuat daftar surat. Coba muat ulang halaman.'))
        .finally(() => alive && setLoading(false));
    }, 300);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [isKeluar, q, year, jenis, page, mapKeluar, mapBuku]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const judul = isKeluar ? 'Buku Surat Keluar' : 'Daftar Buku Surat';
  const deskripsi = isKeluar
    ? 'Register nomor naskah dinas keluar Kecamatan Tamalanrea. Diperbarui otomatis setiap nomor diregistrasi.'
    : 'Register surat masuk & surat keluar Kecamatan Tamalanrea. Diperbarui otomatis setiap surat diregistrasi.';

  return (
    <div className="min-h-[100svh] bg-[#F6F8FD] px-safe pb-safe text-[#1E293B]">
      <header className="bg-gradient-to-br from-[#141E66] via-[#1E2A8C] to-[#3A4BC4] pt-safe text-white shadow-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-5 sm:py-6">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-white p-1 shadow-sm sm:h-11 sm:w-11">
            <img src="/icons/logo-kct-256.png" alt="Logo Kecamatan Tamalanrea" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base leading-tight font-extrabold tracking-tight sm:text-lg">{judul}</p>
            <p className="text-[11px] text-white/75 sm:text-xs">Kecamatan Tamalanrea · Kota Makassar</p>
          </div>
          <Link
            to={isKeluar ? '/publik/buku-surat' : '/publik/surat-keluar'}
            className="hidden shrink-0 rounded-xl border border-white/25 px-3 py-2 text-xs font-medium transition hover:bg-white/10 sm:inline-block"
          >
            {isKeluar ? 'Lihat Buku Surat' : 'Lihat Surat Keluar'}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-4 sm:py-6">
        <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#F5A623]/40 bg-[#FEF7E7] p-4 sm:flex-row sm:items-center">
          <p className="text-sm text-[#7A5A12]">
            {deskripsi} Berkas surat bersifat Rahasia/Terbatas dikecualikan sesuai UU 14/2008.
          </p>
          <Link
            to="/login"
            className="shrink-0 rounded-xl bg-[#1E2A8C] px-4 py-2 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-[#141E66]"
          >
            Login ke SILITA
          </Link>
        </div>

        {/* Filter */}
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-sm">
          <input
            className="min-w-[180px] flex-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-base sm:text-sm outline-none transition focus:border-[#1E2A8C] focus:ring-2 focus:ring-[#1E2A8C]/10"
            placeholder={isKeluar ? 'Cari nomor / hal / tujuan…' : 'Cari nomor / perihal / asal instansi…'}
            value={q}
            onChange={(e) => ubahQ(e.target.value)}
            aria-label="Cari surat"
          />
          <select
            className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-base sm:text-sm outline-none focus:border-[#1E2A8C]"
            value={year}
            onChange={(e) => ubahYear(e.target.value ? Number(e.target.value) : '')}
            aria-label="Filter tahun"
          >
            <option value="">Semua tahun</option>
            {years.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
          {!isKeluar && (
            <select
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-base sm:text-sm outline-none focus:border-[#1E2A8C]"
              value={jenis}
              onChange={(e) => ubahJenis(e.target.value)}
              aria-label="Filter jenis surat"
            >
              <option value="">Masuk &amp; Keluar</option>
              <option value="masuk">Surat Masuk</option>
              <option value="keluar">Surat Keluar</option>
            </select>
          )}
          {(q || year || jenis) && (
            <button
              type="button"
              onClick={resetFilter}
              className="cursor-pointer text-sm font-medium text-[#1E2A8C] hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-[#64748B]">
            <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-[#E7EBFA] border-t-[#1E2A8C]" />
            <span className="text-sm">Memuat daftar…</span>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="font-semibold text-red-700">{error}</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center shadow-sm">
            <p className="font-semibold">Tidak ada surat yang cocok</p>
            <p className="mt-1 text-sm text-[#64748B]">Ubah kata kunci atau filter tahun.</p>
          </div>
        ) : (
          <>
            {/* Tabel — layar sedang ke atas */}
            <div className="hidden table-scroll [--scroll-x-bg:#fff] rounded-2xl border border-[#E2E8F0] bg-white shadow-sm md:block">
              <table className="w-full text-sm">
                <caption className="sr-only">{judul} Kecamatan Tamalanrea</caption>
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFF] text-left text-xs tracking-wide text-[#64748B] uppercase">
                    {headers.map((h) => (
                      <th key={h} scope="col" className="px-4 py-3 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key} className="border-b border-[#EEF2F9] last:border-0 hover:bg-[#F8FAFF]">
                      {row.cells.map((cell, i) => (
                        <td
                          key={i}
                          className={`px-4 py-3 align-top ${i === 1 ? 'font-medium whitespace-nowrap' : ''}`}
                        >
                          {cell}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right align-top">
                        <DetailButton row={row} onOpen={setDetail} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Kartu — ponsel */}
            <div className="space-y-3 md:hidden">
              {rows.map((row) => (
                <div key={row.key} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                  <p className="font-semibold break-words text-[#1E2A8C]">{row.judul}</p>
                  <dl className="mt-2 space-y-1 text-sm">
                    {row.ringkas.map((r) => (
                      <div key={r.label} className="flex gap-2">
                        <dt className="w-28 shrink-0 text-[#64748B]">{r.label}</dt>
                        <dd className="min-w-0 flex-1 break-words">{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3">
                    <DetailButton row={row} onOpen={setDetail} block />
                  </div>
                </div>
              ))}
            </div>

            {/* Paginasi */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-[#64748B]">
                Halaman {page} dari {totalPages} · {total} surat
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-medium transition hover:bg-[#F8FAFF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  ‹ Sebelumnya
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-medium transition hover:bg-[#F8FAFF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Berikutnya ›
                </button>
              </div>
            </div>
          </>
        )}

        <p className="mt-8 text-center text-xs text-[#94A3B8]">
          SILITA — Sistem Informasi Internal Lingkup Tamalanrea · Kecamatan Tamalanrea, Kota Makassar
        </p>
      </main>

      {detail && <BerkasModal row={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/** Tombol Detail — nonaktif (tanpa modal) bila berkas tidak dapat dibuka. */
function DetailButton({
  row,
  onOpen,
  block = false,
}: {
  row: ViewRow;
  onOpen: (row: ViewRow) => void;
  block?: boolean;
}) {
  const width = block ? 'w-full justify-center' : '';
  if (!row.fileUrl) {
    return (
      <span
        className={`inline-flex cursor-not-allowed items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#94A3B8] ${width}`}
        title={alasanTanpaBerkas(row.dikecualikan)}
      >
        {row.dikecualikan ? 'Dikecualikan' : 'Tanpa berkas'}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className={`inline-flex cursor-pointer items-center rounded-lg bg-[#1E2A8C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#141E66] ${width}`}
    >
      Detail
    </button>
  );
}
