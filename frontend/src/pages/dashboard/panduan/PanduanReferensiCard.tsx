// ============================================================================
// PanduanReferensiCard — catatan kaki yang menunjuk ke dokumen teknis lengkap
// di repositori. Ditampilkan konsisten di seluruh sub-halaman Panduan.
// ============================================================================

import { Card } from '../../../components/ui';

export default function PanduanReferensiCard() {
  return (
    <Card className="p-5">
      <p className="text-sm text-[var(--color-text-secondary)]">
        Referensi teknis lengkap tersimpan di repositori: <b>ALUR_KEARSIPAN_SILITA.md</b>{' '}
        (workflow & pemetaan lampiran → fitur) dan <b>DASAR_HUKUM_KEARSIPAN.md</b> (tautan resmi
        seluruh regulasi, SRIKANDI/ANRI, dan Dinas Kearsipan Kota Makassar).
      </p>
    </Card>
  );
}
