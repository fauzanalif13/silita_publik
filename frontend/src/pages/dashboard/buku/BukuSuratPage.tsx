/* ============================================================================
   BUKU SURAT — satu pintu untuk surat masuk & surat keluar.
   ----------------------------------------------------------------------------
   SEBELUMNYA ADA DUA HALAMAN. "Buku Surat" (semua pegawai) hanya berisi nomor
   surat keluar, sementara "Daftar Surat" (khusus Kearsipan) berisi surat masuk
   beserta metadata arsipnya. Keduanya menampilkan hal yang sama — surat — namun
   dengan tabel, filter, dan tombol yang berbeda, sehingga petugas kearsipan
   harus mengingat di halaman mana sebuah surat "tinggal".

   Halaman ini menggabungkan keduanya. Kuncinya kolom STATUS: setiap baris
   menyatakan dirinya Masuk atau Keluar, dan tab di atas tabel menyaringnya.

   BATASNYA "SIAPA YANG BOLEH MENCATAT", BUKAN "SIAPA YANG BOLEH MELIHAT".
   Seluruh pegawai yang login dapat MEMBACA surat masuk maupun keluar — mereka
   memang perlu menelusuri surat yang menyangkut pekerjaannya tanpa menitip ke
   petugas kearsipan. Yang dibatasi hanya tindakan yang MENGUBAH data:
     • Registrasi Surat Keluar — semua peran (siapa pun boleh mengambil nomor).
     • Registrasi Surat Masuk, edit, dan hapus — hanya pemegang hak Kearsipan;
       pada peran lain tombolnya tidak digambar, dan backend pun menolaknya.

   Paginasi tab "Semua" memakai sifat penggabungan dua deret terurut — lihat
   `gabungTerurut` di barisSurat.ts.
   ========================================================================== */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { nomorApi, suratApi } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { hitungRetensi } from '../../../lib/arsipRetensi';
import { ARSIP_STATUS_LABELS, type ArsipStatus } from '../../../types';
import type { LetterNumber, Surat, SuratKategori } from '../../../types';
import RegistrasiSuratNav from '../../../components/RegistrasiSuratNav';
import PeninjauSurat from '../../../components/peninjau/PeninjauSurat';
import { usePeninjauSurat } from '../../../components/peninjau/peninjau';
import { AlertTriangleIcon, EyeIcon, PaperclipIcon, TrashIcon } from '../../../components/icons';
import {
  Badge,
  Card,
  EmptyState,
  Loading,
  ScrollX,
  SecondaryButton,
  Toast,
  dateFilterClass,
  inputClass,
} from '../../../components/ui';
import {
  BadgeStatusNomor,
  DetailNomorModal,
  KonfirmasiHapusNomor,
} from './DetailNomorModal';
import {
  ambilTeratas,
  dariNomor,
  dariSurat,
  gabungTerurut,
  rentangTahun,
  type BarisSurat,
  type BerkasBaris,
  type TabBuku,
} from './barisSurat';

const PER_HALAMAN = 25;

const TAB: { nilai: TabBuku; label: string }[] = [
  { nilai: 'semua', label: 'Semua' },
  { nilai: 'masuk', label: 'Masuk' },
  { nilai: 'keluar', label: 'Keluar' },
];

export default function BukuSuratPage() {
  const nav = useNavigate();
  const { canManageSurat, isSuperadmin, user } = useAuth();

  const [tab, setTab] = useState<TabBuku>('semua');

  const [baris, setBaris] = useState<BarisSurat[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  // Filter
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [q, setQ] = useState('');
  const [statusNomor, setStatusNomor] = useState('');
  const [mine, setMine] = useState(false);
  const [kategoriList, setKategoriList] = useState<SuratKategori[]>([]);
  const [kategori, setKategori] = useState<number | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Lapisan & aksi
  const [detail, setDetail] = useState<LetterNumber | null>(null);
  const [intip, setIntip] = useState<BerkasBaris | null>(null);
  const peninjau = usePeninjauSurat();
  const [toDelete, setToDelete] = useState<LetterNumber | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 2600);
  };

  const adaMasuk = tab === 'semua' || tab === 'masuk';
  const adaKeluar = tab === 'semua' || tab === 'keluar';

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const rentang = rentangTahun(year);
      // Tab "Masuk"/"Keluar": satu sumber, paginasi apa adanya dari server.
      if (tab === 'keluar') {
        const res = await nomorApi.list({
          year,
          q: q || undefined,
          status: statusNomor || undefined,
          mine,
          page,
          limit: PER_HALAMAN,
        });
        setBaris((res.data ?? []).map(dariNomor));
        setTotal(res.total ?? 0);
      } else if (tab === 'masuk') {
        const res = await suratApi.list({
          q: q || undefined,
          kategori: kategori || undefined,
          jenis: 'masuk',
          date_from: dateFrom || rentang.from,
          date_to: dateTo || rentang.to,
          page,
          limit: PER_HALAMAN,
        });
        setBaris((res.data ?? []).map(dariSurat));
        setTotal(res.total ?? 0);
      } else {
        // Tab "Semua": ambil p×ukuran teratas dari KEDUA sumber, gabungkan
        // menurut tanggal, lalu potong jendela halaman yang diminta.
        //
        // `ambilTeratas` mengumpulkannya bertahap sesuai batas limit server —
        // lihat catatannya di barisSurat.ts. Meminta jumlah itu sebagai satu
        // limit besar adalah penyebab tabel kosong mulai halaman 5.
        const ambil = page * PER_HALAMAN;
        const [kel, msk] = await Promise.all([
          ambilTeratas(ambil, (p, limit) =>
            nomorApi.list({
              year,
              q: q || undefined,
              status: statusNomor || undefined,
              mine,
              page: p,
              limit,
            }),
          ),
          ambilTeratas(ambil, (p, limit) =>
            suratApi.list({
              q: q || undefined,
              // Filter kategori & rentang tanggal IKUT DITERAPKAN di tab ini.
              // Sebelumnya keduanya hanya dipakai pada tab "Masuk", sehingga di
              // tab "Semua" penyaringnya tampak bekerja tetapi hasilnya tidak
              // pernah berubah.
              kategori: kategori || undefined,
              jenis: 'masuk',
              date_from: dateFrom || rentang.from,
              date_to: dateTo || rentang.to,
              page: p,
              limit,
            }),
          ),
        ]);
        const gabung = gabungTerurut(
          kel.data.map(dariNomor),
          msk.data.map(dariSurat),
          ambil,
        );
        setBaris(gabung.slice((page - 1) * PER_HALAMAN, page * PER_HALAMAN));
        setTotal(kel.total + msk.total);
      }
    } catch {
      notify('Gagal memuat Buku Surat', 'error');
      setBaris([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [tab, year, q, statusNomor, mine, kategori, dateFrom, dateTo, page]);

  useEffect(() => {
    nomorApi
      .years()
      .then((r) => setYears(r.data ?? []))
      .catch(() => undefined);
    suratApi
      .listKategori()
      .then((r) => setKategoriList(r.data ?? []))
      .catch(() => undefined);
  }, []);

  // Jeda 300 ms: pencarian tidak memanggil API pada setiap ketikan.
  useEffect(() => {
    const t = window.setTimeout(muat, 300);
    return () => window.clearTimeout(t);
  }, [muat]);

  /** Setiap perubahan filter mengembalikan ke halaman 1 — kalau tidak, hasilnya
      bisa "nyangkut" di halaman yang sudah tidak ada isinya. */
  const ubah = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const gantiTab = (t: TabBuku) => {
    setTab(t);
    setPage(1);
  };

  const bisaHapusNomor = (ln: LetterNumber) => isSuperadmin || ln.requested_by_id === user?.id;

  /**
   * Intip berkas surat langsung dari baris daftar — tanpa membuka tab baru.
   *
   * Panel dibuka SEKETIKA, lalu teks hasil rekognisi menyusul bila perlu. Baris
   * surat masuk sudah membawa teksnya dari daftar; baris surat keluar tidak
   * (daftar nomor sengaja tidak mengangkut teks rekognisi — lihat handler List
   * di backend), jadi teksnya diambil di latar belakang lewat detail nomor.
   * Membuka panel lebih dulu membuat berkasnya langsung terbaca, bukan menunggu
   * satu permintaan jaringan selesai.
   */
  const bukaIntip = async (b: BerkasBaris) => {
    setIntip(b);
    peninjau.buka();
    if (b.teks !== undefined || !b.idNomor) return;
    try {
      const r = await nomorApi.get(b.idNomor);
      const teks = r.data?.surat?.extracted_text ?? '';
      setIntip((kini) => (kini && kini.url === b.url ? { ...kini, teks } : kini));
    } catch {
      /* Gagal mengambil teks bukan kegagalan fatal: tab Berkas tetap jalan dan
         tab Teks menampilkan keadaan kosong beserta penjelasannya. */
    }
  };

  const tutupIntip = () => {
    peninjau.tutup();
    setIntip(null);
  };

  const bukaDetail = async (id: number) => {
    try {
      const r = await nomorApi.get(id);
      setDetail(r.data ?? null);
    } catch {
      notify('Gagal memuat detail', 'error');
    }
  };

  const doVoid = async (ln: LetterNumber) => {
    if (!confirm(`Batalkan nomor ${ln.nomor_lengkap}? Nomor tetap tercatat & tidak didaur ulang.`))
      return;
    try {
      await nomorApi.void(ln.id);
      notify('Nomor dibatalkan');
      setDetail(null);
      muat();
    } catch {
      notify('Gagal membatalkan', 'error');
    }
  };

  const doDeleteNomor = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await nomorApi.deletePermanent(toDelete.id);
      notify('Nomor dihapus permanen (beserta arsip turunannya)');
      setToDelete(null);
      setDetail(null);
      muat();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal menghapus nomor', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const doDeleteSurat = async (s: Surat) => {
    if (!confirm(`Hapus surat "${s.perihal || s.nomor || 'tanpa judul'}"?`)) return;
    try {
      await suratApi.remove(s.id);
      notify('Surat berhasil dihapus');
      if (baris.length === 1 && page > 1) setPage((p) => p - 1);
      else muat();
    } catch {
      notify('Gagal menghapus surat', 'error');
    }
  };

  /**
    Unduh Excel.

    DUA HAL YANG MENENTUKAN ISINYA:

    JENIS SURAT SENGAJA TIDAK DISARING. Berkasnya SELALU memuat surat masuk
    DAN keluar sekaligus, apa pun tab yang sedang dibuka, karena kolom "Jenis"
    di dalamnya sudah dilengkapi autofilter Excel — memilah di dalam Excel jauh
    lebih luwes daripada mengunduh ulang satu per satu jenis. Filter lain (kata
    kunci, kategori, rentang tanggal) tetap diikutkan karena itulah yang sedang
    dicari pengguna di layar.

    Membaca daftar surat kini terbuka untuk seluruh pegawai, jadi export ini
    pun tersedia bagi semua peran (lihat router backend: `auth.GET
    "/surat-export"`).
   */
  const doExport = async () => {
    setExporting(true);
    try {
      {
        const rentang = rentangTahun(year);
        await suratApi.exportXlsx({
          q: q || undefined,
          kategori: kategori || undefined,
          date_from: dateFrom || rentang.from,
          date_to: dateTo || rentang.to,
        });
      }
      notify('Berkas Excel berhasil diunduh');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal mengunduh Excel', 'error');
    } finally {
      setExporting(false);
    }
  };

  /**
    Salin tautan daftar publik — halaman yang dapat dibuka warga/instansi
    TANPA login. Surat bersifat Rahasia/Terbatas otomatis disensor di server
    (perihal, tujuan, dan berkasnya tidak dibagikan).

    Tautannya membawa serta tahun & jenis yang sedang dilihat, sehingga
    penerima mendarat pada daftar yang SAMA dengan yang dimaksud pengirim —
    bukan daftar lengkap yang harus disaring ulang.
   */
  const salinTautanPublik = async () => {
    const keRegisterNomor = tab === 'keluar';
    const qs = new URLSearchParams({ year: String(year) });
    if (tab === 'masuk') qs.set('jenis', 'masuk');
    const path = keRegisterNomor ? '/publik/surat-keluar' : '/publik/buku-surat';
    const url = `${window.location.origin}${path}?${qs.toString()}`;
    const nama = keRegisterNomor ? 'Buku Surat Keluar' : 'Buku Surat';
    try {
      await navigator.clipboard.writeText(url);
      notify(`Tautan publik ${nama} disalin — dapat dibuka tanpa login.`);
    } catch {
      // Clipboard API tidak tersedia (mis. koneksi non-HTTPS) — buka saja.
      window.open(url, '_blank', 'noopener');
    }
  };

  const totalHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN));
  const judulKosong = useMemo(() => {
    if (tab === 'masuk') return 'Belum ada surat masuk';
    if (tab === 'keluar') return 'Belum ada surat keluar';
    return 'Belum ada surat';
  }, [tab]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] text-[var(--color-text-primary)] sm:text-2xl">
            Buku Surat
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Seluruh surat masuk &amp; surat keluar dalam satu daftar — lengkap dengan nomor,
            kategori, dan status kearsipannya.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SecondaryButton
            onClick={salinTautanPublik}
            title="Salin tautan daftar publik — dapat dibuka warga/instansi tanpa login"
          >
            Link Publik
          </SecondaryButton>
          <SecondaryButton
            onClick={doExport}
            disabled={exporting}
            title="Unduh Excel berisi surat masuk & keluar sekaligus — kolomnya sudah ber-autofilter" 
          >
            {exporting ? 'Menyiapkan…' : 'Export Excel'}
          </SecondaryButton>
          {canManageSurat && (
            <SecondaryButton onClick={() => nav('/dashboard/surat/kategori')}>
              Kelola Kategori
            </SecondaryButton>
          )}
        </div>
      </div>

      {/* Pintasan registrasi — sekaligus tombol "Registrasi Surat Masuk" bagi
          pemegang hak Kearsipan. */}
      <RegistrasiSuratNav />

      <Card className="p-4 sm:p-5">
        {/* Penyaring jenis surat — berlaku untuk semua peran. */}
        <div
          className="mb-3 flex gap-1 rounded-xl bg-[var(--color-surface)] p-1 sm:w-fit"
          role="tablist"
          aria-label="Saring jenis surat"
        >
          {TAB.map((t) => (
            <button
              key={t.nilai}
              type="button"
              role="tab"
              aria-selected={tab === t.nilai}
              onClick={() => gantiTab(t.nilai)}
              className={`min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-sm font-medium transition sm:flex-none sm:px-5 ${
                tab === t.nilai
                  ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input
            className={`${inputClass} w-auto min-w-[160px] flex-1`}
            placeholder="Cari nomor / perihal / asal…"
            value={q}
            onChange={(e) => ubah(setQ)(e.target.value)}
            aria-label="Cari surat"
          />
          <select
            className={`${inputClass} w-auto`}
            value={year}
            onChange={(e) => ubah(setYear)(Number(e.target.value))}
            aria-label="Tahun"
          >
            {(years.includes(year) ? years : [year, ...years]).map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          {/* Filter khusus surat keluar */}
          {adaKeluar && (
            <>
              <select
                className={`${inputClass} w-auto`}
                value={statusNomor}
                onChange={(e) => ubah(setStatusNomor)(e.target.value)}
                aria-label="Status nomor"
              >
                <option value="">Semua status nomor</option>
                <option value="used">Terpakai</option>
                <option value="void">Batal</option>
              </select>
              <label className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
                <input
                  type="checkbox"
                  checked={mine}
                  onChange={(e) => ubah(setMine)(e.target.checked)}
                />
                Punya saya
              </label>
            </>
          )}

          {/* Filter khusus surat masuk */}
          {adaMasuk && (
            <select
              className={`${inputClass} w-auto`}
              value={kategori}
              onChange={(e) => ubah(setKategori)(e.target.value ? Number(e.target.value) : '')}
              aria-label="Kategori surat"
            >
              <option value="">Semua kategori</option>
              {kategoriList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          )}

          {/* Rentang tanggal berlaku untuk surat masuk — jadi ikut tampil di tab
              "Semua", yang kini memang menerapkannya. */}
          {adaMasuk && (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <label className="text-xs whitespace-nowrap text-[var(--color-text-secondary)]">Dari</label>
              <input
                type="date"
                className={dateFilterClass}
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => ubah(setDateFrom)(e.target.value)}
              />
              <label className="text-xs whitespace-nowrap text-[var(--color-text-secondary)]">s.d.</label>
              <input
                type="date"
                className={dateFilterClass}
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => ubah(setDateTo)(e.target.value)}
              />
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom('');
                    setDateTo('');
                    setPage(1);
                  }}
                  className="cursor-pointer text-xs whitespace-nowrap text-[var(--color-primary)] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <Loading />
        ) : baris.length === 0 ? (
          <EmptyState
            title={judulKosong}
            subtitle="Gunakan pintasan registrasi di atas untuk mencatat surat pertama."
          />
        ) : (
          <ScrollX label="Tabel Buku Surat — dapat digeser ke samping">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs tracking-wide text-[var(--color-text-secondary)] uppercase">
                  <th className="py-2 pr-3 font-semibold">Tanggal</th>
                  <th className="py-2 pr-3 font-semibold">Nomor</th>
                  <th className="py-2 pr-3 font-semibold">Perihal</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Keterangan</th>
                  <th className="py-2 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {baris.map((b) => (
                  <BarisTabel
                    key={b.key}
                    baris={b}
                    bisaKelola={canManageSurat}
                    bisaHapusNomor={bisaHapusNomor}
                    onDetail={bukaDetail}
                    onHapusNomor={setToDelete}
                    onEditSurat={(s) => nav(`/dashboard/surat/${s.id}/edit`)}
                    onHapusSurat={doDeleteSurat}
                    onIntip={bukaIntip}
                  />
                ))}
              </tbody>
            </table>
          </ScrollX>
        )}

        {!loading && totalHalaman > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-[var(--color-text-secondary)]">
              Halaman {page} dari {totalHalaman} · {total} surat
            </span>
            <div className="flex gap-2">
              <SecondaryButton onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                ‹ Sebelumnya
              </SecondaryButton>
              <SecondaryButton
                onClick={() => setPage((p) => Math.min(totalHalaman, p + 1))}
                disabled={page >= totalHalaman}
              >
                Berikutnya ›
              </SecondaryButton>
            </div>
          </div>
        )}
      </Card>

      <DetailNomorModal
        detail={detail}
        onClose={() => setDetail(null)}
        bisaVoid={canManageSurat}
        bisaHapus={detail ? bisaHapusNomor(detail) : false}
        onVoid={doVoid}
        onHapus={setToDelete}
      />
      <KonfirmasiHapusNomor
        target={toDelete}
        menghapus={deleting}
        onBatal={() => setToDelete(null)}
        onHapus={doDeleteNomor}
      />

      {peninjau.terbuka && (
        <PeninjauSurat
          mode="lapisan"
          terbuka
          onTutup={tutupIntip}
          fileUrl={intip?.url}
          fileName={intip?.nama}
          extractedText={intip?.teks}
          extractMethod={intip?.metode}
        />
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}

/**
 * Satu baris tabel. Kolom "Keterangan" dan "Aksi" sengaja berbeda isi menurut
 * jenis suratnya — surat keluar bicara soal status nomor, surat masuk soal
 * kategori & retensi arsip — sementara empat kolom pertama tetap sama agar
 * matanya tidak perlu berpindah pola saat membaca daftar campuran.
 */
function BarisTabel({
  baris,
  bisaKelola,
  bisaHapusNomor,
  onDetail,
  onHapusNomor,
  onEditSurat,
  onHapusSurat,
  onIntip,
}: {
  baris: BarisSurat;
  bisaKelola: boolean;
  bisaHapusNomor: (ln: LetterNumber) => boolean;
  onDetail: (id: number) => void;
  onHapusNomor: (ln: LetterNumber) => void;
  onEditSurat: (s: Surat) => void;
  onHapusSurat: (s: Surat) => void;
  onIntip: (b: BerkasBaris) => void;
}) {
  const ln = baris.nomorRow;
  const s = baris.suratRow;
  const ret = s ? hitungRetensi(s) : null;

  return (
    <tr
      className={`border-b border-[var(--color-border)] last:border-0 ${
        ret?.due
          ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50'
          : 'hover:bg-[var(--color-surface)]'
      }`}
    >
      <td className="py-2 pr-3 whitespace-nowrap tabular-nums text-[var(--color-text-secondary)]">
        {baris.tanggal}
      </td>
      <td className="py-2 pr-3 whitespace-nowrap">
        {ln ? (
          <button
            className="cursor-pointer font-medium text-[var(--color-primary)] hover:underline"
            onClick={() => onDetail(ln.id)}
          >
            {baris.nomor}
          </button>
        ) : (
          <span className="font-medium text-[var(--color-text-primary)]">{baris.nomor}</span>
        )}
      </td>
      <td className="py-2 pr-3">
        <div className="font-medium text-[var(--color-text-primary)]">{baris.perihal}</div>
        <div className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
          {baris.pihakLabel}: {baris.pihak}
        </div>
      </td>
      <td className="py-2 pr-3 whitespace-nowrap">
        <Badge tone={baris.jenis === 'masuk' ? 'info' : 'success'}>
          {baris.jenis === 'masuk' ? 'Masuk' : 'Keluar'}
        </Badge>
      </td>
      <td className="py-2 pr-3">
        {ln && (
          <div className="flex flex-wrap items-center gap-1.5">
            <BadgeStatusNomor status={ln.status} />
            {ln.source === 'manual' && <Badge tone="neutral">manual</Badge>}
          </div>
        )}
        {s && (
          <div className="flex flex-wrap items-center gap-1.5">
            {s.kategori ? (
              <Badge tone="info">{s.kategori.nama}</Badge>
            ) : (
              <Badge tone="neutral">Tanpa kategori</Badge>
            )}
            {s.is_pengumuman && <Badge tone="warning">Pengumuman</Badge>}
            <Badge
              tone={
                s.status_arsip === 'aktif' || !s.status_arsip
                  ? 'success'
                  : s.status_arsip === 'inaktif'
                    ? 'info'
                    : s.status_arsip?.startsWith('usul')
                      ? 'warning'
                      : 'neutral'
              }
            >
              {ARSIP_STATUS_LABELS[(s.status_arsip as ArsipStatus) || 'aktif'] ?? s.status_arsip}
            </Badge>
            {ret && (
              <span
                className={`text-xs ${
                  ret.due
                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                {ret.due && <AlertTriangleIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />}
                {ret.label}
              </span>
            )}
          </div>
        )}
      </td>
      <td className="py-2 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1">
          {/* Intip berkas — satu tombol untuk surat masuk MAUPUN keluar.
              Menggantikan tautan "PDF" lama yang membuka tab baru: seluruh guna
              peninjau adalah tidak perlu berpindah tampilan. Tautan ke berkas
              aslinya tetap tersedia di kepala panel peninjau. */}
          {baris.berkas && (
            <button
              className="cursor-pointer rounded-lg p-1.5 text-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)]"
              onClick={() => onIntip(baris.berkas!)}
              title="Intip isi surat tanpa pindah halaman"
              aria-label={`Intip isi surat ${baris.nomor}`}
            >
              <PaperclipIcon className="h-4 w-4" />
            </button>
          )}
          {ln && (
            <>
              <button
                className="cursor-pointer rounded-lg p-1.5 text-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)]"
                onClick={() => onDetail(ln.id)}
                title="Lihat detail"
                aria-label={`Lihat detail ${baris.nomor}`}
              >
                <EyeIcon className="h-4 w-4" />
              </button>
              {bisaHapusNomor(ln) && (
                <button
                  className="cursor-pointer rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
                  onClick={() => onHapusNomor(ln)}
                  title="Hapus permanen"
                  aria-label={`Hapus permanen ${baris.nomor}`}
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              )}
            </>
          )}
          {s && (
            <>
              {bisaKelola && (
                <>
                  <button
                    onClick={() => onEditSurat(s)}
                    className="cursor-pointer px-1.5 font-medium text-[var(--color-primary)] hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => onHapusSurat(s)}
                    className="cursor-pointer px-1.5 font-medium text-red-600 hover:underline dark:text-red-300"
                  >
                    Hapus
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
