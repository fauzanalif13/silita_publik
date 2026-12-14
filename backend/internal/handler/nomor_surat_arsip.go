package handler

import (
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ---------------------------------------------------------------------------
// Sinkronisasi Buku Nomor Surat → Kearsipan (arsip surat KELUAR otomatis)
// ---------------------------------------------------------------------------

// indeksNaskah memetakan jenis naskah dinas → indeks berkas arsip yang mudah
// dibaca (bukan singkatan kriptik seperti "UND") — dipakai untuk
// mengelompokkan berkas pada daftar arsip.
var indeksNaskah = map[string]string{
	"Surat Biasa":         "Surat Biasa",
	"Surat Undangan":      "Undangan",
	"Surat Tugas":         "Surat Tugas",
	"Surat Keterangan":    "Keterangan",
	"Surat Edaran":        "Edaran",
	"Surat Pengantar":     "Pengantar",
	"Surat Pernyataan":    "Pernyataan",
	"Surat Perintah":      "Perintah",
	"Nota Dinas":          "Nota Dinas",
	"Surat Keputusan":     "Keputusan",
	"Pengumuman":          "Pengumuman",
	"Berita Acara":        "Berita Acara",
	"Absen":               "Absen",
	"Surat Rekomendasi":   "Rekomendasi",
	"Surat Kuasa":         "Kuasa",
	"Surat Dinas Lainnya": "Lainnya",
}

// berkasMeta adalah metadata berkas surat keluar hasil unggah (/surat-parse):
// tautan file + teks hasil ekstraksi (OCR bila foto/scan).
type berkasMeta struct {
	FileURL       string
	FileName      string
	ExtractedText string
	ExtractMethod string
}

// attachBerkasArsip melampirkan berkas + hasil ekstraksi ke arsip surat
// keluar milik sebuah nomor, sehingga isi surat dapat dipratinjau dari
// Buku Surat maupun halaman Arsip.
func (h *NomorSuratHandler) attachBerkasArsip(lnID uint, m berkasMeta) {
	if strings.TrimSpace(m.FileURL) == "" {
		return
	}
	h.db.Model(&model.Surat{}).Where("letter_number_id = ?", lnID).Updates(map[string]any{
		"file_url":       strings.TrimSpace(m.FileURL),
		"file_name":      strings.TrimSpace(m.FileName),
		"extracted_text": m.ExtractedText,
		"extract_method": strings.TrimSpace(m.ExtractMethod),
	})
}

// terapkanDefaultArsip melengkapi peta pembaruan dengan default JRA untuk
// field kearsipan yang masih kosong pada arsip tersimpan.
//
// Kode klasifikasi TERBARU (dari nomor surat) yang dipakai sebagai dasar,
// sehingga membetulkan kode pada Buku Nomor Surat ikut memperbaiki retensi &
// nasib akhir arsip yang sebelumnya belum terisi.
func terapkanDefaultArsip(existing *model.Surat, ln *model.LetterNumber, fields map[string]any) {
	kode := strings.TrimSpace(ln.KlasifikasiKode)
	if kode == "" {
		kode = existing.KlasifikasiKode
	}
	retAktif, retInaktif := existing.RetensiAktif, existing.RetensiInaktif
	nasib, keamanan := existing.NasibAkhir, existing.KlasifikasiKeamanan
	tingkat, satuan := existing.TingkatPerkembangan, existing.SatuanArsip

	d := arsip.DefaultsFor(kode, ln.JenisNaskah, ln.Sifat)
	d.ApplyDefaults(&retAktif, &retInaktif, &nasib, &keamanan, &tingkat, &satuan)

	set := func(kolom string, baru, lama any) {
		if baru != lama {
			fields[kolom] = baru
		}
	}
	set("retensi_aktif", retAktif, existing.RetensiAktif)
	set("retensi_inaktif", retInaktif, existing.RetensiInaktif)
	set("nasib_akhir", nasib, existing.NasibAkhir)
	set("klasifikasi_keamanan", keamanan, existing.KlasifikasiKeamanan)
	set("tingkat_perkembangan", tingkat, existing.TingkatPerkembangan)
	set("satuan_arsip", satuan, existing.SatuanArsip)
	if existing.JumlahArsip <= 0 {
		fields["jumlah_arsip"] = 1
	}
	// Arsip lama bisa punya status kosong (dibuat sebelum kolom daur hidup
	// ada); tanpa status, arsip tidak pernah muncul di tab mana pun.
	if strings.TrimSpace(existing.StatusArsip) == "" {
		fields["status_arsip"] = string(arsip.StatusAktif)
	}
}

// syncArsipKeluar membuat/menyegarkan arsip SURAT KELUAR untuk sebuah entri
// Buku Nomor Surat sehingga setiap nomor yang diregistrasi otomatis terindeks
// di kearsipan. Idempotent lewat kolom letter_number_id (satu nomor ↔ satu
// arsip). Nomor berstatus VOID → arsip turunannya dihapus (selama belum ada
// berkas terunggah). Field daur hidup arsip tidak pernah disentuh dari sini.
func (h *NomorSuratHandler) syncArsipKeluar(ln *model.LetterNumber) {
	if ln == nil || ln.ID == 0 {
		return
	}
	if ln.Status == model.NomorStatusVoid {
		h.db.Where("letter_number_id = ? AND (file_url = '' OR file_url IS NULL)", ln.ID).
			Delete(&model.Surat{})
		h.db.Model(&model.LetterNumber{}).Where("id = ?", ln.ID).Update("surat_id", nil)
		return
	}

	var tglSurat *time.Time
	if t, err := time.Parse("2006-01-02", strings.TrimSpace(ln.Tanggal)); err == nil {
		tglSurat = &t
	}
	mediaKeluar := strings.TrimSpace(ln.Media)
	if mediaKeluar == "" {
		mediaKeluar = "Buku Nomor Surat"
	}
	fields := map[string]any{
		"jenis":            model.SuratJenisKeluar,
		"nomor":            ln.NomorLengkap,
		"perihal":          ln.Hal,
		"tujuan":           ln.Tujuan,
		"sifat":            ln.Sifat,
		"asal_instansi":    unitArsip, // pencipta: kecamatan sendiri
		"klasifikasi_kode": ln.KlasifikasiKode,
		"indeks_arsip":     indeksNaskah[strings.TrimSpace(ln.JenisNaskah)],
		"unit_pengolah":    ln.UnitPengolah,
		"tanggal_surat":    tglSurat,
		"ringkasan":        ln.Keterangan,
		"kategori_id":      ln.KategoriID,
		"acara":            strings.TrimSpace(ln.Acara),
		"media":            mediaKeluar,
	}

	var existing model.Surat
	if err := h.db.Where("letter_number_id = ?", ln.ID).First(&existing).Error; err == nil {
		// Metadata kearsipan yang MASIH KOSONG ikut diisi ulang di sini.
		//
		// Tanpa langkah ini, arsip yang terlanjur dibuat sebelum kode
		// klasifikasinya diisi akan selamanya punya retensi 0 — dan arsip
		// berretensi 0 tidak pernah muncul sebagai jatuh tempo di menu
		// Penyusutan maupun terhitung pada butir retensi Audit Kearsipan.
		// Isian yang sudah ada tidak pernah ditimpa (lihat ApplyDefaults).
		terapkanDefaultArsip(&existing, ln, fields)
		h.db.Model(&model.Surat{}).Where("id = ?", existing.ID).Updates(fields)
		if ln.SuratID == nil || *ln.SuratID != existing.ID {
			h.db.Model(&model.LetterNumber{}).Where("id = ?", ln.ID).Update("surat_id", existing.ID)
		}
		return
	}

	lnID := ln.ID
	s := model.Surat{
		Jenis:           model.SuratJenisKeluar,
		LetterNumberID:  &lnID,
		Nomor:           ln.NomorLengkap,
		Perihal:         ln.Hal,
		Tujuan:          ln.Tujuan,
		Sifat:           ln.Sifat,
		AsalInstansi:    unitArsip,
		KlasifikasiKode: ln.KlasifikasiKode,
		IndeksArsip:     indeksNaskah[strings.TrimSpace(ln.JenisNaskah)],
		UnitPengolah:    ln.UnitPengolah,
		TanggalSurat:    tglSurat,
		Ringkasan:       ln.Keterangan,
		KategoriID:      ln.KategoriID,
		Acara:           strings.TrimSpace(ln.Acara),
		Media:           mediaKeluar,
		Status:          model.SuratStatusVerified,
		UploadedBy:      ln.RequestedByName,
		JumlahArsip:     1,
	}
	// Metadata kearsipan otomatis dari jenis & sifat naskah (pola JRA
	// Permendagri 20/2024) — admin tetap bisa mengedit manual di form surat.
	d := arsip.DefaultsFor(s.KlasifikasiKode, ln.JenisNaskah, ln.Sifat)
	d.ApplyDefaults(&s.RetensiAktif, &s.RetensiInaktif, &s.NasibAkhir,
		&s.KlasifikasiKeamanan, &s.TingkatPerkembangan, &s.SatuanArsip)
	if err := h.db.Create(&s).Error; err != nil {
		return
	}
	h.db.Model(&model.LetterNumber{}).Where("id = ?", ln.ID).Update("surat_id", s.ID)
}
