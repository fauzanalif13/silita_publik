# SILITA — Sistem Informasi Internal Lingkup Tamalanrea

Aplikasi internal aparatur Kecamatan Tamalanrea, Kota Makassar: persuratan, kearsipan, kepegawaian, kalender kegiatan, CMS website publik, dan asisten WhatsApp dalam satu tempat. Dapat dipasang di ponsel sebagai aplikasi (PWA).

| Lapisan | Teknologi |
|---|---|
| Frontend | React 19 + TypeScript, Vite 8, Tailwind CSS 4 |
| Backend | Go (Gin + GORM) |
| Database | PostgreSQL, dipakai bersama website publik kecamatan |
| Gateway WhatsApp | Go + whatsmeow (folder [`wa/`](./wa)) |
| Baca surat | `pdftotext` + Tesseract OCR (tanpa AI) |
| Deploy | Docker Compose + GitHub Actions ke VPS |

Asisten AI (Claude Code, Codex, Cursor, dsb.): baca [AGENTS.md](./AGENTS.md) lebih dulu.

Versi aplikasi: **0.11.0**. Catatan perubahan ada di menu **Apa yang Baru** di dalam aplikasi.

---

## Pasang Cepat

Butuh [Docker](https://docs.docker.com/get-docker/) yang sedang berjalan (macOS, Linux, atau Windows lewat WSL). Tidak perlu memasang Go, Node, atau PostgreSQL.

```bash
git clone <URL-REPO> silita
cd silita
./install.sh
```

Skrip membuat rahasia dan kata sandi acak, membangun semuanya, lalu menampilkan alamat (bawaan `http://localhost:8080`) dan login `superadmin`.

| Kebutuhan | Perintah |
|---|---|
| Port atau domain lain (pemasangan pertama) | `SILITA_PORT=9000 SILITA_URL=https://domain.anda ./install.sh` |
| Sekaligus gateway WhatsApp | `./install.sh --wa` |
| Perbarui setelah `git pull` | `./install.sh` |
| Hentikan (data tetap ada) | `docker compose -f infra/standalone/docker-compose.yml --env-file infra/standalone/.env down` |

- Data tersimpan di volume Docker. Menambahkan `-v` pada perintah `down` akan **menghapus seluruh data**.
- Secara bawaan hanya bisa diakses dari komputer itu sendiri. Untuk server, pasang reverse proxy HTTPS di depannya. Kamera dan pemasangan PWA membutuhkan HTTPS.
- Cadangkan `infra/standalone/.env` bersama database. Tanpa `ASISTEN_KEY` di dalamnya, rahasia tersimpan tidak bisa dibuka lagi.
- Konten awal (nama kantor, layanan, kelurahan) adalah milik Kecamatan Tamalanrea; ubah lewat dashboard.

---

## Fitur

### Persuratan
- **Rekognisi surat masuk:** unggah PDF, lalu nomor, perihal, asal instansi, tanggal, sifat, dan jadwal acara terisi otomatis. PDF hasil pindai dibaca dengan OCR.
- **Peninjau surat:** isi surat tampil di samping formulir; teks dapat disorot lalu dimasukkan ke kolom.
- **Disposisi** berjenjang dan **penugasan** petugas dari surat yang berisi kegiatan.
- **Buku Nomor Surat:** pegawai mengambil nomor sendiri (bisa beberapa sekaligus) tanpa risiko nomor ganda.
- **Buku Surat** masuk dan keluar dengan filter serta export Excel.
- **Kategori** yang mempelajari kata kunci dari surat yang sudah dikonfirmasi, dengan isian khusus per kategori.
- **Halaman publik** (tanpa login) untuk register surat. Berkas Rahasia/Terbatas dikecualikan.

### Kearsipan
- Klasifikasi arsip (SE 2026), jadwal retensi (JRA), dan penyusutan Aktif → Inaktif → Musnah/Serah, dengan export daftar baku.
- **Audit Kearsipan (ASKI)** untuk Unit Pengolah (28 butir) dan Unit Kearsipan (19 butir): rekognisi otomatis level butir, bukti dukung, rekap predikat AA–D, export laporan, dan export formulir resmi ANRI (FORM ASKI PEMDA UP/UK 2025).
- Panduan alur arsip, klasifikasi, penomoran, dan audit.

### Asisten Notifikasi (Srikandi & Lontara+ → WhatsApp)
- Memeriksa **surat masuk Srikandi** dan **aduan Lontara+** kecamatan secara berkala.
- Kabar dikirim ke grup dan nomor pribadi, lengkap dengan PDF surat atau foto aduan.
- Surat Srikandi baru **didaftarkan otomatis** ke Buku Surat, dan acaranya masuk Kalender (dapat dimatikan).
- Cara kirim: langsung, berkala, atau jam tertentu; ada jam tenang dan templat pesan.
- Srikandi disambungkan manual oleh admin (captcha + autentikator). SILITA tidak melewati captcha dan tidak menyimpan kata sandi Srikandi.
- Nama, nomor HP, dan email pelapor Lontara+ tidak dibaca maupun dikirim.

### Asisten JELITA (bot WhatsApp layanan publik)
- Basis pengetahuan 33 topik yang dapat diedit, menu bernomor, toleran salah ketik, mengikuti jam layanan.
- Alih ke petugas, riwayat percakapan, balasan manual, dan simulator.
- AI opsional (Gemini, OpenAI, Anthropic, DeepSeek, Groq, OpenRouter, atau kompatibel); kunci API disimpan terenkripsi.

### Kegiatan & kepegawaian
- Kalender Kegiatan, saran agenda, ulang tahun pegawai, dan hari libur nasional.
- Briefing harian/mingguan siap salin ke WhatsApp, dengan tautan kalender publik.
- Data kepegawaian, jadwal **KGB**, pengingat **kenaikan pangkat** dan **pensiun**.
- **Cuti online:** pengajuan, saldo otomatis, dan persetujuan.
- **Eviden Hadir:** foto langsung dari kamera dengan watermark waktu dan lokasi GPS, lalu direview admin.
- Dokumen Kantor (SK, MoU, blanko) dengan versi dan hak akses per peran.
- Notifikasi internal dan tiket support.

### CMS website publik
Beranda situs, berita (galeri foto), Survei Kepuasan Masyarakat, pemilahan sampah, bank sampah, komentar warga, profil, struktur organisasi, kantor kelurahan, katalog layanan, FAQ, kontak, dan footer.

---

## Peran Pengguna

| Peran | Cakupan |
|---|---|
| `superadmin` | Seluruh menu, manajemen pengguna, Asisten Notifikasi, JELITA, Lontara+ |
| `admin_website` | Konten website publik |
| `admin_surat` (Admin Kearsipan) | Surat masuk, arsip, kategori, ASKI |
| `admin_kepegawaian` | Monitoring kepegawaian, review cuti & eviden, notifikasi |
| `atasan` | Penugasan |
| `staff` | Menu umum: ambil nomor surat, Buku Surat, cuti, kalender |

Peran `admin` disediakan sebagai cadangan. Satu pengguna dapat memiliki beberapa peran.

---

## Hubungan dengan Website Publik

SILITA dan website kecamatan memakai database PostgreSQL yang sama. Berita (`news`) dan struktur organisasi (`organization_members`) yang diubah di SILITA langsung tampil di website. Jangan mengubah struktur kedua tabel itu tanpa menyesuaikan website.

```
Admin ──▶ SILITA (frontend ─ backend) ──▶ PostgreSQL bersama ◀── Website publik ◀── Warga
                        │  ▲
                        ▼  │
                   silita_wa (WhatsApp)
```

---

## Struktur Repo

```
backend/
  cmd/server/          entrypoint
  internal/
    handler/           HTTP per fitur
    router/            route + penjaga peran
    model/  database/  entitas, migrasi, seed
    surat/             ekstraksi & rekognisi surat
    arsip/  aski/      kearsipan & audit
    asisten/           Srikandi, Lontara+, penjadwal, klien WA
    jelita/            bot layanan publik
    agenda/ kgb/ karier/ penempatan/   logika domain lain
  pkg/                 mailer, format respons
frontend/src/          pages, components, lib (klien API), context, types, pwa
wa/                    gateway WhatsApp
infra/                 docker-compose, contoh env, cek-vps.sh
docs/                  dokumentasi per domain
```

---

## PWA & Kinerja Frontend

SILITA adalah **Progressive Web App**: dapat dipasang ke layar utama Android, iOS,
dan desktop, lalu dibuka tanpa bilah alamat peramban.

### Berkas yang terlibat

| Berkas | Peran |
|---|---|
| `frontend/public/manifest.webmanifest` | Identitas aplikasi: nama, ikon (192/512/maskable), `start_url`, `display: standalone`, dan empat `shortcuts` (Buku Surat, Registrasi, Notifikasi, Kalender) |
| `frontend/public/icons/` | Ikon PNG hasil raster dari `logo-kct.svg` — `icon-192`, `icon-512`, `icon-maskable-*`, `apple-touch-icon`, favicon, serta `logo-kct-96/256` untuk dipakai di dalam aplikasi |
| `frontend/public/offline.html` | Halaman cadangan saat perangkat luring dan cangkang aplikasi belum tersimpan |
| `frontend/src/pwa/service-worker.js` | Sumber service worker (bukan bagian bundel; disalin apa adanya saat build) |
| `frontend/vite-plugin-pwa.ts` | Plugin Vite nol-dependensi yang menghasilkan `dist/sw.js`: mengisi versi + hash build dan daftar precache |
| `frontend/src/pwa/PwaProvider.tsx` · `usePwa.ts` · `context.ts` | Status pasang / pembaruan / luring untuk seluruh aplikasi |
| `frontend/src/components/pwa/PwaUI.tsx` | `InstallCard`, `AppInstallCard`, penanda luring, ajakan muat ulang, panduan pasang iOS |

### Strategi cache — "cangkang saja" (disengaja)

SILITA memuat data kedinasan yang dilindungi JWT. Karena itu service worker
**tidak pernah menyimpan satu pun respons `/api`** — perangkat yang hilang tidak
boleh membawa data dinas di cache-nya. Yang disimpan hanya kerangka aplikasi:

- **Navigasi** → jaringan dulu, cangkang `index.html` bila gagal, lalu `offline.html`.
- **Aset ber-hash `/assets/*`** → cache dulu (isinya tidak pernah berubah).
- **Berkas statis lain** (ikon, PDF panduan, manifest) → tampilkan cache, perbarui di latar.
- **`/api/*`** → selalu langsung ke jaringan, tidak pernah disimpan.
- **Keluar (logout)** → seluruh cache `silita-*` dibersihkan.

Service worker baru **tidak pernah** mengambil alih diam-diam; aplikasi menampilkan
ajakan "Versi baru tersedia — Muat ulang" dan barulah mengirim `SKIP_WAITING`.

### Syarat penyajian (Nginx)

`frontend/docker/nginx-spa.conf` sudah mengatur hal-hal yang wajib benar:
`/sw.js` **tidak boleh di-cache** (kalau tidak, pembaruan tidak pernah sampai ke
pengguna), `index.html` selalu divalidasi ulang, `manifest.webmanifest` disajikan
sebagai `application/manifest+json`. Pemasangan PWA hanya berjalan pada **HTTPS**
(atau `localhost`) — domain produksi sudah memenuhi syarat ini.

### Code-splitting

Sejak v0.10 setiap halaman dasbor dimuat saat pertama dibuka (`React.lazy`),
bukan sekaligus di awal:

| | Sebelum | Sesudah |
|---|---|---|
| JavaScript muat awal | 1.062 KB (296 KB gzip) | 283 KB (86 KB gzip) |
| Jumlah potongan (chunk) | 1 | 85 |

Kerangka memuat dan penanganan galat unduhan potongan ada di
`frontend/src/components/routing/RouteBoundary.tsx`.

### Aturan tata letak ponsel

Lebar isi di dalam kartu pada layar 390px hanya **±326px**. Tiga pola berikut
sudah pernah memecahkan tata letak dan harus dihindari:

1. **Kelompok `shrink-0` di samping kolom teks `min-w-0`.** `min-w-0` mematikan
   `min-width: auto` bawaan flex, jadi kolom teks boleh menyusut sampai NOL —
   dan karena `overflow-wrap: break-word` berlaku global, judulnya lalu pecah
   satu huruf per baris (terbaca vertikal). Beri `flex-wrap`, atau susun
   bertumpuk di ponsel (`flex-col sm:flex-row`).
2. **Beberapa `<select>` / `<input type="date">` dalam satu baris tanpa
   `flex-wrap`.** Kontrol bawaan peramban punya lebar minimum yang besar —
   apalagi pada layar sentuh, di mana ukuran hurufnya 16px demi mencegah Safari
   iOS memperbesar halaman. Pakai `dateFilterClass` (`components/ui.tsx`) untuk
   kolom tanggal pada bilah filter.
3. **Lebar tetap ≥ 320px di luar wadah geser.** Tabel & grid lebar (kalender,
   struktur organisasi, rekap audit) wajib berada di dalam `table-scroll`.

`html { overflow-x: clip }` pada `index.css` menahan kerusakan bila ada yang
lolos, tetapi ia hanya jaring pengaman: isi yang meluap akan terpotong dan
tidak dapat dijangkau.

### Menguji pemasangan

```bash
cd frontend && npm run build && npm run preview
```

Buka lewat HTTPS atau `http://localhost`, lalu di Chrome DevTools →
**Application**: periksa **Manifest** (tidak ada peringatan ikon) dan
**Service Workers** (terdaftar, `activated`). Uji luring dengan mencentang
**Offline** di tab Network, lalu muat ulang — aplikasi harus tetap terbuka.

---

## Menjalankan Secara Lokal

Prasyarat: Go ≥ 1.25, Node ≥ 22, PostgreSQL dengan database `tamalanrea`. Untuk rekognisi surat, pasang juga `poppler-utils` dan `tesseract` (bahasa `ind`).

```bash
# 1. Backend (port 8081)
cd backend
cp .env.example .env     # isi kredensial DB dan JWT_SECRET
go run ./cmd/server

# 2. Frontend (port 5173, /api diproxy ke :8081), di terminal lain
cd frontend
npm install
npm run dev
```

### Akun dan kata sandi awal

Tidak ada kata sandi bawaan di kode. Akun `superadmin` dan `adminweb` dibuat saat database masih kosong.

| Variabel | Dipakai untuk | Bila kosong |
|---|---|---|
| `SEED_SUPERADMIN_PASSWORD` | akun `superadmin` pertama | acak, dicetak sekali di log server |
| `SEED_ADMINWEB_PASSWORD` | akun `adminweb` pertama | acak, dicetak sekali di log server |
| `DEFAULT_EMPLOYEE_PASSWORD` | akun pegawai baru dan reset sandi (min. 8 karakter) | reset menghasilkan sandi acak; akun baru wajib diisi sandinya |

Ganti kata sandi awal setelah login pertama.

### Data pegawai

Repo ini **tidak memuat data pegawai**: `backend/internal/database/employees.json` sengaja berisi `[]`, dan ada tes yang gagal bila file itu terisi. Tambahkan pegawai lewat menu **Manajemen Pengguna**. Database yang sudah terisi tidak terpengaruh.

WhatsApp bersifat opsional. Lihat [wa/README.md](./wa/README.md).

### Pemeriksaan sebelum push

```bash
cd backend  && go vet ./... && go test ./...
cd wa       && go test ./...
cd frontend && npm run lint && npm run build
```

---

## Deploy

Push ke branch `main` menjalankan GitHub Actions yang memperbarui VPS secara otomatis (`.github/workflows/deploy.yml`). Penyiapan server, routing, dan asisten WhatsApp dijelaskan di [DEPLOY.md](./DEPLOY.md).

---

## API

Awalan `/api/v1`, format respons `{ success, message, data, error? }`. Daftar lengkap ada di `backend/internal/router/router.go`.

| Kelompok | Endpoint | Akses |
|---|---|---|
| Kesehatan | `/health` | publik |
| Autentikasi | `/auth/*` (kata sandi atau OTP WhatsApp) | publik / login |
| Register publik | `/public/surat-masuk`, `/public/surat-keluar`, `/public/buku-surat`, `/public/calendar/:token` | publik |
| Nomor surat | `/nomor-surat*` | login (kelola: Admin Kearsipan) |
| Surat | `/surat*`, `/dokumen-kantor*` | baca: login; ubah: Admin Kearsipan |
| Arsip & audit | `/arsip*`, `/aski*` | Admin Kearsipan |
| Kepegawaian | `/kepegawaian*`, `/cuti*`, `/absensi*` | login / Admin Kepegawaian |
| CMS | `/news`, `/organization`, `/services`, `/settings`, `/comments` | Admin Website |
| Asisten | `/asisten*`, `/jelita*` | superadmin |
| Pengguna | `/users*` | superadmin |

Akses superadmin mencakup semua baris di atas.

---

## Keamanan & Data Pribadi

- Repo ini bersifat publik. Jangan commit `.env`, data pegawai, surat asli, atau cadangan database.
- Gunakan `JWT_SECRET`, `WA_SECRET`, dan `ASISTEN_KEY` yang acak. Jangan mengganti `ASISTEN_KEY` setelah dipakai.
- Login memakai JWT dan bcrypt, dengan pembatasan laju per IP. Service worker tidak menyimpan data `/api`.
- Menemukan celah keamanan? Laporkan secara pribadi kepada pengelola, jangan lewat issue publik.

---

## Dokumentasi Lain

| Berkas | Isi |
|---|---|
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Pembagian modul |
| [docs/ALUR_KEARSIPAN_SILITA.md](./docs/ALUR_KEARSIPAN_SILITA.md) | Alur kearsipan |
| [docs/DASAR_HUKUM_KEARSIPAN.md](./docs/DASAR_HUKUM_KEARSIPAN.md) | Rujukan peraturan |
| [docs/FITUR_ADMIN_SURAT.md](./docs/FITUR_ADMIN_SURAT.md) | Persuratan |
| [docs/FITUR_BRIEFING_NOMOR_CUTI.md](./docs/FITUR_BRIEFING_NOMOR_CUTI.md) | Briefing, nomor surat, cuti |
| [docs/FITUR_KEPEGAWAIAN.md](./docs/FITUR_KEPEGAWAIAN.md) | Kepegawaian |
