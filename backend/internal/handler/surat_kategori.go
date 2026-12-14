package handler

import (
	"encoding/json"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/surat"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Kategori (+ kamus kata kunci yang belajar sendiri)
// ---------------------------------------------------------------------------

// ListKategori — GET /surat-kategori
func (h *SuratHandler) ListKategori(c *gin.Context) {
	var cats []model.SuratKategori
	if err := h.db.Preload("Keywords").Where("is_approved = ?", true).
		Order("nama ASC").Find(&cats).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat kategori", err.Error())
		return
	}
	response.OK(c, "Daftar kategori surat", cats)
}

type kategoriInput struct {
	Nama      string `json:"nama"`
	Deskripsi string `json:"deskripsi"`
	// Fields: definisi form field dinamis (array FieldDef). Sistem modular —
	// superadmin & admin_surat bebas menambah/mengubah field kategori.
	Fields json.RawMessage `json:"fields"`
	// Default metadata kearsipan kategori (autofill form surat).
	DefaultKlasifikasiKode string `json:"default_klasifikasi_kode"`
	DefaultRetensiAktif    int    `json:"default_retensi_aktif"`
	DefaultRetensiInaktif  int    `json:"default_retensi_inaktif"`
	DefaultNasibAkhir      string `json:"default_nasib_akhir"`
	DefaultKeamanan        string `json:"default_keamanan"`
}

// validateKategoriArsipDefaults memvalidasi default kearsipan kategori.
func validateKategoriArsipDefaults(in kategoriInput) string {
	if k := strings.TrimSpace(in.DefaultKlasifikasiKode); k != "" && !arsip.ValidKode(k) {
		return "format kode klasifikasi default tidak valid (contoh benar: 000.5.1)"
	}
	if !arsip.ValidNasibAkhir(strings.TrimSpace(in.DefaultNasibAkhir)) {
		return "nasib akhir default tidak dikenal"
	}
	if !arsip.ValidKeamanan(strings.TrimSpace(in.DefaultKeamanan)) {
		return "klasifikasi keamanan default tidak dikenal"
	}
	return ""
}

// applyKategoriArsipDefaults menyalin default kearsipan input → model.
func applyKategoriArsipDefaults(cat *model.SuratKategori, in kategoriInput) {
	cat.DefaultKlasifikasiKode = strings.TrimSpace(in.DefaultKlasifikasiKode)
	cat.DefaultRetensiAktif = maxInt(in.DefaultRetensiAktif, 0)
	cat.DefaultRetensiInaktif = maxInt(in.DefaultRetensiInaktif, 0)
	cat.DefaultNasibAkhir = strings.TrimSpace(in.DefaultNasibAkhir)
	cat.DefaultKeamanan = strings.TrimSpace(in.DefaultKeamanan)
}

// CreateKategori — POST /surat-kategori
func (h *SuratHandler) CreateKategori(c *gin.Context) {
	var in kategoriInput
	if err := c.ShouldBindJSON(&in); err != nil || strings.TrimSpace(in.Nama) == "" {
		response.BadRequest(c, "Nama kategori wajib diisi", "nama kosong")
		return
	}
	fields, err := surat.ParseFieldDefs(in.Fields)
	if err != nil {
		response.BadRequest(c, err.Error(), "fields tidak valid")
		return
	}
	if msg := validateKategoriArsipDefaults(in); msg != "" {
		response.BadRequest(c, msg, "default kearsipan tidak valid")
		return
	}
	cat := model.SuratKategori{
		Nama:       strings.TrimSpace(in.Nama),
		Slug:       surat.Slugify(in.Nama),
		Deskripsi:  strings.TrimSpace(in.Deskripsi),
		Fields:     model.JSONValue(fields),
		IsApproved: isSuperadmin(c),
		ProposedBy: c.GetString(middleware.CtxUsername),
	}
	applyKategoriArsipDefaults(&cat, in)
	if err := h.db.Create(&cat).Error; err != nil {
		response.Conflict(c, "Kategori sudah ada atau gagal dibuat", err.Error())
		return
	}
	h.invalidateKeywordCache()
	msg := "Kategori berhasil dibuat"
	if !cat.IsApproved {
		msg = "Kategori diusulkan — menunggu persetujuan Superadmin"
	}
	response.Created(c, msg, cat)
}

// UpdateKategori — PUT /surat-kategori/:id
func (h *SuratHandler) UpdateKategori(c *gin.Context) {
	var cat model.SuratKategori
	if err := h.db.First(&cat, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kategori tidak ditemukan")
		return
	}
	var in kategoriInput
	if err := c.ShouldBindJSON(&in); err != nil || strings.TrimSpace(in.Nama) == "" {
		response.BadRequest(c, "Nama kategori wajib diisi", "nama kosong")
		return
	}
	fields, err := surat.ParseFieldDefs(in.Fields)
	if err != nil {
		response.BadRequest(c, err.Error(), "fields tidak valid")
		return
	}
	if msg := validateKategoriArsipDefaults(in); msg != "" {
		response.BadRequest(c, msg, "default kearsipan tidak valid")
		return
	}
	cat.Nama = strings.TrimSpace(in.Nama)
	cat.Deskripsi = strings.TrimSpace(in.Deskripsi)
	cat.Fields = model.JSONValue(fields)
	applyKategoriArsipDefaults(&cat, in)
	if err := h.db.Save(&cat).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui kategori", err.Error())
		return
	}
	h.invalidateKeywordCache()
	response.OK(c, "Kategori berhasil diperbarui", cat)
}

// DeleteKategori — DELETE /surat-kategori/:id. Kategori bawaan (is_system)
// tidak boleh dihapus. Surat yang memakainya di-set tanpa kategori.
func (h *SuratHandler) DeleteKategori(c *gin.Context) {
	var cat model.SuratKategori
	if err := h.db.First(&cat, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kategori tidak ditemukan")
		return
	}
	if cat.IsSystem {
		response.Forbidden(c, "Kategori bawaan tidak dapat dihapus")
		return
	}
	h.db.Model(&model.Surat{}).Where("kategori_id = ?", cat.ID).Update("kategori_id", nil)
	h.db.Where("kategori_id = ?", cat.ID).Delete(&model.SuratKategoriKeyword{})
	if err := h.db.Delete(&cat).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus kategori", err.Error())
		return
	}
	h.invalidateKeywordCache()
	response.OK(c, "Kategori berhasil dihapus", nil)
}

// ListKategoriPending — GET /surat-kategori-pending (Superadmin). Daftar
// kategori usulan yang menunggu persetujuan.
func (h *SuratHandler) ListKategoriPending(c *gin.Context) {
	var cats []model.SuratKategori
	h.db.Where("is_approved = ?", false).Order("created_at DESC").Find(&cats)
	response.OK(c, "Kategori menunggu persetujuan", cats)
}

// ApproveKategori — POST /surat-kategori/:id/approve (Superadmin). Menyetujui
// kategori usulan sehingga muncul permanen di dropdown.
func (h *SuratHandler) ApproveKategori(c *gin.Context) {
	var cat model.SuratKategori
	if err := h.db.First(&cat, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kategori tidak ditemukan")
		return
	}
	cat.IsApproved = true
	if err := h.db.Save(&cat).Error; err != nil {
		response.InternalServerError(c, "Gagal menyetujui kategori", err.Error())
		return
	}
	h.invalidateKeywordCache()
	response.OK(c, "Kategori disetujui", cat)
}

// proposeKategori mengembalikan ID kategori untuk sebuah nama usulan. Bila
// sudah ada (by slug) dipakai ulang; bila belum, dibuat baru dengan status
// approved sesuai hak (Superadmin langsung approved, lainnya menunggu ACC).
func (h *SuratHandler) proposeKategori(nama, user string, approved bool) *uint {
	slug := surat.Slugify(nama)
	if slug == "" {
		return nil
	}
	var existing model.SuratKategori
	if err := h.db.Where("slug = ?", slug).First(&existing).Error; err == nil {
		return &existing.ID
	}
	cat := model.SuratKategori{
		Nama:       strings.TrimSpace(nama),
		Slug:       slug,
		IsApproved: approved,
		ProposedBy: user,
	}
	if err := h.db.Create(&cat).Error; err != nil {
		return nil
	}
	return &cat.ID
}
