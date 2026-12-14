// Submenu "Audit Kearsipan → Unit Pengolah". Seluruh perilaku halaman ada di
// AuditKearsipanPage; berkas ini hanya menetapkan objek pengawasannya.
import AuditKearsipanPage from './AuditKearsipanPage';

export default function AuditUnitPengolahPage() {
  // `key` memastikan berpindah antar submenu memasang ulang halaman,
  // sehingga tidak ada sisa data unit sebelumnya yang sempat terlihat.
  return <AuditKearsipanPage key="up" unit="up" />;
}
