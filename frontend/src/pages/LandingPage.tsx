import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';
import { ExternalLinkIcon, Icon } from '../components/icons';

/**
 * Landing page publik SILITA — tampil saat mengakses
 * silita.tamalanreakec.makassarkota.go.id tanpa login.
 */
export default function LandingPage() {
  const { user } = useAuth();

  const features = [
    {
      icon: 'newspaper' as const,
      title: 'Kelola Berita & Pengumuman',
      desc: 'Terbitkan berita dan pengumuman yang langsung tampil di website resmi Kecamatan Tamalanrea.',
    },
    {
      icon: 'building' as const,
      title: 'Profil & Struktur Organisasi',
      desc: 'Perbarui visi-misi serta bagan struktur organisasi kecamatan secara mandiri.',
    },
    {
      icon: 'clipboard' as const,
      title: 'Katalog Layanan',
      desc: 'Kelola jenis layanan, persyaratan, dan estimasi waktu untuk informasi warga.',
    },
    {
      icon: 'shield' as const,
      title: 'Akses Berbasis Peran',
      desc: 'Superadmin, Admin Website, Atasan, hingga Staff — setiap peran punya hak akses masing-masing.',
    },
  ];

  return (
    <div className="min-h-[100svh] bg-[var(--color-surface)] px-safe pb-safe font-sans text-[var(--color-text-primary)]">
      {/* Navbar — solid (light: cerah, dark: gelap), tanpa transparansi */}
      <header className="fixed top-0 z-50 w-full border-b border-slate-200 bg-white pt-safe shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4 group">
            <div className="w-12 h-12 rounded-2xl bg-white shadow-sm border border-slate-100 flex items-center justify-center p-1 transition-transform group-hover:scale-105">
              <img src="/icons/logo-kct-256.png" alt="Logo Kecamatan Tamalanrea" className="w-full h-full object-contain" />
            </div>
            <div className="leading-tight">
              <p className="font-extrabold text-xl text-[var(--color-primary)] tracking-tight">SILITA</p>
              <p className="text-xs text-[var(--color-text-secondary)] hidden sm:block font-medium">
                Sistem Informasi Internal Lingkup Tamalanrea
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link
              to={user ? '/dashboard' : '/login'}
              className="gradient-accent text-white text-sm font-bold px-6 py-2.5 rounded-xl shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 hover:-translate-y-0.5 transition-all duration-300"
            >
              {user ? 'Buka Dashboard' : 'Login Staff'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 overflow-hidden gradient-navy">
        <div className="absolute top-1/4 left-0 w-96 h-96 bg-blue-500 rounded-full mix-blend-overlay filter blur-[100px] opacity-40 animate-pulse"></div>
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-amber-500 rounded-full mix-blend-overlay filter blur-[120px] opacity-30"></div>
        
        <div className="relative max-w-7xl mx-auto px-6 text-center z-10">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-5 py-2 text-sm font-semibold text-white/90 mb-8 shadow-xl">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
            </span>
            Khusus aparatur internal Kecamatan Tamalanrea
          </div>
          
          <h1 className="text-5xl sm:text-7xl font-black tracking-tight leading-[1.1] max-w-5xl mx-auto text-white drop-shadow-md">
            Sistem Informasi Internal <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-amber-500">
              Lingkup Tamalanrea
            </span>
          </h1>
          
          <p className="mt-8 text-white/80 max-w-2xl mx-auto text-lg sm:text-xl leading-relaxed font-light">
            Satu pintu bagi aparatur Kecamatan Tamalanrea untuk mengelola konten website resmi,
            informasi layanan, dan administrasi internal — cepat, aman, dan terpusat.
          </p>
          
          <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to={user ? '/dashboard' : '/login'}
              className="gradient-accent text-white font-bold text-lg px-8 py-4 rounded-2xl shadow-xl shadow-amber-500/20 hover:shadow-amber-500/40 hover:-translate-y-1 transition-all duration-300 w-full sm:w-auto"
            >
              {user ? 'Buka Dashboard' : 'Login Staff Sekarang'}
            </Link>
            <a
              href="https://tamalanreakec.makassarkota.go.id"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white/10 backdrop-blur-md border border-white/20 text-white font-semibold text-lg px-8 py-4 rounded-2xl hover:bg-white/20 hover:-translate-y-1 transition-all duration-300 w-full sm:w-auto flex items-center justify-center gap-2"
            >
              Website Publik
              <ExternalLinkIcon className="h-5 w-5" />
            </a>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="max-w-7xl mx-auto px-6 py-24 relative z-20 -mt-10">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
            Apa yang bisa dilakukan di SILITA?
          </h2>
          <p className="text-[var(--color-text-secondary)] mt-4 text-lg font-medium">
            Mendukung digitalisasi pelayanan dan administrasi tamalanreakec.makassarkota.go.id
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((f, i) => (
            <div
              key={f.title}
              className="group bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-8 shadow-xl shadow-slate-200/40 dark:shadow-none hover:-translate-y-2 hover:shadow-2xl hover:shadow-slate-300/50 dark:hover:shadow-slate-900/50 transition-all duration-300"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-[var(--color-primary)] transition-all duration-300 group-hover:scale-110 group-hover:bg-indigo-100 dark:bg-slate-700 dark:text-indigo-300 dark:group-hover:bg-slate-600">
                <Icon name={f.icon} className="h-7 w-7" />
              </div>
              <h3 className="text-xl font-bold text-[var(--color-text-primary)] mb-3 leading-tight">{f.title}</h3>
              <p className="text-[var(--color-text-secondary)] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-white dark:bg-slate-900 mt-12">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-[var(--color-text-secondary)] font-medium">
          <div className="flex items-center gap-3">
            <img src="/icons/logo-kct-256.png" alt="Logo Makassar" className="w-8 h-8 opacity-70 grayscale" />
            <p>© {new Date().getFullYear()} Kecamatan Tamalanrea, Kota Makassar</p>
          </div>
          <p className="bg-slate-100 dark:bg-slate-800 px-4 py-2 rounded-full">
            SILITA — Sistem Informasi Internal Lingkup Tamalanrea
          </p>
        </div>
      </footer>
    </div>
  );
}
