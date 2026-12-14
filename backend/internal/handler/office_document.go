package handler

import (
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// OfficeDocumentHandler menangani Dokumen Kantor non-surat (Fase 3 kearsipan):
// SK, MoU, blanko, nota dinas — dengan kategori/folder, hak akses per role, &
// riwayat versi.
type OfficeDocumentHandler struct{ db *gorm.DB }

// NewOfficeDocumentHandler membuat instance baru OfficeDocumentHandler.
func NewOfficeDocumentHandler(db *gorm.DB) *OfficeDocumentHandler {
	return &OfficeDocumentHandler{db: db}
}

// ctxRoleSet mengembalikan himpunan role pengguna dari context.
func ctxRoleSet(c *gin.Context) map[string]bool {
	set := map[string]bool{}
	if v, ok := c.Get(middleware.CtxRoles); ok {
		if roles, ok := v.([]string); ok {
			for _, r := range roles {
				set[r] = true
			}
		}
	}
	if r := c.GetString(middleware.CtxRole); r != "" {
		set[r] = true
	}
	return set
}

// splitRoles memecah daftar role "a,b,c" (mengabaikan spasi & kosong).
func splitRoles(s string) []string {
	out := []string{}
	for _, p := range strings.Split(s, ",") {
		if t := strings.TrimSpace(p); t != "" {
			out = append(out, t)
		}
	}
	return out
}

// canViewDoc menentukan apakah pengguna boleh melihat dokumen. Superadmin selalu
// boleh; dokumen tanpa AccessRoles boleh dilihat semua; selain itu harus ada
// irisan role.
func canViewDoc(d model.OfficeDocument, roles map[string]bool) bool {
	if roles[string(model.RoleSuperadmin)] {
		return true
	}
	allowed := splitRoles(d.AccessRoles)
	if len(allowed) == 0 {
		return true
	}
	for _, r := range allowed {
		if roles[r] {
			return true
		}
	}
	return false
}

// List — GET /dokumen-kantor?category= — dokumen yang boleh dilihat pengguna.
func (h *OfficeDocumentHandler) List(c *gin.Context) {
	q := h.db.Model(&model.OfficeDocument{}).Order("category, title")
	if cat := strings.TrimSpace(c.Query("category")); cat != "" {
		q = q.Where("category = ?", cat)
	}
	var rows []model.OfficeDocument
	if err := q.Find(&rows).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil dokumen", err.Error())
		return
	}
	roles := ctxRoleSet(c)
	out := make([]model.OfficeDocument, 0, len(rows))
	for _, d := range rows {
		if canViewDoc(d, roles) {
			out = append(out, d)
		}
	}
	response.OK(c, "Daftar dokumen kantor", out)
}

// Get — GET /dokumen-kantor/:id — dengan riwayat versi (dicek hak akses).
func (h *OfficeDocumentHandler) Get(c *gin.Context) {
	var doc model.OfficeDocument
	if err := h.db.Preload("Versions", func(db *gorm.DB) *gorm.DB {
		return db.Order("version DESC")
	}).First(&doc, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Dokumen tidak ditemukan")
		return
	}
	if !canViewDoc(doc, ctxRoleSet(c)) {
		response.Forbidden(c, "Anda tidak memiliki akses ke dokumen ini")
		return
	}
	response.OK(c, "Dokumen kantor", doc)
}

type docPayload struct {
	Title       string   `json:"title" binding:"required"`
	Category    string   `json:"category"`
	Description string   `json:"description"`
	AccessRoles []string `json:"access_roles"`
	FileURL     string   `json:"file_url"`
	FileName    string   `json:"file_name"`
}

// Create — POST /dokumen-kantor (Admin Surat/Superadmin).
func (h *OfficeDocumentHandler) Create(c *gin.Context) {
	var body docPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dokumen wajib diisi", err.Error())
		return
	}
	category := strings.TrimSpace(body.Category)
	if category == "" {
		category = model.DocCategoryLain
	}
	doc := model.OfficeDocument{
		Title:          strings.TrimSpace(body.Title),
		Category:       category,
		Description:    strings.TrimSpace(body.Description),
		AccessRoles:    strings.Join(body.AccessRoles, ","),
		CurrentVersion: 1,
		FileURL:        body.FileURL,
		FileName:       body.FileName,
		UploadedBy:     c.GetString(middleware.CtxUsername),
	}
	if err := h.db.Create(&doc).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan dokumen", err.Error())
		return
	}
	// Rekam sebagai versi 1 bila ada berkas.
	if doc.FileURL != "" {
		h.db.Create(&model.OfficeDocumentVersion{
			DocumentID: doc.ID, Version: 1, FileURL: doc.FileURL, FileName: doc.FileName,
			Note: "Versi awal", UploadedBy: doc.UploadedBy,
		})
	}
	response.Created(c, "Dokumen kantor ditambahkan", doc)
}

// Update — PUT /dokumen-kantor/:id (metadata; berkas diganti lewat AddVersion).
func (h *OfficeDocumentHandler) Update(c *gin.Context) {
	var doc model.OfficeDocument
	if err := h.db.First(&doc, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Dokumen tidak ditemukan")
		return
	}
	var body docPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dokumen wajib diisi", err.Error())
		return
	}
	doc.Title = strings.TrimSpace(body.Title)
	if cat := strings.TrimSpace(body.Category); cat != "" {
		doc.Category = cat
	}
	doc.Description = strings.TrimSpace(body.Description)
	doc.AccessRoles = strings.Join(body.AccessRoles, ",")
	if err := h.db.Save(&doc).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan dokumen", err.Error())
		return
	}
	response.OK(c, "Dokumen diperbarui", doc)
}

type versionPayload struct {
	FileURL  string `json:"file_url" binding:"required"`
	FileName string `json:"file_name"`
	Note     string `json:"note"`
}

// AddVersion — POST /dokumen-kantor/:id/versi. Menaikkan versi & memperbarui
// berkas terkini.
func (h *OfficeDocumentHandler) AddVersion(c *gin.Context) {
	var doc model.OfficeDocument
	if err := h.db.First(&doc, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Dokumen tidak ditemukan")
		return
	}
	var body versionPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Berkas versi baru wajib disertakan", err.Error())
		return
	}
	next := doc.CurrentVersion + 1
	ver := model.OfficeDocumentVersion{
		DocumentID: doc.ID, Version: next, FileURL: body.FileURL, FileName: body.FileName,
		Note: strings.TrimSpace(body.Note), UploadedBy: c.GetString(middleware.CtxUsername),
	}
	if err := h.db.Create(&ver).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan versi", err.Error())
		return
	}
	doc.CurrentVersion = next
	doc.FileURL = body.FileURL
	doc.FileName = body.FileName
	doc.UpdatedAt = time.Now()
	h.db.Save(&doc)
	response.OK(c, "Versi baru tersimpan", doc)
}

// Delete — DELETE /dokumen-kantor/:id.
func (h *OfficeDocumentHandler) Delete(c *gin.Context) {
	var doc model.OfficeDocument
	if err := h.db.First(&doc, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Dokumen tidak ditemukan")
		return
	}
	if err := h.db.Delete(&doc).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus dokumen", err.Error())
		return
	}
	response.OK(c, "Dokumen dihapus", nil)
}
