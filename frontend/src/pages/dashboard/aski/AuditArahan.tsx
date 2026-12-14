// ============================================================================
// Panel arahan — "apa lagi yang harus saya kerjakan?".
//
// Nilai akhir yang masih rendah hampir selalu berarti masih banyak butir
// kosong, bukan kinerja unit yang buruk. Panel ini menerjemahkan angka
// kelengkapan menjadi daftar pekerjaan yang bisa diklik: satu klik langsung
// membuka butirnya dan menggulir ke sana, jadi auditor tidak perlu memburunya
// sendiri di antara puluhan kartu.
// ============================================================================

import { useState } from 'react';
import { Badge, Card, SecondaryButton } from '../../../components/ui';
import type { ButirTertunda } from './askiUtil';
import { CheckCircleIcon, SparklesIcon } from '../../../components/icons';

/** Berapa butir yang ditampilkan sebelum daftar dipendekkan. */
const TAMPIL_AWAL = 6;

export default function AuditArahan({
  tertunda,
  totalBerlaku,
  jumlahSaran,
  terkunci,
  menyimpan,
  onMenuju,
  onIsiOtomatis,
}: {
  tertunda: ButirTertunda[];
  totalBerlaku: number;
  /** Banyaknya butir yang punya saran level dari rekognisi otomatis. */
  jumlahSaran: number;
  terkunci: boolean;
  menyimpan: boolean;
  onMenuju: (kode: string) => void;
  onIsiOtomatis: () => void;
}) {
  const [semua, setSemua] = useState(false);
  const selesai = totalBerlaku - tertunda.length;

  if (tertunda.length === 0) {
    return (
      <Card className="flex flex-wrap items-center gap-3 border-emerald-200 dark:border-emerald-400/25 bg-emerald-50/60 p-4">
        <span className="text-emerald-600 dark:text-emerald-300" aria-hidden>
          <CheckCircleIcon className="h-5 w-5" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-[var(--color-text-primary)]">
          <b>Seluruh {totalBerlaku} butir yang berlaku sudah dijawab.</b>{' '}
          {terkunci
            ? 'Audit sudah ditetapkan dan terkunci.'
            : 'Audit siap ditetapkan — tekan "Tetapkan" pada bilah di atas, lalu unduh laporannya.'}
        </p>
      </Card>
    );
  }

  const tampil = semua ? tertunda : tertunda.slice(0, TAMPIL_AWAL);

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-bold text-[var(--color-text-primary)]">
            {tertunda.length} butir belum terisi
          </h2>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            {selesai} dari {totalBerlaku} butir sudah dijawab. Butir yang belum dijawab tetap
            dihitung sebagai nilai standar, jadi nilai akhir masih akan naik seiring pengisian.
          </p>
        </div>
        {!terkunci && jumlahSaran > 0 && (
          <SecondaryButton onClick={onIsiOtomatis} disabled={menyimpan} className="shrink-0">
            <SparklesIcon className="h-4 w-4" /> Isi otomatis butir kosong
          </SecondaryButton>
        )}
      </div>

      <ul className="mt-3 space-y-1.5">
        {tampil.map((b) => (
          <li key={b.kode}>
            <button
              type="button"
              onClick={() => onMenuju(b.kode)}
              className="group flex w-full cursor-pointer items-start gap-3 rounded-xl border border-[var(--color-border)] px-3 py-2 text-left transition hover:border-[var(--color-primary)] hover:bg-[var(--color-surface)]"
            >
              <span className="mt-0.5 shrink-0 rounded-md bg-[var(--color-surface-alt)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-text-secondary)]">
                {b.kode}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-[var(--color-text-primary)]">
                  {b.teks}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">
                  {b.subKode}. {b.subNama} — {b.tindakan}
                </span>
              </span>
              <span className="mt-0.5 shrink-0 text-xs font-semibold text-[var(--color-primary)] opacity-0 transition group-hover:opacity-100">
                Buka →
              </span>
            </button>
          </li>
        ))}
      </ul>

      {tertunda.length > TAMPIL_AWAL && (
        <button
          type="button"
          onClick={() => setSemua((v) => !v)}
          className="mt-2 cursor-pointer text-xs font-semibold text-[var(--color-primary)] hover:underline"
        >
          {semua ? 'Tampilkan lebih sedikit' : `Lihat ${tertunda.length - TAMPIL_AWAL} butir lainnya`}
        </button>
      )}

      <p className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-text-secondary)]">
        <Badge tone="neutral">Tips</Badge>
        Butir bertanda <b>Tidak berlaku</b> sengaja tidak masuk daftar ini — butir tersebut
        dikeluarkan dari nilai maupun nilai standar, jadi mengosongkannya tidak menurunkan nilai.
      </p>
    </Card>
  );
}
