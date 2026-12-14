/* ============================================================================
   OverflowAuditPanel — pengukur luapan mendatar, dijalankan DI PERANGKAT.
   ----------------------------------------------------------------------------
   MASALAH YANG DIPECAHKAN: sebuah halaman bisa "bisa digeser ke samping" hanya
   pada ponsel tertentu dengan data tertentu — tidak pernah tampak di layar
   pengembang. Selama pelakunya belum diketahui, perbaikan hanya menebak.

   Panel ini mengukur halaman yang SEDANG tampil di perangkat pengguna lalu
   menyebut elemen mana yang melewati tepi layar, lengkap dengan cuplikan
   teksnya sehingga mudah dicocokkan dengan yang terlihat.

   Cara memakainya: tambahkan `?audit=1` pada alamat halaman mana pun, mis.
       /dashboard/kalender?audit=1
   Tanpa parameter itu panel tidak pernah digambar dan tidak ada biaya apa pun.
   ========================================================================== */

import { useCallback, useEffect, useState } from 'react';
import { auditOverflow, type LaporanLuapan } from '../lib/overflowAudit';
import { CloseIcon, RefreshIcon } from './icons';

export default function OverflowAuditPanel() {
  const [laporan, setLaporan] = useState<LaporanLuapan | null>(null);
  const [tertutup, setTertutup] = useState(false);

  const pindai = useCallback(() => setLaporan(auditOverflow()), []);

  // Ditunda sejenak agar seluruh isi halaman sempat tergambar sebelum diukur.
  useEffect(() => {
    const id = window.setTimeout(pindai, 700);
    return () => window.clearTimeout(id);
  }, [pindai]);

  if (tertutup) return null;

  return (
    <div
      className="fixed inset-x-2 top-2 z-[90] max-h-[70vh] overflow-y-auto rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-snug text-amber-900 shadow-lg dark:border-amber-400/40 dark:bg-amber-950 dark:text-amber-100"
      role="region"
      aria-label="Hasil pemindaian luapan"
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 font-bold">Pemindai luapan mendatar</p>
        <button
          type="button"
          onClick={pindai}
          className="shrink-0 cursor-pointer rounded p-1 hover:bg-amber-100 dark:hover:bg-amber-900"
          aria-label="Pindai ulang"
        >
          <RefreshIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setTertutup(true)}
          className="shrink-0 cursor-pointer rounded p-1 hover:bg-amber-100 dark:hover:bg-amber-900"
          aria-label="Tutup panel"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {laporan === null ? (
        <p className="mt-1">Mengukur…</p>
      ) : (
        <>
          <p className="mt-1 font-semibold">
            {laporan.halamanMeluap
              ? `HALAMAN BISA DIGESER: dokumen ${laporan.lebarDokumen}px > layar ${laporan.lebarLayar}px (+${
                  laporan.lebarDokumen - laporan.lebarLayar
                }px)`
              : `Halaman tidak bisa digeser ke samping (dokumen ${laporan.lebarDokumen}px = layar ${laporan.lebarLayar}px)`}
          </p>
          <p className="opacity-80">
            {laporan.wadahGulirSah} wadah gulir komponen (sah) · {laporan.pelanggar.length} elemen
            melewati tepi area isi
          </p>
          {laporan.pelanggar.length > 0 && (
            <ol className="mt-1.5 space-y-1">
              {laporan.pelanggar.map((p, i) => (
                <li key={i} className="rounded border border-amber-200 bg-white/70 p-1.5 dark:border-amber-400/30 dark:bg-black/20">
                  <span className="font-mono break-all font-semibold">{p.selector}</span>
                  <br />
                  lewat {p.lewat}px · lebar {p.lebar}px
                  {p.teks && <span className="block break-words opacity-80">“{p.teks}”</span>}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
