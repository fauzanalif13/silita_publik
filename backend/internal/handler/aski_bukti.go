package handler

import (
	"errors"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/surat"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Bukti dukung Audit Kearsipan
//
// Formulir ASKI meminta bukti dukung untuk hampir setiap butir (unduhan sampel
// naskah dinas, tangkapan layar menu aplikasi, daftar arsip, Berita Acara).
// Alih-alih membuat unggahan tersendiri, modul ini MEMAKAI ULANG pipeline yang
// sudah terbukti pada registrasi surat: simpan berkas → ekstraksi teks (PDF
// digital atau OCR untuk foto/scan) → rekognisi nomor, tanggal, dan perihal.
//
// Hasilnya: auditor cukup melampirkan berkas, dan SILITA langsung mengenali
// naskah apa itu — bahkan menautkannya ke arsip surat yang sudah terdaftar
// bila nomornya cocok, sehingga bukti dukung dan register surat tidak pernah
// menjadi dua kebenaran yang berbeda.
// ---------------------------------------------------------------------------

// ParseBukti — POST /aski-bukti-parse (multipart "file"). Menyimpan berkas
// bukti dan membaca isinya. TIDAK menulis ke basis data — hasilnya dipakai
// mengisi form lampiran, persis pola /surat-parse.
//
// Tahan-gagal: kegagalan ekstraksi tidak membuat request error; berkas tetap
// tersimpan dan auditor dapat mengisi keterangannya secara manual.
func (h *AskiHandler) ParseBukti(c *gin.Context) {
	dest, filename, origName, ok := simpanBerkasNaskah(c, h.uploadsDir)
	if !ok {
		return
	}

	var (
		text   string
		method string
		parsed surat.ParsedSurat
	)
	func() {
		// Jaring pengaman: bug tak terduga pada pipeline ekstraksi tidak boleh
		// menggagalkan unggahan bukti.
		defer func() { _ = recover() }()
		text, method, _ = surat.ExtractAny(dest)
		parsed = surat.ParseFields(text)
	}()

	// Bila nomor naskah yang terbaca cocok dengan surat yang sudah terdaftar,
	// bukti langsung ditautkan ke arsipnya.
	var suratID *uint
	if nomor := strings.TrimSpace(parsed.Nomor); nomor != "" {
		var s model.Surat
		if err := h.db.Select("id").Where("nomor = ?", nomor).First(&s).Error; err == nil {
			suratID = &s.ID
		}
	}

	terbaca := strings.TrimSpace(text) != ""
	msg := "Bukti dukung berhasil dibaca"
	if !terbaca {
		msg = "Berkas tersimpan, namun isinya tidak terbaca otomatis — silakan isi keterangannya secara manual"
	}
	response.OK(c, msg, gin.H{
		"file_url":       urlBerkasNaskah(h.publicBaseURL, filename),
		"file_name":      origName,
		"extract_method": method,
		"read_ok":        terbaca,
		"nomor":          parsed.Nomor,
		"perihal":        parsed.Perihal,
		"tanggal_surat":  parsed.TanggalSurat,
		"surat_id":       suratID,
	})
}

// buktiInput adalah payload pelampiran bukti ke sebuah butir.
type buktiInput struct {
	KodeButir string `json:"kode_butir"`
	// Jenis: berkas | tautan | catatan (kosong = ditebak dari isian).
	Jenis         string `json:"jenis"`
	FileURL       string `json:"file_url"`
	FileName      string `json:"file_name"`
	Tautan        string `json:"tautan"`
	Keterangan    string `json:"keterangan"`
	Judul         string `json:"judul"`
	Nomor         string `json:"nomor"`
	Perihal       string `json:"perihal"`
	TanggalSurat  string `json:"tanggal_surat"`
	SuratID       *uint  `json:"surat_id"`
	ExtractMethod string `json:"extract_method"`
}

// tentukanJenisBukti menormalkan jenis bukti. Jenis yang tidak dikirim klien
// ditebak dari isian yang ada, sehingga klien lama tetap bekerja.
func tentukanJenisBukti(in buktiInput) string {
	switch strings.TrimSpace(in.Jenis) {
	case model.AskiBuktiBerkas, model.AskiBuktiTautan, model.AskiBuktiCatatan:
		return strings.TrimSpace(in.Jenis)
	}
	switch {
	case strings.TrimSpace(in.FileURL) != "":
		return model.AskiBuktiBerkas
	case strings.TrimSpace(in.Tautan) != "":
		return model.AskiBuktiTautan
	default:
		return model.AskiBuktiCatatan
	}
}

// normalkanTautan memvalidasi & merapikan URL bukti dukung.
//
// Tautan tanpa skema ("drive.google.com/…") diberi https:// agar tidak
// tersimpan sebagai tautan relatif yang rusak saat diklik. Skema selain
// http/https ditolak — termasuk javascript: yang bisa dipakai menyerang
// pembaca laporan.
func normalkanTautan(raw string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "", errors.New("tautan kosong")
	}
	if !strings.Contains(v, "://") {
		v = "https://" + v
	}
	u, err := url.Parse(v)
	if err != nil {
		return "", errors.New("format tautan tidak dikenali")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return "", errors.New("tautan harus diawali http:// atau https://")
	}
	if u.Host == "" {
		return "", errors.New("tautan tidak memuat alamat situs")
	}
	return u.String(), nil
}

// TambahBukti — POST /aski/:id/bukti. Melampirkan berkas bukti ke satu butir.
// Baris jawaban butir dibuat otomatis bila belum ada, sehingga auditor dapat
// mengumpulkan bukti lebih dulu dan menilai levelnya belakangan.
func (h *AskiHandler) TambahBukti(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	if !h.pastikanDraft(c, a) {
		return
	}
	var in buktiInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}

	jenis := tentukanJenisBukti(in)
	tautan := ""
	switch jenis {
	case model.AskiBuktiBerkas:
		if strings.TrimSpace(in.FileURL) == "" {
			response.BadRequest(c, "Berkas bukti wajib diunggah lebih dulu", "file_url kosong")
			return
		}
	case model.AskiBuktiTautan:
		v, err := normalkanTautan(in.Tautan)
		if err != nil {
			response.BadRequest(c, "Tautan bukti tidak valid — "+err.Error(), "tautan invalid")
			return
		}
		tautan = v
	case model.AskiBuktiCatatan:
		if strings.TrimSpace(in.Keterangan) == "" {
			response.BadRequest(c, "Keterangan bukti wajib diisi", "keterangan kosong")
			return
		}
	}

	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	kode := strings.TrimSpace(in.KodeButir)
	if _, ada := ins.Cari(kode); !ada {
		response.BadRequest(c, "Kode butir tidak dikenal", "kode_butir invalid")
		return
	}

	// Cari (atau buat) baris jawaban butir sebagai induk bukti.
	var jwb model.AskiJawaban
	if err := h.db.Where("audit_id = ? AND kode_butir = ?", a.ID, kode).First(&jwb).Error; err != nil {
		jwb = model.AskiJawaban{
			AuditID: a.ID, KodeButir: kode, Level: -1, AutoLevel: -1,
			SumberJawaban: "manual", DiisiOleh: c.GetString(middleware.CtxUsername),
		}
		if err := h.db.Create(&jwb).Error; err != nil {
			response.InternalServerError(c, "Gagal menyiapkan butir", err.Error())
			return
		}
	}

	b := model.AskiBukti{
		JawabanID:     jwb.ID,
		Jenis:         jenis,
		FileURL:       strings.TrimSpace(in.FileURL),
		FileName:      strings.TrimSpace(in.FileName),
		Tautan:        tautan,
		Keterangan:    strings.TrimSpace(in.Keterangan),
		Judul:         strings.TrimSpace(in.Judul),
		Nomor:         strings.TrimSpace(in.Nomor),
		Perihal:       strings.TrimSpace(in.Perihal),
		TanggalSurat:  parseISODate(ptr(in.TanggalSurat)),
		SuratID:       in.SuratID,
		ExtractMethod: strings.TrimSpace(in.ExtractMethod),
		DiunggahOleh:  c.GetString(middleware.CtxUsername),
	}
	if err := h.db.Create(&b).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan bukti dukung", err.Error())
		return
	}
	response.Created(c, "Bukti dukung dilampirkan", b)
}

// UbahBukti — PUT /aski-bukti/:buktiID. Menyunting judul, tautan, atau
// keterangan sebuah bukti tanpa perlu menghapus lalu melampirkan ulang.
func (h *AskiHandler) UbahBukti(c *gin.Context) {
	b, a, ok := h.muatBukti(c)
	if !ok {
		return
	}
	if a.Status == model.AskiStatusFinal {
		response.Forbidden(c, "Audit sudah ditetapkan — buka kembali ke draft untuk mengubah bukti")
		return
	}
	var in buktiInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	upd := map[string]any{"judul": strings.TrimSpace(in.Judul), "keterangan": strings.TrimSpace(in.Keterangan)}
	if b.Jenis == model.AskiBuktiTautan {
		v, err := normalkanTautan(in.Tautan)
		if err != nil {
			response.BadRequest(c, "Tautan bukti tidak valid — "+err.Error(), "tautan invalid")
			return
		}
		upd["tautan"] = v
	}
	if b.Jenis == model.AskiBuktiCatatan && strings.TrimSpace(in.Keterangan) == "" {
		response.BadRequest(c, "Keterangan bukti wajib diisi", "keterangan kosong")
		return
	}
	if err := h.db.Model(b).Updates(upd).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan bukti dukung", err.Error())
		return
	}
	h.db.First(b, b.ID)
	response.OK(c, "Bukti dukung diperbarui", b)
}

// muatBukti mengambil bukti beserta dokumen audit induknya.
func (h *AskiHandler) muatBukti(c *gin.Context) (*model.AskiBukti, *model.AskiAudit, bool) {
	var b model.AskiBukti
	if err := h.db.First(&b, c.Param("buktiID")).Error; err != nil {
		response.NotFound(c, "Bukti dukung tidak ditemukan")
		return nil, nil, false
	}
	var jwb model.AskiJawaban
	if err := h.db.First(&jwb, b.JawabanID).Error; err != nil {
		response.NotFound(c, "Butir induk bukti tidak ditemukan")
		return nil, nil, false
	}
	var a model.AskiAudit
	if err := h.db.First(&a, jwb.AuditID).Error; err != nil {
		response.NotFound(c, "Dokumen audit tidak ditemukan")
		return nil, nil, false
	}
	return &b, &a, true
}

// HapusBukti — DELETE /aski-bukti/:buktiID. Melepas lampiran bukti dari butir.
//
// Berkas fisiknya SENGAJA tidak dihapus: berkas yang sama bisa dipakai sebagai
// bukti beberapa butir sekaligus (mis. satu tangkapan layar untuk tiga
// pernyataan), dan menghapusnya di sini akan mematikan lampiran butir lain.
func (h *AskiHandler) HapusBukti(c *gin.Context) {
	b, a, ok := h.muatBukti(c)
	if !ok {
		return
	}
	if a.Status == model.AskiStatusFinal {
		response.Forbidden(c, "Audit sudah ditetapkan — buka kembali ke draft untuk mengubah bukti")
		return
	}
	if err := h.db.Delete(b).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus bukti dukung", err.Error())
		return
	}
	response.OK(c, "Bukti dukung dihapus", nil)
}
