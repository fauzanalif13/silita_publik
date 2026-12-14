import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { arsipApi } from '../../lib/api';
import { hitungRetensi } from '../../lib/arsipRetensi';
import { useToast } from '../../hooks/useToast';
import { AlertTriangleIcon, Icon, type IconName } from '../../components/icons';
import {
  Card,
  Field,
  PrimaryButton,
  SecondaryButton,
  Badge,
  Modal,
  Loading,
  EmptyState,
  inputClass,
  dateFilterClass,
} from '../../components/ui';
import {
  ARSIP_STATUS_LABELS,
  type ArsipExportJenis,
  type ArsipLog,
  type ArsipStatus,
  type ArsipSummary,
  type Surat,
} from '../../types';

/**
 * Aksi transisi yang tersedia per status (mengikuti state machine backend).
 *
 * `ikon` memakai NAMA ikon SILITA, bukan emoji yang ditempel di depan label.
 * Selain seragam lintas perangkat, memisahkan ikon dari teks membuat label
 * tetap bersih saat dipakai ulang (mis. pada judul dialog konfirmasi).
 */
const NEXT_ACTIONS: Record<
  ArsipStatus,
  { ke: ArsipStatus; label: string; ikon: IconName; tone: 'primary' | 'danger' | 'neutral' }[]
> = {
  aktif: [{ ke: 'inaktif', label: 'Pindahkan ke Inaktif', ikon: 'box', tone: 'primary' }],
  inaktif: [
    { ke: 'usul_musnah', label: 'Usul Musnah', ikon: 'trash', tone: 'danger' },
    { ke: 'usul_serah', label: 'Usul Serah', ikon: 'building', tone: 'primary' },
    { ke: 'aktif', label: 'Kembalikan ke Aktif', ikon: 'refresh', tone: 'neutral' },
  ],
  usul_musnah: [
    { ke: 'dimusnahkan', label: 'Tetapkan Dimusnahkan (BA)', ikon: 'check-circle', tone: 'danger' },
    { ke: 'inaktif', label: 'Batalkan Usul', ikon: 'refresh', tone: 'neutral' },
  ],
  usul_serah: [
    { ke: 'diserahkan', label: 'Tetapkan Diserahkan (BA)', ikon: 'check-circle', tone: 'primary' },
    { ke: 'inaktif', label: 'Batalkan Usul', ikon: 'refresh', tone: 'neutral' },
  ],
  dimusnahkan: [],
  diserahkan: [],
};

/** Jenis ekspor Excel per tab status. */
const EXPORT_BY_STATUS: Record<ArsipStatus, { jenis: ArsipExportJenis; label: string }> = {
  aktif: { jenis: 'berkas', label: 'Daftar Berkas (Aktif)' },
  inaktif: { jenis: 'usul_pindah', label: 'Daftar Arsip Inaktif' },
  usul_musnah: { jenis: 'usul_musnah', label: 'Daftar Usul Musnah' },
  usul_serah: { jenis: 'usul_serah', label: 'Daftar Usul Serah' },
  dimusnahkan: { jenis: 'pemusnahan', label: 'Daftar Pemusnahan' },
  diserahkan: { jenis: 'penyerahan', label: 'Daftar Penyerahan' },
};

const STATUS_ORDER: ArsipStatus[] = ['aktif', 'inaktif', 'usul_musnah', 'usul_serah', 'dimusnahkan', 'diserahkan'];

const STATUS_TONE: Record<ArsipStatus, 'success' | 'info' | 'warning' | 'neutral'> = {
  aktif: 'success',
  inaktif: 'info',
  usul_musnah: 'warning',
  usul_serah: 'warning',
  dimusnahkan: 'neutral',
  diserahkan: 'neutral',
};

/** Baris info label–nilai pada modal detail. */
function InfoRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <span className="w-32 shrink-0 text-[var(--color-text-secondary)]">{k}</span>
      <span className="flex-1 font-medium text-[var(--color-text-primary)] break-words">{v}</span>
    </div>
  );
}

function fmtTgl(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Halaman Arsip & Penyusutan — daur hidup arsip dinamis SILITA:
 * Aktif → Inaktif → Usul Musnah/Serah → Dimusnahkan/Diserahkan,
 * dengan jatuh tempo retensi (JRA) dan ekspor daftar arsip baku.
 */
export default function ArsipPage() {
  const nav = useNavigate();
  const { toast, showToast } = useToast();

  const [tab, setTab] = useState<ArsipStatus>('aktif');
  const [items, setItems] = useState<Surat[]>([]);
  const [summary, setSummary] = useState<ArsipSummary | null>(null);
  const [q, setQ] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Surat | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [exporting, setExporting] = useState(false);

  // Modal transisi status
  const [action, setAction] = useState<{ ke: ArsipStatus; ids: number[] } | null>(null);
  const [catatan, setCatatan] = useState('');
  const [nomorBoks, setNomorBoks] = useState('');
  const [lokasiSimpan, setLokasiSimpan] = useState('');
  const [nomorBA, setNomorBA] = useState('');
  const [applying, setApplying] = useState(false);

  // Modal riwayat
  const [logFor, setLogFor] = useState<Surat | null>(null);
  const [logs, setLogs] = useState<ArsipLog[] | null>(null);

  const loadSummary = useCallback(() => {
    arsipApi.summary().then((r) => setSummary(r.data ?? null)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setSelected(new Set());
    arsipApi
      .list({
        status: tab,
        q: q || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        limit: 100,
      })
      .then((r) => setItems(r.data ?? []))
      .catch(() => showToast('Gagal memuat daftar arsip', 'error'))
      .finally(() => setLoading(false));
  }, [tab, q, dateFrom, dateTo, showToast]);

  useEffect(loadSummary, [loadSummary]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => (s.size === items.length ? new Set<number>() : new Set(items.map((i) => i.id))));

  const openAction = (ke: ArsipStatus, ids: number[]) => {
    if (ids.length === 0) {
      showToast('Pilih arsip terlebih dahulu (centang di tabel)', 'error');
      return;
    }
    setCatatan('');
    setNomorBoks('');
    setLokasiSimpan('');
    setNomorBA('');
    setAction({ ke, ids });
  };

  const applyAction = async () => {
    if (!action) return;
    const needBA = action.ke === 'dimusnahkan' || action.ke === 'diserahkan';
    if (needBA && !nomorBA.trim()) {
      showToast('Nomor Berita Acara wajib diisi (PP 28/2012)', 'error');
      return;
    }
    setApplying(true);
    try {
      const r = await arsipApi.setStatusBatch({
        ke: action.ke,
        ids: action.ids,
        catatan: catatan.trim(),
        nomor_boks: nomorBoks.trim(),
        lokasi_simpan: lokasiSimpan.trim(),
        nomor_berita_acara: nomorBA.trim(),
      });
      const ok = r.data?.berhasil ?? 0;
      const gagal = r.data?.gagal ?? [];
      showToast(
        gagal.length === 0
          ? `${ok} arsip → ${ARSIP_STATUS_LABELS[action.ke]}`
          : `${ok} berhasil, ${gagal.length} gagal: ${gagal[0]}`,
        gagal.length === 0 ? 'success' : 'error',
      );
      setAction(null);
      load();
      loadSummary();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengubah status', 'error');
    } finally {
      setApplying(false);
    }
  };

  const openLog = async (s: Surat) => {
    setLogFor(s);
    setLogs(null);
    try {
      const r = await arsipApi.log(s.id);
      setLogs(r.data ?? []);
    } catch {
      setLogs([]);
    }
  };

  // Hapus BERKAS arsip yang telah dimusnahkan — metadata/informasi surat
  // tetap tersimpan permanen (hanya file PDF-nya yang dihapus).
  const removeFile = async (s: Surat) => {
    if (!confirm(`Hapus berkas "${s.file_name || s.perihal}"?\nInformasi surat TETAP tersimpan — hanya file PDF yang dihapus permanen.`)) return;
    try {
      await arsipApi.removeFile(s.id);
      showToast('Berkas dihapus — informasi arsip tetap tersimpan');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menghapus berkas', 'error');
    }
  };

  const doExport = async () => {
    setExporting(true);
    try {
      await arsipApi.exportXlsx(EXPORT_BY_STATUS[tab].jenis);
      showToast('Daftar arsip berhasil diunduh (.xlsx)');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengunduh daftar', 'error');
    } finally {
      setExporting(false);
    }
  };

  const actions = NEXT_ACTIONS[tab];
  const needBA = action?.ke === 'dimusnahkan' || action?.ke === 'diserahkan';
  const totalDue = (summary?.due_aktif ?? 0) + (summary?.due_inaktif ?? 0);
  const selectedIds = useMemo(() => Array.from(selected), [selected]);

  return (
    <div className="space-y-5">
      {toast}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Arsip & Penyusutan</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Daur hidup arsip dinamis: Aktif → Inaktif → Usul Musnah/Serah → Dimusnahkan/Diserahkan
            (UU 43/2009 · PP 28/2012 · Permendagri 20/2024 · SE Setda Makassar 2026).
          </p>
        </div>
        <div className="flex gap-2">
          <SecondaryButton onClick={() => nav('/dashboard/nomor-surat')}>Buku Surat</SecondaryButton>
          <PrimaryButton onClick={doExport} disabled={exporting}>
            {exporting ? 'Mengunduh…' : `⬇ Ekspor ${EXPORT_BY_STATUS[tab].label}`}
          </PrimaryButton>
        </div>
      </div>

      {/* Peringatan jatuh tempo retensi (JRA) */}
      {totalDue > 0 && (
        <Card className="p-4 border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-950/30">
          <p className="text-sm text-amber-800 dark:text-amber-200">
            <b>{summary?.due_aktif ?? 0}</b> arsip aktif telah melewati retensi aktif (saatnya
            dipindah ke Inaktif) dan <b>{summary?.due_inaktif ?? 0}</b> arsip inaktif telah melewati
            retensi inaktif (saatnya diusulkan musnah/serah sesuai nasib akhir JRA). Surat{' '}
            <b>tidak berpindah otomatis</b> — baris yang jatuh tempo di-highlight; centang lalu
            pindahkan secara sadar.
          </p>
        </Card>
      )}

      {/* Tab status + ringkasan */}
      <div className="flex flex-wrap gap-2">
        {STATUS_ORDER.map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold cursor-pointer transition border ${
              tab === s
                ? 'gradient-accent text-white border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:text-[var(--color-primary)]'
            }`}
          >
            {ARSIP_STATUS_LABELS[s]}
            <span className="ml-1.5 text-xs opacity-80">({summary?.counts?.[s] ?? 0})</span>
          </button>
        ))}
      </div>

      {/* Pencarian + aksi massal */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            className={`${inputClass} max-w-sm`}
            placeholder="Cari nomor / perihal / kode klasifikasi / indeks…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {/* Filter rentang tanggal surat (tersedia di setiap tab status) */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label className="text-xs text-[var(--color-text-secondary)] whitespace-nowrap">Dari</label>
            <input type="date" className={dateFilterClass} value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
            <label className="text-xs text-[var(--color-text-secondary)] whitespace-nowrap">s.d.</label>
            <input type="date" className={dateFilterClass} value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
            {(dateFrom || dateTo) && (
              <button type="button" onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-[var(--color-primary)] hover:underline cursor-pointer whitespace-nowrap">
                Reset
              </button>
            )}
          </div>
          {actions.length > 0 && (
            <div className="flex flex-wrap gap-2 ml-auto">
              <span className="text-xs text-[var(--color-text-secondary)] self-center">
                {selected.size} dipilih
              </span>
              {actions.map((a) => (
                <button
                  key={a.ke}
                  onClick={() => openAction(a.ke, selectedIds)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition ${
                    a.tone === 'danger'
                      ? 'text-red-600 dark:text-red-300 border-red-300 dark:border-red-400/30 hover:bg-red-50'
                      : a.tone === 'primary'
                        ? 'text-[var(--color-primary)] border-[var(--color-border)] hover:bg-[var(--color-primary-subtle)]'
                        : 'text-[var(--color-text-secondary)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name={a.ikon} className="h-3.5 w-3.5" />
                    {a.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            title={`Tidak ada arsip berstatus ${ARSIP_STATUS_LABELS[tab]}`}
            subtitle="Lengkapi metadata kearsipan surat pada form registrasi, lalu kelola daur hidupnya di sini."
          />
        </Card>
      ) : (
        <Card className="p-0 table-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                {actions.length > 0 && (
                  <th className="px-3 py-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--color-primary)]"
                      checked={selected.size === items.length && items.length > 0}
                      onChange={toggleAll}
                    />
                  </th>
                )}
                <th className="px-3 py-3 font-semibold">Kode</th>
                <th className="px-3 py-3 font-semibold">Indeks</th>
                <th className="px-3 py-3 font-semibold">Uraian / Perihal</th>
                <th className="px-3 py-3 font-semibold">Kurun Waktu</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 font-semibold">Countdown Retensi</th>
                <th className="px-3 py-3 font-semibold">Nasib Akhir</th>
                <th className="px-3 py-3 font-semibold">Boks</th>
                <th className="px-3 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => {
                const ret = hitungRetensi(s);
                return (
                <tr
                  key={s.id}
                  className={`border-b border-[var(--color-border)] last:border-0 ${
                    ret.due
                      ? 'bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50'
                      : 'hover:bg-[var(--color-surface)]'
                  }`}
                >
                  {actions.length > 0 && (
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--color-primary)]"
                        checked={selected.has(s.id)}
                        onChange={() => toggle(s.id)}
                      />
                    </td>
                  )}
                  <td className="px-3 py-3 whitespace-nowrap font-semibold text-[var(--color-primary)]">
                    {s.klasifikasi_kode || '—'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{s.indeks_arsip || '—'}</td>
                  <td className="px-3 py-3">
                    <div className="font-medium text-[var(--color-text-primary)]">{s.perihal || s.nomor || '—'}</div>
                    <div className="text-xs text-[var(--color-text-secondary)] mt-0.5 flex flex-wrap gap-1.5 items-center">
                      {s.nomor && <span>No. {s.nomor}</span>}
                      {s.tingkat_perkembangan && <Badge tone="neutral">{s.tingkat_perkembangan}</Badge>}
                      {s.klasifikasi_keamanan && <Badge tone={STATUS_TONE[tab]}>{s.klasifikasi_keamanan}</Badge>}
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-[var(--color-text-secondary)]">{fmtTgl(s.tanggal_surat)}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <Badge tone={STATUS_TONE[(s.status_arsip as ArsipStatus) || 'aktif']}>
                      {ARSIP_STATUS_LABELS[(s.status_arsip as ArsipStatus) || 'aktif']}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className={`text-sm font-medium ${ret.due ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--color-text-secondary)]'}`}>
                      {ret.due && <AlertTriangleIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />}
                      {ret.label}
                    </span>
                    {ret.nextLabel && (
                      <span className="block text-[11px] text-[var(--color-text-secondary)]">
                        {ret.due ? `Segera pindahkan ke ${ret.nextLabel}` : `menuju ${ret.nextLabel}`}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {s.nasib_akhir === 'musnah' ? <Badge tone="warning">Musnah</Badge>
                      : s.nasib_akhir === 'permanen' ? <Badge tone="info">Permanen</Badge>
                      : s.nasib_akhir === 'dinilai_kembali' ? <Badge tone="neutral">Dinilai Kembali</Badge>
                      : '—'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{s.nomor_boks || '—'}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                      <button onClick={() => setDetail(s)} className="text-[var(--color-primary)] hover:underline font-medium cursor-pointer">
                        Detail
                      </button>
                      <button onClick={() => openLog(s)} className="text-[var(--color-primary)] hover:underline font-medium cursor-pointer">
                        Riwayat
                      </button>
                      {tab === 'dimusnahkan' && s.file_url && (
                        <button onClick={() => removeFile(s)} className="text-red-600 dark:text-red-300 hover:underline font-medium cursor-pointer">
                          Hapus Berkas
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        </Card>
      )}

      {/* Modal transisi status */}
      <Modal
        open={Boolean(action)}
        title={action ? `${ARSIP_STATUS_LABELS[action.ke]} — ${action.ids.length} arsip` : ''}
        onClose={() => setAction(null)}
      >
        <div className="space-y-4">
          {action?.ke === 'inaktif' && (
            <>
              <Field label="Nomor boks" hint="Boks penyimpanan di Records Center / ruang arsip inaktif.">
                <input className={inputClass} value={nomorBoks} onChange={(e) => setNomorBoks(e.target.value)} placeholder="mis. B-012" />
              </Field>
              <Field label="Lokasi simpan">
                <input className={inputClass} value={lokasiSimpan} onChange={(e) => setLokasiSimpan(e.target.value)} placeholder="mis. Rak 3, Ruang Arsip Kecamatan" />
              </Field>
            </>
          )}
          {needBA && (
            <Field label="Nomor Berita Acara *" hint="Wajib — BA Pemusnahan/Penyerahan arsip (PP 28/2012).">
              <input className={inputClass} value={nomorBA} onChange={(e) => setNomorBA(e.target.value)} placeholder="mis. 000.5.1/45/KCT/VII/2026" />
            </Field>
          )}
          <Field label="Catatan (opsional)">
            <input className={inputClass} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Alasan / rujukan persetujuan…" />
          </Field>
          <div className="flex items-center gap-3 pt-1">
            <PrimaryButton onClick={applyAction} disabled={applying}>
              {applying ? 'Memproses…' : 'Terapkan'}
            </PrimaryButton>
            <SecondaryButton onClick={() => setAction(null)}>Batal</SecondaryButton>
          </div>
        </div>
      </Modal>

      {/* Modal detail arsip: informasi + preview ekstraksi + berkas asli */}
      <Modal open={Boolean(detail)} title={detail ? (detail.perihal || detail.nomor || 'Detail Arsip') : ''} onClose={() => setDetail(null)} wide>
        {detail && (
          <div className="space-y-4">
            {/* Informasi surat */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
              <InfoRow k="Nomor" v={detail.nomor || '—'} />
              <InfoRow k="Jenis" v={detail.jenis === 'keluar' ? 'Surat Keluar' : 'Surat Masuk'} />
              <InfoRow k="Status arsip" v={ARSIP_STATUS_LABELS[(detail.status_arsip as ArsipStatus) || 'aktif']} />
              <InfoRow k="Countdown" v={hitungRetensi(detail).label} />
              <InfoRow k="Kode klasifikasi" v={detail.klasifikasi_kode || '—'} />
              <InfoRow k="Indeks" v={detail.indeks_arsip || '—'} />
              <InfoRow k="Tanggal surat" v={fmtTgl(detail.tanggal_surat)} />
              <InfoRow k="Asal / Tujuan" v={detail.jenis === 'keluar' ? (detail.tujuan || '—') : (detail.asal_instansi || '—')} />
              <InfoRow k="Keamanan" v={detail.klasifikasi_keamanan || '—'} />
              <InfoRow k="Retensi" v={detail.retensi_aktif || detail.retensi_inaktif ? `${detail.retensi_aktif ?? 0} th aktif + ${detail.retensi_inaktif ?? 0} th inaktif` : '—'} />
              <InfoRow k="Nasib akhir" v={detail.nasib_akhir === 'musnah' ? 'Musnah' : detail.nasib_akhir === 'permanen' ? 'Permanen' : detail.nasib_akhir === 'dinilai_kembali' ? 'Dinilai Kembali' : '—'} />
              <InfoRow k="Unit pengolah" v={detail.unit_pengolah || '—'} />
              <InfoRow k="Boks / Lokasi" v={[detail.nomor_boks, detail.lokasi_simpan].filter(Boolean).join(' · ') || '—'} />
              <InfoRow k="Berita Acara" v={detail.nomor_berita_acara || '—'} />
              {detail.ringkasan && <InfoRow k="Ringkasan" v={detail.ringkasan} />}
            </div>

            <div className="flex flex-wrap gap-3 border-t border-[var(--color-border)] pt-3">
              <button onClick={() => { setDetail(null); nav(`/dashboard/surat/${detail.id}/edit`); }} className="text-sm text-[var(--color-primary)] hover:underline cursor-pointer">
                Edit data surat
              </button>
              {tab === 'dimusnahkan' && detail.file_url && (
                <button onClick={() => { removeFile(detail); setDetail(null); }} className="text-sm text-red-600 dark:text-red-300 hover:underline cursor-pointer">
                  Hapus berkas (informasi tetap tersimpan)
                </button>
              )}
            </div>

            {/* Preview hasil ekstraksi teks */}
            {detail.extracted_text ? (
              <details className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]" open>
                <summary className="px-4 py-3 text-sm font-medium text-[var(--color-text-primary)] cursor-pointer">
                  Isi surat (hasil ekstraksi teks)
                </summary>
                <pre className="px-4 pb-4 text-xs text-[var(--color-text-secondary)] whitespace-pre-wrap max-h-60 overflow-y-auto">
                  {detail.extracted_text}
                </pre>
              </details>
            ) : (
              <p className="text-xs text-[var(--color-text-secondary)]">Tidak ada teks ekstraksi tersimpan untuk arsip ini.</p>
            )}

            {/* Preview berkas asli (PDF) */}
            {detail.file_url ? (
              <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">Berkas asli — {detail.file_name || 'surat.pdf'}</p>
                  <a href={detail.file_url} target="_blank" rel="noreferrer" className="text-sm text-[var(--color-primary)] hover:underline">
                    Buka di tab baru ↗
                  </a>
                </div>
                <iframe src={detail.file_url} title="Preview berkas surat" className="w-full h-[420px] bg-white" />
              </div>
            ) : (
              <p className="text-xs text-[var(--color-text-secondary)]">
                Tidak ada berkas tersimpan{(detail.status_arsip === 'dimusnahkan') ? ' (berkas telah dihapus pasca pemusnahan)' : ''}.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal riwayat status */}
      <Modal open={Boolean(logFor)} title={logFor ? `Riwayat Arsip — ${logFor.perihal || logFor.nomor}` : ''} onClose={() => setLogFor(null)}>
        {logs === null ? (
          <Loading />
        ) : logs.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">Belum ada riwayat perubahan status.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((l) => (
              <li key={l.id} className="rounded-xl border border-[var(--color-border)] p-3 text-sm">
                <div className="font-medium text-[var(--color-text-primary)]">
                  {ARSIP_STATUS_LABELS[l.dari_status as ArsipStatus] ?? l.dari_status} → {ARSIP_STATUS_LABELS[l.ke_status as ArsipStatus] ?? l.ke_status}
                </div>
                <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  {fmtTgl(l.created_at)}{l.oleh ? ` · oleh ${l.oleh}` : ''}{l.catatan ? ` · ${l.catatan}` : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
