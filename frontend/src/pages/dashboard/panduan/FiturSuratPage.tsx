// ============================================================================
// Panduan → Fitur Surat SILITA — tutorial registrasi surat masuk & keluar,
// rekognisi otomatis, pengumuman & agenda, disposisi, dan kategori.
// ============================================================================

import PanduanTopicNav from './PanduanTopicNav';
import PanduanReferensiCard from './PanduanReferensiCard';
import TutorialAccordion from './TutorialAccordion';
import { TUTORIALS_FITUR_SURAT } from './panduanData';

export default function FiturSuratPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Panduan & Dasar Hukum — Kearsipan</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-3xl">
          Topik ini: <b>fitur Surat SILITA</b> — cara pakai registrasi surat masuk & keluar,
          rekognisi otomatis (PDF), pengumuman & agenda kalender, disposisi berjenjang, dan
          Kategori surat.
        </p>
      </div>

      <PanduanTopicNav />

      <TutorialAccordion tutorials={TUTORIALS_FITUR_SURAT} />

      <PanduanReferensiCard />
    </div>
  );
}
