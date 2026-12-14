import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { usePwa } from '../../pwa/usePwa';
import { clearPwaCaches } from '../../pwa/register';
import Avatar from '../Avatar';
import NotificationBell from '../NotificationBell';
import RouteBoundary from '../routing/RouteBoundary';
import BottomNav from './BottomNav';
import OverflowAuditPanel from '../OverflowAuditPanel';
import {
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  ExternalLinkIcon,
  LogoutIcon,
  MenuIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
} from '../icons';
import { ROLE_LABELS } from '../../types';
import { NAV_ACCENTS, NavSection, type NavGroupDef, type NavItem } from './SidebarNav';

/**
 * Layout dashboard: sidebar navigasi + topbar profil.
 *
 * Sidebar disusun per JENIS menu dengan warna aksen berbeda agar Superadmin
 * (yang membuka semua grup) tidak kebingungan:
 *   🔵 Umum        — dipakai semua pegawai (Beranda, notifikasi, kepegawaian).
 *   🟡 CMS Website — konten website publik tamalanreakec.
 *   🟢 Kearsipan   — arsip & penyusutan, kategori surat, audit ASKI.
 *   🔴 Administrasi— alat khusus admin (notifikasi massal, pengguna, ACC).
 * Semua submenu dibuka dengan KLIK (collapse & hide) — tanpa hover, ramah
 * layar sentuh/mobile.
 */
export default function DashboardLayout() {
  const { user, logout, canManageContent, canManageSurat, canManageKepegawaian, canAssign, isSuperadmin } =
    useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { shouldPromote, canInstall, isIos, promptInstall } = usePwa();
  // Di layar lebar sidebar selalu tampil; di ponsel ia laci yang bisa ditutup.
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  // Laci navigasi ponsel: kunci gulir latar & tutup dengan Esc.
  useScrollLock(sidebarOpen);
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSidebarOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  // Tutup laci setiap kali rute berubah — kalau tidak, menekan tombol "kembali"
  // perangkat akan memindahkan halaman sementara laci tetap menutupi layar.
  //
  // Disetel saat render (pola resmi React "menyesuaikan state ketika prop
  // berubah"), bukan lewat useEffect: dengan useEffect laci sempat tergambar
  // sekali di atas halaman yang sudah berganti, lalu berkedip menutup.
  const [pathSeen, setPathSeen] = useState(location.pathname);
  if (pathSeen !== location.pathname) {
    setPathSeen(location.pathname);
    if (sidebarOpen) setSidebarOpen(false);
  }

  // Beri tahu tata letak global bahwa navigasi bawah sedang tampil, agar
  // penanda luring/toast tidak menimpanya (lihat --silita-bottom-offset).
  useEffect(() => {
    document.body.classList.add('has-bottom-nav');
    return () => document.body.classList.remove('has-bottom-nav');
  }, []);

  /*
    PENJAGA TATA LETAK PONSEL — hanya saat pengembangan.

    Halaman yang bisa digeser ke samping tidak menimbulkan galat apa pun; ia
    cuma "terasa aneh" di ponsel dan biasanya baru ketahuan setelah dipakai
    pegawai. Di sini setiap perpindahan rute diukur otomatis, lalu elemen yang
    melewati tepi layar dicetak ke konsol beserta namanya.

    Muatannya diimpor dinamis agar tidak ikut terbawa ke bundel produksi, dan
    pengukuran ditunda 400 ms supaya halaman sempat tergambar penuh.
    Untuk memeriksa manual (termasuk dari ponsel), buka /dashboard/ui-kit.
  */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const id = window.setTimeout(() => {
      void import('../../lib/overflowAudit').then(({ auditOverflow }) => {
        const laporan = auditOverflow();
        if (!laporan.halamanMeluap) return;
        console.warn(
          `[SILITA] Halaman ${location.pathname} bisa digeser mendatar ` +
            `(${laporan.lebarDokumen}px > ${laporan.lebarLayar}px). ` +
            'Elemen yang melewati tepi layar:',
          laporan.pelanggar,
        );
      });
    }, 400);
    return () => window.clearTimeout(id);
  }, [location.pathname]);

  // 🔵 Menu umum — Beranda paling atas: rangkuman seluruh peran pengguna.
  const mainNav: NavItem[] = [
    { to: '/dashboard', label: 'Beranda', end: true },
    { to: '/dashboard/notifikasi/semua', label: 'Notifikasi' },
    {
      to: '/dashboard/kepegawaian',
      label: 'Kepegawaian',
      children: [
        { to: '/dashboard/kepegawaian', label: 'Data Kepegawaian', end: true },
        { to: '/dashboard/kepegawaian/kgb', label: 'Kenaikan Gaji Berkala (KGB)' },
        { to: '/dashboard/kepegawaian/kenaikan-pangkat', label: 'Kenaikan Pangkat' },
        { to: '/dashboard/kepegawaian/pensiun', label: 'Pengingat Pensiun' },
        // end: true agar tidak ikut aktif saat berada di /dashboard/cuti/review.
        { to: '/dashboard/cuti', label: 'Ambil Cuti', end: true },
        { to: '/dashboard/eviden-hadir', label: 'Eviden Hadir Acara' },
      ],
    },
    { to: '/dashboard/kalender', label: 'Kalender Kegiatan' },
    { to: '/dashboard/dokumen-kantor', label: 'Dokumen Kantor' },
    {
      to: '/dashboard/nomor-surat',
      label: 'Buku Surat',
      children: [
        { to: '/dashboard/nomor-surat', label: 'Daftar Surat', end: true },
        // Registrasi surat masuk hanya untuk pemegang hak Kearsipan — item ini
        // sekaligus menggantikan menu lama di grup Kearsipan, yang fiturnya
        // sudah diserap Buku Surat.
        ...(canManageSurat
          ? [{ to: '/dashboard/surat/baru', label: 'Registrasi Surat Masuk' }]
          : []),
        { to: '/dashboard/nomor-surat/registrasi', label: 'Registrasi Surat Keluar' },
      ],
    },
  ];

  // ℹ️ Mengenai SILITA — perkenalan, changelog, roadmap, & tiket support.
  const aboutNav: NavItem[] = [
    { to: '/dashboard/tentang', label: 'Apa itu SILITA?' },
    { to: '/dashboard/apa-yang-baru', label: 'Apa yang Baru' },
    { to: '/dashboard/roadmap', label: 'Roadmap SILITA' },
    { to: '/dashboard/tiket', label: 'Tiket Support' },
    // Alat internal: memeriksa seluruh komponen dalam satu halaman. Hanya
    // Superadmin — pegawai lain tidak punya urusan dengan halaman uji.
    ...(isSuperadmin ? [{ to: '/dashboard/ui-kit', label: 'UI Kit (uji komponen)' }] : []),
  ];

  // 🟡 CMS website publik — menu bersubmenu dibuka dengan klik.
  const cmsNav: NavItem[] = canManageContent
    ? [
      { to: '/dashboard/beranda', label: 'Beranda Situs' },
      {
        to: '/dashboard/berita',
        label: 'Berita',
        children: [
          { to: '/dashboard/berita', label: 'Kelola Berita', end: true },
          { to: '/dashboard/berita/skm', label: 'Survei Kepuasan Masyarakat' },
          { to: '/dashboard/berita/pemilahan-sampah', label: 'Pemilahan Sampah' },
          { to: '/dashboard/berita/bank-sampah', label: 'Bank Sampah' },
          { to: '/dashboard/komentar', label: 'Komentar Warga' },
        ],
      },
      {
        to: '/dashboard/profil',
        label: 'Profil',
        children: [
          { to: '/dashboard/profil', label: 'Konten Halaman Profil', end: true },
          { to: '/dashboard/organisasi', label: 'Struktur Organisasi' },
          { to: '/dashboard/kelurahan', label: 'Kantor Kelurahan' },
        ],
      },
      { to: '/dashboard/layanan', label: 'Katalog Layanan' },
      { to: '/dashboard/faq', label: 'Tanya Jawab (FAQ)' },
      { to: '/dashboard/kontak', label: 'Kontak' },
      { to: '/dashboard/footer', label: 'Footer' },
    ]
    : [];

  // 🟢 Kearsipan — grup ini SUDAH berjudul "Kearsipan", jadi tidak perlu menu
  // induk lagi; seluruh item tampil pada satu tingkat yang sama.
  //
  // "Daftar Surat" dan "Registrasi Surat Masuk" sengaja TIDAK ada di sini lagi:
  // keduanya sudah diserap menu Buku Surat di grup Umum, yang kini menampilkan
  // surat masuk & keluar sekaligus. Menyisakan pintu kedua ke halaman yang sama
  // hanya membuat petugas ragu harus lewat mana.
  const suratNav: NavItem[] = canManageSurat
    ? [
      { to: '/dashboard/surat/arsip', label: 'Arsip & Penyusutan' },
      {
        to: '/dashboard/surat/audit', label: 'ASKI Tamalanrea', children: [
          { to: '/dashboard/surat/audit/unit-pengolah', label: 'Unit Pengolah' },
          { to: '/dashboard/surat/audit/unit-kearsipan', label: 'Unit Kearsipan' },
        ]
      },
      {
        to: '/dashboard/surat/kategori',
        label: 'Kategori',
        children: [
          { to: '/dashboard/surat/kategori/bagian', label: 'Kategori Bagian/Seksi' },
          { to: '/dashboard/surat/kategori', label: 'Kategori Jenis Surat', end: true },
        ],
      },
      {
        to: '/dashboard/surat/panduan',
        label: 'Panduan & Dasar Hukum',
        children: [
          { to: '/dashboard/surat/panduan/alur-arsip', label: 'Alur Daur Hidup Arsip' },
          { to: '/dashboard/surat/panduan/klasifikasi-penomoran', label: 'Surat Edaran Klasifikasi & Penomoran' },
          { to: '/dashboard/surat/panduan/fitur-surat', label: 'Fitur Surat SILITA' },
          { to: '/dashboard/surat/panduan/audit', label: 'ASKI Tamalanrea' },
        ],
      },
    ]
    : [];

  // 🔴 Kepegawaian - Admin — alat administrasi kepegawaian (penugasan,
  // notifikasi massal, review cuti). Additive sesuai hak akses.
  const kepegawaianAdminNav: NavItem[] = [
    ...(canAssign ? [{ to: '/dashboard/penugasan', label: 'Penugasan' }] : []),
    ...(canManageKepegawaian
      ? [
        { to: '/dashboard/notifikasi', label: 'Buat Notifikasi', end: true },
        { to: '/dashboard/cuti/review', label: 'Review Cuti' },
        { to: '/dashboard/absensi/review', label: 'Review Eviden Acara' },
      ]
      : []),
  ];

  // 🟣 Superadmin — kontrol tingkat sistem: Asisten JELITA (bot WhatsApp
  // layanan publik), Asisten Notifikasi, pengguna, ACC kategori surat, &
  // pengaturan watermark absensi.
  const superadminNav: NavItem[] = isSuperadmin
    ? [
      { to: '/dashboard/jelita', label: 'Asisten JELITA' },
      { to: '/dashboard/asisten', label: 'Asisten Notifikasi' },
      { to: '/dashboard/lontara-plus', label: 'Lontara+' },
      { to: '/dashboard/pengguna', label: 'Manajemen Pengguna' },
      { to: '/dashboard/surat-kategori-acc', label: 'ACC Kategori Surat' },
      { to: '/dashboard/atur-watermark', label: 'Atur Watermark' },
    ]
    : [];

  /**
   * Gabungkan seluruh grup menu dari berbagai role & buang menu yang berulang.
   * Superadmin membuka semua grup sekaligus, sehingga dedup ini memastikan
   * tidak ada item (induk maupun submenu) yang tampil dua kali di sidebar.
   */
  const dedupeGroups = (groups: NavGroupDef[]): NavGroupDef[] => {
    const seen = new Set<string>();
    const take = (to: string) => (seen.has(to) ? false : (seen.add(to), true));
    /**
     * Buang item berulang sampai ke tingkat mana pun. Rute induk sengaja
     * DILEWATI saat memeriksa anaknya, karena pola SILITA memang mengulang
     * rute induk sebagai anak pertama (mis. "Daur Hidup Arsip").
     */
    const bersihkan = (items: NavItem[]): NavItem[] =>
      items
        .filter((it) => it.children?.length || take(it.to))
        .map((it) =>
          it.children?.length
            ? { ...it, children: bersihkan(it.children.filter((c) => c.to === it.to || !seen.has(c.to))) }
            : it,
        );
    return groups
      .map((g) => ({ ...g, items: bersihkan(g.items) }))
      .filter((g) => g.items.length > 0);
  };

  const navGroups = dedupeGroups([
    { title: 'Menu Umum', accent: NAV_ACCENTS.umum, items: mainNav },
    { title: 'CMS Website Tamalanrea', accent: NAV_ACCENTS.cms, items: cmsNav },
    { title: 'Kearsipan', accent: NAV_ACCENTS.surat, items: suratNav },
    { title: 'Kepegawaian - Admin', accent: NAV_ACCENTS.admin, items: kepegawaianAdminNav },
    { title: 'Superadmin', accent: NAV_ACCENTS.super, items: superadminNav },
  ]);

  const onLogout = () => {
    logout();
    // Perangkat kantor sering dipakai bergantian: bersihkan cache cangkang
    // agar tidak ada jejak sesi sebelumnya yang tertinggal di peramban.
    clearPwaCaches();
    navigate('/');
  };

  const closeSidebar = () => setSidebarOpen(false);

  // Apakah rute aktif berada di dalam grup "Mengenai SILITA" (agar terbuka otomatis).
  const aboutActive = aboutNav.some(
    (i) => location.pathname === i.to || location.pathname.startsWith(`${i.to}/`),
  );

  return (
    <div className="min-h-screen bg-[var(--color-surface)]">
      {/* Overlay mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar.

          `inert` saat tertutup di ponsel: tanpa itu, tombol-tombol di dalam
          laci yang tersembunyi di luar layar tetap bisa dicapai dengan Tab —
          kursor papan ketik "hilang" ke tempat yang tidak terlihat. */}
      <aside
        id="silita-sidebar"
        aria-label="Navigasi utama"
        inert={!isDesktop && !sidebarOpen}
        className={`fixed inset-y-0 left-0 z-40 flex w-[min(18rem,85vw)] flex-col sidebar-modern pl-safe transition-transform duration-200 lg:w-72 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5 pt-safe">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white p-0.5 shadow-sm">
            <img
              src="/icons/logo-kct-96.png"
              alt="Logo Kecamatan Tamalanrea"
              width={36}
              height={36}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="leading-tight">
            <p className="font-extrabold tracking-tight text-white">SILITA</p>
            <p className="text-[9px] text-white/60">Internal Kecamatan Tamalanrea</p>
          </div>

          {/* Tombol tutup — hanya ponsel. Menutup laci lewat tombol jauh lebih
              mudah ditemukan daripada harus menebak bahwa area gelap bisa diketuk. */}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
            className="ml-auto grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          {navGroups.map((g, i) => (
            <NavSection key={g.title} group={g} onNavigate={closeSidebar} defaultOpen={i === 0} />
          ))}
        </div>

        <div className="space-y-0.5 border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {/* Mengenai SILITA — collapsible; child tersembunyi hingga diklik */}
          <AboutMenu items={aboutNav} onNavigate={closeSidebar} active={aboutActive} />

          {/* Ajakan memasang aplikasi — tinggal di menu, jadi pegawai yang
              menutup kartunya di Beranda tetap bisa menemukannya kapan saja. */}
          {shouldPromote && (
            <button
              type="button"
              onClick={() => {
                if (canInstall) void promptInstall();
                else if (isIos) navigate('/dashboard/akun');
                closeSidebar();
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-amber-200 transition hover:bg-amber-400/15 hover:text-amber-100"
            >
              <DownloadIcon className="h-4 w-4 shrink-0" />
              Pasang aplikasi
            </button>
          )}

          <div className="my-1.5 border-t border-white/10" />

          <NavLink
            to="/dashboard/akun"
            onClick={closeSidebar}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-white/[0.09] font-semibold text-white' : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
              }`
            }
          >
            <SettingsIcon className="h-4 w-4 shrink-0" /> Akun Saya
          </NavLink>
          <button
            onClick={onLogout}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/65 transition-colors hover:bg-red-500/15 hover:text-red-200"
          >
            <LogoutIcon className="h-4 w-4 shrink-0" /> Keluar
          </button>
        </div>
      </aside>

      {/* Konten utama.

          `min-w-0`: wadah ini adalah induk dari seluruh halaman dasbor. Tanpa
          lebar minimum nol, satu halaman yang isinya lebih lebar dari layar
          (mis. tabel panjang) membuat SELURUH dasbor bisa digeser ke kanan,
          termasuk topbar dan sidebar — bukan hanya halaman yang bersangkutan. */}
      <div className="min-w-0 lg:pl-72">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-background)]/95 px-3 backdrop-blur-sm pt-safe sm:px-6">
          <button
            className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--color-border)] text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface)] active:scale-[0.97] lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Buka menu"
            aria-expanded={sidebarOpen}
            aria-controls="silita-sidebar"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <div className="hidden text-sm text-[var(--color-text-secondary)] lg:block">
            Konten yang disimpan langsung tampil di{' '}
            <a
              href="https://tamalanreakec.makassarkota.go.id"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--color-primary)] hover:underline"
            >
              website publik
              <ExternalLinkIcon className="ml-0.5 inline-block h-3.5 w-3.5 align-[-2px]" />
            </a>
          </div>
          {user && (
            <div className="flex items-center gap-1.5 sm:gap-3">
              <NotificationBell />
              <button
                type="button"
                onClick={toggle}
                aria-label={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
                title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--color-border)] text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface)] active:scale-[0.97]"
              >
                {theme === 'dark' ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
              </button>
              <div className="hidden text-right leading-tight sm:block">
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">{user.name}</p>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
              <Avatar name={user.name} photoUrl={user.photo_url} size={36} />
            </div>
          )}
        </header>

        {/* `pb-24` di ponsel: menyisakan ruang untuk navigasi bawah, supaya
            tombol terakhir sebuah formulir tidak tertutup olehnya.

            `overflow-x: clip` DI SINI, bukan hanya pada <html>.

            Pada <html> saja ternyata belum cukup untuk ponsel. `clip` memang
            membuat halaman tidak bisa DIGULIR ke samping, tetapi area luapannya
            tetap ada — dan Chrome Android masih mengizinkan pengguna MENGGESER
            (pan) layar ke dalam area itu. Gejalanya persis seperti yang
            dilaporkan: satu halaman bisa digeser ke kanan sementara halaman lain
            tidak, topbar & navigasi bawah ikut terlihat meleset karena keduanya
            menempel pada layar, bukan pada halaman.

            Dipasang pada wadah isi, luapan apa pun dari dalam halaman berhenti
            di sini — tidak pernah sampai menjadi area yang bisa digeser. Ini
            BUKAN pengganti tata letak yang benar: isi yang memang lebar tetap
            harus diletakkan di dalam wadah `table-scroll` agar bisa digeser
            sendiri (lihat "KEBIJAKAN GULIR MENDATAR" di index.css), dan
            `?audit=1` pada alamat halaman menunjukkan elemen mana yang meluap.

            `clip`, bukan `hidden`: `hidden` mengubah elemen menjadi wadah gulir
            dan akan merusak `position: sticky` di dalamnya (mis. bilah Simpan).
            Sumbu tegak sengaja dibiarkan `visible`. */}
        <main className="mx-auto min-w-0 max-w-6xl overflow-x-clip px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:p-8 lg:pb-10">
          {/* `key` rute: memaksa animasi masuk terputar ulang setiap kali
              halaman berganti (elemen lama dilepas, yang baru dipasang). */}
          <div key={location.pathname} className="page-enter">
            <RouteBoundary>
              <Outlet />
            </RouteBoundary>
          </div>
        </main>
      </div>

      {/* Navigasi bawah — hanya ponsel. Menu lengkap dibuka lewat tombol ☰ di
          topbar (lihat tombol "Buka menu" di atas), bukan dari bar ini. */}
      <BottomNav />

      {/* Pengukur luapan mendatar — hanya tampil bila alamat memuat `?audit=1`,
          mis. /dashboard/kalender?audit=1. Dipakai untuk menemukan elemen yang
          membuat halaman bisa digeser ke samping PADA PERANGKAT pengguna. */}
      {new URLSearchParams(location.search).get('audit') === '1' && <OverflowAuditPanel />}
    </div>
  );
}

/**
 * AboutMenu — grup "Mengenai SILITA" pada footer sidebar. Tombol induk membuka/
 * menutup daftar submenu (collapse & hide); terbuka otomatis bila salah satu
 * rute anaknya sedang aktif.
 */
function AboutMenu({
  items,
  onNavigate,
  active,
}: {
  items: NavItem[];
  onNavigate: () => void;
  active: boolean;
}) {
  const [open, setOpen] = useState(active);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${active ? 'bg-white/[0.09] font-semibold text-white' : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
          }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${NAV_ACCENTS.about.dot}`} />
        <span className="flex-1 text-left">Mengenai SILITA</span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <div
        className={`grid transition-all duration-200 ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
      >
        <div className="overflow-hidden">
          <nav className="mt-1 ml-4 space-y-0.5 border-l border-white/10 pl-2">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition ${isActive ? 'bg-white/[0.09] font-semibold text-white' : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                  }`
                }
              >
                <span>{item.icon}</span> {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
