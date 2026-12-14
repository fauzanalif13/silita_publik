# Fitur Baru — Briefing, Buku Nomor Surat, & Cuti

Dokumen ini merangkum tiga fitur yang ditambahkan ke SILITA.

## 1. Briefing Kegiatan (WhatsApp)

Menu **Briefing Kegiatan** (semua staf yang login dapat melihat kartu ringkasan;
menyusun & menyalin pesan hanya untuk **Superadmin, Admin Surat, Admin
Kepegawaian**).

- **Kartu ringkasan pekanan** (mirip ringkasan bulanan) tampil untuk semua
  pegawai di akun masing-masing — tanpa perlu dikirim.
- **Tiga pesan siap-salin** (klik **Salin** → tempel manual ke grup WhatsApp):
  1. **Briefing Mingguan** — rangkuman agenda Senin–Jumat pekan berjalan.
     Header: `Kegiatan Kecamatan Tamalanrea — Pekan N (13–17 Juli 2026)`.
  2. **Briefing Harian** — agenda hari ini, pembaruan agenda pekan ini (≤36 jam),
     dan surat masuk terbaru (≤24 jam).
  3. **Ucapan Ulang Tahun** — untuk pegawai yang berulang tahun hari ini
     (template sesuai permintaan).
- **Tautan publik kalender** disertakan di akhir pesan mingguan & harian. Tautan
  bersifat **unik per pekan** (`/kal/<token>`), otomatis dibuat, dan **sinkron
  real-time** (membaca database langsung tiap diakses).

### Kalender publik (`/kal/:token`)

Tanpa login. Menampilkan agenda + **petugas/disposisi**, dapat dialihkan
**Pekan ↔ Bulan**. Detail lengkap sengaja dibatasi agar pengunjung terdorong
**login ke SILITA** (ada ajakan login yang menonjol).

### Endpoint
- `GET /api/v1/briefing/overview` — data kartu (semua staf).
- `GET /api/v1/briefing/messages` — 3 pesan siap salin (role briefing).
- `GET /api/v1/public/calendar/:token?view=week|month` — publik, tanpa login.

## 2. Buku Nomor Surat

Menu **Buku Nomor Surat** (semua staf).

- **Ambil nomor mandiri tanpa persetujuan** — cukup isi klasifikasi, jenis
  naskah, sifat, hal, tujuan, unit, lalu **Ambil Nomor**.
- **Booking beberapa nomor sekaligus** (1–20) — nomor berurutan.
- **Anti-duplikat**: pencacah per tahun dinaikkan secara atomik
  (`INSERT … ON CONFLICT DO UPDATE … RETURNING`) + indeks unik `(year, seq)`,
  sehingga nomor yang sudah diambil **tidak akan pernah terambil lagi**, bahkan
  saat banyak staf mengambil bersamaan.
- **Buku ber-indeks & bertahun**: filter tahun, status, pencarian, dan
  paginasi. Setiap nomor dapat **diklik** untuk melihat detail & **berkas
  suratnya** (bila sudah dikaitkan).
- **Admin Surat / Superadmin**: **Input Manual** nomor yang belum tersinkron,
  serta **edit** & **batalkan** (status `void`, tetap tercatat demi audit).
- Format nomor: `{urut}/{klasifikasi}/{unit}/{bulan romawi}/{tahun}`
  (mengikuti tata naskah dinas & referensi Srikandi).

### Endpoint
- `POST /nomor-surat/ambil`, `GET /nomor-surat`, `GET /nomor-surat/:id`,
  `GET /nomor-surat/years`, `GET /nomor-surat/options` (semua staf).
- `POST /nomor-surat/manual`, `PUT /nomor-surat/:id`, `DELETE /nomor-surat/:id`
  (Admin Surat & Superadmin).

## 3. Cuti (ASN)

Menu **Cuti** (semua pegawai) & **Review Cuti** (Admin Kepegawaian/Superadmin).

Mengacu kerangka cuti ASN (PP Manajemen PNS) yang dipakai Pemerintah Kota
Makassar melalui SIASN/e-Cuti. Jenis cuti: **Tahunan** (12 hari kerja/tahun,
memotong saldo), **Besar**, **Sakit** (wajib surat dokter >2 hari), **Melahirkan**,
**Alasan Penting**, **CLTN**.

- **Pengajuan mandiri** (form 1C): jenis, tanggal, alasan, alamat selama cuti,
  kontak, dokumen pendukung (PDF/JPG/PNG). Estimasi **hari kerja** otomatis
  (tidak menghitung Sabtu/Minggu).
- **Saldo cuti tahunan** per pegawai per tahun (jatah, bawaan/carry-over,
  terpakai, sisa, menunggu). Pengajuan tahunan divalidasi terhadap sisa saldo.
- **Review Admin Kepegawaian**: setuju/tolak + catatan. Persetujuan cuti tahunan
  **memotong saldo otomatis** (transaksional).
- **Atur saldo**: admin dapat menyetel jatah & carry-over per pegawai.

### Endpoint
- `GET /cuti/types`, `POST /cuti`, `GET /cuti/me`, `GET /cuti/balance`,
  `GET /cuti/:id`, `POST /cuti/:id/cancel` (semua pegawai).
- `GET /cuti`, `POST /cuti/:id/review`, `PUT /cuti-balance`
  (Admin Kepegawaian & Superadmin).

## Model & migrasi baru
`CalendarShareToken`, `LetterNumber`, `LetterNumberCounter`, `LeaveRequest`,
`LeaveBalance` — otomatis dibuat via `AutoMigrate` (tidak perlu langkah manual).

## Catatan build
- Backend: `go build ./...`, `go vet ./...`, `go test ./...` — lulus.
- Frontend: `tsc -b` (typecheck) — lulus. Jalankan `npm run build` / `npm run dev`
  di mesin Anda seperti biasa.
