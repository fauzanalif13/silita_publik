# Alur Kearsipan Total SILITA — Kecamatan Tamalanrea

Workflow pengelolaan persuratan & arsip dinamis SILITA, disusun dari empat dokumen
rujukan yang dilampirkan + praktik kearsipan nasional (SRIKANDI/ANRI):

1. **Permendagri No. 20 Tahun 2024** — Jadwal Retensi Arsip (JRA) & Sistem Klasifikasi
   Keamanan dan Akses Arsip Dinamis (SKKAAD).
2. **SE Setda Kota Makassar No. 000.5.1/1/DK/I/2026** — kode klasifikasi arsip
   (Permendagri 83/2022) & penomoran naskah dinas; singkatan **Kecamatan Tamalanrea = KCT**.
3. **Daftar Pemusnahan & Penyerahan Arsip Inaktif (contoh Dinas PU)** — format daftar
   hasil penyusutan.
4. **Daftar Arsip Penyusutan** — format Daftar Berkas (aktif), Daftar Isi Berkas,
   Daftar Arsip Usul Pindah, dan Daftar Arsip Usul Musnah.

Payung hukum di atasnya: UU 43/2009 (Kearsipan), PP 28/2012, PerANRI 5/2021 (tata
naskah dinas), Permendagri 1/2023 (TND pemda), KepmenPANRB 679/2020 (SRIKANDI) —
rincian di `DASAR_HUKUM_KEARSIPAN.md`.

## 1. Daur hidup arsip dinamis (diimplementasikan di SILITA)

```mermaid
flowchart LR
    A[Surat masuk / naskah dinas] -->|Registrasi + rekognisi| B(ARSIP AKTIF\ndi Unit Pengolah)
    B -->|Retensi aktif habis\n(pengingat otomatis)| C{Pemindahan}
    C -->|Daftar Usul Pindah\n+ nomor boks & lokasi| D(ARSIP INAKTIF\nRecords Center)
    D -->|Retensi inaktif habis| E{Penilaian\nnasib akhir JRA}
    E -->|Musnah| F[USUL MUSNAH\nDaftar Arsip Usul Musnah]
    E -->|Permanen| G[USUL SERAH\nke Lembaga Kearsipan]
    E -->|Dinilai kembali| D
    F -->|Persetujuan + BERITA ACARA| H[DIMUSNAHKAN\nDaftar Pemusnahan]
    G -->|BERITA ACARA Penyerahan| I[DISERAHKAN\nDaftar Penyerahan]
```

Setiap panah adalah transisi status yang divalidasi state machine
(`internal/arsip/arsip.go`) dan dicatat permanen di `arsip_log` (audit).

## 2. Alur kerja per tahap

### Tahap 1 — Penciptaan & registrasi (Unit Pengolah)
1. Admin Persuratan membuka **Registrasi Surat** — isi manual atau tombol
   **Rekognisi Surat (PDF)** (teks/OCR, tanpa AI).
2. Lengkapi buku agenda (tanggal diterima, media, sifat) + **metadata kearsipan**:
   kode klasifikasi (picker 2.967 kode SE 2026), indeks, tingkat perkembangan,
   jumlah+satuan, klasifikasi keamanan (Biasa/Terbatas/Rahasia), retensi
   aktif–inaktif, nasib akhir, unit pengolah.
3. Surat keluar mengambil nomor dari **Buku Nomor Surat** — format resmi SE 2026:
   `KodeKlasifikasi / NomorUrut / KCT / BulanRomawi / Tahun` (mis. `000.5.1/12/KCT/VII/2026`).
4. Surat tersimpan berstatus **Aktif**; agenda bertanggal → Kalender, edaran tanpa
   tanggal → Pengumuman; disposisi berjenjang ke staf.

### Tahap 2 — Penggunaan & pemeliharaan
- Halaman **Arsip & Penyusutan** menampilkan seluruh arsip per status, pencarian
  kode/indeks/perihal, dan **Daftar Berkas (aktif)** siap ekspor Excel.
- Keamanan akses mengikuti SKKAAD: hanya Superadmin & Admin Persuratan yang
  mengelola; klasifikasi Rahasia/Terbatas tercatat di metadata tiap arsip.

### Tahap 3 — Pemindahan (aktif → inaktif)
1. Sistem menghitung jatuh tempo: `tanggal surat + retensi aktif` → banner
   peringatan ⏰ di halaman Arsip.
2. Pilih arsip (bisa massal) → **Pindahkan ke Inaktif** → isi **nomor boks** &
   **lokasi simpan** → ekspor **Daftar Arsip Usul Pindah** sebagai lampiran
   serah terima Unit Pengolah → Unit Kearsipan.

### Tahap 4 — Penyusutan (inaktif → musnah/serah)
1. Jatuh tempo `tanggal inaktif + retensi inaktif` → peringatan.
2. Sesuai **nasib akhir JRA**: usul **Musnah** (ekspor Daftar Usul Musnah) atau
   usul **Serah** ke Dinas Kearsipan Kota Makassar (nilai guna permanen).
3. Setelah persetujuan (panitia penilai/pimpinan), transisi final **wajib mengisi
   nomor Berita Acara** (PP 28/2012) — sistem menolak tanpa BA.
4. Ekspor **Daftar Pemusnahan** / **Daftar Penyerahan** sebagai lampiran BA.
   Arsip final tidak dapat dikembalikan; metadata & riwayat tersimpan permanen
   sebagai bukti akuntabilitas.

## 3. Pemetaan dokumen lampiran → fitur

| Lampiran | Diimplementasikan sebagai |
|---|---|
| SE 2026 Lampiran A (kode klasifikasi) | Seed 2.967 kode di `arsip_klasifikasi` + picker pencarian; admin dapat menambah kode kustom |
| SE 2026 Lampiran B (singkatan PD) | Konstanta `KCT` + singkatan 8 kelurahan Tamalanrea (`internal/arsip/klasifikasi.go`) |
| SE 2026 Lampiran C (penomoran) | Format Buku Nomor Surat: `Kode/Nomor/KCT/Bulan/Tahun` |
| Permendagri 20/2024 (JRA) | Field retensi aktif/inaktif + nasib akhir + pengingat jatuh tempo |
| Permendagri 20/2024 (SKKAAD) | Field klasifikasi keamanan (Biasa/Terbuka, Terbatas, Rahasia) + unit pengolah |
| Daftar Berkas / Usul Pindah / Usul Musnah | Ekspor Excel `GET /arsip-export?jenis=berkas\|usul_pindah\|usul_musnah\|usul_serah` |
| Daftar Pemusnahan & Penyerahan (Dinas PU) | Ekspor Excel `jenis=pemusnahan\|penyerahan` (kolom sama persis: Jenis/Series, Tingkat Perkembangan, Kurun Waktu, Jumlah, Nasib Akhir) |

## 4. Arsitektur kode (modular & clean)

- `internal/arsip/` — domain murni tanpa DB/HTTP: state machine status,
  enumerasi JRA/SKKAAD, kode klasifikasi embedded + validasi. Teruji unit test.
- `internal/model/arsip.go` — entitas `arsip_klasifikasi` & `arsip_log`;
  metadata arsip menempel di tabel `surat` (satu surat = satu item arsip).
- `internal/handler/arsip.go` + `arsip_export.go` — REST + generator Excel
  (excelize); rute di grup Persuratan (superadmin & admin_surat).
- Frontend: `ArsipPage` (tab status, aksi massal, ekspor, riwayat),
  `KlasifikasiPicker` (pencarian server-side), kartu **Kearsipan** di form surat.

## 5. Fase lanjutan (lihat Roadmap)

Fase 2: entitas berkas (Daftar Isi Berkas) & pengarsipan surat keluar.
Fase 3: dokumen kantor non-surat + hak akses per role + versi.
Fase 4: generator Berita Acara otomatis & penyelarasan SRIKANDI.
