// ============================================================================
// "Apa yang Baru" — catatan perubahan (changelog) SILITA, agar pegawai tahu
// pembaruan terbaru pada aplikasi.
// ============================================================================

import { Badge, Card } from '../../components/ui';

interface ReleaseEntry {
  version: string;
  date: string; // tampilan bebas
  tag?: 'Baru' | 'Perbaikan' | 'Peningkatan';
  items: string[];
}

const RELEASES: ReleaseEntry[] = [
  {
    version: 'Kata sandi & data awal diperketat',
    date: '14 Desember 2026',
    tag: 'Peningkatan',
    items: [
      'Reset kata sandi kini menghasilkan sandi acak (kecuali server mengatur sandi default). Salin sandi yang muncul, lalu serahkan ke pegawai yang bersangkutan.',
      'Tidak ada lagi kata sandi bawaan di kode. Bila sandi Anda masih sandi awal yang lama, segera ganti lewat menu Akun Saya.',
      'Nomor HP pada data bawaan Direktori Bank Sampah dikosongkan. Data yang sudah disimpan lewat dashboard tidak berubah.',
    ],
  },
  {
    version: 'v0.11.0 — Asisten Notifikasi: surat Srikandi & aduan Lontara+ langsung ke WhatsApp',
    date: '14 Desember 2026',
    tag: 'Baru',
    items: [
      'MENU BARU "ASISTEN NOTIFIKASI" (Kearsipan, untuk Superadmin & Admin Surat). SILITA kini memeriksa surat masuk baru di Srikandi dan aduan warga baru di Lontara+ secara berkala, merangkumnya, lalu mengirim kabar lewat WhatsApp ke grup kantor dan nomor pribadi. Tidak perlu lagi membuka dua aplikasi berulang kali untuk tahu ada yang baru.',
      'WHATSAPP DENGAN NOMOR TERPISAH. Nomor asisten ditautkan dari dashboard lewat QR atau kode pairing. Mesinnya gateway Go kecil (whatsmeow) yang dijaga agar nomor tidak ditandai spam: jeda acak antarpesan, batas per jam, cek nomor terdaftar, dan penolakan kiriman ganda. Penerima bisa grup (dipilih dari daftar grup yang diikuti nomor asisten) atau nomor pribadi, masing-masing dengan pilihan kabar: surat Srikandi, aduan Lontara+, atau pengingat sistem.',
      'CARA KIRIM BISA DIATUR PER SUMBER (tab Pengiriman). Langsung: setiap surat/aduan dikirim begitu terdeteksi, dengan pemeriksaan sesering 1 menit sekali. Berkala: dikumpulkan lalu dikirim sebagai satu rekap tiap N menit. Jam tertentu: rekap pada jam pilihan, mis. 07.30, 12.00, 15.30. Ditambah jam tenang (bawaan 21.00–06.00 WITA).',
      'TEMPLATE PESAN BISA DIUBAH (tab Template Pesan). Delapan template (surat satuan, rekap surat, aduan baru, pembaruan aduan, rekap aduan, dan baris rekapnya) dengan tombol isian seperti {hal}, {asal}, {kelurahan}, {status_berubah}, {balasan}, dan pratinjau langsung bergaya WhatsApp. Baris yang isiannya kosong hilang otomatis.',
      'LAMPIRAN OTOMATIS. Surat masuk Srikandi dikirim beserta berkas PDF-nya (kecuali naskah Rahasia/Terbatas). Aduan Lontara+ dikirim beserta foto laporan warga, dan setiap pembaruan dikirim beserta foto baru dari petugas (maks. foto per kabar bisa diatur).',
      'SRIKANDI TANPA MENYIMPAN KATA SANDI. Srikandi memakai captcha dan autentikator, jadi SILITA tidak login sendiri. Admin login seperti biasa, menekan bookmark "Sambungkan Srikandi ke SILITA", lalu menempelkan kode sambung. Sesi disimpan terenkripsi dan diperpanjang otomatis. Dashboard menghitung mundur autentikasi ulang (30 hari) dan ganti kata sandi (90 hari), dan WhatsApp mengingatkan sebelum jatuh tempo atau saat sesi terputus.',
      'LONTARA+ KHUSUS KECAMATAN TAMALANREA. Sumber bawaannya tabel "Tugas Saya" di Beranda dashboard Lontara+, yaitu aduan yang ditugaskan ke akun kecamatan. Setiap aduan dicek ulang kolom Kecamatan-nya, dan yang bukan Tamalanrea dilewati. Selain aduan baru, SILITA mengabarkan pembaruan: balasan petugas, perubahan status ("Dalam Proses → Selesai"), dan foto baru. Nama, nomor HP, dan email pelapor tidak pernah dibaca maupun dikirim.',
      'TIDAK MEMBANJIRI GRUP. Pemeriksaan pertama hanya mencatat garis awal (surat/aduan lama tidak dikabarkan). Kabar yang menumpuk digabung jadi satu pesan, kabar ditahan saat WhatsApp terputus lalu dikirim saat tersambung lagi, dan kabar yang tertahan lebih dari 3 hari dibuang. Kabar juga muncul di lonceng notifikasi SILITA.',
    ],
  },
  {
    version: 'v0.10.10 — Peninjau Surat: ruang baca diperlebar & panel jadi kolom sungguhan',
    date: '12 September 2026',
    tag: 'Peningkatan',
    items: [
      'KEPALA PENINJAU DITEKAN MENJADI SATU BARIS. Sebelumnya dua baris — judul "Isi surat masuk" beserta nama berkas di atas, deretan tab Berkas/Teks di bawahnya — dan keduanya memakan ±90px yang jauh lebih berguna untuk isi suratnya. Kini tab, nama berkas, dan tombol aksi berbagi satu baris yang sama. Judulnya dihapus karena tidak menjelaskan apa pun yang belum terlihat; nama berkas tetap ada sebagai keterangan kecil yang terpotong rapi, dengan cara pembacaannya (teks digital / OCR) muncul saat ditunjuk.',
      'KOTAK PENCARIAN & PINTASAN LABEL KINI DAPAT DILIPAT — dan TERLIPAT secara bawaan. Kotak cari, sepuluh pintasan label (Nomor, Sifat, Lampiran, Hal, Yth, Hari/Tanggal, Waktu, Tempat, Acara, Tembusan), serta kalimat petunjuk penyorotan menghabiskan ±120px setiap saat, padahal hanya dipakai sesekali. Semuanya dibuka lewat ikon cari di kepala peninjau dan tetap terbuka selama dipakai; saat terlipat, ikonnya menampilkan jumlah temuan bila ada pencarian aktif. Berlaku sama di ponsel maupun layar lebar.',
      'HASILNYA: ruang untuk teks surat bertambah ±210px — pada ponsel itu berarti area bacanya sekitar dua kali lipat dari sebelumnya. Tinggi kartu peninjau di ponsel juga dinaikkan dari 42% menjadi 46% tinggi layar.',
      'BATAS PEMBACA SURAT KINI TERLIHAT. Peninjau melayang di atas formulir yang tetap bergulir di belakangnya; tanpa batas yang jelas keduanya terbaca sebagai satu bidang dan pengguna tidak tahu mana yang sedang digulir. Ditambahkan bayangan lembut berlapis dan garis tepi setengah-transparan — memberi kedalaman tanpa menjadi kotak yang berat, dan mengikuti mode terang maupun gelap.',
      'LAYAR LEBAR: PENINJAU BUKAN LAGI LAPISAN MELAYANG, MELAINKAN KOLOM SUNGGUHAN DI DALAM HALAMAN. Sebagai lapisan melayang, tepi atas panel berhenti persis di garis bawah topbar — begitu halaman digulir, batas itu terbaca sebagai potongan dan panel tampak menabrak topbar. Kini peninjau menjadi kolom kedua pada tata letak halaman (grid) yang menempel saat digulir: ia hidup di dalam area isi, berhenti sedikit di bawah topbar, dan tidak pernah lagi bersinggungan dengannya. Terukur pada layar 1440px di empat posisi gulir: jarak tepi atas peninjau ke topbar selalu 8–16px, tidak pernah nol.',
      'Sebagai efek sampingnya lebar formulir kini dihitung peramban lewat grid, bukan lewat padding yang memakan jatah lebar halaman — cara lama itulah yang dulu menyisakan kolom pengisian hanya 288px. Lebar formulir saat peninjau terbuka: 652px dari 768px lebar penuhnya.',
    ],
  },
  {
    version: 'v0.10.9 — Peninjau Surat di ponsel, proporsi layar lebar, & satu bug lama yang menyeret banyak fitur',
    date: '12 September 2026',
    tag: 'Perbaikan',
    items: [
      'PENINJAU SURAT TIDAK PERNAH MUNCUL DI PONSEL — dan penyebabnya ternyata bukan di peninjau itu sendiri, melainkan pada ANIMASI PERPINDAHAN HALAMAN. Pembungkus tiap halaman dasbor memakai animasi masuk yang menggeser halaman 6px ke atas, dengan aturan "isi maju-mundur" (fill-mode: both). Aturan itu membuat animasinya berstatus "mengisi" SELAMANYA setelah selesai, dan sejak itu peramban memperlakukan pembungkus halaman sebagai pemilik transform. Akibatnya SEMUA lapisan melayang di dalam halaman — yang seharusnya menempel pada LAYAR — berpindah menempel pada KOTAK HALAMAN. Terukur di Chrome pada halaman sepanjang 3.000px: lembar peninjau mendarat 2.590px DI BAWAH layar, jadi yang terlihat hanya latar gelapnya. Itu pula sebabnya yang meredup cuma area isi, sementara topbar dan navigasi bawah tetap terang.',
      'PERBAIKANNYA SATU KATA, TETAPI MENYEMBUHKAN LEBIH DARI PENINJAU. Aturan animasi diubah menjadi "isi mundur saja" (fill-mode: backwards) — efek visualnya sama persis, tetapi tidak menyisakan transform setelah animasi habis. Seluruh lapisan melayang yang digambar dari dalam halaman kini kembali menempel pada layar sebagaimana mestinya, termasuk modal-modal dasbor. Peninjau surat sendiri sekarang juga digambar lewat portal ke akar dokumen sebagai lapis pengaman kedua, agar tidak ikut rusak lagi bila kelak ada pembungkus halaman yang ber-transform.',
      'PONSEL: PENINJAU BUKAN LAGI LEMBAR MELAYANG, MELAINKAN KARTU YANG MENEMPEL. Di formulir registrasi, isi surat kini tampil sebagai kartu biasa tepat di bawah judul halaman. Saat digulir ke bawah, kartu itu MENEMPEL di bawah topbar dan MENGUNCUP sendiri menjadi satu bilah tipis berisi nama berkas; diketuk, isinya terbuka lagi. Formulir tidak pernah tertutup dan tidak ada lapisan yang harus ditutup dulu sebelum mengetik. Penguncupannya dideteksi satu pengamat perpotongan (IntersectionObserver) atas satu elemen penanda setinggi 1px — bukan pendengar gulir — sehingga peramban yang menghitungnya sendiri dan penggulirannya tetap ringan di ponsel kelas bawah.',
      'PONSEL: TAB TEKS YANG TERBUKA LEBIH DULU. Sebagian peramban ponsel — terutama Chrome Android — menolak menggambar PDF di dalam halaman. Karena tab Teks selalu bekerja, bisa dicari, dan justru dari sanalah kolom formulir diisi, tab itulah yang kini terbuka lebih dulu di ponsel. Di layar lebar tetap tab Berkas.',
      'LAYAR LEBAR: FORMULIR TIDAK LAGI TERJEPIT. Saat panel terbuka, kolom pengisian menyusut sampai hanya 288px — kartu "Registrasi Surat Masuk" bahkan terbaca menurun satu huruf per baris. Sebabnya batas lebar bawaan halaman (48rem) membatasi kotak LUAR, sehingga ruang yang disisakan untuk panel dipotong dari jatah 48rem itu, bukan dari lebar layar. Kini batas itu dilepas saat panel terbuka sehingga halaman memakai lebar penuh area isi, dan panelnya sendiri diramping dari 30rem ke 26rem. Hasil ukur pada layar 1440px: formulir 288px menjadi 672px — dari lebar penuhnya 768px.',
      'PRATINJAU PDF DIRAPIKAN. Bilah alat abu-abu bawaan pembaca PDF peramban — tombol zoom, putar, unduh, cetak — memakan hampir sepertiga tinggi panel padahal tidak ada gunanya di sini. Bilah itu kini disembunyikan dan halaman surat dimuat pas selebar panel, lewat parameter alamat pembaca PDF (bukan permintaan tambahan ke server).',
      'SATU BERKAS, SATU REGISTRASI. Begitu sebuah berkas terlampir, tombol "Rekognisi Surat" dan pintasan berpindah Surat Masuk ⇄ Surat Keluar DIGANTI tombol "Batal berkas surat". Sebelumnya keduanya tetap ada, sehingga dua hal buruk bisa terjadi tanpa peringatan: berkas kedua diunggah menimpa hasil rekognisi yang pertama, atau petugas berpindah jenis registrasi dan berkas beserta seluruh isian yang belum tersimpan hilang begitu saja. "Batal berkas surat" mengosongkan berkas berikut isian yang berasal darinya — pada surat masuk seluruh hasil rekognisi (tanggal diterima dipertahankan, karena itu tanggal petugas menerima surat, bukan isi berkasnya); pada surat keluar kolom Hal, Tujuan, Acara, dan Keterangan. Ingin berkas lain tanpa kehilangan isian? Gunakan "Ganti berkas" pada kartu lampiran, yang memang menyatakan bahwa yang lama digantikan.',
      'Tombol "Lihat isi surat" kini hanya digambar di layar lebar — di ponsel kartu peninjaunya sudah tampil dengan sendirinya, sehingga tombol itu hanya menambah satu hal untuk dibaca.',
    ],
  },
  {
    version: 'v0.10.8 — Peninjau Surat: mengintip isi surat tanpa pindah halaman',
    date: '11 September 2026',
    tag: 'Baru',
    items: [
      'MASALAHNYA BEGINI. Rekognisi otomatis mengisi sebagian besar kolom, tetapi tidak semuanya — ringkasan, catatan, disposisi, dan hal-hal yang memang tidak tercetak di surat tetap harus diketik petugas. Untuk melihatnya, petugas harus MENINGGALKAN halaman registrasi: membuka berkas PDF di tab atau aplikasi lain, lalu bolak-balik. Di ponsel itu berarti berpindah aplikasi, dan formulir yang sedang diisi berisiko hilang. Kini ada PENINJAU SURAT — suratnya ditempelkan di sebelah formulir.',
      'DI LAYAR LEBAR, PANEL MENEMPEL DI SISI KANAN dan formulir tetap bisa diisi & digulir seperti biasa — keduanya terlihat sekaligus. Halaman otomatis memberi ruang di kanan sehingga tidak ada kolom yang tertutup panel. Di PONSEL, peninjau muncul sebagai lembar dari bawah dengan dua ketinggian (separuh layar atau hampir penuh), jadi formulir tetap terlihat di belakangnya dan tidak ada yang perlu ditinggalkan.',
      'DUA TAB. Tab BERKAS menampilkan berkas aslinya apa adanya — untuk mencocokkan tata letak: kop, tabel jadwal, tanda tangan. Unggahan foto ditampilkan sebagai gambar lengkap dengan pembesaran 1,5× / 2× / 3×, karena nomor surat dan NIP pada hasil foto sering terlalu kecil untuk dibaca pada ukuran muat layar. Tab TEKS menampilkan hasil pembacaan surat; tampilannya tidak seperti aslinya, tetapi BISA DICARI.',
      'SOROT TEKS, LALU PILIH KOLOMNYA — TIDAK PERLU MENGETIK ULANG. Di tab Teks, begitu sebuah potongan teks disorot, muncul tombol kolom tujuan: pada Surat Masuk ada Nomor, Perihal, Asal instansi, Pengirim, Acara, Lokasi, Lampiran, Ringkasan, dan Catatan; pada Surat Keluar ada Hal/Perihal, Tujuan, Acara, dan Keterangan. Satu ketukan mengisi kolomnya. Untuk kolom satu baris, spasi perataan dan pergantian baris sisa pembacaan PDF dirapatkan lebih dulu; untuk Ringkasan & Catatan pergantian barisnya dipertahankan. Kolom tanggal dan dropdown (Sifat, Kategori, Jenis naskah) SENGAJA tidak dijadikan tujuan — nilainya harus berbentuk baku, dan menempelkan teks mentah ke dalamnya justru menghasilkan data yang tidak bisa disaring.',
      'PENCARIAN DENGAN PINTASAN LABEL NASKAH DINAS. Selain kotak cari, tersedia pintasan sekali ketuk: Nomor, Sifat, Lampiran, Hal, Yth, Hari/Tanggal, Waktu, Tempat, Acara, Tembusan — seluruh temuannya ditandai kuning beserta jumlahnya, jadi baris yang dicari langsung terlihat tanpa membaca seluruh surat.',
      'PENINJAU TERBUKA SENDIRI DI LAYAR LEBAR begitu rekognisi selesai — karena justru pada detik itulah petugas perlu mencocokkan kolom yang tidak terbaca otomatis, dan formulir tetap utuh di sebelahnya. Di ponsel TIDAK dibuka otomatis: lembar peninjau akan menutupi formulir yang baru terisi, dan itu mengagetkan.',
      'TOMBOL INTIP DI BUKU SURAT. Setiap baris yang punya berkas kini punya tombol intip, untuk surat masuk maupun surat keluar. Tautan "PDF" lama yang membuka tab baru diganti tombol ini — seluruh guna peninjau adalah tidak perlu berpindah tampilan; tautan ke berkas aslinya tetap tersedia di kepala panel. Panel dibuka seketika lalu teks hasil rekognisi menyusul di latar belakang, jadi berkasnya langsung terbaca tanpa menunggu jaringan.',
      'DAFTAR NOMOR SURAT TIDAK JADI BERAT. Agar Buku Surat tahu baris mana yang punya berkas, daftar nomor kini ikut memuat data berkas surat terkait — tetapi HANYA empat kolom (berkas, nama, cara baca) dan BUKAN teks hasil rekognisinya, yang bisa beberapa kilobita per surat pada daftar berisi sampai 200 baris. Teks itu diambil terpisah hanya untuk surat yang benar-benar dibuka.',
      'CATATAN JUJUR SOAL PDF DI PONSEL: sebagian peramban ponsel — terutama Chrome Android — menolak menggambar PDF di dalam halaman dan hanya menyisakan area kosong. Karena itu tab Teks selalu tersedia sebagai jalan yang pasti bekerja, dan tab Berkas memberi keterangannya beserta tautan "buka di tab baru" — bukan dibiarkan kosong tanpa penjelasan. Untuk mencocokkan isi surat, tab Teks justru lebih cepat karena bisa dicari dan disalin ke kolom.',
      'Tombol Esc menutup peninjau, dan di ponsel gulir halaman di belakang lembar dikunci agar posisi formulir tidak hilang. Di layar lebar penguncian itu TIDAK dipasang — formulir di sebelahnya memang harus tetap bisa digulir selagi surat dibaca.',
    ],
  },
  {
    version: 'v0.10.7 — Rekognisi surat masuk kembali jalan pada berkas SRIKANDI',
    date: '11 September 2026',
    tag: 'Perbaikan',
    items: [
      'REKOGNISI SURAT MASUK GAGAL MEMBACA BERKAS DARI SRIKANDI. Inilah penyebabnya, dan penyebabnya ada DI DALAM berkasnya. PDF terbitan SRIKANDI dicetak dari templat, dan templat itu meninggalkan nama penandanya sendiri pada lapisan teks PDF — tidak terlihat mata, tetapi itulah yang terbaca mesin: pada baris nomor tertulis "${nomor_naskah}", pada baris sifat "${sifat}", sementara nilai sebenarnya berada satu baris DI BAWAHNYA. Akibatnya kolom Nomor surat terisi "${nomor_naskah}" dan — karena tebakan asal instansi bertumpu pada kode di dalam nomor (…/DLH/… → Dinas Lingkungan Hidup) — kolom Asal instansi pun ikut salah, terisi deretan nomor surat. Kini penanda semacam itu dibuang lebih dulu dan nilai aslinya diambil dari baris berikutnya.',
      'NOMOR SURAT SEKARANG DIKENALI DARI BENTUKNYA, BUKAN DARI LABELNYA. Nomor naskah dinas selalu berpola Kode / Nomor urut / Singkatan Perangkat Daerah / Bulan Romawi / Tahun. Pola itu sangat khas, sehingga nomor yang benar tetap ditemukan walau barisnya tertutup penanda templat, bahkan bila urutan label dan nilainya terbalik seperti pada halaman lampiran SRIKANDI. Nomor produk hukum "36 / TAHUN 2026" juga ikut dikenali.',
      'TANGGAL SURAT TIDAK LAGI TERTUKAR DENGAN TANGGAL KEGIATAN. Pada berkas SRIKANDI, penanda templat jatuh TEPAT DI TENGAH tanggal: "Makassar, 11" — penanda — "September 2026", sehingga tanggalnya tidak pernah utuh dan sistem jatuh ke cara cadangan lamanya, yaitu "ambil tanggal terakhir pada dokumen" — yang justru mengambil tanggal acara. Itulah sebabnya beberapa surat masuk tercatat bertanggal LEBIH BARU daripada tanggal diterimanya (mis. surat diterima 22 Agustus tetapi tertulis bertanggal 24 Agustus). Tanggal yang terpotong kini disambung kembali, dan bila pola "Kota, tanggal" memang tidak ada, tanggal diambil dari kepala surat sambil menghindari baris yang memuat jadwal kegiatan.',
      'TUJUAN SURAT TIDAK LAGI DIAMBIL DARI BLOK TEMBUSAN. Pada surat yang tujuannya ditulis "(Daftar terlampir)", pemindaian dulu berjalan terus sampai ke bawah dan berhenti pada "Tembusan Kepada Yth" — sehingga tujuan undangan tercatat sebagai "Wali Kota Makassar (sebagai laporan)", padahal beliau penerima salinan. Pemindaian kini berhenti di blok tembusan, dan keterangan dalam tanda kurung pada baris setelahnya ikut terbaca sebagai bagian tujuan.',
      'SIFAT SURAT & JAM ACARA KINI TERBACA OTOMATIS. Keduanya tercetak jelas pada surat ("Sifat: Biasa", "Waktu: 09.00 WITA") dan kolomnya sudah lama ada di formulir, tetapi belum pernah ikut dibaca — selalu harus diketik ulang. Nilai sifat di luar ragam resmi sengaja dikosongkan agar admin memilih sendiri, bukan diisi hasil salah baca.',
      'SURAT HASIL PINDAI (OCR) JADI JAUH LEBIH AKURAT. Pada surat yang dipindai, tanda titik dua pada baris berlabel sangat sering terbaca mesin sebagai angka "1" — "Nomor 1 600.1.17.3/…", "Waktu 1 09.00", "Acara 1 Sosialisasi…". Salah baca itu kini dikenali dan dibetulkan lebih dulu, khusus pada label naskah dinas yang memang dikenal supaya kalimat biasa seperti "Makassar 1 Januari" tidak ikut berubah. Hasilnya: berkas pindai membaca nomor, sifat, jam, tempat, dan acara sama lengkapnya dengan berkas digital.',
      'KAMUS KODE PERANGKAT DAERAH DILENGKAPI dari nomor surat yang sudah terdaftar di SILITA: DISPERKIM, DPPKB, RSDKM, SP.BPBJ, dan Adm.Pemb sebelumnya tidak dikenali sehingga asal instansinya jatuh ke pembacaan kop surat yang sering keliru. Kode bertitik (Adm.Pemb, SP.BPBJ) kini dibaca utuh, dan pencarian kode dibuat pasti urutannya — sebelumnya dua kode yang sama-sama cocok bisa menghasilkan instansi berbeda tiap kali berkas yang sama dibaca.',
      'EJAAN ASAL INSTANSI DISERAGAMKAN. Kop surat ditulis kapital blok ("PEMERINTAH KOTA MAKASSAR DINAS PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA") sementara kamus kode menghasilkan "Dinas Pengendalian Penduduk dan Keluarga Berencana" — satu instansi tercatat dalam dua ejaan, dan kolom Asal instansi jadi sulit disaring. Induk "Pemerintah Kota Makassar" kini dibuang bila sisanya sudah menyebut nama lembaga, lalu ejaannya dirapikan. Kop provinsi dan kementerian tetap utuh, karena di situlah informasi asalnya.',
      'BARIS NOMOR SURAT TIDAK LAGI SALAH DIBACA SEBAGAI KOP. Pada surat SRIKANDI, kop berupa gambar sehingga tidak ada teksnya sama sekali; baris kapital pertama yang ditemukan justru nomor suratnya, dan nomor itulah yang tercatat sebagai asal instansi. Baris yang berbentuk nomor surat, tanggal, atau label (Nomor, Sifat, Hal, Tembusan, dan seterusnya) kini tidak pernah dianggap kop.',
      'BUKU SURAT — TAB "SEMUA" KOSONG MULAI HALAMAN 5 sudah diperbaiki. Tab itu menggabungkan dua sumber (surat masuk & buku nomor) di sisi peramban, dan untuk halaman ke-5 ia meminta 125 baris sekaligus dari tiap sumber. Server membatasi permintaan daftar (surat maks. 100 baris) dan bila dilampaui ia DIAM-DIAM kembali ke jumlah bawaan, bukan menolak — jadi baris yang terkumpul jauh lebih sedikit daripada jendela halaman yang diminta, dan tabel tampak kosong padahal datanya ada. Pengambilannya kini bertahap dan mengikuti batas yang benar-benar diterapkan server.',
      'BUKU SURAT — FILTER KATEGORI & RENTANG TANGGAL AKHIRNYA BEKERJA DI TAB "SEMUA". Penyaringnya tampil dan bisa dipilih, tetapi nilainya tidak pernah dikirim ke server untuk tab itu, sehingga daftarnya tidak pernah berubah. Kolom tanggal juga ikut ditampilkan di tab "Semua" karena kini memang diterapkan.',
      'SURAT KELUAR — PEGAWAI NON-KEARSIPAN SEBELUMNYA MENEMUI JALAN BUNTU. Registrasi Surat Keluar terbuka untuk semua peran dan formulirnya MEWAJIBKAN berkas surat diunggah, tetapi endpoint unggah & rekognisi berkas masih dibatasi peran Kearsipan — unggahan ditolak server, berkas wajib tidak pernah terlampir, sehingga nomor tidak bisa diregistrasi sama sekali. Kedua endpoint itu kini terbuka untuk seluruh pegawai; keduanya hanya menyimpan berkas dan membaca isinya, sementara pencatatan surat masuk tetap khusus Kearsipan.',
      'SURAT KELUAR — DAFTAR BAGIAN/SEKSI TIDAK LAGI KOSONG bagi pegawai non-Kearsipan. Pilihan Unit Pengelola mengambil pohon penempatan pegawai dari endpoint yang dulu dibatasi peran Kearsipan; permintaannya ditolak dan dropdown-nya tampil hampa tanpa pesan galat apa pun.',
      'SURAT KELUAR — TANGGAL TIDAK LAGI DIABAIKAN DIAM-DIAM. Bagi peran non-Kearsipan, server selalu menerbitkan nomor bertanggal hari ini, padahal kolom tanggal di formulir bisa diubah — tanggal pilihan mereka hilang tanpa pemberitahuan. Kolom itu kini terkunci beserta keterangannya, dan mode "Arsip Lama" (yang seluruh gunanya memang menanggalkan mundur) hanya digambar bagi petugas Kearsipan.',
      'Uji otomatis paket rekognisi ditambah dari 7 menjadi 20 berkas uji, memakai keluaran pembacaan PDF & OCR yang SEBENARNYA dari surat undangan yang gagal dibaca — mencakup penanda templat, tanggal terpotong, titik dua salah baca OCR, tujuan versus tembusan, kode bertitik, dan penjagaan agar kalimat biasa tidak ikut diubah.',
    ],
  },
  {
    version: 'v0.10.6 — Export Model Lama: seluruh lembar formulir ikut terkirim',
    date: '11 September 2026',
    tag: 'Perbaikan',
    items: [
      'BERKAS HASIL "EXPORT MODEL LAMA" SEBELUMNYA HANYA MENAMPILKAN 2 LEMBAR (DATA UMUM & ASKI). Penyebabnya ada pada templat resminya sendiri: ANRI mengirim formulir kosong dengan lembar RHAS, BAB II, dan REKAPITULASI dalam keadaan TERSEMBUNYI (hidden). Wajar untuk formulir kosong, tetapi keliru untuk berkas yang sudah diisi — pada contoh isian Dinas Ketahanan Pangan seluruh lembarnya justru dibuka. Kini kelima lembar selalu ditampilkan, sehingga REKAPITULASI NILAI beserta nilai akhir dan predikatnya langsung terlihat tanpa perlu "Unhide" satu per satu.',
      'KOLOM REKOMENDASI PADA LEMBAR BAB II kini ikut terisi dari rekomendasi tiap butir di SILITA. Lembar BAB II ("Uraian Hasil Pengawasan Kearsipan Internal") menyalin nomor, pernyataan, kondisi faktual, level, dan catatan tim pengawas dari RHAS lewat rumus — hanya kolom REKOMENDASI yang memang dikosongkan untuk diisi tim pengawas, dan itulah yang sekarang diisi otomatis.',
      'Pembagian isi dirapikan supaya tidak ada yang tertulis dua kali: kolom CATATAN OBJEK PENGAWASAN di lembar kerja memuat catatan + rekomendasi + bukti dukung sekaligus (di lembar itu tidak ada kolom rekomendasi tersendiri), lembar RHAS memuat kondisi faktual serta catatan + bukti dukung, dan rekomendasinya berdiri sendiri di kolom REKOMENDASI lembar BAB II.',
      'Uji otomatis diperketat: selain mencocokkan baris pernyataan & opsi tiap butir, kini juga diperiksa bahwa baris RHAS benar-benar merujuk baris butir di lembar kerja, baris BAB II merujuk baris RHAS-nya, kelima lembar hadir dan tidak ada satu pun yang tersembunyi.',
    ],
  },
  {
    version: 'v0.10.4 — Audit Kearsipan: "Export Model Lama" (formulir resmi ANRI)',
    date: '11 September 2026',
    tag: 'Baru',
    items: [
      'TOMBOL BARU "EXPORT MODEL LAMA" di halaman Audit Kearsipan (Unit Pengolah & Unit Kearsipan). Yang diunduh BUKAN laporan buatan SILITA, melainkan BERKAS FORMULIR RESMI ANRI ITU SENDIRI — FORM ASKI PEMDA UP/UK 2025, berkas yang sama persis dengan yang dipakai tim kearsipan — dengan sel-selnya sudah terisi jawaban audit di SILITA. Tim pengawas dapat mengirimkannya apa adanya tanpa menyalin ulang.',
      'SELURUH ISI FORMULIR TETAP UTUH: rumus LEVEL & SKOR, lembar tersembunyi (RHAS, BAB II, REKAPITULASI), daftar pilihan (data validation), lebar kolom, dan tata letaknya tidak disentuh sama sekali. SILITA hanya menuliskan tanda centang "√" pada kolom PILIHAN — dan dari situ Excel menghitung sendiri level, skor, nilai sub-aspek, nilai akhir, sampai predikatnya, persis seperti bila formulir diisi manual.',
      'YANG DIISI OTOMATIS: lembar DATA UMUM (nama unit, perangkat daerah, alamat, penanggung jawab, jumlah arsiparis & pengelola, volume arsip, narahubung, arsip vital/terjaga/non-tekstual); PERNYATAAN AWAL dan baris prasyarat tiap butir (YA/TIDAK); tanda pilihan seluruh butir yang sudah dijawab; kolom CATATAN OBJEK PENGAWASAN berisi catatan pengawas, rekomendasi, dan daftar bukti dukung beserta tautannya; serta kolom KONDISI FAKTUAL dan CATATAN TIM PENGAWAS pada lembar RHAS.',
      'BLOK KALKULATOR pada formulir diisi dari angka persuratan SILITA (jumlah naskah keluar & masuk, yang sudah ditindaklanjuti, dan persentase pemberkasan), menggantikan angka contoh bawaan templat supaya tidak ada data instansi lain yang ikut terkirim.',
      'Tombol "⬇️ Ekspor Excel" yang lama TETAP ADA dan tidak berubah — ia menghasilkan laporan ringkas bergaya SILITA (Ringkasan, Data Umum, Lembar Kerja, Risalah, Rekapitulasi). Gunakan "Export Model Lama" bila berkasnya akan dikirim ke tim kearsipan dalam format resmi.',
      'Peta baris formulir dijaga oleh uji otomatis: setiap kode butir instrumen dicocokkan dengan baris pernyataan dan baris opsinya di berkas templat, sehingga pergeseran baris — misalnya bila ANRI menerbitkan formulir versi baru — langsung ketahuan sebelum sampai ke pengguna.',
    ],
  },
  {
    version: 'v0.10.3 — Navigasi bawah, satu keluarga ikon, & aturan gulir mendatar',
    date: '11 September 2026',
    tag: 'Peningkatan',
    items: [
      'NAVIGASI BAWAH LEBIH LEGA: BottomNav pada ponsel disederhanakan menjadi 4 tujuan utama (Beranda, Surat, Kalender, Notifikasi) dengan tata letak simetris dan ruang sentuh lebih nyaman. Menu lengkap tetap dapat dibuka kapan saja melalui tombol menu di topbar.',
      'ATURAN GULIR MENDATAR DITEGASKAN. Halaman tidak pernah boleh digeser ke samping — navigasi halaman cukup atas–bawah. Sebaliknya, komponen yang isinya memang lebar BOLEH digeser sendiri di dalam kartunya: grid kalender, tabel persuratan & kearsipan, dan bilah tab audit. Setiap wadah semacam itu kini memberi petunjuk: bayangan tipis muncul di tepi yang masih menyimpan isi dan hilang sendiri begitu gulir mentok, sehingga terlihat bahwa ada yang bisa digeser. Untuk deretan tombol, chip, dan kolom filter, pilihannya tetap membungkus ke baris berikutnya — bukan digulir.',
      'KALENDER PONSEL: grid bulanan dapat digeser mendatar di dalam kartunya sendiri (lebar minimum ±27rem, hilang mulai layar sedang) — halaman di sekitarnya tetap tidak ikut bergeser. Dipaksa muat pada layar 360px, tujuh kolom hanya menyisakan ±38px per hari: cukup untuk angka tanggal, tetapi keterangan kegiatan langsung terpotong.',
      'PEMILIH BULAN & TAHUN JADI SATU: "September 2026". Sebelumnya keduanya dua dropdown berdampingan yang berebut ruang dengan dua tombol panah pada baris yang sama — kotak tahun menuntut lebarnya sendiri sementara nama bulan tersisa sepotong ("Septemb…"). Kini satu daftar berisi bulan beserta tahunnya, dikelompokkan per tahun, dan karena hanya ia satu-satunya elemen lentur di baris itu, ia menyusut mengikuti sisa ruang berapa pun lebar layarnya (teruji utuh dari 320px sampai 430px).',
      'HALAMAN DASBOR TIDAK BISA LAGI DIGESER KE SAMPING — SAMA SEPERTI SEMUA HALAMAN LAIN. Penahan `overflow-x: clip` sebelumnya hanya dipasang pada elemen akar. Itu membuat halaman tidak bisa DIGULIR mendatar, tetapi area luapannya tetap ada dan Chrome Android masih mengizinkan pengguna MENGGESER layar ke dalam area tersebut — karena itu halaman Kalender terasa bisa digeser sementara halaman lain tidak, dan topbar serta navigasi bawah ikut terlihat meleset. Penahan yang sama kini juga dipasang pada wadah isi halaman, sehingga luapan dari dalam halaman berhenti di situ. Isi yang memang lebar tetap bisa digeser di dalam wadahnya sendiri seperti biasa.',
      'BUKU SURAT JADI SATU PINTU. Menu "Surat Keluar" kini bernama "Buku Surat" dan berisi Daftar Surat, Registrasi Surat Masuk (khusus hak Kearsipan), serta Registrasi Surat Keluar. Daftarnya mendapat kolom STATUS yang menyatakan tiap baris Masuk atau Keluar, dengan tab Semua / Masuk / Keluar untuk menyaringnya. Surat keluar tetap terbuka bagi seluruh pegawai; surat masuk hanya tampil bagi pemegang hak Kearsipan — sesuai pembatasan yang memang sudah berlaku di server.',
      'HALAMAN "DAFTAR SURAT" LAMA DILEBUR KE BUKU SURAT beserta seluruh fiturnya: filter kategori & rentang tanggal, Export Excel, kolom status arsip dan hitung mundur retensi, tautan berkas PDF, serta aksi edit & hapus. Kolom dan tombol yang khas surat masuk hanya muncul pada baris surat masuk, sehingga daftar campuran tetap mudah dibaca. Alamat lama /dashboard/surat dialihkan otomatis agar tautan & bookmark tidak mati, dan menu gandanya di grup Kearsipan dihapus.',
      'MEMBACA BUKU SURAT KINI TERBUKA UNTUK SELURUH PEGAWAI. Sebelumnya daftar surat masuk hanya dapat dibuka pemegang hak Kearsipan — endpoint-nya pun ditolak server untuk peran lain. Kini batasnya dipindah ke tempat yang tepat: siapa pun yang login boleh MELIHAT surat masuk maupun keluar (pegawai memang perlu menelusuri surat yang menyangkut pekerjaannya), sementara yang dibatasi adalah tindakan MENGUBAH data. Registrasi Surat Keluar tetap terbuka untuk semua peran; Registrasi Surat Masuk, penyuntingan, dan penghapusan tetap khusus Kearsipan — tombolnya tidak digambar bagi peran lain dan server tetap menolaknya. Daftar ini hanya terbuka di balik login; halaman publik tanpa login punya endpoint tersendiri yang menyensor naskah Rahasia/Terbatas.',
      'EXPORT EXCEL SELALU MEMUAT SURAT MASUK & KELUAR SEKALIGUS, apa pun tab yang sedang dibuka — kolom "Jenis" di berkasnya sudah dilengkapi autofilter dan baris header dibekukan, sehingga memilah di dalam Excel lebih luwes daripada mengunduh ulang per jenis. Filter lain (kata kunci, kategori, rentang tanggal) tetap mengikuti layar. Tombol ini kini juga dapat dipakai semua peran.',
      'TAUTAN PUBLIK MEMBAWA KONTEKSNYA. Tombol "Link Publik" kini menyalin alamat lengkap dengan tahun dan jenis surat yang sedang dilihat, dan halaman publik membaca parameter itu saat dibuka. Penerima tautan di WhatsApp mendarat pada daftar yang SAMA dengan yang dimaksud pengirim, bukan daftar lengkap yang harus disaring ulang. Aturan keterbukaannya tidak berubah: naskah bersifat Rahasia/Terbatas tetap disensor otomatis (perihal, tujuan, dan berkasnya tidak dibagikan).',
      'PINTASAN REGISTRASI: dua kartu "Registrasi Surat Masuk" dan "Registrasi Surat Keluar" tampil di Buku Surat maupun di atas kedua formulirnya, sehingga berpindah jenis input cukup satu ketukan tanpa membuka sidebar — pola yang sama dengan pilihan topik pada Panduan & Dasar Hukum. Kartu surat masuk hanya digambar bagi pemegang hak Kearsipan.',
      'NAVIGASI BAWAH: tombol "Surat" kini selalu menuju Buku Surat untuk semua peran, bukan lagi ke halaman yang berbeda-beda tergantung hak akses.',
      'PENYEBUTAN DISERAGAMKAN: grup menu "Persuratan" menjadi "Kearsipan", peran "Admin Surat" menjadi "Admin Kearsipan", dan menu "Audit Kearsipan" menjadi "ASKI Tamalanrea". Ini penggantian NAMA TAMPILAN saja — nilai peran di basis data dan pemeriksaan hak akses di server tidak berubah, sehingga tidak ada akun yang perlu disetel ulang.',
      'ALAT UKUR DI PERANGKAT: menambahkan `?audit=1` pada alamat halaman mana pun (mis. /dashboard/kalender?audit=1) menampilkan panel kecil berisi hasil pengukuran halaman yang sedang tampil — apakah ia bisa digeser ke samping, dan elemen mana persisnya yang melewati tepi area isi beserta cuplikan teksnya. Tanpa parameter itu panel tidak pernah digambar.',
      'NAVIGASI BAWAH KINI SELALU PRESISI, TERMASUK SAAT LAYAR TER-ZOOM. Tiga perbaikan sekaligus. (1) Bilah bawah menempel pada viewport TATA LETAK, bukan pada bagian layar yang benar-benar terlihat; begitu halaman ter-zoom — sering tanpa sengaja saat menggeser kalender atau tabel lebar — bilahnya tertinggal pada ukuran lama sehingga "Beranda" terpotong di tepi kiri, jarak antaritem terlihat meleset, dan bila digeser cukup jauh bilahnya lenyap. Kini posisinya mengikuti area yang benar-benar dilihat pengguna (visualViewport), sementara pada keadaan normal tidak ada satu pun gaya yang diubah. (2) Latar tembus pandang berefek blur diganti warna pekat: blur pada elemen melayang memaksa Chrome menyusun lapisan tersendiri setiap kali halaman bergulir, dan pada sejumlah ponsel Android lapisan itu sesekali gagal tergambar — inilah sebab bilah bawah "hilang sendiri". Sebagai bonus, label menu jadi lebih terbaca di atas grid kalender yang berwarna-warni. (3) Gesekan di dalam wadah yang bisa digulir mendatar (kalender, tabel persuratan, bilah tab audit) dibatasi hanya untuk menggulir, sehingga tidak lagi berubah menjadi cubitan yang memperbesar halaman.',
      'SATU KELUARGA IKON UNTUK SELURUH APLIKASI. Emoji yang dipakai sebagai ikon (📍 👤 📎 ✅ ⚠ 🔒 💡 🗄️ dan lainnya) serta 21 SVG yang digambar terpisah dengan ketebalan berbeda-beda (1,4 / 2 / 2,5) kini diganti satu set ikon garis: kanvas 24×24, tebal 1,75, mengikuti warna teks di sekitarnya. Emoji digambar oleh font sistem sehingga bentuk dan warnanya berbeda di Android, iOS, dan Windows — ikon baru tampil sama di semua perangkat, termasuk pada mode gelap. Seluruh setnya (±70 ikon) hanya menambah ±8 KB terkompresi dan tanpa satu pun paket baru.',
      'KATEGORI NOTIFIKASI seragam di empat tempat (lonceng topbar, Beranda, halaman Notifikasi, daftar admin): ikon bernuansa warna kategori, sehingga notifikasi "Penting" langsung terbaca tanpa perlu membaca labelnya.',
      'HALAMAN UJI KOMPONEN (UI Kit) — khusus Superadmin, ada di menu "Mengenai SILITA". Seluruh komponen ditampilkan bersama keadaannya (kosong, terisi, galat, nonaktif, teks kepanjangan), lengkap dengan pemindai yang mengukur apakah halaman bisa digeser ke samping serta penunjuk lebar layar & tema. Dibuka dari ponsel lalu dari komputer, perbedaan gaya antara keduanya langsung terlihat.',
      'HURUF ANTARMUKA DIJUJURKAN. Pengaturan lama meminta huruf "Inter" padahal berkasnya tidak pernah dimuat, sehingga setiap perangkat diam-diam memakai huruf bawaannya. Kini tumpukan huruf ditulis apa adanya (huruf antarmuka sistem) — tampil seketika, nol kilobita diunduh, dan tanpa kedipan huruf saat halaman dibuka.',
    ],
  },
  {
    version: 'v0.10.1 — Perbaikan tata letak ponsel & pembersihan tampilan',
    date: '11 September 2026',
    tag: 'Perbaikan',
    items: [
      'ROADMAP SILITA: judul kartu yang terbaca VERTIKAL (satu huruf per baris) di ponsel sudah diperbaiki. Penyebabnya tiga lencana di sisi kanan — status, tingkat kemudahan, prioritas — ditandai tidak boleh menyusut, sehingga kolom judul di kiri terjepit hingga nyaris nol lebar. Lencana kini turun ke barisnya sendiri di ponsel dan baru berjajar di kanan mulai layar sedang.',
      'KALENDER KEGIATAN: bilah navigasi bulan tidak lagi meluap keluar kartu. Sebelumnya panah ‹ ›, pemilih bulan, pemilih tahun, dan tautan "Hari ini" berdesakan dalam satu baris sehingga nama bulan terpotong menjadi "Septembe" dan tombol › terdorong ke luar. Karena satu elemen yang melebihi lebar layar sudah cukup membuat SELURUH halaman bisa digeser ke samping, navigasi bawah dan topbar — yang menempel pada layar, bukan pada halaman — ikut terlihat meleset. Bilah itu kini tersusun dua baris di ponsel.',
      'KALENDER — KETERANGAN KEGIATAN MEMANJANG KE KANAN. Begitu ada kegiatan atau surat baru, kartu Briefing di halaman Kalender melar jauh melewati layar (terukur 893px pada layar 390px — hampir tiga kali lebar layar). Penyebabnya halus: daftar ringkasan memakai pemotongan teks (elipsis), tetapi pemotongan itu justru TIDAK bekerja di dalam kolom grid yang tidak dibatasi — ia malah menjadikan lebar minimum kolom sepanjang seluruh judul. Grid ringkasan kini dibatasi, dan aturan pemotongan teks diperbaiki secara menyeluruh sehingga judul panjang selalu terpotong rapi dengan elipsis, bukan menarik kartunya memanjang.',
      'FILTER RENTANG TANGGAL (Arsip & Penyusutan, Daftar Surat, Kategori Bagian/Seksi): tanggalnya tidak lagi terpotong. Sebelumnya dua kolom tanggal berdesakan sehingga yang tampil hanya "09/01/" tanpa tahun. Kolom tanggal kini boleh turun ke baris berikutnya dan terbaca utuh.',
      'Ditambahkan jaring pengaman agar halaman tidak bisa digeser ke samping walau ada elemen yang meluap. Konten yang memang lebar — tabel persuratan, grid kalender, bagan struktur organisasi — tetap dapat digeser di dalam wadahnya sendiri.',
      'Ikon pada kerangka aplikasi (menu, lonceng, tema terang/gelap, Akun Saya, Keluar, panah buka-tutup, keadaan kosong) diganti dari emoji menjadi ikon garis. Emoji digambar oleh font sistem, sehingga bentuk dan warnanya berbeda-beda antara Android, iOS, dan Windows; ikon baru mengikuti warna teks di sekitarnya dan tampil sama di semua perangkat.',
      'Judul halaman diseragamkan di 39 berkas: 22px di ponsel, 24px di layar lebar, tebal biasa menggantikan ekstra tebal, dengan jarak huruf sedikit dirapatkan.',
      'Sidebar dibersihkan. Dua lapis tekstur — garis diagonal berulang dan kisi titik — dihapus, menyisakan satu gradien navy dengan cahaya lembut di puncak. Masing-masing tekstur hanya 3–8% opasitas, tetapi di belakang daftar menu yang panjang keduanya terbaca sebagai pola yang "bergerak" saat menu digulir.',
      'Perpindahan antarhalaman diberi peredupan 180 ms agar tidak terasa patah. Murni satu keyframe CSS tanpa tambahan JavaScript, dan otomatis dilewati bila pengguna mematikan animasi di setelan perangkatnya.',
      'Baris tabel kini menyala halus saat ditunjuk (hanya di perangkat berpenunjuk), membantu mata mengikuti satu baris panjang sampai kolom terakhir.',
    ],
  },
  {
    version: 'v0.10 — SILITA jadi aplikasi ponsel (PWA) & pembenahan tampilan',
    date: '11 September 2026',
    tag: 'Baru',
    items: [
      'SILITA kini DAPAT DIPASANG sebagai aplikasi. Di Android/Chrome dan di desktop akan muncul ajakan "Pasang aplikasi" pada halaman Login dan Beranda; di iPhone caranya dipandu langkah demi langkah (Safari → Bagikan → Tambah ke Layar Utama). Setelah terpasang, SILITA terbuka dari layar utama tanpa bilah alamat, dengan ikon Kecamatan Tamalanrea sendiri.',
      'Ikon aplikasi resmi dibuat dalam ukuran 192px, 512px, dan versi "maskable" (untuk ikon bulat/kotak di Android), ditambah ikon Layar Utama iPhone. Manifest aplikasi dilengkapi pintasan cepat: tekan lama ikon SILITA untuk langsung membuka Buku Surat, Registrasi Surat Keluar, Notifikasi, atau Kalender Kegiatan.',
      'Aplikasi tidak lagi "putih" saat sinyal buruk. Kerangka aplikasi disimpan di perangkat oleh service worker, sehingga SILITA tetap terbuka dan menampilkan halaman "Tidak ada koneksi" yang jelas. CATATAN KEAMANAN: yang disimpan HANYA kerangka aplikasinya — tidak satu pun data surat, kearsipan, atau kepegawaian ikut tersimpan di perangkat, dan seluruh cache dibersihkan saat pengguna menekan Keluar.',
      'Pembaruan aplikasi tidak lagi menukar halaman diam-diam saat Anda sedang mengisi formulir. Bila ada versi baru, muncul ajakan "Versi baru tersedia — Muat ulang" yang Anda tekan sendiri ketika siap. Status luring juga ditampilkan agar kegagalan menyimpan bisa dipahami.',
      'MUAT AWAL JAUH LEBIH RINGAN. Sebelumnya seluruh 60-an halaman dasbor diunduh sekaligus dalam satu berkas ±1 MB (296 KB terkompresi) sebelum layar pertama muncul. Kini setiap halaman diunduh saat pertama dibuka: muat awal turun menjadi ±86 KB terkompresi — sekitar 3,5 kali lebih ringan, terasa sekali pada jaringan seluler.',
      'NAVIGASI BAWAH untuk ponsel: Beranda, Surat, Kalender, Notifikasi, dan Menu kini berada di tepi bawah layar — dalam jangkauan jempol. Sebelumnya satu-satunya jalan berpindah halaman adalah tombol ☰ di pojok kiri atas, sudut yang paling sulit dijangkau, dan aplikasi terpasang tidak punya tombol kembali peramban.',
      'Formulir tidak lagi membuat halaman ter-zoom di iPhone. Safari memperbesar halaman setiap kali kursor masuk ke kolom isian berukuran di bawah 16px, dan halaman tertinggal dalam keadaan ter-zoom; seluruh kolom isian kini berukuran 16px di ponsel.',
      'Tampilan menyesuaikan poni dan garis beranda iPhone (safe area), sehingga topbar tidak tertimpa poni dan tombol paling bawah tidak tertutup garis beranda saat aplikasi dibuka layar penuh.',
      'Jendela (modal) berubah menjadi lembar yang naik dari bawah di ponsel, dengan tombol tutup dalam jangkauan jempol, fokus papan ketik yang terkunci di dalamnya, dan latar belakang yang tidak ikut tergulir. Panel notifikasi yang sebelumnya terpotong di layar sempit kini melebar rapi.',
      'Tabel persuratan & kearsipan kini digeser sendiri tanpa menggeser seluruh halaman, dan gesekan mendatar di dalamnya tidak lagi memicu "geser untuk kembali" di iOS. Tombol Simpan yang menempel di bawah formulir CMS berhenti tepat di atas navigasi bawah, bukan di baliknya.',
      'MODE GELAP dirapikan menyeluruh: 101 kotak status, lencana, dan peringatan yang dulu memakai warna terang tetap (dan menyala di layar gelap) kini punya pasangan gelapnya masing-masing. Ditambah penanda fokus papan ketik yang konsisten, target sentuh minimal 44px pada seluruh tombol, dan bilah gulir bertema.',
      'Logo pada halaman Login, Landing, dan portal publik diganti dari SVG 359 KB menjadi PNG 55 KB dengan tampilan sama — menghemat hampir 300 KB pada layar pertama yang dilihat pegawai.',
    ],
  },
  {
    version: 'v0.9.1.2 — Audit Kearsipan lebih ringkas + penyelarasan Surat ↔ JRA ↔ Audit',
    date: '10 September 2026',
    tag: 'Peningkatan',
    items: [
      'Bukti dukung kini menerima tiga bentuk: BERKAS yang diunggah, TAUTAN ke penyimpanan luar (mis. map Google Drive — banyak bukti dukung ASKI memang berupa map berisi puluhan berkas), dan CATATAN tertulis untuk bukti fisik yang tidak dapat diunggah. Tautan disimpan lengkap dan ikut tercetak utuh pada laporan Excel agar dapat dibuka tim pengawas.',
      'Daftar butir yang panjang dirapikan: sub-aspek menjadi accordion berlencana kemajuan ("6/7 butir terisi"), dan setiap butir menjadi kartu terlipat yang saat tertutup hanya menampilkan kode, bunyi butir, level, serta jumlah buktinya. Hanya butir yang sedang dikerjakan yang terbuka.',
      'Panel "butir belum terisi" di puncak halaman penilaian menjelaskan apa yang harus dilakukan pada tiap butir yang tersisa — dan mengkliknya langsung membuka butir itu serta menggulir ke sana.',
      'Status penyimpanan kini terlihat: bilah khusus menyatakan "Draft tersimpan otomatis pukul HH.MM", "Ada perubahan yang belum tersimpan", atau "Menyimpan…", lengkap dengan tombol "Simpan Draft" dan peringatan sebelum tab ditutup saat masih ada suntingan. Penyimpanan yang gagal dikembalikan ke antrean sehingga tombol Simpan benar-benar mencoba ulang isian yang sama.',
      'Tombol "+ Audit Baru" kini membuka modal ringkas berisi empat isian inti (nama unit, tahun pengawasan, masa audit, lingkup data); DATA UMUM selengkapnya dilengkapi belakangan pada tab Data Umum.',
      'Bantuan di tempat: tombol "?" di kepala halaman memuat ringkasan cara pakai beserta tautan ke Panduan & Dasar Hukum → Audit Kearsipan, dan tanda "?" pada setiap butir menjelaskan singkat apa yang diperiksa serta bukti dukung apa yang diminta.',
      'PENYELARASAN Surat ↔ JRA ↔ Audit. Audit Unit Pengolah kini punya "Lingkup data rekognisi" sehingga angkanya dihitung dari surat unit yang dinilai saja, bukan seluruh surat kecamatan. Kolom "Unit pengolah" pada Registrasi Surat Masuk diubah dari isian teks bebas menjadi dropdown Bagian/Seksi yang sama dengan Registrasi Surat Keluar — sebelumnya satu unit bisa tersimpan dalam beberapa ejaan sehingga penyaringan per unit diam-diam kehilangan sebagian suratnya.',
      'Menyunting kode klasifikasi pada Buku Nomor Surat kini ikut melengkapi metadata kearsipan arsip turunannya yang masih kosong (retensi, nasib akhir, klasifikasi keamanan). Sebelumnya arsip yang terlanjur dibuat sebelum kodenya diisi selamanya berretensi 0 — tidak pernah muncul sebagai jatuh tempo di menu Penyusutan, dan tidak terhitung pada butir retensi Audit Kearsipan.',
      'Surat lama yang status arsipnya kosong (dibuat sebelum kolom daur hidup ada) otomatis diperbaiki menjadi "Aktif" saat aplikasi dijalankan — sebelumnya arsip seperti itu tidak muncul di tab mana pun pada menu Arsip & Penyusutan.',
      'Kejujuran rekognisi ditingkatkan: kegiatan "Penggandaan" naskah keluar tidak lagi dianggap terpenuhi otomatis. Kolom yang dipakai sebelumnya terisi sendiri oleh default JRA, sehingga menaikkan nilai atas sesuatu yang tidak pernah benar-benar diperiksa. Kini kegiatan itu disebut terang-terangan sebagai perlu verifikasi manual.',
    ],
  },
  {
    version: 'v0.9.1 — Audit Kearsipan (ASKI) dengan rekognisi otomatis',
    date: '10 September 2026',
    tag: 'Baru',
    items: [
      'Menu baru: Persuratan → Audit Kearsipan, dengan dua halaman terpisah untuk Unit Pengolah dan Unit Kearsipan. Keduanya memuat instrumen resmi Formulir ASKI PEMDA 2025 secara utuh — 28 butir (UP) dan 19 butir (UK) lengkap dengan lima opsi a–e, definisi operasional, dan dasar hukum tiap butir.',
      'REKOGNISI OTOMATIS: sebelum auditor menilai, SILITA membaca sendiri jejak persuratan & kearsipan yang sudah ada — kelengkapan sampel naskah dinas keluar, persentase surat masuk yang didisposisikan, kegiatan pengendalian naskah, pemberkasan (kode klasifikasi), penerapan klasifikasi keamanan (SKKAAD), arsip yang belum melewati retensi JRA, penataan boks arsip inaktif, alih media arsip berpotensi permanen, serta intensitas pemindahan, pemusnahan, dan penyerahan — lalu menyarankan level beserta angka pendukungnya. Butir tanpa jejak digital (verifikasi TTE, kondisi ruang simpan, sertifikasi arsiparis) sengaja ditandai "Verifikasi manual" alih-alih ditebak.',
      'Tombol "Isi otomatis butir kosong" mengisi butir yang belum dijawab tanpa pernah menimpa penilaian yang sudah ditetapkan auditor. Bila level pilihan auditor berbeda dari saran sistem, selisihnya ditandai di layar dan tercatat pada laporan sebagai bahan telaah tim pengawas.',
      'Bukti dukung dilampirkan langsung pada butirnya dan dibaca memakai pipeline rekognisi yang SAMA dengan registrasi surat masuk/keluar — nomor, tanggal, dan hal naskah terisi sendiri, dan bila nomornya cocok dengan surat yang sudah terdaftar, bukti otomatis tertaut ke arsipnya.',
      'Rekapitulasi mengikuti rumus formulir resmi (nilai ÷ nilai standar × bobot sub-aspek × 100, lalu dikali bobot aspek) beserta predikat AA sampai D. Butir yang gugur — karena pernyataan awal, prasyarat berjawaban TIDAK, atau bertanda "-" pada formulir — dikeluarkan dari nilai DAN dari nilai standar, sehingga nilai unit tidak turun karena hal yang bukan kewajibannya.',
      'Tombol "Ekspor Excel" menghasilkan satu berkas berisi lima lembar: Ringkasan, Data Umum, Lembar Kerja, Risalah Hasil Audit Sementara, dan Rekapitulasi Nilai — setara lampiran resmi, namun dengan tampilan modern: kop berwarna, baris berselang, level berwarna, panel beku, dan autofilter.',
      'Dokumen audit dapat "Ditetapkan" untuk mengunci seluruh jawaban, dan dibuka kembali menjadi draft bila ada perbaikan. Penetapan ditolak selama masih ada butir yang belum dijawab.',
      'Sidebar kini menampilkan menu Audit Kearsipan dengan submenu Unit Pengolah dan Unit Kearsipan dalam kelompok Persuratan yang rapi.',
    ],
  },
  {
    version: 'Daftar Surat Publik, Export Excel & Audit Keamanan',
    date: '23 Agustus 2026',
    tag: 'Baru',
    items: [
      'Tautan publik register surat: Buku Surat Keluar di /publik/surat-keluar dan Daftar Buku Surat (masuk & keluar) di /publik/buku-surat. Keduanya dapat dibuka siapa saja tanpa login, selalu memuat daftar terbaru, dan siap dibagikan lewat WhatsApp atau website kecamatan. Tombol "Link Publik" di halaman Buku Surat Keluar & Persuratan menyalin tautannya langsung.',
      'Setiap baris pada daftar publik punya tombol "Detail" yang menampilkan berkas suratnya dalam tampilan layar penuh (PDF maupun foto). Bila surat tidak memiliki berkas, tombol otomatis nonaktif dan tidak ada pop-up yang muncul.',
      'Kerahasiaan tetap terjaga: berkas surat bersifat Rahasia atau berklasifikasi keamanan Terbatas/Rahasia dikecualikan dari daftar publik sesuai UU 14/2008 — barisnya tetap tercatat demi keutuhan nomor register, tetapi berkas dan rincian halnya tidak dibagikan.',
      'Tombol "Export Excel" pada Buku Surat Keluar dan Persuratan. Berkas mengikuti filter yang sedang aktif (tahun, status, kata kunci, kategori, rentang tanggal) — bukan hanya baris yang tampak di layar — dengan tata letak rapi: kop instansi, ringkasan filter, header berwarna, baris zebra, baris header yang membeku & ikut tercetak di tiap halaman, autofilter, tautan langsung ke berkas surat, dan blok tanda tangan Camat Tamalanrea.',
      'Daftar surat pada menu Persuratan kini punya navigasi halaman. Sebelumnya daftar diam-diam terpotong pada 20 surat pertama tanpa penjelasan.',
      'Audit keamanan & perbaikan: rate limit tidak lagi bisa dilewati dengan memalsukan header proxy, pesan galat teknis dari server tidak lagi bocor ke pengguna saat production, status nomor surat divalidasi, penghapusan surat/nomor kini berjalan dalam satu transaksi dan ikut membersihkan berkasnya dari server, serta pembersihan otomatis token logout kedaluwarsa agar API tetap gesit.',
    ],
  },
  {
    version: 'Bank Sampah jadi submenu sendiri & indeks berita baru',
    date: '3 Agustus 2026',
    tag: 'Baru',
    items: [
      'Direktori Bank Sampah pindah dari kartu Pemilahan Sampah ke submenu tersendiri: Berita → Bank Sampah. Judul bagian, pengantar, dan seluruh titiknya kini disimpan terpisah, sehingga menyunting direktori tidak lagi berisiko menimpa panduan Pemilahan Sampah yang sedang dikerjakan admin lain (dan sebaliknya). Data yang sudah Anda isi dipindahkan otomatis — tidak ada yang perlu dimasukkan ulang.',
      'Daftar titik diperbarui mengikuti Daftar Bank Sampah Unit (BSU) 2026 terbaru: 59 titik di 8 kelurahan, lengkap dengan alamat, RT/RW, ketua, dan nomor kontak. (Daftar resmi menyebut 60 karena BSU Cinta Damai tercantum dua kali.)',
      'Website publik: bagian "Berita & Agenda" pada halaman Berita diubah menjadi carousel berisi 6 berita terbaru. Seluruh berita beserta pencarian, filter topik, wilayah, rentang waktu, dan urutan kini punya halaman sendiri di /berita/semua.',
    ],
  },
  {
    version: 'Berita: Direktori Bank Sampah & Galeri 10 Foto',
    date: '30 Juli 2026',
    tag: 'Baru',
    items: [
      'Menu Berita → "Pemilahan Sampah" kini memuat Direktori Bank Sampah: titik Bank Sampah Unit (BSU) Kecamatan Tamalanrea sesuai Daftar BSU 2026, dikelompokkan per kelurahan. Buka satu kelurahan untuk menambah, menyunting, mengurutkan, atau menghapus titiknya — perubahan langsung tampil di website tanpa deploy ulang. (Sejak 3 Agustus 2026 direktori ini pindah ke submenu Berita → Bank Sampah.)',
      'Data awal sudah terisi lengkap dari daftar resmi: alamat, RT, RW, penanggung jawab, dan nomor kontak. Tersedia juga kolom koordinat Google Maps yang bisa dilengkapi kemudian. Kolom yang dikosongkan otomatis disembunyikan di website.',
      'Galeri gambar berita dinaikkan dari maksimal 5 menjadi 10 foto per berita.',
      'Tampilan bagian Pemilahan Sampah di website dirapikan menjadi empat sub-bagian bernomor (jenis sampah, kewajiban & sanksi, direktori bank sampah, dasar hukum) dan teks bawaannya diperpendek — substansi serta dasar hukumnya tidak berubah.',
    ],
  },
  {
    version: 'Kepegawaian: Pengingat Kenaikan Pangkat & Pensiun',
    date: '16 Juli 2026',
    tag: 'Baru',
    items: [
      'Menu Kepegawaian → "Kenaikan Pangkat": perkiraan jadwal KP reguler (siklus 4 tahun dari TMT Golongan) beserta pangkat tujuan, syarat, dan dasar hukum. Admin Kepegawaian melihat monitoring seluruh pegawai.',
      'Menu Kepegawaian → "Pengingat Pensiun": perhitungan Batas Usia Pensiun (BUP) otomatis dari tanggal lahir & jenis jabatan (UU 20/2023) — 58/60/65 tahun, dengan hitung mundur & monitoring pegawai yang pensiun ≤ 2 tahun lagi.',
      'Menu "Eviden Hadir Acara" dipindahkan ke dalam grup Kepegawaian agar lebih rapi.',
    ],
  },
  {
    version: 'Kalender, Persuratan & Panduan',
    date: '16 Juli 2026',
    tag: 'Peningkatan',
    items: [
      'Kalender Kegiatan: klik tanggal membuka pop-up rincian harian bergaya Google Calendar (ringkasan + linimasa per jam); tombol "+" cepat di tiap tanggal (khusus pengelola kalender).',
      'Tautan publik kalender kini menampilkan preview grid pekan berjalan yang bisa diklik per hari, dengan tata letak lebih rapi.',
      'Panduan & Dasar Hukum: section interaktif Surat Edaran Klasifikasi & Penomoran 2026 (kelompok kode 000–900 + pembedahan format nomor) beserta lampiran PDF, serta tutorial penomoran dan daur hidup arsip (kapan Inaktif, Musnah, Serah).',
      'Ekspor Kearsipan (Daftar Inaktif & Pemusnahan) kini bergaya lampiran resmi dalam file terpisah, lengkap dengan blok tanda tangan "Mengetahui" Camat Tamalanrea (nama & NIP otomatis dari data pegawai).',
    ],
  },
  {
    version: 'Perbaikan Sinkronisasi Nomor Surat',
    date: '16 Juli 2026',
    tag: 'Perbaikan',
    items: [
      'Memperbaiki bug: mengubah nomor surat pada Registrasi Surat Masuk kini ikut memperbarui nomor pada penugasan & notifikasi turunannya (sebelumnya tertinggal nomor lama).',
    ],
  },
  {
    version: 'Pembaruan Juli 2026',
    date: '13 Juli 2026',
    tag: 'Baru',
    items: [
      'Menu "Mengenai SILITA": Apa itu SILITA?, Apa yang Baru, Roadmap SILITA, dan Tiket Support.',
      'Beranda kini menampilkan rangkuman pribadi "Hari Ini" & "Pekan Ini".',
      'Tiket Support: ajukan kendala/usulan langsung dari dashboard, ditangani Superadmin.',
      'Buku Nomor Surat: input manual dengan sisipan huruf (mis. 315a) bila nomor perlu digunakan ulang, klasifikasi arsip lebih lengkap, dan kode unit default "KCT".',
    ],
  },
  {
    version: 'Penyempurnaan Kalender & Briefing',
    date: '13 Juli 2026',
    tag: 'Peningkatan',
    items: [
      'Kartu Briefing Kegiatan dirapikan: tampilan "Hari Ini" & "Pekan Ini" lebih ringkas dan modern.',
      'Tautan publik kalender kini mudah dibaca (mis. /kal/briefing-pekan-2-juli-2026) dan memuat Pengumuman & Arahan.',
      'Ringkasan Bulan dibuat lebih simpel; jenis tag kegiatan tersedia lewat tombol "Jenis Tag" di header kalender.',
      'Penggunaan ikon/emoji pada antarmuka dikurangi agar tampil lebih profesional.',
    ],
  },
  {
    version: 'Perbaikan Sinkronisasi Ulang Tahun',
    date: '13 Juli 2026',
    tag: 'Perbaikan',
    items: [
      'Kartu "Ucapan Ulang Tahun" kini selalu sinkron dengan agenda ulang tahun pada briefing harian/pekanan.',
      'Menu Persuratan dirapikan: Daftar Surat, Unggah Surat, dan Kategori pada satu tingkat.',
    ],
  },
];

const TAG_TONE: Record<NonNullable<ReleaseEntry['tag']>, 'success' | 'info' | 'warning'> = {
  Baru: 'success',
  Peningkatan: 'info',
  Perbaikan: 'warning',
};

export default function WhatsNewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Apa yang Baru</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-2xl">
          Catatan pembaruan SILITA — fitur baru, peningkatan, dan perbaikan terbaru.
        </p>
      </div>

      <div className="space-y-4">
        {RELEASES.map((r) => (
          <Card key={r.version + r.date} className="p-5">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-[var(--color-text-primary)]">{r.version}</h2>
                {r.tag && <Badge tone={TAG_TONE[r.tag]}>{r.tag}</Badge>}
              </div>
              <span className="text-xs text-[var(--color-text-secondary)]">{r.date}</span>
            </div>
            <ul className="space-y-2">
              {r.items.map((it, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-[var(--color-text-primary)]">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] shrink-0" />
                  <span className="leading-relaxed">{it}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
