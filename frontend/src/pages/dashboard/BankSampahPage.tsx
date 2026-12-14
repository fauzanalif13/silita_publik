import { Link } from 'react-router-dom';
import BankSampahCard from '../../components/BankSampahCard';

/**
 * Halaman pengelolaan direktori Bank Sampah Unit (BSU).
 *
 * Submenu Berita tersendiri, dipisahkan dari Pemilahan Sampah: daftarnya
 * panjang (puluhan titik di 8 kelurahan) dan diperbarui jauh lebih sering
 * daripada panduan pemilahannya.
 */
export default function BankSampahPage() {
  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Bank Sampah</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Direktori titik Bank Sampah Unit (BSU) per kelurahan. Tampil pada halaman{' '}
          <Link to="/dashboard/berita" className="text-[var(--color-primary)] hover:underline">
            Berita
          </Link>{' '}
          website publik, di dalam bagian{' '}
          <Link
            to="/dashboard/berita/pemilahan-sampah"
            className="text-[var(--color-primary)] hover:underline"
          >
            Pemilahan Sampah
          </Link>
          .
        </p>
      </div>

      <BankSampahCard />
    </div>
  );
}
