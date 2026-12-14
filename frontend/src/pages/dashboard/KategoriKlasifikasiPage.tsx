// ============================================================================
// Kategori Bagian/Seksi — penelusuran arsip berbasis KODE KLASIFIKASI
// (SE Setda Makassar 2026) dengan UI folder: level teratas tampil sebagai
// folder (mis. 800 — Kepegawaian), klik untuk membuka dua panel:
//   1. Daftar surat pada kode tsb (tersortir lama → baru, filter tanggal,
//      lengkap nomor/keterangan/status arsip).
//   2. Sub-kategori (child) kode tsb sebagai daftar folder vertikal.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { arsipApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { Badge, Card, EmptyState, Loading, dateFilterClass } from '../../components/ui';
import { ARSIP_STATUS_LABELS, type ArsipKlasifikasi, type ArsipStatus, type Surat } from '../../types';

const STATUS_TONE: Record<string, 'success' | 'info' | 'warning' | 'neutral'> = {
  aktif: 'success',
  inaktif: 'info',
  usul_musnah: 'warning',
  usul_serah: 'warning',
  dimusnahkan: 'neutral',
  diserahkan: 'neutral',
};

function fmtTgl(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function KategoriKlasifikasiPage() {
  const nav = useNavigate();
  const { toast, showToast } = useToast();

  // Jejak navigasi folder: [] = root (level-1). Elemen terakhir = kode aktif.
  const [path, setPath] = useState<ArsipKlasifikasi[]>([]);
  const current = path[path.length - 1] ?? null;

  const [folders, setFolders] = useState<ArsipKlasifikasi[]>([]);
  const [suratList, setSuratList] = useState<Surat[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingSurat, setLoadingSurat] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Muat folder (root: level-1; selainnya: anak kode aktif).
  const loadFolders = useCallback(() => {
    setLoadingFolders(true);
    const params = current ? { parent: current.kode, limit: 300 } : { level: 1, limit: 50 };
    arsipApi
      .listKlasifikasi(params)
      .then((r) => setFolders(r.data ?? []))
      .catch(() => showToast('Gagal memuat kode klasifikasi', 'error'))
      .finally(() => setLoadingFolders(false));
  }, [current, showToast]);

  // Muat surat pada kode aktif (termasuk seluruh sub-kodenya), lama → baru.
  const loadSurat = useCallback(() => {
    if (!current) {
      setSuratList([]);
      setTotal(0);
      return;
    }
    setLoadingSurat(true);
    arsipApi
      .list({
        kode: current.kode,
        sort: 'asc',
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        limit: 100,
      })
      .then((r) => {
        setSuratList(r.data ?? []);
        setTotal(r.total ?? r.data?.length ?? 0);
      })
      .catch(() => showToast('Gagal memuat surat', 'error'))
      .finally(() => setLoadingSurat(false));
  }, [current, dateFrom, dateTo, showToast]);

  useEffect(loadFolders, [loadFolders]);
  useEffect(() => {
    const t = setTimeout(loadSurat, 200);
    return () => clearTimeout(t);
  }, [loadSurat]);

  const open = (k: ArsipKlasifikasi) => setPath((p) => [...p, k]);
  const jumpTo = (idx: number) => setPath((p) => p.slice(0, idx + 1)); // -1 → root

  return (
    <div className="space-y-5">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Kategori Bagian/Seksi</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-3xl">
          Telusuri arsip berdasarkan kode klasifikasi resmi (SE Setda Makassar 2026 / Permendagri
          83/2022). Klik folder untuk melihat surat pada kode tersebut beserta sub-kategorinya.
        </p>
      </div>

      {/* Breadcrumb folder */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <button
            onClick={() => setPath([])}
            className={`px-2 py-1 rounded-lg cursor-pointer ${current ? 'text-[var(--color-primary)] hover:underline' : 'font-bold text-[var(--color-text-primary)]'}`}
          >
            Semua Kode
          </button>
          {path.map((k, i) => (
            <span key={k.kode} className="flex items-center gap-1">
              <span className="text-[var(--color-text-secondary)]">/</span>
              <button
                onClick={() => jumpTo(i)}
                className={`px-2 py-1 rounded-lg cursor-pointer ${i === path.length - 1 ? 'font-bold text-[var(--color-text-primary)]' : 'text-[var(--color-primary)] hover:underline'}`}
              >
                {k.kode}
              </button>
            </span>
          ))}
        </div>
        {current && (
          <p className="text-xs text-[var(--color-text-secondary)] mt-1 px-2">{current.label}</p>
        )}
      </Card>

      {/* ROOT: grid folder level-1 */}
      {!current ? (
        loadingFolders ? (
          <Loading />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {folders.map((k) => (
              <button
                key={k.id}
                onClick={() => open(k)}
                className="text-left rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 hover:border-[var(--color-primary)] hover:shadow-sm transition cursor-pointer"
              >
                <p className="font-extrabold text-[var(--color-primary)] text-lg">{k.kode}</p>
                <p className="text-sm font-medium text-[var(--color-text-primary)] mt-0.5">{k.label}</p>
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* VIEW 1 — daftar surat pada kode ini (lama → baru) */}
          <Card className="p-5 lg:col-span-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-[var(--color-text-primary)]">
                Surat pada kode {current.kode} <span className="text-xs font-normal text-[var(--color-text-secondary)]">({total} arsip · lama → baru)</span>
              </h2>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <input type="date" className={dateFilterClass} value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
                <span className="text-xs text-[var(--color-text-secondary)]">s.d.</span>
                <input type="date" className={dateFilterClass} value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
                {(dateFrom || dateTo) && (
                  <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-[var(--color-primary)] hover:underline cursor-pointer">
                    Reset
                  </button>
                )}
              </div>
            </div>

            {loadingSurat ? (
              <Loading />
            ) : suratList.length === 0 ? (
              <EmptyState title="Belum ada surat" subtitle={`Tidak ada arsip berkode ${current.kode} pada rentang ini.`} />
            ) : (
              <div className="table-scroll">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                      <th className="py-2 pr-3 font-semibold">Tanggal</th>
                      <th className="py-2 pr-3 font-semibold">Nomor Surat</th>
                      <th className="py-2 pr-3 font-semibold">Keterangan</th>
                      <th className="py-2 pr-3 font-semibold">Status</th>
                      <th className="py-2 font-semibold"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {suratList.map((s) => (
                      <tr key={s.id} className="border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-surface)]">
                        <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--color-text-secondary)]">{fmtTgl(s.tanggal_surat)}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap font-medium text-[var(--color-text-primary)]">{s.nomor || '—'}</td>
                        <td className="py-2.5 pr-3">
                          <span className="text-[var(--color-text-primary)]">{s.perihal || s.ringkasan || '—'}</span>
                          <span className="block text-xs text-[var(--color-text-secondary)]">
                            {s.klasifikasi_kode}{s.jenis === 'keluar' ? ' · Surat Keluar' : ' · Surat Masuk'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <Badge tone={STATUS_TONE[s.status_arsip ?? 'aktif'] ?? 'neutral'}>
                            {ARSIP_STATUS_LABELS[(s.status_arsip as ArsipStatus) || 'aktif'] ?? s.status_arsip}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <button onClick={() => nav(`/dashboard/surat/${s.id}/edit`)} className="text-xs text-[var(--color-primary)] hover:underline cursor-pointer">
                            Buka
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* VIEW 2 — sub-kategori (child) kode ini */}
          <Card className="p-5 lg:col-span-2 space-y-2">
            <h2 className="font-bold text-[var(--color-text-primary)]">Sub-kategori {current.kode}</h2>
            {loadingFolders ? (
              <Loading />
            ) : folders.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">
                Tidak ada sub-kategori — {current.kode} adalah kode paling rinci.
              </p>
            ) : (
              <div className="space-y-1.5">
                {folders.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => open(k)}
                    className="w-full text-left rounded-lg border border-[var(--color-border)] px-3 py-2.5 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)] transition cursor-pointer"
                  >
                    <span className="font-semibold text-[var(--color-primary)]">{k.kode}</span>{' '}
                    <span className="text-sm text-[var(--color-text-primary)]">
                      — {k.label.length > 90 ? k.label.slice(0, 90) + '…' : k.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
