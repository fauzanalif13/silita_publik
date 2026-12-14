// Submenu "Audit Kearsipan → Unit Kearsipan". Seluruh perilaku halaman ada di
// AuditKearsipanPage; berkas ini hanya menetapkan objek pengawasannya.
import AuditKearsipanPage from './AuditKearsipanPage';

export default function AuditUnitKearsipanPage() {
  // `key` memastikan berpindah antar submenu memasang ulang halaman,
  // sehingga tidak ada sisa data unit sebelumnya yang sempat terlihat.
  return <AuditKearsipanPage key="uk" unit="uk" />;
}
