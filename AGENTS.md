# AGENTS.md — Panduan untuk Asisten AI

SILITA adalah aplikasi internal Kecamatan Tamalanrea (Makassar): persuratan, kearsipan, kepegawaian, kalender, CMS website publik, dan asisten WhatsApp. Ringkasan fitur dan peran ada di [README.md](./README.md).

## Peta kode

| Mau mengubah | Mulai dari |
|---|---|
| Endpoint & hak akses | `backend/internal/router/router.go` |
| Logika HTTP per fitur | `backend/internal/handler/` |
| Tabel & migrasi | `backend/internal/model/`, `Migrate` di `backend/internal/database/database.go` |
| Data awal | `backend/internal/database/seed*.go`, `importer.go` |
| Rekognisi surat | `backend/internal/surat/` |
| Arsip & audit ASKI | `backend/internal/arsip/`, `backend/internal/aski/` |
| Srikandi, Lontara+, penjadwal | `backend/internal/asisten/` |
| Bot layanan publik | `backend/internal/jelita/` (basis pengetahuan: `default_kb.json`) |
| Gateway WhatsApp | `wa/` (modul Go terpisah) |
| Pemasangan mandiri | `install.sh`, `infra/standalone/` |
| Deploy produksi | `infra/docker-compose.yml`, `DEPLOY.md` |
| Rute halaman | `frontend/src/App.tsx` |
| Menu samping | `frontend/src/components/layout/DashboardLayout.tsx` |
| Klien API | `frontend/src/lib/api.ts` |
| Tipe & daftar peran | `frontend/src/types/` |
| Komponen dasar | `frontend/src/components/ui.tsx`, `icons.tsx` |

## Perintah

```bash
./install.sh                                   # seluruh aplikasi di Docker
cd backend  && go vet ./... && go test ./...   # Go >= 1.25
cd wa       && go test ./...                   # Go >= 1.26
cd frontend && npm run build                   # typecheck (tsc -b) + bundel
cd frontend && npm run lint                    # masih ada temuan lama; jangan menambah
```

Jangan memakai `tsc --noEmit` di folder `frontend`: konfigurasi akarnya kosong.

## Menambah fitur

1. Model di `internal/model/`, lalu daftarkan di `Migrate`.
2. Handler di `internal/handler/`; balas lewat `pkg/response` (`response.OK`, `response.BadRequest`, dst.).
3. Route di `router.go`, pada grup peran yang tepat.
4. Fungsi klien di `api.ts`, tipe di `types/`.
5. Halaman di `frontend/src/pages/dashboard/` (muat dengan `lazy`), rute di `App.tsx`, menu di `DashboardLayout.tsx`.
6. Tambahkan catatan di `frontend/src/pages/dashboard/WhatsNewPage.tsx`.

## Konvensi

- Teks antarmuka, komentar, dan pesan galat memakai Bahasa Indonesia.
- Dashboard dipakai di ponsel: uji pada lebar 390px (lihat "Aturan tata letak ponsel" di README).
- Hak akses wajib dijaga di backend; penyembunyian menu di frontend saja tidak cukup.

## Aturan yang tidak boleh dilanggar

- Repo ini publik. Jangan commit data pegawai, data warga, surat asli, `.env`, atau kata sandi. `employees.json` harus tetap `[]`. Data uji harus karangan.
- Jangan menulis kata sandi bawaan di kode.
- Service worker tidak boleh menyimpan respons `/api`.
- Berkas surat Rahasia/Terbatas tidak boleh muncul di endpoint `/public/*` atau lampiran WhatsApp.
- Jangan membuat login otomatis yang melewati captcha atau autentikator Srikandi.
- Tabel `news` dan `organization_members` dipakai website publik; jangan ubah strukturnya sepihak.
- Jangan mengarang pasal, kode klasifikasi, atau jadwal retensi. Rujuk `docs/DASAR_HUKUM_KEARSIPAN.md` dan data di `arsip/data/`.
- Push ke `main` di repo privat memicu deploy otomatis. Jangan push tanpa diminta.
