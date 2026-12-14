// ============================================================================
// panduanData — dasar hukum & tutorial fitur Persuratan/Kearsipan.
// Dipecah per topik (lihat PanduanTopicNav) agar tiap sub-halaman "Panduan &
// Dasar Hukum" hanya memuat tutorial yang relevan dengan topiknya — user
// tidak perlu menggulir seluruh panduan untuk mencari satu fitur.
// Konten statis (tanpa API) agar selalu tersedia sebagai rujukan admin.
// ============================================================================

export interface DasarHukum {
  label: string;
  url: string;
}

export interface Tutorial {
  title: string;
  menu: string; // lokasi menu di dashboard
  steps: string[];
  dasarHukum: DasarHukum[];
}

// Tautan resmi yang dipakai berulang di seluruh sub-halaman Panduan.
export const LINK = {
  uu43: { label: 'UU No. 43 Tahun 2009 tentang Kearsipan', url: 'https://peraturan.bpk.go.id/Details/38788/uu-no-43-tahun-2009' },
  pp28: { label: 'PP No. 28 Tahun 2012 — Pelaksanaan UU Kearsipan', url: 'https://peraturan.bpk.go.id/Details/5240/pp-no-28-tahun-2012' },
  peranri5: { label: 'Peraturan ANRI No. 5 Tahun 2021 — Pedoman Umum Tata Naskah Dinas', url: 'https://peraturan.bpk.go.id/Details/173489/peraturan-anri-no-5-tahun-2021' },
  permendagri1: { label: 'Permendagri No. 1 Tahun 2023 — Tata Naskah Dinas Pemda', url: 'https://peraturan.bpk.go.id/Details/245536/permendagri-no-1-tahun-2023' },
  permendagri20: { label: 'Permendagri No. 20 Tahun 2024 — JRA & Klasifikasi Keamanan Akses Arsip', url: 'https://peraturan.bpk.go.id/Search?keywords=permendagri%20nomor%2020%20tahun%202024&tentang=&nomor=20' },
  permendagri83: { label: 'Permendagri No. 83 Tahun 2022 — Kode Klasifikasi Arsip Kemendagri & Pemda', url: 'https://peraturan.bpk.go.id/Search?keywords=permendagri%2083%20tahun%202022' },
  perka19: { label: 'Perka ANRI No. 19 Tahun 2012 — Pedoman Penyusunan Klasifikasi Arsip', url: 'https://jdih.anri.go.id/peraturan' },
  se2026: { label: 'SE Setda Kota Makassar No. 000.5.1/1/DK/I/2026 — Kode Klasifikasi & Penomoran Naskah Dinas (JDIH Kota Makassar)', url: 'https://jdih.makassarkota.go.id/produk-hukum/peraturan' },
  perwali16: { label: 'Perwali Makassar No. 16 Tahun 2017 — Standarisasi Penomoran Naskah Dinas', url: 'https://jdih.makassarkota.go.id/produk-hukum/peraturan' },
  perda8: { label: 'Perda Kota Makassar No. 8 Tahun 2016 — SOTK Perangkat Daerah', url: 'https://jdih.makassarkota.go.id/produk-hukum/peraturan' },
  srikandi: { label: 'KepmenPANRB No. 679 Tahun 2020 — SRIKANDI sebagai Aplikasi Umum Kearsipan Dinamis (Helpdesk ANRI)', url: 'https://layanan.arsip.go.id/knowledgebase.php' },
  peranri6: { label: 'Peraturan ANRI No. 6 Tahun 2019 — Pengawasan Kearsipan', url: 'https://jdih.anri.go.id/peraturan' },
  aski: { label: 'Formulir Audit Sistem Kearsipan Internal (ASKI) Pemerintah Daerah 2025 — ANRI', url: 'https://jdih.anri.go.id/peraturan' },
};

// ---------------------------------------------------------------------------
// Topik: Fitur Surat SILITA — registrasi, rekognisi otomatis, pengumuman,
// disposisi, dan kategori.
// ---------------------------------------------------------------------------
export const TUTORIALS_FITUR_SURAT: Tutorial[] = [
  {
    title: 'Registrasi Surat Masuk (manual / rekognisi otomatis)',
    menu: 'Persuratan → Registrasi Surat Masuk',
    steps: [
      'Isi form lengkap secara manual, atau klik "Rekognisi Surat (PDF)" agar sistem membaca PDF (teks digital/OCR, tanpa AI) dan mengisi form otomatis — field yang gagal terbaca ditandai untuk diperiksa.',
      'Sistem juga menyarankan kode klasifikasi arsip secara otomatis dari isi surat (rekognisi pengarsipan) — periksa dan sesuaikan bila kurang tepat.',
      'Lengkapi buku agenda: tanggal diterima, media penerimaan, sifat surat, ringkasan isi, dan catatan internal.',
      'Lengkapi kartu Kearsipan: kode klasifikasi, indeks, tingkat perkembangan, jumlah, klasifikasi keamanan, retensi, dan nasib akhir — sebagian terisi otomatis dari default kategori.',
      'Simpan — surat berstatus arsip Aktif dengan countdown retensi yang tampil di Daftar Surat & Arsip.',
    ],
    dasarHukum: [LINK.uu43, LINK.peranri5, LINK.permendagri1, LINK.se2026],
  },
  {
    title: 'Pengumuman & agenda kalender otomatis',
    menu: 'Persuratan → Registrasi Surat Masuk (toggle Pengumuman) · Kalender Kegiatan',
    steps: [
      'Surat ber-tanggal acara otomatis menjadi agenda di Kalender Kegiatan (dengan jam bila diisi) dan memicu permintaan penetapan petugas.',
      'Surat pengumuman/edaran tanpa tanggal kegiatan: sistem menyarankan toggle "Jadikan Pengumuman" — informasinya tampil di briefing & dashboard, tidak dipatok tanggal.',
      'Matikan toggle atau hapus surat → pengumuman turunannya ikut terhapus (sinkron otomatis).',
    ],
    dasarHukum: [LINK.peranri5, LINK.permendagri1],
  },
  {
    title: 'Disposisi / penunjukan berjenjang',
    menu: 'Persuratan → Registrasi Surat Masuk (kartu Disposisi)',
    steps: [
      'Pilih Unit Kerja (Kecamatan / Kelurahan) → Bagian/Seksi → Staf penerima disposisi.',
      'Pohon disposisi dibangun dari data pegawai; pegawai yang belum ter-assign otomatis diturunkan penempatannya dari unit kerja & jabatan sesuai SOTK kecamatan.',
      'Staf yang ditunjuk menerima penugasan; penetapan petugas kegiatan tersinkron ke briefing.',
    ],
    dasarHukum: [LINK.srikandi, LINK.perda8],
  },
  {
    title: 'Registrasi Surat Keluar & Buku Surat',
    menu: 'Surat Keluar → Registrasi Surat Keluar · Buku Surat',
    steps: [
      'Preview nomor tampil di bagian atas dan tersusun live mengikuti isian form.',
      'Pilih kode klasifikasi arsip (wajib — bagian depan nomor), jenis naskah, sifat, perihal, dan tujuan; nomor terbit dengan format resmi KodeKlasifikasi/NomorUrut/KCT/BulanRomawi/Tahun.',
      'Nomor terbit langsung berstatus Terpakai (tanpa konsep draft); admin dapat mencatat nomor lama dengan sisipan huruf otomatis (315a, …, 315aa) bila nomor urut bentrok.',
      'Setiap nomor otomatis terindeks di Kearsipan sebagai arsip surat keluar — tanpa input dua kali; pembatalan nomor (void) ikut membersihkan arsip turunannya.',
    ],
    dasarHukum: [LINK.se2026, LINK.perwali16, LINK.permendagri83],
  },
  {
    title: 'Kategori: klasifikasi cerdas, field dinamis, default kearsipan',
    menu: 'Persuratan → Kategori',
    steps: [
      'Kategori mengklasifikasi surat otomatis lewat kamus kata kunci yang belajar sendiri setiap admin mengonfirmasi kategori.',
      'Tambahkan form field dinamis per kategori (teks/tanggal/angka/pilihan) — form registrasi menyesuaikan otomatis.',
      'Atur Default Kearsipan per kategori (kode klasifikasi, retensi, nasib akhir, keamanan) — otomatis mengisi form surat, meniru pola JRA.',
      'Kategori usulan admin persuratan menunggu persetujuan Superadmin sebelum permanen.',
    ],
    dasarHukum: [LINK.permendagri83, LINK.perka19, LINK.permendagri20],
  },
];

// ---------------------------------------------------------------------------
// Topik: Surat Edaran Klasifikasi & Penomoran (SE 2026).
// ---------------------------------------------------------------------------
export const TUTORIALS_KLASIFIKASI: Tutorial[] = [
  {
    title: 'Penomoran Naskah Dinas (format resmi SE 2026)',
    menu: 'Surat Keluar → Registrasi Surat Keluar',
    steps: [
      'Format resmi: KodeKlasifikasi / NomorUrut / KCT / BulanRomawi / Tahun — contoh 000.5.1/12/KCT/VII/2026 (KCT = Kecamatan Tamalanrea).',
      'Kode klasifikasi dipilih dari daftar SE 2026 sesuai isi surat (mis. 800 Kepegawaian, 900 Keuangan) — jadi bagian depan nomor sekaligus "alamat" arsipnya.',
      'Nomor urut naik otomatis per tahun berjalan; bila mencatat nomor lama yang bentrok, sistem menyisipkan huruf otomatis (315a, 315b, …).',
      'Bulan ditulis angka Romawi (I–XII) dan tahun 4 digit — SILITA menyusunnya otomatis; Anda tinggal memilih kode & jenis naskah.',
      'Lihat pembedahan format & seluruh kelompok kode pada section "Surat Edaran Klasifikasi & Penomoran 2026" di atas halaman ini.',
    ],
    dasarHukum: [LINK.se2026, LINK.perwali16, LINK.permendagri83, LINK.peranri5],
  },
];

// ---------------------------------------------------------------------------
// Topik: Alur Daur Hidup Arsip Dinamis.
// ---------------------------------------------------------------------------
export const TUTORIALS_ALUR_ARSIP: Tutorial[] = [
  {
    title: 'Daur hidup arsip: kapan Inaktif, Musnah, atau Serah?',
    menu: 'Persuratan → Arsip & Penyusutan',
    steps: [
      'AKTIF: sejak surat diregistrasi, arsip berstatus Aktif di Unit Pengolah dengan countdown "retensi aktif" (dari JRA/default kategori).',
      'AKTIF → INAKTIF: saat retensi aktif habis, baris ter-highlight kuning. Pindahkan ke Inaktif secara sadar (isi nomor boks & lokasi simpan) — dokumen tidak lagi rutin dipakai, disimpan di Records Center.',
      'INAKTIF → USUL MUSNAH / USUL SERAH: saat retensi inaktif habis, tindak lanjuti sesuai NASIB AKHIR pada JRA — "Musnah" untuk arsip tanpa nilai guna berkelanjutan; "Permanen" wajib diserahkan (Usul Serah) ke Dinas Kearsipan Kota Makassar.',
      'PERSETUJUAN + BERITA ACARA: transisi final (Dimusnahkan / Diserahkan) WAJIB mengisi nomor Berita Acara — sistem menolak tanpanya (PP 28/2012).',
      'FINAL: arsip Dimusnahkan/Diserahkan bersifat permanen; berkas PDF dapat dihapus namun metadata & seluruh riwayat status tetap tersimpan sebagai bukti akuntabilitas.',
      'Setiap tab menyediakan ekspor Daftar baku (Excel) — kini bergaya lampiran resmi, file terpisah antara Daftar Arsip Inaktif dan Daftar Pemusnahan, dengan blok tanda tangan "Mengetahui" Camat Tamalanrea.',
    ],
    dasarHukum: [LINK.uu43, LINK.pp28, LINK.permendagri20],
  },
  {
    title: 'Arsip & Penyusutan (daur hidup arsip dinamis)',
    menu: 'Persuratan → Arsip & Penyusutan',
    steps: [
      'Tab status memisahkan arsip; setiap baris menampilkan countdown retensi — arsip permanen/statis langsung berlabel "Permanen".',
      'Surat tidak berpindah status otomatis: baris yang jatuh tempo di-highlight kuning agar dipindahkan secara sadar (centang → aksi massal).',
      'Klik Detail untuk melihat informasi lengkap, isi surat hasil ekstraksi, dan preview berkas asli (PDF).',
      'Pindahkan arsip aktif yang habis retensinya ke Inaktif (nomor boks & lokasi simpan); arsip inaktif habis retensi → Usul Musnah atau Usul Serah sesuai nasib akhir.',
      'Transisi final wajib mengisi nomor Berita Acara; pada arsip Dimusnahkan tersedia tombol Hapus Berkas — file PDF dihapus permanen, informasi surat tetap tersimpan.',
      'Filter rentang tanggal tersedia di setiap tab; seluruh riwayat perubahan status tercatat permanen.',
    ],
    dasarHukum: [LINK.uu43, LINK.pp28, LINK.permendagri20],
  },
  {
    title: 'Ekspor Daftar Arsip baku (Excel)',
    menu: 'Persuratan → Arsip & Penyusutan (tombol Ekspor per tab)',
    steps: [
      'Pilih tab status lalu klik Ekspor — sistem menghasilkan .xlsx sesuai format resmi: Daftar Berkas (aktif), Daftar Arsip Usul Pindah, Usul Musnah, Usul Serah, Daftar Pemusnahan, dan Daftar Penyerahan.',
      'Kolom mengikuti format baku: Jenis/Series Arsip, Tingkat Perkembangan, Kurun Waktu, Jumlah, dan Keterangan Nasib Akhir.',
      'Gunakan daftar ini sebagai lampiran serah terima Unit Pengolah → Unit Kearsipan serta lampiran Berita Acara Pemusnahan/Penyerahan.',
    ],
    dasarHukum: [LINK.pp28, LINK.permendagri20],
  },
];

// ---------------------------------------------------------------------------
// Topik: Audit Kearsipan (ASKI).
// ---------------------------------------------------------------------------
export const TUTORIALS_AUDIT: Tutorial[] = [
  {
    title: 'Audit Kearsipan (ASKI): menilai Unit Pengolah & Unit Kearsipan',
    menu: 'Persuratan → Audit Kearsipan',
    steps: [
      'Pilih submenu sesuai objek pengawasan: Unit Pengolah (bidang/seksi pencipta arsip) atau Unit Kearsipan (records center kecamatan). Keduanya memakai instrumen resmi ASKI PEMDA 2025 — 28 butir untuk UP dan 19 butir untuk UK.',
      'Buat dokumen audit sekali per tahun pengawasan, lalu lengkapi DATA UMUM. Khusus Unit Pengolah, jawaban PERNYATAAN AWAL menentukan butir mana yang berlaku: mematikan "masih mengelola arsip konvensional" menggugurkan seluruh Bagian Konvensional dan mengalihkan bobot sub-aspek ke skema sepenuhnya elektronik.',
      'Tiap butir menampilkan lima opsi resmi a–e beserta level (0–4) dan skornya (0/20/50/70/100), lengkap dengan definisi operasional & dasar hukum yang dapat dibuka saat ragu.',
      'Butir berprasyarat (mis. "Terdapat arsip vital di unit pengolah") dijawab YA/TIDAK lebih dulu. Bila TIDAK, butir dikeluarkan dari nilai DAN dari nilai standar — nilai unit tidak ikut turun karena hal yang memang tidak menjadi kewajibannya.',
      'Lampirkan bukti dukung langsung pada butirnya dalam tiga bentuk: BERKAS yang diunggah (dibaca dengan pipeline rekognisi yang sama dengan registrasi surat, sehingga nomor, tanggal, dan hal naskah terisi sendiri — bila nomornya cocok dengan surat terdaftar, bukti otomatis tertaut ke arsipnya), TAUTAN ke penyimpanan luar seperti map Google Drive, atau CATATAN tertulis untuk bukti fisik yang tidak dapat diunggah.',
      'Khusus Unit Pengolah, tetapkan "Lingkup data rekognisi" ke Bagian/Seksi yang dinilai. Tanpa itu, angka rekognisi diambil dari seluruh surat kecamatan — benar untuk Unit Kearsipan, tetapi membuat penilaian satu seksi tercampur surat seksi lain.',
      'Isian tersimpan otomatis sebagai draft; bilah status di atas daftar butir menunjukkan waktu penyimpanan terakhir dan menyediakan tombol "Simpan Draft". Halaman boleh ditutup kapan saja tanpa kehilangan progres.',
      'Daftar butir tersusun sebagai accordion per sub-aspek dengan kartu butir yang terlipat, sehingga hanya butir yang sedang dikerjakan yang terbuka. Panel "butir belum terisi" di puncak halaman mendaftar sisanya — klik satu baris untuk langsung membuka butirnya.',
      'Rekapitulasi memakai rumus formulir resmi: nilai sub-aspek = (nilai ÷ nilai standar) × bobot × 100, nilai akhir = jumlah nilai aspek × bobot aspek, lalu dipetakan ke predikat AA hingga D.',
      'Setelah seluruh butir terjawab, klik "Tetapkan" untuk mengunci dokumen. Audit yang terkunci dapat dibuka kembali menjadi draft bila ada perbaikan.',
    ],
    dasarHukum: [LINK.uu43, LINK.pp28, LINK.peranri6, LINK.aski],
  },
  {
    title: 'Rekognisi otomatis butir audit dari data SILITA',
    menu: 'Persuratan → Audit Kearsipan',
    steps: [
      'Sebagian besar butir ASKI menanyakan hal yang jejaknya SUDAH ADA di SILITA. Sebelum Anda menilai, sistem menghitungnya sendiri dan menyarankan level beserta angka pendukungnya — klik "Lihat angka pendukung" untuk memeriksa dasar hitungnya.',
      'Yang dibaca otomatis antara lain: kelengkapan 10 sampel naskah dinas keluar terbaru, persentase naskah masuk yang telah didisposisikan, kegiatan pengendalian naskah masuk/keluar yang terekam, persentase pemberkasan (kode klasifikasi terisi), penerapan SKKAAD (klasifikasi keamanan), arsip yang belum melewati retensi JRA, penataan boks arsip inaktif, alih media arsip berpotensi permanen, serta intensitas pemindahan, pemusnahan, dan penyerahan pada kurun waktu penilaian.',
      'Butir yang tidak punya jejak digital — verifikasi TTE, kondisi ruang & sarana simpan, sertifikasi arsiparis — sengaja TIDAK disarankan dan ditandai "Verifikasi manual", agar jelas bahwa butir itu memang harus dinilai lewat pemeriksaan lapangan.',
      'Tombol "Isi otomatis butir kosong" hanya mengisi butir yang belum Anda jawab — penilaian yang sudah Anda tetapkan tidak pernah tertimpa.',
      'Bila Anda memilih level yang berbeda dari saran sistem, selisihnya ditandai di layar dan ikut tercatat pada laporan Excel sebagai bahan telaah tim pengawas.',
      'Kegiatan yang tidak meninggalkan jejak di SILITA tidak pernah dihitung terpenuhi — mis. "Penggandaan" naskah keluar. Sistem menyebutnya terang-terangan pada ringkasan agar Anda menaikkan levelnya sendiri setelah verifikasi lapangan, alih-alih menaikkan nilai atas sesuatu yang tidak pernah diperiksanya.',
      'Rekognisi bersifat SARAN, bukan penetapan. Keputusan akhir tetap pada auditor, dan setiap butir menyediakan kolom Kondisi Faktual, Catatan Tim Pengawas, serta Rekomendasi.',
    ],
    dasarHukum: [LINK.uu43, LINK.permendagri20, LINK.peranri6],
  },
  {
    title: 'Laporan Audit Kearsipan (Excel)',
    menu: 'Persuratan → Audit Kearsipan (tombol Ekspor Excel)',
    steps: [
      'Satu berkas .xlsx berisi lima lembar sekaligus: Ringkasan (nilai akhir, predikat, sebaran level), Data Umum, Lembar Kerja (seluruh butir + jawaban + bukti), Risalah Hasil Audit Sementara, dan Rekapitulasi Nilai.',
      'Isinya setara lampiran resmi ASKI sehingga dapat dikirim apa adanya ke tim pengawas, tetapi tampilannya dirapikan: kop berwarna, baris berselang, level bernomor sekaligus berwarna, panel beku, dan autofilter pada tabel panjang.',
      'Butir yang gugur karena pernyataan awal, prasyarat, atau tanda "-" pada formulir resmi tetap dijelaskan sebabnya di lembar Lembar Kerja — bukan sekadar dikosongkan.',
      'Blok tanda tangan "Menyetujui" mengikuti lampiran resmi dan terisi dari Penanggung Jawab pada Data Umum.',
    ],
    dasarHukum: [LINK.pp28, LINK.peranri6, LINK.aski],
  },
];
