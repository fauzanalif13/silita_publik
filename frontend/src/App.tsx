import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './components/layout/DashboardLayout';
import RouteBoundary from './components/routing/RouteBoundary';
import { PwaLayer } from './components/pwa/PwaUI';
import LandingPage from './pages/LandingPage';
import DekkengWidget from './components/DekkengWidget';
import LoginPage from './pages/LoginPage';
import DashboardHome from './pages/dashboard/DashboardHome';
import { ASSIGN_ROLES, CONTENT_ROLES, KEPEGAWAIAN_ROLES, SURAT_ROLES } from './types';

/* ===========================================================================
   PEMUATAN MALAS (code-splitting) — sejak v0.9.2.

   Sebelumnya seluruh 60-an halaman dasbor ikut dalam satu berkas JavaScript
   (±1 MB). Pegawai yang membuka SILITA dari ponsel dengan sinyal seluler
   menunggu berkas itu selesai SEBELUM melihat apa pun — padahal ia mungkin
   hanya ingin mengambil satu nomor surat.

   Kini hanya kerangka aplikasi + Beranda yang dimuat di awal; halaman lain
   diunduh saat pertama kali dibuka lalu tersimpan di cache perangkat.
   Kerangka & penanganan galatnya ada di components/routing/RouteBoundary.
   =========================================================================== */

// --- Publik (tanpa login) ---------------------------------------------------
const PublicCalendarPage = lazy(() => import('./pages/PublicCalendarPage'));
const PublicSuratPage = lazy(() => import('./pages/PublicSuratPage'));
const PublicSuratMasukPage = lazy(() => import('./pages/PublicSuratMasukPage'));
const PublicSuratMasukDetailPage = lazy(() => import('./pages/PublicSuratMasukDetailPage'));

// --- Umum -------------------------------------------------------------------
const AccountPage = lazy(() => import('./pages/dashboard/AccountPage'));
const CalendarPage = lazy(() => import('./pages/dashboard/CalendarPage'));
const EvidenHadirPage = lazy(() => import('./pages/dashboard/EvidenHadirPage'));
const DokumenKantorPage = lazy(() => import('./pages/dashboard/DokumenKantorPage'));
const BukuSuratPage = lazy(() => import('./pages/dashboard/buku/BukuSuratPage'));
const RegistrasiSuratKeluarPage = lazy(
  () => import('./pages/dashboard/RegistrasiSuratKeluarPage'),
);
const CutiPage = lazy(() => import('./pages/dashboard/CutiPage'));
const NotificationsPage = lazy(() => import('./pages/dashboard/NotificationsPage'));

// --- Mengenai SILITA --------------------------------------------------------
const AboutPage = lazy(() => import('./pages/dashboard/AboutPage'));
const WhatsNewPage = lazy(() => import('./pages/dashboard/WhatsNewPage'));
const RoadmapPage = lazy(() => import('./pages/dashboard/RoadmapPage'));
const UiKitPage = lazy(() => import('./pages/dashboard/UiKitPage'));
const SupportPage = lazy(() => import('./pages/dashboard/SupportPage'));

// --- Kepegawaian ------------------------------------------------------------
const KepegawaianPage = lazy(() => import('./pages/dashboard/KepegawaianPage'));
const KGBPage = lazy(() => import('./pages/dashboard/KGBPage'));
const KenaikanPangkatPage = lazy(() => import('./pages/dashboard/KenaikanPangkatPage'));
const PensiunPage = lazy(() => import('./pages/dashboard/PensiunPage'));

// --- CMS Website Tamalanrea -------------------------------------------------
const HomePage = lazy(() => import('./pages/dashboard/HomePage'));
const NewsListPage = lazy(() => import('./pages/dashboard/NewsListPage'));
const NewsFormPage = lazy(() => import('./pages/dashboard/NewsFormPage'));
const SkmPage = lazy(() => import('./pages/dashboard/SkmPage'));
const PemilahanSampahPage = lazy(() => import('./pages/dashboard/PemilahanSampahPage'));
const BankSampahPage = lazy(() => import('./pages/dashboard/BankSampahPage'));
const CommentsPage = lazy(() => import('./pages/dashboard/CommentsPage'));
const ProfilePage = lazy(() => import('./pages/dashboard/ProfilePage'));
const OrganizationPage = lazy(() => import('./pages/dashboard/OrganizationPage'));
const KelurahanPage = lazy(() => import('./pages/dashboard/KelurahanPage'));
const ServicesPage = lazy(() => import('./pages/dashboard/ServicesPage'));
const FaqPage = lazy(() => import('./pages/dashboard/FaqPage'));
const ContactPage = lazy(() => import('./pages/dashboard/ContactPage'));
const FooterPage = lazy(() => import('./pages/dashboard/FooterPage'));

// --- Persuratan & kearsipan -------------------------------------------------
const SuratFormPage = lazy(() => import('./pages/dashboard/SuratFormPage'));
const ArsipPage = lazy(() => import('./pages/dashboard/ArsipPage'));
const AsistenNotifikasiPage = lazy(() => import('./pages/dashboard/asisten/AsistenNotifikasiPage'));
const AsistenJelitaPage = lazy(() => import('./pages/dashboard/jelita/AsistenJelitaPage'));
const LontaraPlusPage = lazy(() => import('./pages/dashboard/LontaraPlusPage'));
const AuditUnitPengolahPage = lazy(() => import('./pages/dashboard/aski/UnitPengolahPage'));
const AuditUnitKearsipanPage = lazy(() => import('./pages/dashboard/aski/UnitKearsipanPage'));
const SuratKategoriPage = lazy(() => import('./pages/dashboard/SuratKategoriPage'));
const KategoriKlasifikasiPage = lazy(() => import('./pages/dashboard/KategoriKlasifikasiPage'));
const PanduanAlurArsipPage = lazy(() => import('./pages/dashboard/panduan/AlurArsipPage'));
const PanduanKlasifikasiPenomoranPage = lazy(
  () => import('./pages/dashboard/panduan/KlasifikasiPenomoranPage'),
);
const PanduanFiturSuratPage = lazy(() => import('./pages/dashboard/panduan/FiturSuratPage'));
const PanduanAuditPage = lazy(() => import('./pages/dashboard/panduan/AuditPage'));

// --- Administrasi & superadmin ---------------------------------------------
const NotificationsAdminPage = lazy(() => import('./pages/dashboard/NotificationsAdminPage'));
const CutiAdminPage = lazy(() => import('./pages/dashboard/CutiAdminPage'));
const ReviewEvidenAcaraPage = lazy(() => import('./pages/dashboard/ReviewEvidenAcaraPage'));
const AssignmentsPage = lazy(() => import('./pages/dashboard/AssignmentsPage'));
const UsersPage = lazy(() => import('./pages/dashboard/UsersPage'));
const SuratKategoriApprovalPage = lazy(
  () => import('./pages/dashboard/SuratKategoriApprovalPage'),
);
const AturWatermarkPage = lazy(() => import('./pages/dashboard/AturWatermarkPage'));

/**
 * Peta route SILITA:
 * - /            → landing page publik + tombol Login Staff
 * - /login       → halaman login
 * - /dashboard   → area internal (wajib login)
 *   - CMS (berita, profil, organisasi, layanan, kontak) → superadmin & admin_website
 *   - pengguna → khusus superadmin
 */
export default function App() {
  return (
    <>
      {/* Pesan sistem PWA (luring, versi baru) — satu lapisan untuk seluruh aplikasi. */}
      <PwaLayer />

      <Routes>
        <Route path="/" element={<><LandingPage /><DekkengWidget /></>} />
        <Route path="/login" element={<LoginPage />} />
        {/* Kalender publik (tanpa login) — dibuka dari tautan briefing WhatsApp */}
        <Route
          path="/kal/:token"
          element={
            <RouteBoundary>
              <PublicCalendarPage />
            </RouteBoundary>
          }
        />
        {/* Register surat publik (tanpa login) — dibagikan ke warga/instansi */}
        <Route
          path="/publik/surat-keluar"
          element={
            <RouteBoundary>
              <PublicSuratPage variant="keluar" />
            </RouteBoundary>
          }
        />
        <Route
          path="/publik/buku-surat"
          element={
            <RouteBoundary>
              <PublicSuratPage variant="buku" />
            </RouteBoundary>
          }
        />
        {/* Surat masuk (publik) — satu tautan dari template WhatsApp Asisten */}
        <Route
          path="/publik/surat-masuk"
          element={
            <RouteBoundary>
              <PublicSuratMasukPage />
            </RouteBoundary>
          }
        />
        <Route
          path="/publik/surat-masuk/:id"
          element={
            <RouteBoundary>
              <PublicSuratMasukDetailPage />
            </RouteBoundary>
          }
        />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route index element={<DashboardHome />} />
            <Route path="akun" element={<AccountPage />} />
            <Route path="kalender" element={<CalendarPage />} />
            <Route path="eviden-hadir" element={<EvidenHadirPage />} />
            <Route path="dokumen-kantor" element={<DokumenKantorPage />} />
            <Route path="nomor-surat" element={<BukuSuratPage />} />
            <Route path="nomor-surat/registrasi" element={<RegistrasiSuratKeluarPage />} />
            <Route path="cuti" element={<CutiPage />} />
            {/* Mengenai SILITA */}
            <Route path="tentang" element={<AboutPage />} />
            <Route path="apa-yang-baru" element={<WhatsNewPage />} />
            <Route path="roadmap" element={<RoadmapPage />} />
            <Route path="tiket" element={<SupportPage />} />
            {/* Uji komponen — dibuka dari ponsel & desktop untuk memeriksa
                konsistensi tampilan (lihat pages/dashboard/UiKitPage.tsx). */}
            <Route path="ui-kit" element={<UiKitPage />} />
            {/* Riwayat notifikasi lengkap — semua pengguna menerima notifikasi */}
            <Route path="notifikasi/semua" element={<NotificationsPage />} />

            {/* Kepegawaian — semua pegawai melihat data & jadwal KGB sendiri */}
            <Route path="kepegawaian" element={<KepegawaianPage />} />
            <Route path="kepegawaian/kgb" element={<KGBPage />} />
            <Route path="kepegawaian/kenaikan-pangkat" element={<KenaikanPangkatPage />} />
            <Route path="kepegawaian/pensiun" element={<PensiunPage />} />

            {/* CMS Website Tamalanrea */}
            <Route element={<ProtectedRoute roles={CONTENT_ROLES} />}>
              <Route path="beranda" element={<HomePage />} />
              <Route path="berita" element={<NewsListPage />} />
              <Route path="berita/baru" element={<NewsFormPage />} />
              {/* Rute statis didaftarkan SEBELUM `berita/:id/edit` agar slug
                  "skm", "pemilahan-sampah" & "bank-sampah" tidak tertangkap
                  sebagai :id. */}
              <Route path="berita/skm" element={<SkmPage />} />
              <Route path="berita/pemilahan-sampah" element={<PemilahanSampahPage />} />
              <Route path="berita/bank-sampah" element={<BankSampahPage />} />
              <Route path="berita/:id/edit" element={<NewsFormPage />} />
              <Route path="komentar" element={<CommentsPage />} />
              <Route path="profil" element={<ProfilePage />} />
              <Route path="organisasi" element={<OrganizationPage />} />
              <Route path="kelurahan" element={<KelurahanPage />} />
              <Route path="layanan" element={<ServicesPage />} />
              <Route path="faq" element={<FaqPage />} />
              <Route path="kontak" element={<ContactPage />} />
              <Route path="footer" element={<FooterPage />} />
            </Route>

            {/* Persuratan — superadmin & admin_surat */}
            <Route element={<ProtectedRoute roles={SURAT_ROLES} />}>
              {/* Daftar Surat lama sudah diserap Buku Surat. Rutenya tetap
                  dipertahankan sebagai pengalihan agar tautan & bookmark lama
                  tidak mati. */}
              <Route path="surat" element={<Navigate to="/dashboard/nomor-surat" replace />} />
              <Route path="surat/baru" element={<SuratFormPage />} />
              <Route path="surat/:id/edit" element={<SuratFormPage />} />
              <Route path="surat/arsip" element={<ArsipPage />} />
              {/* Audit Kearsipan (ASKI) — satu halaman, dua objek pengawasan. */}
              <Route
                path="surat/audit"
                element={<Navigate to="/dashboard/surat/audit/unit-pengolah" replace />}
              />
              <Route path="surat/audit/unit-pengolah" element={<AuditUnitPengolahPage />} />
              <Route path="surat/audit/unit-kearsipan" element={<AuditUnitKearsipanPage />} />
              {/* Kompatibilitas rute lama (arsip/audit) */}
              <Route
                path="surat/arsip/audit"
                element={<Navigate to="/dashboard/surat/audit/unit-pengolah" replace />}
              />
              <Route
                path="surat/arsip/audit/unit-pengolah"
                element={<Navigate to="/dashboard/surat/audit/unit-pengolah" replace />}
              />
              <Route
                path="surat/arsip/audit/unit-kearsipan"
                element={<Navigate to="/dashboard/surat/audit/unit-kearsipan" replace />}
              />
              <Route path="surat/kategori" element={<SuratKategoriPage />} />
              <Route path="surat/kategori/bagian" element={<KategoriKlasifikasiPage />} />
              <Route
                path="surat/panduan"
                element={<Navigate to="/dashboard/surat/panduan/alur-arsip" replace />}
              />
              <Route path="surat/panduan/alur-arsip" element={<PanduanAlurArsipPage />} />
              <Route
                path="surat/panduan/klasifikasi-penomoran"
                element={<PanduanKlasifikasiPenomoranPage />}
              />
              <Route path="surat/panduan/fitur-surat" element={<PanduanFiturSuratPage />} />
              <Route path="surat/panduan/audit" element={<PanduanAuditPage />} />
            </Route>

            {/* Administrasi — notifikasi (superadmin & admin_kepegawaian) */}
            <Route element={<ProtectedRoute roles={KEPEGAWAIAN_ROLES} />}>
              <Route path="notifikasi" element={<NotificationsAdminPage />} />
              <Route path="cuti/review" element={<CutiAdminPage />} />
              <Route path="absensi/review" element={<ReviewEvidenAcaraPage />} />
            </Route>

            {/* Penugasan — Superadmin, Admin Kepegawaian, Atasan */}
            <Route element={<ProtectedRoute roles={ASSIGN_ROLES} />}>
              <Route path="penugasan" element={<AssignmentsPage />} />
            </Route>

            {/* Superadmin — asisten notifikasi, pengguna, ACC kategori surat, watermark */}
            <Route element={<ProtectedRoute roles={['superadmin']} />}>
              {/* Asisten Notifikasi — Srikandi & Lontara+ → WhatsApp (khusus Superadmin) */}
              <Route path="asisten" element={<AsistenNotifikasiPage />} />
              {/* Asisten JELITA — bot WhatsApp layanan publik (khusus Superadmin) */}
              <Route path="jelita" element={<AsistenJelitaPage />} />
              {/* Lontara+ — monitoring & sinkronisasi aduan (khusus Superadmin) */}
              <Route path="lontara-plus" element={<LontaraPlusPage />} />
              <Route path="pengguna" element={<UsersPage />} />
              <Route path="surat-kategori-acc" element={<SuratKategoriApprovalPage />} />
              <Route path="atur-watermark" element={<AturWatermarkPage />} />
            </Route>
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<><LandingPage /><DekkengWidget /></>} />
      </Routes>
    </>
  );
}
