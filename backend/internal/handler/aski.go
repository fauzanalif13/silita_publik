package handler

import (
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/tamalanreakec/silita-backend/internal/aski"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// AskiHandler menangani modul Audit Kearsipan (ASKI) — lembar kerja audit
// sistem kearsipan internal untuk Unit Pengolah & Unit Kearsipan, lengkap
// dengan rekognisi otomatis dari data persuratan SILITA.
//
// Pembagian tanggung jawab:
//   - internal/aski      → instrumen, penilaian, mesin rekognisi (murni)
//   - aski_fakta.go      → satu-satunya tempat kueri fakta ke basis data
//   - aski.go (ini)      → alur HTTP, otorisasi, penyimpanan
//   - aski_bukti.go      → unggah bukti dukung (memakai ulang parser surat)
//   - aski_export.go     → ekspor lembar kerja & rekapitulasi ke .xlsx
type AskiHandler struct {
	db            *gorm.DB
	uploadsDir    string
	publicBaseURL string
}

// NewAskiHandler membuat instance baru AskiHandler.
func NewAskiHandler(db *gorm.DB, uploadsDir, publicBaseURL string) *AskiHandler {
	return &AskiHandler{db: db, uploadsDir: uploadsDir, publicBaseURL: publicBaseURL}
}

// ---------------------------------------------------------------------------
// Instrumen (statis — tidak menyentuh basis data)
// ---------------------------------------------------------------------------

// Instrumen — GET /aski-instrumen?unit=up|uk. Mengirim seluruh butir formulir
// resmi beserta opsi, definisi operasional, dan dasar hukumnya.
func (h *AskiHandler) Instrumen(c *gin.Context) {
	unit := strings.TrimSpace(c.Query("unit"))
	if !aski.ValidUnit(unit) {
		response.BadRequest(c, "Unit tidak dikenal (gunakan up atau uk)", "unit invalid")
		return
	}
	ins, err := aski.Get(aski.Unit(unit))
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	response.OK(c, "Instrumen ASKI "+aski.UnitLabels[aski.Unit(unit)], gin.H{
		"instrumen":    ins,
		"skor_level":   aski.SkorLevel,
		"jumlah_butir": ins.JumlahButir(),
	})
}

// Lingkup — GET /aski-lingkup. Daftar nilai "Unit Pengolah" yang benar-benar
// dipakai pada data surat, sebagai pilihan lingkup audit Unit Pengolah.
//
// Diambil dari data nyata (bukan daftar statis) supaya pilihan yang muncul
// dijamin cocok dengan isi kolom pada registrasi surat — kalau tidak cocok,
// penyaringnya diam-diam menghasilkan nol dan seluruh rekognisi tampak kosong.
func (h *AskiHandler) Lingkup(c *gin.Context) {
	type baris struct {
		UnitPengolah string
		Jumlah       int64
	}
	var rows []baris
	h.db.Model(&model.Surat{}).
		Select("unit_pengolah, COUNT(*) AS jumlah").
		Where("COALESCE(unit_pengolah,'') <> ''").
		Group("unit_pengolah").Order("unit_pengolah ASC").Scan(&rows)

	out := make([]gin.H, 0, len(rows))
	for _, r := range rows {
		out = append(out, gin.H{"nama": r.UnitPengolah, "jumlah_surat": r.Jumlah})
	}
	var tanpaUnit int64
	h.db.Model(&model.Surat{}).Where("COALESCE(unit_pengolah,'') = ''").Count(&tanpaUnit)
	response.OK(c, "Pilihan lingkup unit pengolah", gin.H{
		"unit":             out,
		"surat_tanpa_unit": tanpaUnit,
	})
}

// ---------------------------------------------------------------------------
// Dokumen audit
// ---------------------------------------------------------------------------

// auditInput adalah payload buat/ubah dokumen audit (DATA UMUM + pernyataan awal).
type auditInput struct {
	Unit            string `json:"unit"`
	TahunPengawasan int    `json:"tahun_pengawasan"`
	NamaUnit        string `json:"nama_unit"`
	MasaAudit       int    `json:"masa_audit"`
	KurunTahun      int    `json:"kurun_tahun"`
	// LingkupUnitPengolah menyaring data yang dibaca rekognisi ke satu unit.
	LingkupUnitPengolah string `json:"lingkup_unit_pengolah"`

	AlamatUnit       string `json:"alamat_unit"`
	PerangkatDaerah  string `json:"perangkat_daerah"`
	PenanggungJawab  string `json:"penanggung_jawab"`
	JumlahArsiparis  int    `json:"jumlah_arsiparis"`
	JumlahPengelola  int    `json:"jumlah_pengelola"`
	VolumeArsipAktif string `json:"volume_arsip_aktif"`
	ArsipTerdaftar   string `json:"arsip_terdaftar"`
	JumlahPengguna   int    `json:"jumlah_pengguna"`
	TahunArsipTertua int    `json:"tahun_arsip_tertua"`
	Narahubung       string `json:"narahubung"`
	NomorHP          string `json:"nomor_hp"`
	ArsipVital       string `json:"arsip_vital"`
	ArsipTerjaga     string `json:"arsip_terjaga"`
	ArsipNonTekstual string `json:"arsip_non_tekstual"`
	NaskahKhas       string `json:"naskah_khas"`
	Catatan          string `json:"catatan"`

	Konvensional           *bool `json:"konvensional"`
	SepenuhnyaKonvensional *bool `json:"sepenuhnya_konvensional"`
	NaskahKonvensional     *bool `json:"naskah_konvensional"`
}

// terapkan menyalin payload ke entitas (field kosong tidak dipaksakan menimpa
// pada pembaruan parsial di sisi klien — klien selalu mengirim form utuh).
func (in auditInput) terapkan(a *model.AskiAudit) {
	a.NamaUnit = strings.TrimSpace(in.NamaUnit)
	a.MasaAudit = in.MasaAudit
	if in.KurunTahun > 0 {
		a.KurunTahun = in.KurunTahun
	}
	a.LingkupUnitPengolah = strings.TrimSpace(in.LingkupUnitPengolah)
	a.AlamatUnit = strings.TrimSpace(in.AlamatUnit)
	a.PerangkatDaerah = strings.TrimSpace(in.PerangkatDaerah)
	a.PenanggungJawab = strings.TrimSpace(in.PenanggungJawab)
	a.JumlahArsiparis = in.JumlahArsiparis
	a.JumlahPengelola = in.JumlahPengelola
	a.VolumeArsipAktif = strings.TrimSpace(in.VolumeArsipAktif)
	a.ArsipTerdaftar = strings.TrimSpace(in.ArsipTerdaftar)
	a.JumlahPengguna = in.JumlahPengguna
	a.TahunArsipTertua = in.TahunArsipTertua
	a.Narahubung = strings.TrimSpace(in.Narahubung)
	a.NomorHP = strings.TrimSpace(in.NomorHP)
	a.ArsipVital = strings.TrimSpace(in.ArsipVital)
	a.ArsipTerjaga = strings.TrimSpace(in.ArsipTerjaga)
	a.ArsipNonTekstual = strings.TrimSpace(in.ArsipNonTekstual)
	a.NaskahKhas = strings.TrimSpace(in.NaskahKhas)
	a.Catatan = strings.TrimSpace(in.Catatan)
	if in.Konvensional != nil {
		a.Konvensional = *in.Konvensional
	}
	if in.SepenuhnyaKonvensional != nil {
		a.SepenuhnyaKonvensional = *in.SepenuhnyaKonvensional
	}
	if in.NaskahKonvensional != nil {
		a.NaskahKonvensional = *in.NaskahKonvensional
	}
}

// List — GET /aski?unit=&tahun=. Daftar dokumen audit (tanpa jawaban).
func (h *AskiHandler) List(c *gin.Context) {
	tx := h.db.Model(&model.AskiAudit{})
	if u := strings.TrimSpace(c.Query("unit")); aski.ValidUnit(u) {
		tx = tx.Where("unit = ?", u)
	}
	if t, err := strconv.Atoi(c.Query("tahun")); err == nil && t > 0 {
		tx = tx.Where("tahun_pengawasan = ?", t)
	}
	var items []model.AskiAudit
	if err := tx.Order("tahun_pengawasan DESC, unit ASC, nama_unit ASC").Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat daftar audit", err.Error())
		return
	}
	response.OK(c, "Daftar Audit Kearsipan", items)
}

// Create — POST /aski. Membuat dokumen audit baru untuk satu unit & tahun.
func (h *AskiHandler) Create(c *gin.Context) {
	var in auditInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	unit := strings.TrimSpace(in.Unit)
	if !aski.ValidUnit(unit) {
		response.BadRequest(c, "Unit tidak dikenal (gunakan up atau uk)", "unit invalid")
		return
	}
	if strings.TrimSpace(in.NamaUnit) == "" {
		response.BadRequest(c, "Nama unit wajib diisi", "nama_unit kosong")
		return
	}
	if in.TahunPengawasan <= 0 {
		in.TahunPengawasan = time.Now().Year()
	}
	if in.MasaAudit <= 0 {
		in.MasaAudit = in.TahunPengawasan - 1
	}

	a := model.AskiAudit{
		Unit:            unit,
		TahunPengawasan: in.TahunPengawasan,
		KurunTahun:      5,
		// Kondisi bawaan Kecamatan Tamalanrea: naskah dinas sudah elektronik
		// lewat SILITA, namun arsip konvensional masih dikelola.
		Konvensional:       true,
		NaskahKonvensional: true,
		Status:             model.AskiStatusDraft,
		DibuatOleh:         c.GetString(middleware.CtxUsername),
	}
	in.terapkan(&a)

	if err := h.db.Create(&a).Error; err != nil {
		response.Conflict(c, "Audit untuk unit & tahun ini sudah ada", err.Error())
		return
	}
	h.segarkanRekap(&a)
	response.Created(c, "Dokumen audit dibuat", a)
}

// muat mengambil dokumen audit beserta jawabannya, atau mengirim 404.
func (h *AskiHandler) muat(c *gin.Context) (*model.AskiAudit, bool) {
	var a model.AskiAudit
	if err := h.db.Preload("Jawaban.Bukti").First(&a, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Dokumen audit tidak ditemukan")
		return nil, false
	}
	return &a, true
}

// Get — GET /aski/:id. Dokumen audit + instrumen + jawaban + rekapitulasi.
func (h *AskiHandler) Get(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	jwb := petaJawaban(a.Jawaban)
	rek := aski.Hitung(ins, jwb, kondisiDari(a))
	response.OK(c, "Dokumen audit", gin.H{
		"audit":        a,
		"instrumen":    ins,
		"rekapitulasi": rek,
		"keberlakuan":  aski.Keberlakuan(ins, jwb, kondisiDari(a)),
	})
}

// Update — PUT /aski/:id. Mengubah DATA UMUM & pernyataan awal.
func (h *AskiHandler) Update(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	if !h.pastikanDraft(c, a) {
		return
	}
	var in auditInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	if strings.TrimSpace(in.NamaUnit) == "" {
		response.BadRequest(c, "Nama unit wajib diisi", "nama_unit kosong")
		return
	}
	if in.TahunPengawasan > 0 {
		a.TahunPengawasan = in.TahunPengawasan
	}
	in.terapkan(a)
	if err := h.db.Save(a).Error; err != nil {
		response.Conflict(c, "Gagal menyimpan dokumen audit", err.Error())
		return
	}
	// Pernyataan awal mengubah butir mana yang berlaku → rekap wajib dihitung ulang.
	h.segarkanRekap(a)
	response.OK(c, "Dokumen audit diperbarui", a)
}

// Delete — DELETE /aski/:id. Menghapus dokumen audit beserta jawaban & buktinya.
func (h *AskiHandler) Delete(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	if a.Status == model.AskiStatusFinal {
		response.Forbidden(c, "Audit yang sudah ditetapkan tidak dapat dihapus — batalkan penetapan lebih dulu")
		return
	}
	if err := h.db.Select("Jawaban").Delete(a).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus dokumen audit", err.Error())
		return
	}
	response.OK(c, "Dokumen audit dihapus", nil)
}

// SetStatus — POST /aski/:id/status {"status":"final"|"draft"}.
// Menetapkan audit (mengunci jawaban) atau membuka kembali untuk perbaikan.
func (h *AskiHandler) SetStatus(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	var in struct {
		Status string `json:"status"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	switch strings.TrimSpace(in.Status) {
	case model.AskiStatusFinal:
		rek := h.segarkanRekap(a)
		if !rek.Lengkap() {
			response.BadRequest(c,
				"Audit belum dapat ditetapkan — masih ada butir yang belum dijawab ("+
					itoa(rek.JumlahDijawab)+" dari "+itoa(rek.JumlahButir)+")",
				"audit belum lengkap")
			return
		}
		now := time.Now()
		a.Status = model.AskiStatusFinal
		a.DitetapkanAt = &now
	case model.AskiStatusDraft:
		a.Status = model.AskiStatusDraft
		a.DitetapkanAt = nil
	default:
		response.BadRequest(c, "Status tidak dikenal (draft atau final)", "status invalid")
		return
	}
	if err := h.db.Model(a).Select("status", "ditetapkan_at").Updates(a).Error; err != nil {
		response.InternalServerError(c, "Gagal mengubah status audit", err.Error())
		return
	}
	response.OK(c, "Status audit diperbarui", a)
}

// ---------------------------------------------------------------------------
// Jawaban butir
// ---------------------------------------------------------------------------

// jawabanInput adalah satu isian butir dari antarmuka auditor.
type jawabanInput struct {
	KodeButir          string `json:"kode_butir"`
	Level              int    `json:"level"`
	PrasyaratTerpenuhi *bool  `json:"prasyarat_terpenuhi"`
	KondisiFaktual     string `json:"kondisi_faktual"`
	CatatanPengawas    string `json:"catatan_pengawas"`
	Rekomendasi        string `json:"rekomendasi"`
	SumberJawaban      string `json:"sumber_jawaban"` // otomatis | manual
}

// SimpanJawaban — PUT /aski/:id/jawaban. Menyimpan satu atau banyak butir
// sekaligus (upsert per kode butir), lalu mengembalikan rekapitulasi terbaru.
//
// Menerima banyak butir dalam satu permintaan disengaja: antarmuka menyimpan
// per-butir saat auditor berpindah, tetapi tombol "Terapkan semua saran" perlu
// menulis puluhan butir tanpa membanjiri server dengan puluhan request.
func (h *AskiHandler) SimpanJawaban(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	if !h.pastikanDraft(c, a) {
		return
	}
	var in struct {
		Jawaban []jawabanInput `json:"jawaban"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || len(in.Jawaban) == 0 {
		response.BadRequest(c, "Daftar jawaban wajib diisi", "jawaban kosong")
		return
	}
	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}

	// Saran sistem dihitung sekali untuk seluruh butir yang disimpan — jauh
	// lebih murah daripada satu penghimpunan fakta per butir.
	saran := aski.Kenali(ins, susunFakta(h.db, a))
	aktor := c.GetString(middleware.CtxUsername)

	rows := make([]model.AskiJawaban, 0, len(in.Jawaban))
	var ditolak []string
	for _, j := range in.Jawaban {
		kode := strings.TrimSpace(j.KodeButir)
		ref, ada := ins.Cari(kode)
		if !ada {
			ditolak = append(ditolak, kode+": kode butir tidak dikenal")
			continue
		}
		if j.Level < -1 || j.Level > 4 {
			ditolak = append(ditolak, kode+": level harus 0–4 (atau -1 bila dikosongkan)")
			continue
		}
		row := model.AskiJawaban{
			AuditID:            a.ID,
			KodeButir:          kode,
			Level:              j.Level,
			Opsi:               hurufOpsiButir(ref, j.Level),
			PrasyaratTerpenuhi: j.PrasyaratTerpenuhi,
			KondisiFaktual:     strings.TrimSpace(j.KondisiFaktual),
			CatatanPengawas:    strings.TrimSpace(j.CatatanPengawas),
			Rekomendasi:        strings.TrimSpace(j.Rekomendasi),
			SumberJawaban:      sumberJawaban(j.SumberJawaban),
			AutoLevel:          -1,
			DiisiOleh:          aktor,
		}
		if s, ok := saran[kode]; ok {
			row.AutoLevel = s.Level
			row.AutoRingkasan = s.Ringkasan
			row.AutoSumber = string(s.Sumber)
		}
		rows = append(rows, row)
	}
	if len(rows) == 0 {
		response.BadRequest(c, "Tidak ada jawaban yang dapat disimpan", strings.Join(ditolak, "; "))
		return
	}

	// Upsert per (audit, kode butir): menyimpan ulang butir yang sama hanya
	// memperbarui barisnya, tidak menumpuk duplikat.
	if err := h.db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "audit_id"}, {Name: "kode_butir"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"level", "opsi", "prasyarat_terpenuhi", "kondisi_faktual", "catatan_pengawas",
			"rekomendasi", "sumber_jawaban", "auto_level", "auto_ringkasan", "auto_sumber",
			"diisi_oleh", "updated_at",
		}),
	}).Create(&rows).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan jawaban", err.Error())
		return
	}

	h.db.Preload("Jawaban.Bukti").First(a, a.ID)
	rek := h.segarkanRekap(a)
	response.OK(c, "Jawaban tersimpan", gin.H{
		"tersimpan":    len(rows),
		"ditolak":      ditolak,
		"rekapitulasi": rek,
		"keberlakuan":  aski.Keberlakuan(ins, petaJawaban(a.Jawaban), kondisiDari(a)),
		"audit":        a,
	})
}

// ---------------------------------------------------------------------------
// Rekognisi otomatis
// ---------------------------------------------------------------------------

// Rekognisi — GET /aski/:id/rekognisi. Menghitung ulang fakta kearsipan SILITA
// dan mengembalikan saran level per butir TANPA mengubah jawaban.
func (h *AskiHandler) Rekognisi(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	fakta := susunFakta(h.db, a)
	saran := aski.Kenali(ins, fakta)

	var otomatis, manual int
	for _, s := range saran {
		if s.Disarankan() {
			otomatis++
		} else {
			manual++
		}
	}
	response.OK(c, "Hasil rekognisi otomatis", gin.H{
		"fakta":           fakta,
		"rekognisi":       saran,
		"jumlah_otomatis": otomatis,
		"jumlah_manual":   manual,
	})
}

// TerapkanRekognisi — POST /aski/:id/rekognisi/terapkan {"timpa":false}.
// Mengisi butir dengan level saran sistem. Secara bawaan HANYA butir yang
// belum dijawab yang diisi, sehingga penilaian auditor tidak pernah tertimpa
// tanpa diminta; kirim timpa=true untuk menyegarkan seluruh butir otomatis.
func (h *AskiHandler) TerapkanRekognisi(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	if !h.pastikanDraft(c, a) {
		return
	}
	var in struct {
		Timpa bool     `json:"timpa"`
		Kode  []string `json:"kode"` // opsional: batasi ke butir tertentu
	}
	_ = c.ShouldBindJSON(&in)

	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	saran := aski.Kenali(ins, susunFakta(h.db, a))
	sudah := petaJawaban(a.Jawaban)
	pilih := map[string]bool{}
	for _, k := range in.Kode {
		pilih[strings.TrimSpace(k)] = true
	}
	aktor := c.GetString(middleware.CtxUsername)

	rows := make([]model.AskiJawaban, 0, len(saran))
	for _, ref := range ins.Butir() {
		kode := ref.Pernyataan.Kode
		if len(pilih) > 0 && !pilih[kode] {
			continue
		}
		if ref.Pernyataan.TidakDinilai {
			continue
		}
		s, ada := saran[kode]
		if !ada || !s.Disarankan() {
			continue
		}
		lama, terisi := sudah[kode]
		if terisi && !in.Timpa {
			continue
		}
		// Saat menimpa, jawaban yang SENGAJA diubah auditor tetap dihormati —
		// hanya butir yang memang diisi otomatis yang disegarkan.
		if terisi && in.Timpa && lama.Level >= 0 {
			var row model.AskiJawaban
			h.db.Where("audit_id = ? AND kode_butir = ?", a.ID, kode).First(&row)
			if row.SumberJawaban == "manual" {
				continue
			}
		}
		rows = append(rows, model.AskiJawaban{
			AuditID:        a.ID,
			KodeButir:      kode,
			Level:          s.Level,
			Opsi:           s.Opsi,
			KondisiFaktual: s.Ringkasan,
			SumberJawaban:  string(aski.SumberOtomatis),
			AutoLevel:      s.Level,
			AutoRingkasan:  s.Ringkasan,
			AutoSumber:     string(s.Sumber),
			DiisiOleh:      aktor,
		})
	}

	if len(rows) > 0 {
		if err := h.db.Clauses(clause.OnConflict{
			Columns: []clause.Column{{Name: "audit_id"}, {Name: "kode_butir"}},
			DoUpdates: clause.AssignmentColumns([]string{
				"level", "opsi", "kondisi_faktual", "sumber_jawaban",
				"auto_level", "auto_ringkasan", "auto_sumber", "diisi_oleh", "updated_at",
			}),
		}).Create(&rows).Error; err != nil {
			response.InternalServerError(c, "Gagal menerapkan saran", err.Error())
			return
		}
	}

	h.db.Preload("Jawaban.Bukti").First(a, a.ID)
	rek := h.segarkanRekap(a)
	response.OK(c, "Saran rekognisi diterapkan pada "+itoa(len(rows))+" butir", gin.H{
		"diterapkan":   len(rows),
		"rekapitulasi": rek,
		"keberlakuan":  aski.Keberlakuan(ins, petaJawaban(a.Jawaban), kondisiDari(a)),
		"audit":        a,
	})
}

// ---------------------------------------------------------------------------
// Pembantu
// ---------------------------------------------------------------------------

// instrumenAudit mengambil instrumen sesuai unit dokumen audit.
func instrumenAudit(a *model.AskiAudit) (*aski.Instrumen, error) {
	return aski.Get(aski.Unit(a.Unit))
}

// kondisiDari menerjemahkan pernyataan awal dokumen audit ke Kondisi domain.
func kondisiDari(a *model.AskiAudit) aski.Kondisi {
	return aski.Kondisi{
		Konvensional:           a.Konvensional,
		SepenuhnyaKonvensional: a.SepenuhnyaKonvensional,
		NaskahKonvensional:     a.NaskahKonvensional,
	}
}

// petaJawaban mengubah baris basis data menjadi peta jawaban domain. Butir
// yang levelnya -1 (dibuat hanya untuk menjawab prasyarat) TETAP masuk peta
// supaya prasyaratnya ikut diperhitungkan, tetapi tidak dihitung terjawab.
func petaJawaban(rows []model.AskiJawaban) map[string]aski.Jawaban {
	out := make(map[string]aski.Jawaban, len(rows))
	for _, r := range rows {
		out[r.KodeButir] = aski.Jawaban{
			Kode:               r.KodeButir,
			Level:              r.Level,
			Opsi:               r.Opsi,
			PrasyaratTerpenuhi: r.PrasyaratTerpenuhi,
		}
	}
	return out
}

// hurufOpsiButir mencari huruf opsi (a–e) sebuah level pada butir tertentu.
func hurufOpsiButir(ref aski.ButirRef, level int) string {
	for _, o := range ref.Pernyataan.Opsi {
		if o.Level == level {
			return o.Huruf
		}
	}
	return ""
}

// sumberJawaban menormalkan penanda asal jawaban.
func sumberJawaban(v string) string {
	if strings.TrimSpace(v) == string(aski.SumberOtomatis) {
		return string(aski.SumberOtomatis)
	}
	return "manual"
}

// pastikanDraft menolak penyuntingan audit yang sudah ditetapkan final.
func (h *AskiHandler) pastikanDraft(c *gin.Context, a *model.AskiAudit) bool {
	if a.Status == model.AskiStatusFinal {
		response.Forbidden(c, "Audit sudah ditetapkan — buka kembali ke draft untuk menyunting")
		return false
	}
	return true
}

// segarkanRekap menghitung ulang rekapitulasi dan menyimpan ringkasannya pada
// dokumen audit, agar daftar audit tidak perlu memuat seluruh jawaban.
func (h *AskiHandler) segarkanRekap(a *model.AskiAudit) aski.Rekapitulasi {
	ins, err := instrumenAudit(a)
	if err != nil {
		return aski.Rekapitulasi{}
	}
	if a.Jawaban == nil {
		h.db.Where("audit_id = ?", a.ID).Find(&a.Jawaban)
	}
	rek := aski.Hitung(ins, petaJawaban(a.Jawaban), kondisiDari(a))
	a.NilaiAkhir = rek.NilaiAkhir
	a.Predikat = rek.Predikat
	a.Dijawab = rek.JumlahDijawab
	a.TotalButir = rek.JumlahButir
	h.db.Model(&model.AskiAudit{}).Where("id = ?", a.ID).Updates(map[string]any{
		"nilai_akhir": rek.NilaiAkhir,
		"predikat":    rek.Predikat,
		"dijawab":     rek.JumlahDijawab,
		"total_butir": rek.JumlahButir,
	})
	return rek
}
