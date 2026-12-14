import type { PemilahanSampahSetting } from '../types';

/**
 * Isi bawaan panduan Gerakan Pemilahan Sampah.
 *
 * Disarikan dari dua dokumen resmi:
 *   • Instruksi Wali Kota Makassar Nomor 1/TAHUN 2026 — Penghentian Praktik
 *     Pembuangan Sampah Terbuka (Open Dumping) di TPA Tamangapa sejak
 *     1 Agustus 2026.
 *   • Instruksi Wali Kota Makassar Nomor 3/TAHUN 2026 — Gerakan Pemilahan dan
 *     Pengolahan Sampah dari Sumber.
 *
 * Dipakai saat setting `pemilahan_sampah` belum pernah disimpan, sehingga
 * admin langsung melihat konten siap tayang dan tinggal menyuntingnya.
 * Nilai yang sama menjadi cadangan di
 * tamalanreakec_web/frontend/src/lib/pemilahanSampah.ts.
 */
export const DEFAULT_PEMILAHAN_SAMPAH: PemilahanSampahSetting = {
  title: 'Pemilahan Sampah',
  description:
    'Panduan resmi pemilahan sampah dari sumber di Kecamatan Tamalanrea: jenis sampah dan cara pengolahannya, kewajiban warga, serta daftar bank sampah di setiap kelurahan.',
  deadline_badge: 'Mulai 1 Agustus 2026',
  deadline_text:
    'TPA Tamangapa hanya menerima sampah residu. Sampah lainnya wajib dipilah dan diolah lebih dulu di Bank Sampah Unit (BSU), Bank Sampah Sektoral, TPS3R, atau TPST.',
  jenis: [
    {
      key: 'organik',
      label: 'Sampah Organik',
      description:
        'Sampah yang mudah terurai — berasal dari tumbuhan atau hewan dan dapat diurai oleh mikroorganisme.',
      examples: ['Sisa makanan', 'Serasah daun', 'Sisa sayur & buah'],
      handling:
        'Diolah mandiri di sumber: pengomposan, maggot Black Soldier Fly (BSF), eco enzyme, atau biopori.',
    },
    {
      key: 'anorganik',
      label: 'Sampah Anorganik',
      description:
        'Sampah dari bahan non-hayati, produk sintetis, atau hasil olahan tambang. Butuh puluhan hingga ratusan tahun untuk hancur di alam.',
      examples: ['Botol & kemasan plastik', 'Kertas & kardus', 'Kaleng, logam, kaca'],
      handling:
        'Yang bernilai ekonomi disetorkan ke Bank Sampah Unit, Bank Sampah Sektoral, TPS3R, atau offtaker (pembeli hasil daur ulang).',
    },
    {
      key: 'b3',
      label: 'Sampah B3',
      description:
        'Produk rumah tangga yang mengandung Bahan Berbahaya dan Beracun, bekas kemasannya, serta elektronik yang rusak atau tidak terpakai.',
      examples: ['Baterai & lampu bekas', 'Kemasan pembersih/pestisida', 'Elektronik rusak'],
      handling:
        'Diserahkan ke Tempat Penampungan Sementara Sampah Spesifik B3 (TPSSSS-B3) atau Depo Sampah Spesifik setempat.',
    },
    {
      key: 'residu',
      label: 'Sampah Residu',
      description:
        'Sampah yang tidak dapat didaur ulang secara teknis maupun ekonomis, dan bukan termasuk kategori B3/spesifik.',
      examples: ['Popok & pembalut sekali pakai', 'Puntung rokok', 'Styrofoam kotor'],
      handling:
        'Diwadahi terpisah untuk diangkut petugas kebersihan ke Tempat Pemrosesan Akhir (TPA). Hanya jenis inilah yang boleh masuk TPA Tamangapa.',
    },
  ],
  kewajiban_title: 'Kewajiban Warga, ASN, dan RT/RW',
  kewajiban: [
    'Menyediakan wadah sampah terpilah secara mandiri, minimal 3 kategori: organik, anorganik, dan residu.',
    'Menjadi nasabah aktif Bank Sampah Unit (BSU) di kantor atau wilayah masing-masing.',
    'Membentuk BSU di lingkungan masing-masing dan menunjuk koordinator pengelolanya.',
    'Mengolah sampah organik di sumber dengan teknologi tepat guna: maggot, pengomposan, eco enzyme, atau biopori.',
    'Menimbang sampah minimal sekali sepekan sebagai pemantauan pengelolaan mandiri.',
    'Melaporkan kegiatan bank sampah dan hasil penimbangan (kilogram) setiap bulan ke Dinas Lingkungan Hidup.',
    'Menerapkan prinsip 3R — Reduce, Reuse, Recycle — dalam kegiatan sehari-hari.',
  ],
  sanksi_title: 'Sanksi Pelanggaran',
  sanksi_text:
    'Pelanggaran dikenakan sanksi administratif hingga pidana sesuai peraturan perundang-undangan. Bagi pejabat, ASN, Non-ASN, dan Ketua RT/RW, pelanggaran juga memotong penilaian kinerja (e-Kinerja) dan memengaruhi evaluasi insentif.',
  dasar_hukum: [
    'Undang-Undang Nomor 18 Tahun 2008 tentang Pengelolaan Sampah.',
    'Keputusan Menteri Lingkungan Hidup/Kepala Badan Pengendalian Lingkungan Hidup RI Nomor 1262 Tahun 2026 tentang Penerapan Sanksi Administratif berupa Paksaan Pemerintah Penghentian Pengelolaan Sampah Sistem Open Dumping pada TPA Tamangapa.',
    'Instruksi Wali Kota Makassar Nomor 1/TAHUN 2026 tentang Penghentian Praktik Pembuangan Sampah Terbuka (Open Dumping) di TPA Tamangapa Dimulai Sejak 1 Agustus 2026.',
    'Instruksi Wali Kota Makassar Nomor 3/TAHUN 2026 tentang Gerakan Pemilahan dan Pengolahan Sampah dari Sumber.',
    'Surat Edaran Wali Kota Makassar Nomor 271/TAHUN 2025 tentang Pembentukan Bank Sampah dan Pelaksanaan Pemilahan Sampah.',
    'Surat Edaran Wali Kota Makassar Nomor 19/TAHUN 2026 tentang Penghentian Praktik Open Dumping di TPA Tamangapa dan Pengelolaan Sampah dari Sumber yang Ramah Lingkungan.',
  ],
  // Kosong secara bawaan — admin mengunggah PDF-nya lewat CMS ini.
  dokumen: [
    { label: 'Instruksi Wali Kota Nomor 1 Tahun 2026 — Penghentian Open Dumping', url: '' },
    { label: 'Instruksi Wali Kota Nomor 3 Tahun 2026 — Gerakan Pemilahan Sampah', url: '' },
  ],
};
