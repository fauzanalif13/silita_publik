# Dasar Hukum Kearsipan & Persuratan — SILITA Kecamatan Tamalanrea

Referensi regulasi untuk integrasi total modul **Persuratan** dan **Kearsipan** SILITA
(riset per Juli 2026). Dokumen ini menjadi acuan agar fitur SILITA selaras dengan
praktik kearsipan pemerintah terkini (SRIKANDI/ANRI) dan pembinaan Dinas Kearsipan
Kota Makassar.

## 1. Landasan hukum nasional

| Regulasi | Perihal | Relevansi untuk SILITA |
|---|---|---|
| [UU No. 43 Tahun 2009](https://peraturan.bpk.go.id/Details/38788/uu-no-43-tahun-2009) | Kearsipan — penyelenggaraan kearsipan nasional yang komprehensif & terpadu | Dasar seluruh pengelolaan arsip dinamis (aktif/inaktif) di perangkat daerah, termasuk kecamatan |
| [PP No. 28 Tahun 2012](https://peraturan.bpk.go.id/Details/5240/pp-no-28-tahun-2012) | Pelaksanaan UU 43/2009 | Mewajibkan pencipta arsip memiliki **tata naskah dinas, klasifikasi arsip, jadwal retensi arsip (JRA), serta sistem klasifikasi keamanan & akses arsip (SKKAA)** — empat instrumen pokok yang perlu direfleksikan di SILITA |
| Perpres No. 95 Tahun 2018 | Sistem Pemerintahan Berbasis Elektronik (SPBE) | Payung digitalisasi naskah dinas & arsip elektronik |
| KepmenPANRB No. 679 Tahun 2020 | Aplikasi Umum Bidang Kearsipan Dinamis (AUBKD) | Menetapkan **SRIKANDI** sebagai aplikasi umum kearsipan dinamis instansi pemerintah |
| [Peraturan ANRI No. 5 Tahun 2021](https://peraturan.bpk.go.id/Details/173489/peraturan-anri-no-5-tahun-2021) | Pedoman Umum Tata Naskah Dinas (mengganti Perka ANRI 2/2014) | Jenis, susunan & bentuk naskah dinas; pengamanan; pejabat penandatangan; pengendalian naskah masuk/keluar — acuan struktur field rekognisi surat |
| [Perka ANRI No. 19 Tahun 2012](https://arpus.acehprov.go.id/wp-content/uploads/2017/10/90Perka-ANRI-No-19-Tahun-2012-tentang-Ped.-Penyusunan-Klasifikasi-Arsip.pdf) | Pedoman Penyusunan Klasifikasi Arsip | Dasar kode klasifikasi pada kategori surat SILITA |
| [Permendagri No. 1 Tahun 2023](https://peraturan.bpk.go.id/Details/245536/permendagri-no-1-tahun-2023) | Tata Naskah Dinas di Lingkungan Pemerintah Daerah (mengganti Permendagri 54/2009) | Acuan langsung pemda/kecamatan: klasifikasi naskah menjadi **naskah arahan, korespondensi, khusus, dan lainnya**; kewenangan penandatanganan sampai tingkat kecamatan/kelurahan |
| Permendagri No. 78 Tahun 2012 | Kode Klasifikasi Arsip Kemendagri & Pemda | Rujukan kode klasifikasi (mis. 000 Umum, 045 Kearsipan) pada penomoran surat |
| UU ITE (UU 11/2008 jo. UU 19/2016 jo. UU 1/2024) | Informasi & transaksi elektronik | Keabsahan dokumen & tanda tangan elektronik (TTE) pada arsip digital |

## 2. SRIKANDI (Sistem Informasi Kearsipan Dinamis Terintegrasi) — kondisi 2025–2026

SRIKANDI adalah aplikasi umum kearsipan dinamis yang dikembangkan ANRI bersama
KemenPANRB, BSSN, dan Kominfo/Komdigi, diakses di `srikandi.arsip.go.id`. Versi 3
(berlaku 2025–2026) mencakup daur hidup arsip lengkap — pola yang SILITA tiru pada
skala kecamatan:

1. **Registrasi surat masuk** (fisik/faks/email diregistrasi ke sistem) → padanan fitur unggah + rekognisi SILITA.
2. **Disposisi berjenjang** dengan riwayat permanen → padanan Disposisi/Penunjukan SILITA.
3. **Naskah keluar + TTE** (penomoran otomatis) → padanan modul Nomor Surat SILITA.
4. **Klasifikasi arsip** sesuai aturan ANRI → padanan kategori surat (yang "belajar sendiri") di SILITA.
5. **Arsip aktif–inaktif, JRA, dan pemusnahan berbasis berita acara** → kandidat roadmap SILITA (retensi & penyusutan).

Peran pengguna SRIKANDI (Unit Kearsipan mengelola klasifikasi/JRA/pemusnahan; Tata
Usaha mengelola naskah & disposisi) sejalan dengan pemisahan role SILITA
(`superadmin`, `admin_surat`).

## 3. Dinas Kearsipan Kota Makassar

- Dibentuk dengan **Perda Kota Makassar No. 8 Tahun 2016** (pembentukan & susunan perangkat daerah), bertipe C. Situs: [arsip.makassarkota.go.id](http://arsip.makassarkota.go.id/) dan [profil di portal kota](https://makassarkota.go.id/dinas-kearsipan/).
- Visi: *"Terwujudnya arsip sebagai sumber informasi dan bahan akuntabilitas yang terpercaya menuju Makassar tertib arsip."*
- Aktif melakukan **pembinaan arsip elektronik** ke perangkat daerah ([RRI](https://www.rri.co.id/daerah/241536/dinas-kearsipan-kota-makassar-melaksanakaan-pembinaan-arsip-elektronik)) — kecamatan termasuk objek pembinaan.
- **[Peraturan Wali Kota Makassar No. 14 Tahun 2024](https://jdih.makassarkota.go.id/dokumen/detail/peraturan-walikota-14-2024)** (subyek: Naskah Dinas) melaksanakan Permendagri 1/2023 — acuan tata naskah dinas terbaru di lingkup Pemkot Makassar, termasuk Kecamatan Tamalanrea. *(Teks lengkap di JDIH Kota Makassar; verifikasi pasal terkait sebelum dikutip formal.)*

Implikasi: format field surat, kop, dan penomoran SILITA sebaiknya mengikuti
Permendagri 1/2023 + Perwali 14/2024, sedangkan kategori/klasifikasi mengikuti pola
Perka ANRI 19/2012 / Permendagri 78/2012.

## 4. Pemetaan regulasi → fitur SILITA

| Kewajiban regulasi | Fitur SILITA |
|---|---|
| Registrasi & pengendalian naskah masuk (PerANRI 5/2021, Permendagri 1/2023) | Unggah PDF → rekognisi otomatis (tanpa AI/LLM) → arsip terverifikasi |
| Klasifikasi arsip (Perka ANRI 19/2012) | Kategori surat + kamus kata kunci yang belajar sendiri |
| Disposisi berjenjang (pola SRIKANDI) | Disposisi Unit Kerja → Seksi → Staf + penugasan otomatis |
| Naskah tanpa agenda bertanggal (edaran/pengumuman) | **Pengumuman** — informasi surat tampil di briefing/dashboard, bukan dipatok tanggal di kalender |
| Variasi jenis naskah dinas (arahan/korespondensi/khusus) | **Form field dinamis per kategori** — admin dapat menambah field sendiri (modular) |
| Autentisitas & audit arsip elektronik (UU ITE, PP 28/2012) | Berkas asli + teks ekstraksi + metode + confidence tersimpan permanen |
| JRA & penyusutan (PP 28/2012) | *Roadmap*: retensi per kategori, arsip inaktif, berita acara pemusnahan |

## Sumber

- https://peraturan.bpk.go.id/Details/38788/uu-no-43-tahun-2009
- https://peraturan.bpk.go.id/Details/5240/pp-no-28-tahun-2012
- https://peraturan.bpk.go.id/Details/173489/peraturan-anri-no-5-tahun-2021
- https://peraturan.bpk.go.id/Details/245536/permendagri-no-1-tahun-2023
- https://jdih.anri.go.id/peraturan/peraturan-pemerintah-no-28-tahun-2012
- https://jdih.makassarkota.go.id/dokumen/detail/peraturan-walikota-14-2024
- https://makassarkota.go.id/dinas-kearsipan/ · http://arsip.makassarkota.go.id/
- https://layanan.arsip.go.id/knowledgebase.php (Helpdesk Nasional SRIKANDI v3)
- https://play.google.com/store/apps/details?id=com.anri.srikandi.v3
- https://www.rri.co.id/daerah/241536/dinas-kearsipan-kota-makassar-melaksanakaan-pembinaan-arsip-elektronik
