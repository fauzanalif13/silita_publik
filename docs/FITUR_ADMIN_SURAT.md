# Fitur Admin Surat (Persuratan)

Modul persuratan untuk role **`admin_surat`** (dan `superadmin`): unggah surat PDF,
sistem **membaca isinya otomatis tanpa AI/LLM**, hasilnya tampil pada form yang bisa
diedit, lalu diarsipkan dan dikelompokkan ke kategori yang **belajar sendiri**.

## Cara kerja rekognisi (tanpa AI)

1. **Ekstraksi teks** (`internal/surat/extract.go`)
   - PDF digital → `pdftotext -layout` (cepat, akurat).
   - PDF hasil scan (teks < 200 karakter) → OCR: `pdftoppm` (PDF→PNG) lalu
     `tesseract -l ind`. OCR adalah pengenalan karakter berbasis pola — bukan AI/LLM.
2. **Rekognisi field** (`internal/surat/fields.go`) via pola/regex khas surat dinas:
   nomor, perihal, asal instansi (kop surat), pengirim (penanda tangan), tujuan
   (Kepada Yth), tanggal surat, tanggal acara, lampiran. Tiap field disertai penanda
   *confidence* — field yang gagal terbaca ditandai agar admin memeriksanya.
3. **Klasifikasi kategori** (`internal/surat/classify.go`): skor kecocokan kata kunci.
4. **Belajar sendiri** (`internal/surat/learn.go`): saat admin menyimpan & mengonfirmasi
   kategori, kata kunci menonjol dari surat (frekuensi, tanpa stopword) ditambahkan
   otomatis ke kamus kategori (`source = learned`). Makin sering dipakai, makin pintar.

Semua logika di atas punya unit test: `internal/surat/parser_test.go`,
`announce_test.go`, `fieldschema_test.go`.

> **Pembaruan besar:** modul Persuratan kini mencakup **Kearsipan Total**
> (klasifikasi resmi SE 2026, JRA/retensi, SKKAAD, penyusutan + ekspor daftar
> baku). Alur lengkap: lihat `ALUR_KEARSIPAN_SILITA.md`; dasar hukum:
> `DASAR_HUKUM_KEARSIPAN.md`.

## Integrasi total kearsipan (pembaruan)

Dasar hukum & rujukan sistem kearsipan nasional (SRIKANDI/ANRI, Dinas Kearsipan
Kota Makassar): lihat `DASAR_HUKUM_KEARSIPAN.md`.

1. **Pengumuman (surat tanpa tanggal kegiatan)** — surat pengumuman/edaran
   TIDAK dipatok tanggal di kalender. Rekognisi menyarankan otomatis
   (`internal/surat/announce.go`: frasa "pengumuman", "edaran", "pemberitahuan",
   dst. + tidak ada tanggal acara) lewat `suggested_pengumuman`; admin
   mengonfirmasi via toggle **📢 Jadikan Pengumuman** di form. Saat disimpan,
   sistem menyinkronkan idempotent ke `BriefingAnnouncement` (kolom `surat_id`)
   sehingga tampil di briefing & dashboard. Toggle dimatikan / surat dihapus →
   pengumuman turunannya ikut terhapus.
2. **Form field dinamis per jenis/kategori surat (modular)** — tiap
   `SuratKategori` punya kolom `fields` (JSONB, skema divalidasi
   `internal/surat/fieldschema.go`: tipe text/textarea/date/number/select,
   maks. 20 field). Superadmin & Admin Persuratan mengelola field di halaman
   Kategori; form surat berubah otomatis sesuai kategori terpilih. Nilainya
   tersimpan di `Surat.Extra` (JSONB) — hanya key yang terdefinisi skema yang
   disimpan.
3. **Rekognisi lebih ringan & efisien** —
   - OCR dibatasi `maxOCRPages` (6) halaman pertama, render PNG **grayscale**
     150 dpi, dan tesseract berjalan **paralel** (maks. 3 worker, `--oem 1`).
   - Parsing field memakai jendela head (12k karakter awal) / tail (60 baris
     akhir) — tidak memindai ulang seluruh dokumen berkali-kali.
   - Kamus kata kunci klasifikasi di-**cache in-memory** dan di-invalidate
     saat kategori/kata kunci berubah (tanpa query DB tiap unggahan).
4. **Registrasi manual + rekognisi opsional** — form LENGKAP langsung tampil
   (identitas, sifat, penerimaan/buku agenda: tanggal diterima & media,
   ringkasan, catatan internal, acara + jam, disposisi, kategori, field
   dinamis). Tombol **🔍 Rekognisi Surat (PDF)** di kanan atas mengisi form
   otomatis; lampiran PDF juga bisa diunggah **tanpa rekognisi**
   (`POST /surat-upload`) dan surat boleh disimpan tanpa lampiran.
5. **Pipeline rekognisi tahan-gagal** — semua proses eksternal diberi batas
   waktu (pdftotext 20s, pdftoppm 45s, tesseract 30s/halaman); kegagalan
   ekstraksi TIDAK menggagalkan unggahan (respons 200 + `read_ok=false`,
   berkas tetap terlampir, admin lanjut mengisi manual). Bila endpoint
   rekognisi gagal total, frontend otomatis jatuh ke unggah-tanpa-baca.
6. **Filter tanggal Daftar Surat** — `GET /surat?date_from=&date_to=`
   (berbasis tanggal surat; surat tanpa tanggal memakai tanggal unggah) +
   rentang tanggal & tombol reset di halaman daftar.

## Data (PostgreSQL — auto-migrate)

- `surat` — arsip surat + hasil ekstraksi + berkas asli.
- `surat_kategori` — kategori (bawaan `is_system` tak bisa dihapus).
- `surat_kategori_keyword` — kamus kata kunci (`seed` / `learned`), unik per kategori.

Kategori bawaan di-seed otomatis: Undangan, Surat Edaran, Surat Tugas, Surat Perintah,
Surat Cuti, Surat Pemberitahuan, Surat Permohonan, Nota Dinas, Surat Koordinasi, Lainnya.

## API (dilindungi role `superadmin` / `admin_surat`)

| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/api/v1/surat-parse` | Unggah PDF → baca isi (tidak menyimpan) |
| GET | `/api/v1/surat` | Daftar surat (`q`, `kategori`, `page`, `limit`) |
| POST | `/api/v1/surat` | Simpan surat terverifikasi (memicu belajar) |
| GET/PUT/DELETE | `/api/v1/surat/:id` | Detail / ubah / hapus |
| GET/POST | `/api/v1/surat-kategori` | Daftar / buat kategori |
| PUT/DELETE | `/api/v1/surat-kategori/:id` | Ubah / hapus kategori |

## Frontend (dashboard SILITA)

Menu **Persuratan** (📨) muncul untuk role terkait. Halaman:
`SuratListPage` (daftar + cari + filter), `SuratFormPage` (unggah → baca → form editable),
`SuratKategoriPage` (kelola kategori + lihat kamus kata kunci).

## Catatan deploy

Backend memerlukan biner OCR. Sudah ditambahkan ke `backend/Dockerfile`:

```
RUN apk add --no-cache ca-certificates tzdata poppler-utils tesseract-ocr tesseract-ocr-data-ind
```

Cukup **rebuild image** backend SILITA. Skema tabel dibuat otomatis oleh auto-migrate,
dan kategori bawaan di-seed saat pertama kali berjalan. Berkas surat tersimpan di volume
`uploads/surat/` (persisten, sama seperti gambar CMS).
