import type { FaqSetting } from '../types';

/**
 * Isi bawaan halaman Tanya Jawab (FAQ) — dipakai saat setting `faq` belum
 * pernah disimpan admin.
 *
 * MENGAPA HALAMAN INI ADA (penting saat menyunting isinya):
 * Mayoritas pencarian warga di Google berbentuk PERTANYAAN LENGKAP, mis.
 * "kecamatan tamalanrea buka jam berapa". Halaman yang memuat pertanyaan itu
 * secara harfiah jauh lebih mudah dicocokkan Google daripada halaman yang
 * hanya menampilkan tabel jam kerja.
 *
 * ATURAN MENULIS JAWABAN — mohon dipertahankan:
 *   1. Kalimat PERTAMA harus sudah menjawab tuntas. Google mengutip bagian
 *      awal jawaban sebagai "featured snippet" (kotak jawaban di ATAS hasil
 *      pencarian nomor 1). Jawaban yang dibuka dengan basa-basi kehilangan
 *      peluang itu.
 *   2. Panjang ideal 40–70 kata. Lebih panjang akan terpotong.
 *   3. Sebut "Kecamatan Tamalanrea" secara wajar di dalam jawaban, bukan
 *      dipaksakan berulang.
 *
 * Nilai yang sama menjadi cadangan di tamalanreakec_web/frontend/src/lib/faq.ts
 * sehingga halaman publik tidak pernah kosong bila backend tak terjangkau.
 * Bila daftar ini diubah, samakan juga berkas tersebut.
 */
export const DEFAULT_FAQ: FaqSetting = {
  title: 'Tanya Jawab',
  description:
    'Jawaban atas pertanyaan yang paling sering diajukan warga mengenai pelayanan, wilayah, dan kontak Kecamatan Tamalanrea, Kota Makassar.',
  items: [
    /* ----------------------------- Lokasi & Jam ---------------------------- */
    {
      category: 'Lokasi & Jam',
      order_no: 1,
      question: 'Di mana alamat Kantor Kecamatan Tamalanrea?',
      answer:
        'Kantor Kecamatan Tamalanrea berada di Jl. Perintis Kemerdekaan KM. 10, Kelurahan Tamalanrea, Kota Makassar, Sulawesi Selatan 90245. Lokasinya berada di jalur utama Perintis Kemerdekaan, berdekatan dengan kawasan kampus Universitas Hasanuddin, dan dapat dijangkau angkutan kota maupun kendaraan pribadi.',
    },
    {
      category: 'Lokasi & Jam',
      order_no: 2,
      question: 'Kecamatan Tamalanrea buka jam berapa?',
      answer:
        'Jam pelayanan Kecamatan Tamalanrea adalah Senin sampai Kamis pukul 08.00–16.00 WITA dan Jumat pukul 08.00–16.30 WITA. Kantor tutup pada Sabtu, Minggu, dan hari libur nasional. Disarankan datang sebelum pukul 15.00 agar proses berkas dapat diselesaikan pada hari yang sama.',
    },
    {
      category: 'Lokasi & Jam',
      order_no: 3,
      question: 'Apakah pelayanan di Kecamatan Tamalanrea dipungut biaya?',
      answer:
        'Tidak. Seluruh pelayanan administrasi di Kantor Kecamatan Tamalanrea tidak dipungut biaya alias gratis. Bila ada pihak yang meminta pembayaran di luar ketentuan resmi, warga dapat melaporkannya melalui kanal pengaduan resmi kecamatan.',
    },

    /* -------------------------------- Layanan ----------------------------- */
    {
      category: 'Layanan',
      order_no: 1,
      question: 'Apa saja layanan yang tersedia di Kecamatan Tamalanrea?',
      answer:
        'Kecamatan Tamalanrea melayani penerbitan surat keterangan dan rekomendasi, legalisasi dokumen, layanan administrasi kependudukan seperti pengurusan KTP dan Kartu Keluarga, pengantar akta kelahiran, serta rekomendasi perizinan tingkat kecamatan. Daftar lengkap beserta persyaratan dan estimasi waktu tersedia di halaman Layanan.',
    },
    {
      category: 'Layanan',
      order_no: 2,
      question: 'Berapa lama pengurusan surat di Kecamatan Tamalanrea?',
      answer:
        'Sebagian besar surat keterangan dan rekomendasi di Kecamatan Tamalanrea selesai dalam 1 sampai 3 hari kerja, terhitung sejak persyaratan diterima lengkap. Beberapa layanan sederhana dapat selesai pada hari yang sama. Estimasi waktu tiap jenis layanan dicantumkan pada halaman Layanan.',
    },
    {
      category: 'Layanan',
      order_no: 3,
      question: 'Apa syarat mengurus surat keterangan di Kecamatan Tamalanrea?',
      answer:
        'Syarat umumnya adalah fotokopi KTP, fotokopi Kartu Keluarga, dan surat pengantar dari kelurahan tempat domisili. Beberapa layanan memerlukan dokumen tambahan sesuai jenis keperluan. Persyaratan rinci per layanan dapat dilihat di halaman Layanan agar warga tidak perlu datang dua kali.',
    },
    {
      category: 'Layanan',
      order_no: 4,
      question: 'Urusan apa yang harus lewat kelurahan, bukan kecamatan?',
      answer:
        'Surat pengantar, surat keterangan domisili, surat keterangan tidak mampu, dan pengantar administrasi kependudukan diurus terlebih dahulu di kantor kelurahan tempat warga berdomisili. Kecamatan Tamalanrea memproses tahap lanjutan seperti legalisasi, rekomendasi, dan pengesahan tingkat kecamatan.',
    },
    {
      category: 'Layanan',
      order_no: 5,
      question: 'Bagaimana cara memantau status berkas pelayanan?',
      answer:
        'Status berkas dapat dipantau melalui Portal Layanan Kecamatan Tamalanrea di pelayanan.tamalanreakec.makassarkota.go.id. Warga juga dapat menanyakan progres berkas melalui layanan WhatsApp Jelita pada jam kerja.',
    },

    /* -------------------------------- Wilayah ----------------------------- */
    {
      category: 'Wilayah',
      order_no: 1,
      question: 'Ada berapa kelurahan di Kecamatan Tamalanrea?',
      answer:
        'Kecamatan Tamalanrea terdiri dari 8 kelurahan, yaitu Tamalanrea, Tamalanrea Indah, Tamalanrea Jaya, Buntusu, Kapasa, Kapasa Raya, Bira, dan Parangloe. Masing-masing kelurahan memiliki kantor pelayanan tersendiri dengan alamat dan kontak yang dapat dilihat pada halaman profil kecamatan.',
    },
    {
      category: 'Wilayah',
      order_no: 2,
      question: 'Berapa luas wilayah Kecamatan Tamalanrea?',
      answer:
        'Luas wilayah Kecamatan Tamalanrea adalah 31,84 km², menjadikannya salah satu kecamatan terluas di Kota Makassar. Wilayahnya terletak di bagian utara kota, berbatasan dengan Kecamatan Biringkanaya di sebelah utara dan timur, Kecamatan Panakkukang di selatan, serta Selat Makassar di sebelah barat.',
    },
    {
      category: 'Wilayah',
      order_no: 3,
      question: 'Apa kode pos Kecamatan Tamalanrea?',
      answer:
        'Kode pos di wilayah Kecamatan Tamalanrea berkisar antara 90241 hingga 90245. Kelurahan Tamalanrea, Tamalanrea Indah, dan Tamalanrea Jaya menggunakan 90245; Kapasa, Kapasa Raya, dan Parangloe menggunakan 90241; sedangkan Bira menggunakan 90244.',
    },
    {
      category: 'Wilayah',
      order_no: 4,
      question: 'Apa arti nama Tamalanrea?',
      answer:
        'Dalam bahasa Makassar, "Tamalanrea" berarti "tidak pernah lelah". Nama ini diberikan oleh Dg. Nuntung yang saat itu menjabat sebagai Camat Biringkanaya. Kecamatan Tamalanrea sendiri terbentuk pada tahun 1998 sebagai hasil pemekaran wilayah Kecamatan Biringkanaya.',
    },
    {
      category: 'Wilayah',
      order_no: 5,
      question: 'Siapa Camat Tamalanrea saat ini?',
      answer:
        'Camat Tamalanrea saat ini adalah Andi Patiroi, SH, M.H. Struktur organisasi lengkap Kecamatan Tamalanrea — mulai dari Sekretaris Camat, Kepala Sub-bagian, para Kepala Seksi, hingga 8 Lurah di wilayah kecamatan — dapat dilihat pada halaman Profil.',
    },

    /* --------------------------------- Kontak ----------------------------- */
    {
      category: 'Kontak',
      order_no: 1,
      question: 'Bagaimana cara menghubungi Kecamatan Tamalanrea?',
      answer:
        'Kecamatan Tamalanrea dapat dihubungi melalui WhatsApp Jelita di nomor +62 821-8869-097 atau email resmi kecamatan.tamalanreaa@gmail.com. Informasi dan pengumuman resmi juga dipublikasikan melalui akun Instagram @kecamatantamalanrea serta halaman Berita di situs ini.',
    },
    {
      category: 'Kontak',
      order_no: 2,
      question: 'Bagaimana cara menyampaikan pengaduan atau saran pelayanan?',
      answer:
        'Pengaduan dan saran mengenai pelayanan dapat disampaikan melalui WhatsApp Jelita, email resmi kecamatan, atau langsung di loket pelayanan Kantor Kecamatan Tamalanrea. Setiap masukan warga menjadi bahan evaluasi dalam Survei Kepuasan Masyarakat (SKM) yang hasilnya dipublikasikan secara terbuka.',
    },
  ],
};
