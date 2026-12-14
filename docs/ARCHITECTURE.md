# Arsitektur & Struktur Kode

Dokumen ini menjelaskan struktur folder backend & frontend setelah perapian
modular. Tujuannya: tiap file punya satu tanggung jawab yang jelas sehingga
mudah dicari, dibaca, dan dipelihara.

## Backend (Go — `backend/`)

Mengikuti pola *clean layout* Go:

```
cmd/server/            # entrypoint (main.go)
internal/
  config/              # pemuatan konfigurasi/env
  database/            # koneksi, seed, importer, data statis (holidays, employees)
  handler/             # handler HTTP per-domain (lihat di bawah)
  middleware/          # auth, cors, logger, rate limit
  model/               # struct GORM (satu file per entitas)
  router/              # registrasi route
  surat/               # logika domain persuratan (parser, klasifikasi, dsb.)
  kgb/                 # perhitungan Kenaikan Gaji Berkala
pkg/
  mailer/              # util pengiriman email
  response/            # helper respons JSON standar
```

### Modularisasi handler

Handler besar dipecah menjadi beberapa file dalam **package yang sama**
(`package handler`) — tanpa perubahan API/perilaku. Semua tipe dan fungsi tetap
saling terlihat karena satu package.

**Persuratan** (`SuratHandler`):

| File | Isi |
|------|-----|
| `surat.go` | Tipe handler, konstruktor, `ParseUpload`, CRUD surat (`Create`/`List`/`Get`/`Update`/`Delete`) |
| `surat_kategori.go` | CRUD kategori, persetujuan, usulan kategori |
| `surat_helpers.go` | Cache kata kunci, `learnFor`, `filterExtra`, util nilai (`parseISODate`, dll.) |
| `surat_sync.go` | Opsi disposisi, sinkronisasi Kalender & Pengumuman, util role |

**Briefing** (`BriefingHandler`):

| File | Isi |
|------|-----|
| `briefing.go` | Handler, pengambilan agenda, tautan publik, endpoint `Overview` & `Messages` |
| `briefing_format.go` | Util waktu/label Indonesia + penyusun pesan WhatsApp (`composeWeekly`, dll.) |
| `briefing_announcement.go` | Pengumuman/arahan: store aktif + CRUD |

**Nomor Surat** (`NomorSuratHandler`):

| File | Isi |
|------|-----|
| `nomor_surat.go` | Handler, util penomoran, `Ambil` (reservasi), `Manual` |
| `nomor_surat_query.go` | Endpoint baca: `List`, `Get`, `Years`, `Options` |
| `nomor_surat_edit.go` | `Update`, `Void` |

### Verifikasi backend

```bash
cd backend
go build ./...   # kompilasi
go vet ./...     # analisa statis
go test ./...    # unit test (kgb, surat)
```

## Frontend (React + TypeScript — `frontend/src/`)

```
components/        # komponen UI reusable (+ layout/)
context/           # React Context (Auth)
hooks/             # custom hooks (useTheme, useToast)
lib/               # klien API & konstanta domain
pages/             # halaman (public) + pages/dashboard/ (area login)
types/             # definisi tipe (barrel — lihat di bawah)
```

### Modularisasi tipe (`types/`)

`types/index.ts` dulunya >1000 baris. Kini dipecah per domain, dengan
`index.ts` sebagai **barrel** (`export *`). Semua import lama
(`from '../types'`, `from '../../types'`) tetap berfungsi tanpa perubahan.

| File | Domain |
|------|--------|
| `roles.ts` | `Role`, label/prioritas role |
| `surat.ts` | Surat, kategori, disposisi |
| `user.ts` | User, profil pegawai, `primaryRole` |
| `website.ts` | Berita, organisasi, layanan, pengaturan beranda/kelurahan/footer |
| `calendar.ts` | Aktivitas, komentar, KGB, statistik dashboard |
| `misc.ts` | Notifikasi, respons API, briefing |
| `letters.ts` | Nomor surat, cuti, pengumuman, penugasan, tiket support |

### Modularisasi halaman

`CalendarPage.tsx` (dulu ~1044 baris) dipisah:

| File | Isi |
|------|-----|
| `CalendarPage.tsx` | Komponen halaman utama |
| `calendarUtils.ts` | Util tanggal murni (grid bulan, format ISO, sorting) |
| `CalendarSummary.tsx` | Sub-komponen presentasi: `TagLegend`, `MonthSummary`, `SummaryBlock` |

### Verifikasi frontend

```bash
cd frontend
npx tsc -b        # typecheck (gate sebenarnya; bukan `tsc --noEmit`)
npm run lint      # eslint
npm run build     # tsc -b + vite build (perlu native binding sesuai OS)
```

> Catatan: `npx tsc --noEmit` di root hanya memeriksa *solution config* kosong.
> Gunakan `tsc -b` untuk typecheck sesungguhnya.

## Prinsip yang dijaga

- **Non-breaking**: pemecahan file tidak mengubah API, perilaku, maupun jalur import publik.
- **Satu tanggung jawab per file**: memudahkan pencarian dan review.
- **Barrel untuk tipe**: struktur internal `types/` bebas diubah tanpa menyentuh pemanggil.

## Kandidat perapian lanjutan (opsional)

- `pages/dashboard/UsersPage.tsx` (~747 baris) dan `HomePage.tsx`/`DashboardHome.tsx`
  bisa dipecah dengan pola yang sama (util + sub-komponen).
- Perbaiki 3 peringatan ESLint pre-existing di `CalendarPage.tsx`
  (fungsi lokal bernama `useSuggestion` yang memicu *rules-of-hooks*, dan
  `load()` langsung di dalam `useEffect`). Ini menyentuh perilaku, jadi
  sengaja tidak diubah pada perapian non-breaking ini.
