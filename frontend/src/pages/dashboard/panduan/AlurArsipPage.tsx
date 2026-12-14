// ============================================================================
// Panduan → Alur Daur Hidup Arsip Dinamis — flowchart vertikal status arsip
// (Aktif → Inaktif → Musnah/Serah) + tutorial fitur Arsip & Penyusutan.
// ============================================================================

import { Card } from '../../../components/ui';
import PanduanTopicNav from './PanduanTopicNav';
import PanduanReferensiCard from './PanduanReferensiCard';
import TutorialAccordion from './TutorialAccordion';
import { TUTORIALS_ALUR_ARSIP } from './panduanData';

interface FlowStep {
  label: string;
  sub: string;
  tone: 'gray' | 'green' | 'blue' | 'amber';
  arrowLabel?: string; // label panah menuju tahap berikutnya
}

const FLOW: FlowStep[] = [
  { label: 'Penciptaan / Penerimaan', sub: 'Registrasi surat masuk (manual/rekognisi) · Registrasi surat keluar (nomor otomatis)', tone: 'gray', arrowLabel: 'registrasi + kode klasifikasi' },
  { label: 'Arsip Aktif', sub: 'Di Unit Pengolah — countdown retensi aktif berjalan; arsip permanen berlabel statis', tone: 'green', arrowLabel: 'retensi aktif habis → baris ter-highlight (tidak pindah otomatis)' },
  { label: 'Arsip Inaktif', sub: 'Records Center — nomor boks & lokasi simpan; countdown retensi inaktif', tone: 'blue', arrowLabel: 'retensi inaktif habis → sesuai nasib akhir JRA' },
  { label: 'Usul Musnah / Usul Serah', sub: 'Daftar usul diekspor sebagai lampiran persetujuan', tone: 'amber', arrowLabel: 'persetujuan + nomor Berita Acara (wajib)' },
  { label: 'Dimusnahkan / Diserahkan', sub: 'Final — berkas dapat dihapus, informasi & riwayat tersimpan permanen', tone: 'gray' },
];

const FLOW_TONES = {
  green: 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
  blue: 'border-sky-400 bg-sky-50 dark:bg-sky-950/40',
  amber: 'border-amber-400 bg-amber-50 dark:bg-amber-950/40',
  gray: 'border-[var(--color-border)] bg-[var(--color-surface)]',
} as const;

export default function AlurArsipPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Panduan & Dasar Hukum — Kearsipan</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-3xl">
          Topik ini: <b>alur daur hidup arsip dinamis</b> — kapan arsip berpindah dari Aktif ke
          Inaktif, lalu diusulkan Musnah atau Serah, mengikuti UU 43/2009, PP 28/2012, dan
          Permendagri 20/2024.
        </p>
      </div>

      <PanduanTopicNav />

      <Card className="p-6">
        <h2 className="font-bold text-[var(--color-text-primary)] mb-4">Alur Daur Hidup Arsip Dinamis</h2>
        <div className="max-w-xl mx-auto">
          {FLOW.map((f, i) => (
            <div key={f.label}>
              <div className={`rounded-xl border-2 px-4 py-3 ${FLOW_TONES[f.tone]}`}>
                <p className="text-sm font-bold text-[var(--color-text-primary)]">
                  {i + 1}. {f.label}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed">{f.sub}</p>
              </div>
              {f.arrowLabel && (
                <div className="flex items-center gap-3 py-1.5 pl-6">
                  <span className="text-lg leading-none text-[var(--color-text-secondary)]">↓</span>
                  <span className="text-[11px] text-[var(--color-text-secondary)]">{f.arrowLabel}</span>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-[var(--color-text-secondary)]">
          <span>Surat tanpa tanggal kegiatan → Pengumuman (bukan kalender)</span>
          <span>Surat bertanggal acara → Kalender Kegiatan</span>
          <span>Countdown retensi tampil pada setiap surat/arsip</span>
          <span>Koreksi mundur satu tahap diizinkan, kecuali dari status final</span>
        </div>
      </Card>

      <TutorialAccordion tutorials={TUTORIALS_ALUR_ARSIP} />

      <PanduanReferensiCard />
    </div>
  );
}
