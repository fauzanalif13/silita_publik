import type { SkmSetting } from '../types';

/**
 * Isi bawaan laporan Survei Kepuasan Masyarakat — dipakai saat setting `skm`
 * belum pernah disimpan. Angka di bawah adalah laporan Semester II 2025 yang
 * sebelumnya tertanam langsung di kode website publik.
 *
 * Nilai yang sama menjadi cadangan di tamalanreakec_web/frontend/src/lib/skm.ts.
 */
export const DEFAULT_SKM: SkmSetting = {
  title: 'Survei Kepuasan Masyarakat (SKM)',
  description:
    'Laporan hasil evaluasi kualitas pelayanan publik di Kecamatan Tamalanrea berdasarkan umpan balik langsung dari masyarakat.',
  report_title: 'Laporan Semester II Tahun 2025',
  report_body:
    'Pelaksanaan Survei Kepuasan Masyarakat (SKM) periode Agustus - Oktober 2025 ini bertujuan untuk mengukur tingkat kepuasan masyarakat terhadap berbagai jenis layanan di Kecamatan Tamalanrea. Survei ini melibatkan {responden} responden.',
  nilai_konversi: '90.25',
  nilai_indeks: '3.61',
  mutu: 'Sangat Baik',
  responden: '281',
  unsur_tertinggi: [
    'Biaya/Tarif (Gratis)',
    'Penanganan Pengaduan, Saran, Masukan',
    'Perilaku Pelaksana',
  ],
  unsur_terendah: ['Sistem, Mekanisme & Prosedur', 'Waktu Penyelesaian', 'Persyaratan'],
  pdf_url: '',
};
