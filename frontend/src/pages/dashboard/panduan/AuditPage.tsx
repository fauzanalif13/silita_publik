// ============================================================================
// Panduan → Audit Kearsipan (ASKI) — penjelasan instrumen ASKI PEMDA 2025 +
// tutorial penilaian Unit Pengolah/Unit Kearsipan, rekognisi otomatis butir,
// dan ekspor laporan Excel.
// ============================================================================

import PanduanTopicNav from './PanduanTopicNav';
import PanduanReferensiCard from './PanduanReferensiCard';
import TutorialAccordion from './TutorialAccordion';
import { TUTORIALS_AUDIT } from './panduanData';
import AuditKearsipanSection from '../AuditKearsipanSection';

export default function AuditPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Panduan & Dasar Hukum — Kearsipan</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-3xl">
          Topik ini: <b>Audit Kearsipan (ASKI)</b> — cara menilai Unit Pengolah & Unit Kearsipan
          memakai Formulir Audit Sistem Kearsipan Internal Pemerintah Daerah 2025, termasuk
          rekognisi otomatis butir dari data SILITA.
        </p>
      </div>

      <PanduanTopicNav />

      <AuditKearsipanSection />

      <TutorialAccordion tutorials={TUTORIALS_AUDIT} />

      <PanduanReferensiCard />
    </div>
  );
}
