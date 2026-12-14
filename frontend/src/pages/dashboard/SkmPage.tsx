import { Link } from 'react-router-dom';
import SkmCard from '../../components/SkmCard';

/**
 * Halaman pengelolaan Survei Kepuasan Masyarakat (SKM).
 *
 * Berdiri sendiri sebagai submenu Berita — sebelumnya menempel di bawah daftar
 * berita sehingga admin harus menggulir jauh untuk menemukannya.
 */
export default function SkmPage() {
  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
          Survei Kepuasan Masyarakat (SKM)
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Laporan hasil survei kepuasan pelayanan publik. Tampil pada halaman{' '}
          <Link to="/dashboard/berita" className="text-[var(--color-primary)] hover:underline">
            Berita
          </Link>{' '}
          website publik, di bagian “Survei Kepuasan Masyarakat”.
        </p>
      </div>

      <SkmCard />
    </div>
  );
}
