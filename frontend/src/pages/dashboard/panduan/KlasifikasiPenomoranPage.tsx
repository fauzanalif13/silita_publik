// ============================================================================
// Panduan → Surat Edaran Klasifikasi & Penomoran (SE 2026) — kode klasifikasi
// arsip & format penomoran naskah dinas.
// ============================================================================

import PanduanTopicNav from './PanduanTopicNav';
import PanduanReferensiCard from './PanduanReferensiCard';
import TutorialAccordion from './TutorialAccordion';
import { TUTORIALS_KLASIFIKASI } from './panduanData';
import SuratEdaran2026Section from '../SuratEdaran2026Section';

export default function KlasifikasiPenomoranPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Panduan & Dasar Hukum — Kearsipan</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-3xl">
          Topik ini: <b>Surat Edaran Klasifikasi & Penomoran</b> — 10 kelompok kode klasifikasi
          arsip dan pembedahan format nomor naskah dinas, mengikuti SE Setda Kota Makassar No.
          000.5.1/1/DK/I/2026 dan Permendagri No. 83 Tahun 2022.
        </p>
      </div>

      <PanduanTopicNav />

      <SuratEdaran2026Section />

      <TutorialAccordion tutorials={TUTORIALS_KLASIFIKASI} />

      <PanduanReferensiCard />
    </div>
  );
}
