// ============================================================================
// Konten default Standar Pelayanan Kecamatan Tamalanrea 2026.
// Dipakai sebagai nilai awal di dashboard (dan fallback bila belum ada data
// tersimpan). Sumber: Lampiran Keputusan Camat Tamalanrea No.
// 800/48/S.KEP/KCT/VI/2026 tanggal 2 Juni 2026.
// ============================================================================

import type { StandarPelayananService, StandarPelayananSetting } from '../types';

// --- Komponen manufacturing yang sama untuk semua layanan ---
const KOMPETENSI = [
  'Memahami dengan baik kegiatan yang harus dilakukan dalam menunjang tugas',
  'Memahami dengan baik ketentuan yang berlaku dalam pelaksanaan kegiatan',
  'Mampu berkoordinasi dengan baik',
];

const PENGAWASAN = [
  'Kegiatan Monitoring dan Evaluasi melalui Rapat Koordinasi',
  'Kegiatan diaudit Mutu Internal ISO 9001:2015',
  'Kegiatan Tinjauan Manajemen',
];

const SARANA = ['Agenda Kerja', 'Komputer', 'ATK', 'Printer', 'Blanko', 'Free Wifi', 'Almari / Rak Arsip'];

const JAMINAN_PELAYANAN = ['Kode Etik', 'Maklumat Pelayanan'];

const JAMINAN_KEAMANAN = [
  'Tersimpannya dokumen di data base',
  'Terbackupnya dokumen pada Aplikasi',
  'Backup data secara berkala 1 bulan sekali',
  'Ruang Arsip yang sesuai standar kearsipan',
  'e-Arsip',
];

const PENGADUAN = [
  'Layanan Pengaduan QR Code',
  'Website: https://tamalanreakec.makassarkota.go.id',
  'Instagram: kecamatantamalanrea',
  'Melalui surat yang ditujukan kepada Camat Tamalanrea',
  'Lontara+',
];

const EVALUASI_360 = [
  'e-Kinerja',
  'Evaluasi kinerja 360 derajat',
  'Dilakukan penilaian SKM 1 (satu) kali dalam setahun',
];

const PERWALI_63 =
  'Peraturan Walikota Makassar Nomor 63 Tahun 2019 tentang Pedoman Penyusunan, Standar Pelayanan dan Maklumat Pelayanan di Lingkup Pemerintah Kota Makassar';

/** Bangun satu layanan dengan komponen manufacturing bersama sebagai default. */
function make(
  base: Pick<
    StandarPelayananService,
    'id' | 'title' | 'persyaratan' | 'prosedur' | 'jangka_waktu' | 'produk' | 'dasar_hukum'
  > &
    Partial<StandarPelayananService>,
): StandarPelayananService {
  return {
    biaya: 'Gratis',
    pengaduan: PENGADUAN,
    kompetensi: KOMPETENSI,
    pengawasan: PENGAWASAN,
    sarana: SARANA,
    jumlah_pelaksana: '3 (Tiga) orang',
    jaminan_pelayanan: JAMINAN_PELAYANAN,
    jaminan_keamanan: JAMINAN_KEAMANAN,
    evaluasi: EVALUASI_360,
    ...base,
  };
}

export const DEFAULT_STANDAR_PELAYANAN: StandarPelayananSetting = {
  keputusan:
    'Lampiran Keputusan Camat Tamalanrea Nomor 800/48/S.KEP/KCT/VI/2026 tanggal 2 Juni 2026 tentang Standar Pelayanan Kecamatan Tamalanrea.',
  intro:
    'Standar Pelayanan pada Kecamatan Tamalanrea disusun sebagai jaminan mutu dan kepastian bagi warga dalam memperoleh pelayanan yang cepat, transparan, dan akuntabel.',
  pdf_url: '/standar-pelayanan-tamalanrea-2026.pdf',
  services: [
    make({
      id: 'pindah-datang',
      title: 'Surat Keterangan Pindah Datang',
      persyaratan: [
        'Surat Pengantar Ketua RT dan RW',
        'Kartu Keluarga (KK)',
        'Kartu Tanda Penduduk (KTP) bagi yang wajib KTP',
        'Pas Foto 2 lembar ukuran 3 x 4 cm berwarna',
        'Bukti Pelunasan PBB Tahun Terakhir',
      ],
      prosedur: [
        'Pemohon membawa berkas yang telah disyaratkan ke Kantor Lurah',
        'Pemohon mengisi formulir Permohonan Pindah/Datang dengan benar dan menandatanganinya',
        'Petugas Kelurahan melakukan verifikasi dan validasi data',
        'Lurah/pejabat yang berwenang menandatangani Formulir Pindah/Datang',
        'Petugas Kelurahan melakukan pencatatan/registrasi',
        'Pemohon membawa formulir ke Kantor Camat/Dinas Kependudukan dan Capil untuk proses selanjutnya',
      ],
      jangka_waktu: '10 menit jika persyaratan lengkap',
      produk: 'Formulir Surat Keterangan Pindah Datang / F-1.08',
      dasar_hukum: [
        'Undang-Undang Nomor 25 Tahun 2009 tentang Pelayanan Publik',
        'Peraturan Pemerintah Nomor 37 Tahun 2007 tentang Aturan Pelaksanaan Undang-Undang Nomor 23 Tahun 2006 tentang Administrasi Kependudukan',
        'Peraturan Presiden RI Nomor 25 Tahun 2008 tentang Persyaratan Tata Cara Pendaftaran Penduduk dan Pencatatan Sipil',
        PERWALI_63,
      ],
      evaluasi: ['e-Kinerja', 'SKM berbasis QR Code', 'Dilakukan penilaian SKM 1 (satu) kali dalam setahun'],
    }),
    make({
      id: 'kewarisan',
      title: 'Keterangan Kewarisan',
      persyaratan: [
        'Kartu Tanda Penduduk (KTP) masing-masing ahli waris',
        'Copy Kartu Keluarga',
        'Lampiran Surat Keterangan Ahli Waris',
        'Surat Kematian Pewaris',
        'Surat Pernyataan bagi anak tunggal',
        'Bukti Pelunasan PBB Tahun Terakhir',
        'Copy Surat Nikah',
      ],
      prosedur: [
        'Pemohon membawa berkas yang telah disyaratkan ke Kantor Lurah',
        'Petugas Kelurahan melakukan verifikasi dan validasi data',
        'Petugas Kelurahan membuat Surat Pernyataan Ahli Waris',
        'Para ahli waris menandatangani Surat Pernyataan Ahli Waris',
        'Saksi (Imam/Rohaniwan/Ketua RT/RW) menandatangani Surat Pernyataan Ahli Waris',
        'Lurah menandatangani Surat Pernyataan Ahli Waris',
        'Petugas Kelurahan melakukan pencatatan/registrasi',
        'Ahli Waris membawa Surat Pernyataan Ahli Waris ke Kantor Camat untuk ditandatangani Camat',
      ],
      jangka_waktu: '5 (Lima) Menit',
      produk: 'Rekomendasi Keterangan Kewarisan',
      dasar_hukum: [
        'Peraturan Pemerintah Nomor 18 Tahun 2016 tentang Perangkat Daerah',
        'Peraturan Daerah Kota Makassar Nomor 8 Tahun 2016 tentang Pembentukan dan Susunan Perangkat Daerah',
        'Peraturan Walikota Makassar Nomor 115 Tahun 2016 tentang Kedudukan, Susunan Organisasi, Tugas dan Fungsi Serta Tata Kerja Kelurahan',
        PERWALI_63,
      ],
    }),
    make({
      id: 'pengesahan-umum',
      title: 'Pengesahan Umum',
      persyaratan: [
        'Surat Pengantar Ketua RT dan RW',
        'Asli Dokumen yang akan disahkan/dilegalisir',
        'Bukti Pelunasan PBB Tahun Terakhir',
      ],
      prosedur: [
        'Pemohon membawa berkas yang telah disyaratkan ke Kantor Lurah',
        'Petugas Kelurahan melakukan verifikasi dan validasi data',
        'Petugas Kelurahan membubuhkan/menulis tanda pengesahan/legalisir',
        'Lurah/Pejabat yang berwenang menandatangani dokumen pengesahan/legalisir',
        'Petugas Kelurahan melakukan pencatatan/registrasi',
      ],
      jangka_waktu: '5 (Lima) Menit',
      produk: 'Rekomendasi Pengesahan Umum',
      dasar_hukum: [
        'Peraturan Daerah Kota Makassar Nomor 8 Tahun 2016 tentang Pembentukan dan Susunan Perangkat Daerah',
        'Peraturan Walikota Makassar Nomor 115 Tahun 2016 tentang Kedudukan, Susunan Organisasi, Tugas dan Fungsi Serta Tata Kerja Kelurahan',
        PERWALI_63,
      ],
    }),
    make({
      id: 'rekomendasi-penelitian',
      title: 'Rekomendasi Penelitian',
      persyaratan: [
        'Membawa Izin Penelitian dari Badan Kesbangpol Kota Makassar',
        'Membawa Surat Izin Penelitian dari Sekolah/Kampus',
      ],
      prosedur: [
        'Pemohon membawa berkas yang telah disyaratkan ke Kantor Camat',
        'Petugas Kecamatan melakukan verifikasi dan validasi data',
        'Camat/pejabat yang berwenang menandatangani Rekomendasi izin penelitian',
        'Petugas Kecamatan melakukan pencatatan/registrasi',
        'Pemohon membawa Rekomendasi Penelitian ke instansi terkait untuk proses selanjutnya',
      ],
      jangka_waktu: '5 (Lima) Menit',
      produk: 'Rekomendasi Penelitian',
      dasar_hukum: [
        'Surat Kepala Dinas Penanaman Modal dan Pelayanan Terpadu Satu Pintu Provinsi Sulsel Nomor 070/896/SKP/SB/DPMPTSP/2023',
        'Rekomendasi Teknis Badan Kesatuan Bangsa dan Politik Kota Makassar Nomor 899/SKP/SB/BKBP/12/2023',
        PERWALI_63,
      ],
    }),
    make({
      id: 'jual-beli-akta-tanah',
      title: 'Jual Beli Akta Tanah',
      persyaratan: [
        'Kartu Tanda Penduduk (KTP) masing-masing pihak',
        'Alas Hak atas tanah/bangunan Pihak Pertama (Penjual/Pemberi hibah)',
        'Surat Pernyataan Bebas Sengketa atas tanah dan bangunan',
        'Surat Pernyataan Penguasaan Fisik',
        'SPPT PBB Tahun Terakhir',
        'Bukti Pelunasan PBB Tahun Terakhir',
        'Pelunasan BPHTB jika syarat pengenaan terpenuhi',
      ],
      prosedur: [
        'Pemohon membawa berkas yang telah disyaratkan ke Kantor Camat/PPATS',
        'Petugas Kecamatan melakukan verifikasi dan validasi data',
        'Petugas Kecamatan melakukan peninjauan lokasi/pengukuran (bisa ditiadakan apabila dianggap cukup)',
        'Petugas Kecamatan membuat/mencetak Akta',
        'Masing-masing pihak menandatangani Akta yang telah dicetak di depan PPATS',
        'Masing-masing saksi menandatangani Akta yang telah dicetak di depan PPATS',
        'Camat selaku PPATS menandatangani Akta',
        'Petugas Kecamatan melakukan pencatatan/registrasi',
      ],
      jangka_waktu: '5 (Lima) Menit',
      produk: 'Rekomendasi Jual Beli Akta Tanah',
      dasar_hukum: [
        'Peraturan Pemerintah Nomor 37 Tahun 1998',
        'Peraturan Pemerintah Nomor 24 Tahun 2016',
        PERWALI_63,
      ],
    }),
  ],
};
