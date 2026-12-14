// ============================================================================
// Panel Rekapitulasi Nilai — ringkasan hasil audit yang selalu terlihat.
//
// Angka besar & predikat sengaja diletakkan di puncak halaman: selama mengisi
// puluhan butir, pertanyaan yang paling sering muncul di kepala auditor adalah
// "sekarang nilainya berapa?" — dan menjawabnya butuh membuka lembar
// Rekapitulasi terpisah pada formulir Excel.
// ============================================================================

import { Card, Badge } from '../../../components/ui';
import { askiPredikatTone, type AskiRekapitulasi } from '../../../types';

/** Bilah kemajuan tipis untuk perbandingan nilai terhadap nilai standar. */
function Bilah({ nilai, standar }: { nilai: number; standar: number }) {
  const persen = standar > 0 ? Math.min(100, (nilai / standar) * 100) : 0;
  const warna = persen > 80 ? 'bg-emerald-500' : persen > 50 ? 'bg-sky-500' : persen > 25 ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-alt)]" title={`${persen.toFixed(0)}%`}>
      <div className={`h-1.5 rounded-full ${warna}`} style={{ width: `${persen}%` }} />
    </div>
  );
}

export default function AuditRekap({ rekap }: { rekap: AskiRekapitulasi }) {
  const lengkap = rekap.jumlah_butir > 0 && rekap.jumlah_dijawab >= rekap.jumlah_butir;
  const persenIsi = rekap.jumlah_butir > 0 ? (rekap.jumlah_dijawab / rekap.jumlah_butir) * 100 : 0;

  return (
    <Card className="p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="text-5xl font-extrabold tabular-nums text-[var(--color-primary)]">
            {rekap.nilai_akhir.toFixed(2)}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              Nilai Akhir Pengawasan
            </p>
            <div className="mt-1">
              <Badge tone={askiPredikatTone(rekap.nilai_akhir)}>{rekap.predikat}</Badge>
            </div>
          </div>
        </div>

        <div className="min-w-0 sm:w-64">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
            <span>Kelengkapan pengisian</span>
            <span className="font-semibold tabular-nums">
              {rekap.jumlah_dijawab}/{rekap.jumlah_butir}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full rounded-full bg-[var(--color-surface-alt)]">
            <div
              className={`h-2 rounded-full ${lengkap ? 'bg-emerald-500' : 'bg-[var(--color-primary)]'}`}
              style={{ width: `${persenIsi}%` }}
            />
          </div>
          {!lengkap && (
            <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
              Butir yang belum dijawab tetap dihitung sebagai nilai standar, sehingga nilai di atas
              masih akan naik.
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 table-scroll">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
              <th className="py-2 pr-3 font-semibold">Aspek / Sub-Aspek</th>
              <th className="py-2 px-3 text-right font-semibold">Nilai</th>
              <th className="py-2 px-3 text-right font-semibold">Standar</th>
              <th className="py-2 px-3 text-right font-semibold">Bobot</th>
              <th className="py-2 pl-3 w-36 font-semibold">Capaian</th>
            </tr>
          </thead>
          <tbody>
            {rekap.aspek.map((a) => (
              <tr key={a.kode} className="border-b border-[var(--color-border)] last:border-0">
                <td className="py-0" colSpan={5}>
                  <div className="py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-primary)]">
                    {a.kode}. {a.nama}
                    <span className="ml-2 font-medium normal-case text-[var(--color-text-secondary)]">
                      bobot {Math.round(a.bobot * 100)}% → {(a.nilai_aspek * a.bobot).toFixed(2)}
                    </span>
                  </div>
                  <table className="w-full">
                    <tbody>
                      {a.sub.map((s) => (
                        <tr key={s.kode} className="text-[var(--color-text-primary)]">
                          <td className="py-1.5 pr-3 align-middle">
                            <span className="text-[var(--color-text-secondary)]">{s.kode}.</span>{' '}
                            {s.nama.replace(/^SUB-ASPEK\s*/i, '')}
                          </td>
                          <td className="py-1.5 px-3 text-right tabular-nums align-middle w-20">{s.nilai}</td>
                          <td className="py-1.5 px-3 text-right tabular-nums align-middle w-20 text-[var(--color-text-secondary)]">
                            {s.nilai_standar}
                          </td>
                          <td className="py-1.5 px-3 text-right tabular-nums align-middle w-20 text-[var(--color-text-secondary)]">
                            {Math.round(s.bobot * 100)}%
                          </td>
                          <td className="py-1.5 pl-3 align-middle w-36">
                            <Bilah nilai={s.nilai} standar={s.nilai_standar} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
