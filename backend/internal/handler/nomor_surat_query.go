package handler

import (
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Daftar (Buku Nomor Surat), detail, tahun & opsi form
// ---------------------------------------------------------------------------

// List — GET /nomor-surat?year=&q=&status=&source=&mine=&page=&limit=
func (h *NomorSuratHandler) List(c *gin.Context) {
	tx := h.db.Model(&model.LetterNumber{})
	if y := atoiDefault(c.Query("year"), 0); y > 0 {
		tx = tx.Where("year = ?", y)
	}
	if s := strings.TrimSpace(c.Query("status")); s != "" {
		tx = tx.Where("status = ?", s)
	}
	if s := strings.TrimSpace(c.Query("source")); s != "" {
		tx = tx.Where("source = ?", s)
	}
	if c.Query("mine") == "1" {
		tx = tx.Where("requested_by_id = ?", c.GetInt(middleware.CtxUserID))
	}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where(
			"nomor_lengkap ILIKE ? OR hal ILIKE ? OR tujuan ILIKE ? OR requested_by_name ILIKE ? OR jenis_naskah ILIKE ?",
			like, like, like, like, like)
	}
	var total int64
	tx.Count(&total)

	page := atoiDefault(c.Query("page"), 1)
	limit := atoiDefault(c.Query("limit"), 25)
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 200 {
		limit = 25
	}
	var items []model.LetterNumber
	if err := tx.Order("year DESC, seq DESC").
		// Berkas surat terkait dimuat SEBAGIAN SAJA — cukup untuk memutuskan
		// apakah tombol "intip berkas" digambar pada baris Buku Surat, dan untuk
		// membuka berkasnya langsung. Kolom `extracted_text` SENGAJA tidak
		// diikutkan: isinya bisa beberapa kilobita per surat, dan satu halaman
		// daftar memuat sampai 200 baris. Teks itu diambil belakangan lewat
		// GET /nomor-surat/:id hanya untuk surat yang benar-benar dibuka.
		Preload("Surat", func(db *gorm.DB) *gorm.DB {
			return db.Select([]string{"id", "file_url", "file_name", "extract_method"})
		}).
		Limit(limit).Offset((page - 1) * limit).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat Buku Nomor Surat", err.Error())
		return
	}
	response.Paginated(c, "Buku Nomor Surat", items, total, page, limit)
}

// Get — GET /nomor-surat/:id. Menyertakan surat terkait (bila ada) agar isi
// surat dapat dibuka langsung dari Buku Nomor Surat.
func (h *NomorSuratHandler) Get(c *gin.Context) {
	var ln model.LetterNumber
	if err := h.db.Preload("Surat").First(&ln, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Nomor surat tidak ditemukan")
		return
	}
	response.OK(c, "Detail nomor surat", ln)
}

// Years — GET /nomor-surat/years. Daftar tahun yang tersedia di buku (menurun),
// selalu menyertakan tahun berjalan.
func (h *NomorSuratHandler) Years(c *gin.Context) {
	var years []int
	h.db.Model(&model.LetterNumber{}).Distinct().Order("year DESC").Pluck("year", &years)
	cur := nowWITA().Year()
	found := false
	for _, y := range years {
		if y == cur {
			found = true
			break
		}
	}
	if !found {
		years = append([]int{cur}, years...)
	}
	response.OK(c, "Tahun Buku Nomor Surat", years)
}

// Options — GET /nomor-surat/options. Opsi dropdown form (jenis naskah, sifat,
// klasifikasi arsip) mengacu tata naskah dinas & Srikandi, plus kode unit
// bawaan. Dapat langsung dipakai frontend tanpa data seed tambahan.
func (h *NomorSuratHandler) Options(c *gin.Context) {
	type opt struct {
		Kode  string `json:"kode"`
		Label string `json:"label"`
	}
	var rows []model.ArsipKlasifikasi
	h.db.Where("level <= ?", 2).Order("kode ASC").Limit(120).Find(&rows)
	klasifikasiOpts := make([]opt, 0, len(rows))
	for _, r := range rows {
		label := r.Label
		if len(label) > 70 {
			label = label[:70] + "…"
		}
		klasifikasiOpts = append(klasifikasiOpts, opt{Kode: r.Kode, Label: r.Kode + " — " + label})
	}
	response.OK(c, "Opsi nomor surat", gin.H{
		"kode_unit_default": defaultKodeUnit,
		"jenis_naskah": []string{
			"Surat Undangan", "Surat Tugas", "Surat Keterangan",
			"Surat Edaran", "Surat Pengantar", "Surat Pernyataan", "Surat Perintah",
			"Nota Dinas", "Surat Keputusan", "Pengumuman", "Berita Acara",
			"Absen", "Surat Rekomendasi", "Surat Kuasa", "Surat Dinas Lainnya",
		},
		"sifat": []string{"Biasa", "Segera", "Sangat Segera", "Rahasia"},
		// Kode klasifikasi arsip resmi (SE Setda Makassar 000.5.1/1/DK/I/2026
		// jo. Permendagri 83/2022) — level 1 & 2 untuk dropdown ringkas.
		// Pencarian seluruh kode (±2.967) tersedia di GET /arsip-klasifikasi.
		"klasifikasi": klasifikasiOpts,
		"status": []string{
			model.NomorStatusReserved, model.NomorStatusUsed, model.NomorStatusVoid,
		},
	})
}
