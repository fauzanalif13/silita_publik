import { Link } from 'react-router-dom';
import PemilahanSampahCard from '../../components/PemilahanSampahCard';

/**
 * Halaman pengelolaan panduan Gerakan Pemilahan Sampah.
 *
 * Berdiri sendiri sebagai submenu Berita — isinya cukup panjang (empat jenis
 * sampah, kewajiban, sanksi, dasar hukum, lampiran) sehingga tidak nyaman bila
 * menumpuk di bawah daftar berita.
 */
export default function PemilahanSampahPage() {
  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
          Pemilahan Sampah
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Panduan Gerakan Pemilahan dan Pengolahan Sampah dari Sumber. Tampil pada halaman{' '}
          <Link to="/dashboard/berita" className="text-[var(--color-primary)] hover:underline">
            Berita
          </Link>{' '}
          website publik, di bagian “Pemilahan Sampah”.
        </p>
      </div>

      <PemilahanSampahCard />
    </div>
  );
}
