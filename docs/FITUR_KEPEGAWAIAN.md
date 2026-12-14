# Modul Kepegawaian SILITA — Riset & Daftar Fitur (Bahan Evaluasi)

Dokumen ini merangkum (1) logika Kenaikan Gaji Berkala yang sudah diimplementasikan,
(2) peta sistem kepegawaian ASN yang berlaku di lingkup Pemerintah Kota Makassar,
dan (3) daftar fitur kepegawaian yang diusulkan untuk SILITA — **untuk dievaluasi
sebelum dikembangkan**.

---

## 1. Logika KGB yang Sudah Diimplementasikan

### Dasar aturan

| Status | Aturan | Inti ketentuan |
|---|---|---|
| PNS | PP No. 7/1977 (Pasal 11) jo. PP No. 5/2024 | KGB tiap **2 tahun** masa kerja golongan (MKG); syarat penilaian pekerjaan rata-rata minimal "Cukup" (praktik saat ini: predikat kinerja minimal **"Baik"**) |
| PPPK | PermenPANRB No. 7/2023 jo. Perpres No. 11/2024 | KGB bagi PPPK bermasa perjanjian kerja **> 2 tahun**, predikat kinerja tahunan minimal **"Baik"**; khusus **golongan V**, KGB pertama setelah **1 tahun** MKG |

### Cara sistem menghitung (backend `internal/kgb`)

1. **Dasar hitung (anchor)** dipilih berurutan berdasarkan akurasi:
   `TMT KGB terakhir` (dicatat Admin Kepegawaian sesuai SK) → `TMT Pegawai` (estimasi) → `TMT Golongan` (estimasi).
2. Jadwal berikutnya = anchor + siklus 2 tahun (maju per siklus hingga melewati hari ini).
3. Bila TMT KGB terakhir tercatat dan jadwalnya sudah lewat → ditandai **"perlu tindak lanjut"** (overdue).
4. Hasil tampil di menu **Kepegawaian → Kenaikan Gaji Berkala (KGB)**: tanggal berikutnya,
   hitung mundur, proyeksi 3 jadwal, syarat, dasar hukum, dan catatan estimasi.
5. Sistem hanya **mengingatkan jadwal** — SK KGB tetap diproses pengelola kepegawaian & BKPSDMD.

> Agar akurat, Admin Kepegawaian sebaiknya mengisi **TMT KGB Terakhir** tiap pegawai
> (menu KGB → Monitoring → "Catat TMT"), karena estimasi dari TMT Pegawai bisa meleset
> bila pegawai pernah mengalami pemutihan/penyesuaian masa kerja.

---

## 2. Peta Sistem Kepegawaian ASN Lingkup Pemkot Makassar

Sistem yang umum dipakai ASN Kota Makassar (termasuk pegawai kecamatan):

| Sistem | Pengelola | Fungsi utama | Relevansi bagi SILITA |
|---|---|---|---|
| **SIMPEG** (bkpsdmd.makassarkota.go.id) | BKPSDMD Kota Makassar | Data induk pegawai pemkot (terintegrasi hingga OPD/kecamatan sejak 2017); acuan layanan mutasi, KP, KGB, pensiun | Sumber kebenaran data resmi — SILITA melengkapi di level kecamatan, bukan menggantikan |
| **SIASN / MyASN** | BKN | Layanan mandiri ASN nasional: peremajaan data, riwayat jabatan/pangkat, usul layanan kepegawaian | Data SILITA sebaiknya konsisten dengan MyASN |
| **e-Kinerja** | BKN (integrasi SIASN) | SKP & penilaian kinerja tahunan (syarat KGB/KP) | Predikat kinerja "Baik" = syarat KGB; SILITA cukup mengingatkan, tidak menilai |
| **SSCASN** | BKN | Seleksi CASN (CPNS/PPPK) | Tidak relevan langsung |
| **Aplikasi presensi & TPP pemkot** | Pemkot Makassar | Absensi elektronik & perhitungan tambahan penghasilan | Kandidat integrasi jangka panjang |

**Posisi SILITA**: sistem *internal kecamatan* yang membuat data & layanan kepegawaian mudah
diakses pegawai sehari-hari (self-service + pengingat), sementara proses legal-formal tetap
lewat SIMPEG BKPSDMD / SIASN.

---

## 3. Daftar Fitur Kepegawaian — UNTUK DIEVALUASI

### ✅ Sudah dibangun (rilis ini)

| # | Fitur | Keterangan |
|---|---|---|
| 1 | Menu **Kepegawaian** (semua pegawai) | Data kepegawaian lengkap milik sendiri, read-only |
| 2 | Submenu **KGB** | Jadwal KGB otomatis PNS/PPPK + syarat + dasar hukum |
| 3 | **Monitoring KGB** (Superadmin & Admin Kepegawaian) | Tabel seluruh pegawai, urut jadwal terdekat, filter ≤ 90 hari, catat TMT KGB sesuai SK |
| 4 | **Notifikasi internal** | Lonceng di tiap akun; kirim ke semua/role/pegawai terpilih; role baru **Admin Kepegawaian** |

### 🔍 Usulan berikutnya (mohon dipilih prioritasnya)

| # | Fitur | Nilai guna | Perkiraan usaha | Usulan prioritas |
|---|---|---|---|---|
| 5 | **Cuti online & sisa cuti** — pengajuan berjenjang, kartu cuti digital | Menghapus blanko kertas; rekap otomatis | Sedang–besar | ⭐ Tinggi |
| 6 | **Pengingat Kenaikan Pangkat (KP)** — estimasi periode April/Oktober dari TMT golongan (siklus 4 th) | Berkas usul KP disiapkan lebih awal | Kecil (pola sama dengan KGB) | ⭐ Tinggi |
| 7 | **Monitoring Pensiun (BUP)** — daftar pegawai pensiun ≤ 2 th (58/60 th sesuai jabatan) | Perencanaan SDM & usul pensiun tepat waktu | Kecil | ⭐ Tinggi |
| 8 | **Notifikasi KGB otomatis** — sistem mengirim notifikasi H-90/H-30 ke pegawai & admin | Melengkapi #2–#4 tanpa aksi manual | Kecil | ⭐ Tinggi |
| 9 | **e-Dosir** — dokumen kepegawaian digital per pegawai (SK CPNS/PNS/pangkat/KGB, ijazah, SKP) + ceklis kelengkapan | Usul KGB/KP/pensiun tinggal unduh paket | Sedang | Sedang |
| 10 | **DUK otomatis** — Daftar Urut Kepangkatan tersusun dari data yang ada, ekspor PDF/Excel | Menghapus pekerjaan Excel tahunan | Kecil–sedang | Sedang |
| 11 | **Riwayat kepegawaian** — riwayat pangkat, jabatan, & pendidikan per pegawai (bukan hanya kondisi terkini) | Data lebih kaya utk DUK/KP | Sedang | Sedang |
| 12 | **Laporan kinerja harian/bulanan internal** | Rekap kinerja per seksi utk pimpinan | Sedang | Sedang |
| 13 | **Integrasi WhatsApp** — meneruskan notifikasi penting ke WA | Jangkauan maksimal | Besar (perlu WA Business API) | Nanti |
| 14 | **Sinkronisasi SIMPEG/SIASN** — impor berkala agar data konsisten | Satu sumber kebenaran | Besar (perlu akses API/kerja sama BKPSDMD) | Nanti |

**Rekomendasi urutan**: #8 → #6 → #7 (ketiganya kecil, memakai fondasi KGB & Notifikasi yang
sudah jadi) → #5 Cuti online → #9 e-Dosir → #10 DUK.

---

## Sumber

- BKPSDMD Kota Makassar — https://bkpsdmd.makassarkota.go.id/
- MenPANRB, "PPPK Bisa Terima Kenaikan Gaji Berkala dan Kenaikan Gaji Istimewa" —
  https://www.menpan.go.id/site/berita-terkini/menteri-panrb-pppk-bisa-terima-kenaikan-gaji-berkala-dan-kenaikan-gaji-istimewa
- PermenPANRB No. 7 Tahun 2023 — https://peraturan.bpk.go.id/Download/323262/2023permenpanrb007.pdf
- BKPSDMD Sabu Raijua, "Kenaikan Gaji Berkala PNS juga dapat dinikmati oleh PPPK" —
  https://bkpsdmd.saburaijuakab.go.id/berita/baca/kenaikan-gaji-berkala-pns-juga-dapat-dinikmati-oleh-pppk
- BKN, Sistem Informasi Kepegawaian Nasional — https://www.bkn.go.id/layanan/simpegnas/
