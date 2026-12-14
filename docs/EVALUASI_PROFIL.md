# Evaluasi Menu Profil — CMS, CRUD, Mobile, Modularitas

Tanggal: 31 Juli 2026
Cakupan: `silita.tamalanreakec_web` (CMS) + `tamalanreakec_web` (website publik)

---

## 1. Konten Profil yang sebelumnya tidak bisa diedit

Sebelum perubahan ini, menu **Profil** di SILITA hanya mengelola 4 field: visi,
misi, catatan, dan gambar hero. Sisa halaman `/profil` ditulis keras di komponen
React website publik.

| Bagian halaman Profil | Sebelumnya | Sekarang |
|---|---|---|
| Header (judul, judul sorot, pengantar) | hardcoded `ProfilHero.tsx` | **CMS** — seksi 1 |
| Gambar hero | tersimpan di CMS tapi **tidak pernah dipakai** situs publik | **CMS + dipakai** (`PageHeader` kini menerima `backgroundImage`) |
| Judul kartu "Visi" / "Misi" | hardcoded | **CMS** — seksi 2 |
| Visi, butir misi, catatan | CMS (textarea 1 baris/misi) | **CMS** — editor butir dengan urut naik/turun |
| Kartu "Sejalan dengan Visi-Misi Wali Kota" (judul, pembuka, kutipan MULIA, penjelasan, tautan sumber) | hardcoded — termasuk **nama Wali Kota & periode jabatan** | **CMS** — seksi 3, bisa dimatikan tanpa menghapus isi |
| Profil Wilayah: badge, judul, 4 paragraf narasi | hardcoded | **CMS** — seksi 4 |
| Data Wilayah (luas, jumlah kelurahan, kode pos, dst.) | hardcoded array `FACTS` | **CMS** — editor label–nilai |
| Batas Wilayah (Utara/Timur/Selatan/Barat) | hardcoded array `BOUNDARIES` | **CMS** — editor label–nilai |
| Daftar 8 kelurahan di seksi Wilayah | konstanta `KELURAHAN_NAMES` di `lib/seo.ts` | **otomatis** dari menu Kantor Kelurahan |
| Judul seksi Struktur Organisasi | hardcoded | **CMS** — seksi 5 |
| Judul seksi Kantor Kelurahan | hardcoded | **CMS** — seksi 6 |

Skema `site_settings.profil` diperluas **tanpa migrasi** (kolom JSONB). Data lama
yang hanya berisi `visi`/`misi`/`catatan` tetap valid: `normalizeProfil()` di CMS
dan `getProfilSettings()` di situs publik mengisi bagian yang belum ada dengan
nilai bawaan yang **identik dengan teks yang selama ini tampil**.

---

## 2. Bug CRUD yang ditemukan & diperbaiki

### 🔴 Tinggi — kehilangan data massal saat pemuatan gagal

`KelurahanPage.load()` menangkap **semua** galat sebagai "daftar kosong":

```ts
.catch(() => setOffices([]))   // sebelumnya
```

Seluruh kelurahan disimpan sebagai satu dokumen JSON, sehingga menyimpan berarti
menimpa daftar utuh. Bila backend sedang bermasalah (500/timeout) lalu admin
menambah satu kelurahan, yang tersimpan hanya entri baru itu — **8 kelurahan
lama terhapus permanen tanpa peringatan**.

**Perbaikan:** hanya HTTP 404 yang diperlakukan sebagai "belum pernah diisi".
Galat lain menyalakan penanda `loadFailed` yang memblokir penyimpanan disertai
pesan jelas. Pola yang sama diterapkan pada `ProfilePage`.

### 🔴 Tinggi — slug kelurahan ganda / kosong

Tidak ada validasi slug. Dua kelurahan berslug sama membuat salah satunya
**tidak dapat diakses** di `/kelurahan/[slug]` (pencocokan di sisi publik
mengambil entri pertama). Nama yang hanya berisi simbol menghasilkan slug kosong
→ URL rusak.

**Perbaikan:** validasi slug tidak kosong + pemeriksaan bentrok dengan entri lain
sebelum menyimpan, lengkap dengan nama pemilik slug yang bentrok.

### 🟠 Sedang — lingkaran hierarki organisasi menghilangkan anggota

Backend hanya mencegah anggota menjadi atasan **dirinya sendiri**, bukan
lingkaran tak langsung (A → B → A). Pembangun bagan `GET /organization/tree`
menempatkan setiap anggota sebagai anak dari atasannya, sehingga anggota yang
saling menjadi atasan **tidak pernah menjadi akar** dan lenyap dari bagan publik
tanpa pesan galat.

**Perbaikan:** `createsCycle()` menelusuri rantai atasan (batas 64 langkah)
dan menolak `parent_id` yang membentuk lingkaran.

### 🟠 Sedang — anggota organisasi "hilang" di website publik

Bagan publik hanya merender lima posisi: Camat (level 1), Sekretaris (level 2),
level 3 di bawah Sekretaris (Sub-bagian), serta level 3 di bawah Camat (Kasi &
Lurah). Anggota di luar pola itu — mis. level 4, atau level 3 yang atasannya
seorang Kasubag — tersimpan rapi namun tidak pernah tampil. CMS tidak memberi
tahu apa pun.

**Perbaikan:** banner peringatan di halaman Struktur Organisasi yang menyebutkan
anggota mana yang belum tampil dan mengapa (memakai aturan yang sama persis
dengan situs publik, agar peringatannya jujur).

### 🟡 Ringan — kolom angka diam-diam menjadi 0

`Number('')` bernilai `0`. Mengosongkan kolom "Urutan tampil" untuk mengetik
ulang langsung menyetel urutan ke 0. Diperbaiki di `OrganizationPage` dan
`KelurahanPage` (nilai lama dipertahankan saat kolom kosong).

### 🟡 Ringan — setState setelah komponen dilepas

`ProfilePage` tidak punya penjaga pembatalan pada `useEffect`. Ditambahkan flag
`alive`.

---

## 3. Bug tampilan mobile (halaman melebar ke kanan)

### Akar masalah

Bila sebuah "kata" lebih lebar dari layar — alamat email panjang, URL, nomor
surat, nama bergelar tanpa spasi — perilaku bawaan CSS adalah **melebarkan
halaman**, bukan memotong kata. Sebelum perubahan ini, **tidak satu pun** file
di `components/profil/`, `components/layout/`, atau `app/kelurahan/` memakai
`break-words`/`truncate`.

### Perbaikan menyeluruh (menutup satu kelas bug sekaligus)

1. `overflow-wrap: break-word` pada `body` di **kedua repo** (`index.css` dan
   `globals.css`). Diwariskan ke seluruh elemen, hanya aktif saat kata memang
   tidak muat — teks normal tidak berubah sama sekali.
2. `min-w-0` pada wadah fleks/grid yang isinya dari CMS. Ini perlu terpisah
   karena elemen fleks/grid punya `min-width: auto` dan **menolak menyusut**
   di bawah lebar kontennya, sehingga tetap bisa mendorong lebar halaman meski
   aturan nomor 1 sudah terpasang.

### Titik yang diperbaiki spesifik

| Berkas | Masalah |
|---|---|
| `DashboardLayout.tsx` | wadah konten tanpa `min-w-0` — satu halaman lebar membuat **seluruh dasbor** (termasuk topbar) bisa digeser ke kanan |
| `ui.tsx` → `Toast` | tanpa batas lebar; pesan galat server yang panjang melebar melampaui layar |
| `KelurahanPage.tsx` | kartu grid tanpa `min-w-0`; slug/email/alamat tanpa `break-all` |
| `OrganizationPage.tsx` | tabel tanpa lebar minimum → kolom termampat jadi satu huruf per baris di ponsel; nama/jabatan/NIP tanpa pemotongan kata |
| `PageHeader.tsx` | `<h1>` tanpa `break-words` (judul kini diketik admin) |
| `OrgCard.tsx` | kartu berlebar tetap (208–256 px) dengan nama & jabatan dari CMS — teks meluber keluar kartu |
| `KelurahanGrid.tsx` | sel grid, nama kelurahan, nama lurah, alamat |
| `VisiMisi.tsx`, `WilayahSection.tsx`, `SectionHeading.tsx` | seluruh teks CMS |

---

## 4. Perlindungan data untuk SELURUH konten CMS

Bug "kehilangan data massal" di bagian 2 ternyata bukan milik Kelurahan saja —
pola `.catch(() => setState(kosong))` dipakai di **14** halaman/komponen
pengaturan. Semuanya menyimpan satu dokumen JSON utuh, jadi semuanya punya
risiko yang sama: pemuatan gagal → form menampilkan keadaan kosong/bawaan →
admin menekan Simpan → isi asli di server tertimpa.

Alih-alih menambal 14 kali, dibuat satu hook bersama
`hooks/useSettingDoc.ts` yang menangani muat, bedakan galat, dan jaga simpan:

| Sebelum | Sesudah |
|---|---|
| Semua galat = "belum pernah diisi" | **hanya HTTP 404**; galat lain menyalakan `loadFailed` dan **memblokir penyimpanan** |
| Tidak ada deteksi bentrok | Menyimpan mengirim `?since=<updated_at>`; server menolak **409** bila dokumen sudah diubah orang lain |
| Tidak ada tanda perubahan belum disimpan | Penanda **"Belum disimpan"** pada bilah simpan + konfirmasi saat menutup tab |
| Pemuatan yang sudah usang bisa menimpa data baru | Dijaga penomoran pemuatan (`runRef`) |

Diterapkan pada: Profil, Kelurahan, Beranda, Footer, Kontak, FAQ, Berita
(hero), Layanan (hero), Watermark, Standar Pelayanan, Maklumat, Kode Etik,
SKM, Pemilahan Sampah.

Pendukungnya: `components/SaveBar.tsx` (bilah simpan + peringatan + tombol muat
ulang) dan `hooks/useUnsavedChanges.ts`.

> **Catatan cakupan yang jujur:** peringatan "belum disimpan" hanya mencegat
> penutupan/muat-ulang tab. Perpindahan menu **di dalam** aplikasi tidak dapat
> dicegat tanpa `useBlocker`, dan `useBlocker` menuntut `createBrowserRouter`
> sementara aplikasi memakai `<BrowserRouter>`. Mengganti router demi satu
> fitur ini berisiko merusak seluruh navigasi, jadi keadaan tersebut dibuat
> selalu terlihat, bukan disembunyikan.

### Optimistic locking (backend)

`PUT /settings/:key` kini menerima query `?since=<RFC3339>`. Bila `updated_at`
di basis data lebih baru (toleransi 1 detik untuk pembulatan presisi),
permintaan ditolak **409** dengan pesan yang bisa ditindaklanjuti.

Parameter ini **opsional** — backend versi lama mengabaikannya, jadi frontend
baru tetap berfungsi bila backend belum sempat di-deploy.

---

## 5. Hero ringkas + `hero_image` yang akhirnya berfungsi

**Masalahnya ada dua.** Pertama, SILITA menyimpan `hero_image` untuk Berita,
Layanan, Kontak, dan Profil — tetapi website publik **tidak pernah membacanya**.
Admin mengunggah foto dan tidak terjadi apa pun. Kedua, header halaman terlalu
tinggi (`pt-32 pb-16 lg:pt-44 lg:pb-24`): di laptop hampir seluruh layar
pertama habis oleh judul saja.

**Perbaikan:**

- Tinggi header dipangkas ke `pt-24 pb-10 lg:pt-32 lg:pb-14`, judul dari
  `text-6xl` → `text-5xl`. Ruang yang dihemat ± 90 px di desktop.
- Foto dipasang sebagai **lapisan latar absolut** di belakang judul (opacity 30%
  + lapisan gelap agar teks tetap terbaca) — **tidak menambah tinggi sedikit
  pun**, berapa pun tinggi gambar yang diunggah.
- Aktif di semua menu: Profil, Berita, Layanan, Kontak, Tanya Jawab, dan
  halaman detail Kelurahan (yang memakai foto kantor yang sudah ada — admin
  tidak perlu mengunggah gambar kedua).
- `hero_image` ditambahkan ke setting `faq` agar seluruh menu seragam.
- Satu komponen `components/HeroImageField.tsx` untuk semua form CMS,
  menggantikan lima salinan `ImageUploadField` dengan label & keterangan yang
  berbeda-beda.
- Kontak & FAQ membaca gambarnya dari pembaca setting yang sudah ada, bukan
  fetch terpisah — endpoint yang sama tidak diambil dua kali per render.

---

## 6. `member_type` — kelompok jabatan tidak lagi ditebak

Aturan `position.startsWith('Lurah ')` diganti kolom eksplisit `member_type`
(`camat` | `sekretaris` | `kasubag` | `kasi` | `lurah` | `staf`), dengan
dropdown di form CMS.

**Aman untuk deploy bertahap — ini disengaja:**

- Kolom bersifat **aditif**; GORM `AutoMigrate` tidak pernah menghapus kolom,
  dan kolom tak dikenal diabaikan oleh model yang belum diperbarui.
- Nilai **kosong** = data lama → kedua frontend jatuh ke aturan tebakan lama.
  Jadi apa pun urutan deploy (SILITA dulu, publik dulu, atau salah satu belum
  sama sekali), bagan struktur **tidak pernah menjadi kosong**.
- Tebakan cadangannya sendiri diperbaiki: kini `^lurah\b` tanpa peduli huruf
  besar-kecil dan spasi berlebih, sehingga "lurah Kapasa" tidak lagi salah
  kelompok.
- Aturannya dipusatkan di `lib/organization.ts` pada masing-masing repo
  (sebelumnya tersebar di halaman CMS dan komponen publik).

---

## 7. Dead code yang dihapus

Dipindai dengan pembanding referensi lintas berkas; yang tersisa hanyalah
konvensi rute Next.js (`page.tsx`, `generateStaticParams`) — bukan dead code.

**tamalanreakec_web:** `ShareButton.tsx` (berkas), `CardHeader`, `CardTitle`,
`CardDescription`, `CardFooter`, `MIN_RECOMMENDED_OG_WIDTH`,
`isInstagramEnabled`, `getNewsBySlug`, `regionSlugForKelurahan`,
`RichDocument`, `SITE_NAME_LONG`, `TARGET_KEYWORDS`, `truncateText`,
`generateSlug`, `OrganizationMember`, `PaginationMeta`, `PaginatedResponse`.

**SILITA:** `bankSampahMapsUrl`, `RichDocument`, `SkmUnsur`, komponen `Toggle`
duplikat di `AturWatermarkPage` (disatukan ke `ui.tsx` dengan varian `boxed`),
serta seluruh blok muat/simpan manual yang digantikan `useSettingDoc`.

---

## 8. Bug yang ditemukan saat mengerjakan perbaikan ini

**Pratinjau watermark kehilangan logo.** Saat memisahkan pemuatan logo dari
pemuatan pengaturan, logo sempat disimpan di `useRef`. Kanvas pratinjau
digambar di dalam `useEffect`; nilai `ref` tidak memicu render ulang, sehingga
kanvas terlanjur digambar tanpa logo dan tidak pernah diperbarui. Diperbaiki
dengan memindahkannya ke `useState` dan menambahkannya ke daftar dependensi.

---

## 9. Verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `tsc --noEmit` SILITA frontend | ✅ bersih |
| `vite build` SILITA frontend | ✅ berhasil |
| `go build` + `go vet` + `go test` backend SILITA | ✅ lulus |
| `tsc --noEmit` tamalanreakec_web frontend | ✅ bersih |
| `go build` + `go vet` backend tamalanreakec_web | ✅ lulus |
| Pemindaian dead code kedua repo | ✅ bersih |
| `next build` tamalanreakec_web | ⚠️ **tidak dapat dijalankan di lingkungan uji** |

Soal `next build`: biner native SWC (`@next/swc-linux-arm64-*`) crash dengan
*bus error* di lingkungan uji — bahkan `require()` langsung ke modulnya mati
sebelum kompilasi dimulai. Ini batasan lingkungan, bukan kode: `tsc --noEmit`
atas seluruh proyek (termasuk semua `.tsx` yang diubah) lulus bersih.

**Wajib dijalankan sebelum deploy:** `npm run build` pada
`tamalanreakec_web/frontend/`.

### Urutan deploy yang disarankan

Semua perubahan dirancang agar tidak saling mengunci, tetapi urutan ini paling
aman:

1. **Backend SILITA** — menambah kolom `member_type` & dukungan `?since=`.
2. **Backend tamalanreakec_web** — mengirimkan `member_type` ke situs publik.
3. **Frontend SILITA** — form CMS baru.
4. **Frontend tamalanreakec_web** — pembacaan konten Profil & hero.

Bila salah satu tertinggal: `member_type` kosong → tebakan lama dipakai;
`?since=` diabaikan backend lama → perilaku seperti sebelumnya; field Profil
baru belum ada → nilai bawaan yang identik dengan teks lama dipakai. Tidak ada
jalur yang membuat halaman kosong.
