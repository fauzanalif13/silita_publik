// ============================================================================
// PanduanTopicNav — pilihan cepat 4 topik Panduan & Dasar Hukum, ditampilkan
// di atas tiap sub-halaman. Sidebar sudah menyediakan submenu yang sama;
// kartu ini memudahkan pindah topik tanpa harus kembali membuka sidebar,
// terutama di layar sempit / setelah sidebar mobile tertutup otomatis.
// ============================================================================

import { NavLink } from 'react-router-dom';

export const PANDUAN_TOPICS = [
  {
    to: '/dashboard/surat/panduan/alur-arsip',
    label: 'Alur Daur Hidup Arsip',
    desc: 'Kapan arsip pindah Aktif → Inaktif → Musnah/Serah',
  },
  {
    to: '/dashboard/surat/panduan/klasifikasi-penomoran',
    label: 'Surat Edaran Klasifikasi & Penomoran',
    desc: 'Kode klasifikasi SE 2026 & format nomor naskah dinas',
  },
  {
    to: '/dashboard/surat/panduan/fitur-surat',
    label: 'Fitur Surat SILITA',
    desc: 'Registrasi, rekognisi otomatis, pengumuman & agenda, disposisi, kategori',
  },
  {
    to: '/dashboard/surat/panduan/audit',
    label: 'Audit Kearsipan (ASKI)',
    desc: 'Menilai Unit Pengolah & Unit Kearsipan, rekognisi otomatis butir',
  },
] as const;

export default function PanduanTopicNav() {
  return (
    <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2" aria-label="Topik panduan">
      {PANDUAN_TOPICS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          className={({ isActive }) =>
            `rounded-xl border px-3.5 py-2.5 text-left transition ${
              isActive
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]'
                : 'border-[var(--color-border)] hover:bg-[var(--color-surface)]'
            }`
          }
        >
          <p className="text-sm font-bold text-[var(--color-text-primary)]">{t.label}</p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-snug">{t.desc}</p>
        </NavLink>
      ))}
    </nav>
  );
}
