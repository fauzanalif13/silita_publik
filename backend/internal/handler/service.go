package handler

import (
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ServiceHandler menangani CRUD katalog layanan (kategori + item).
type ServiceHandler struct {
	db *gorm.DB
}

// NewServiceHandler membuat instance baru ServiceHandler
func NewServiceHandler(db *gorm.DB) *ServiceHandler {
	return &ServiceHandler{db: db}
}

// slugifyService membuat slug unik untuk kategori layanan
func (h *ServiceHandler) slugifyCategory(title string, excludeID int) string {
	base := strings.Trim(nonAlnum.ReplaceAllString(strings.ToLower(title), "-"), "-")
	if base == "" {
		base = "layanan"
	}
	slug := base
	for i := 2; ; i++ {
		var count int64
		h.db.Model(&model.ServiceCategory{}).Where("slug = ? AND id <> ?", slug, excludeID).Count(&count)
		if count == 0 {
			return slug
		}
		slug = fmt.Sprintf("%s-%d", base, i)
	}
}

// ListCategories menangani GET /services — kategori beserta itemnya
func (h *ServiceHandler) ListCategories(c *gin.Context) {
	var categories []model.ServiceCategory
	q := h.db.Preload("Items", func(db *gorm.DB) *gorm.DB {
		return db.Order("order_no, id")
	}).Order("order_no, id")
	if group := c.Query("group"); group != "" {
		q = q.Where("\"group\" = ?", group)
	}
	if err := q.Find(&categories).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil katalog layanan", err.Error())
		return
	}
	response.OK(c, "Katalog layanan", categories)
}

type categoryPayload struct {
	Group       string `json:"group" binding:"required,oneof=kecamatan kelurahan"`
	Title       string `json:"title" binding:"required"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	OrderNo     int    `json:"order_no"`
	IsActive    *bool  `json:"is_active"`
}

// CreateCategory menangani POST /services/categories
func (h *ServiceHandler) CreateCategory(c *gin.Context) {
	var body categoryPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dan grup kategori wajib diisi (grup: kecamatan/kelurahan)", err.Error())
		return
	}

	category := model.ServiceCategory{
		Slug:        h.slugifyCategory(body.Title, 0),
		Group:       body.Group,
		Title:       strings.TrimSpace(body.Title),
		Description: body.Description,
		Icon:        body.Icon,
		OrderNo:     body.OrderNo,
		IsActive:    true,
	}
	if category.Icon == "" {
		category.Icon = "document"
	}
	if body.IsActive != nil {
		category.IsActive = *body.IsActive
	}
	if err := h.db.Create(&category).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan kategori layanan", err.Error())
		return
	}
	response.Created(c, "Kategori layanan berhasil dibuat", category)
}

// UpdateCategory menangani PUT /services/categories/:id
func (h *ServiceHandler) UpdateCategory(c *gin.Context) {
	var category model.ServiceCategory
	if err := h.db.First(&category, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kategori layanan tidak ditemukan")
		return
	}

	var body categoryPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dan grup kategori wajib diisi", err.Error())
		return
	}

	if strings.TrimSpace(body.Title) != category.Title {
		category.Slug = h.slugifyCategory(body.Title, category.ID)
	}
	category.Group = body.Group
	category.Title = strings.TrimSpace(body.Title)
	category.Description = body.Description
	if body.Icon != "" {
		category.Icon = body.Icon
	}
	category.OrderNo = body.OrderNo
	if body.IsActive != nil {
		category.IsActive = *body.IsActive
	}

	if err := h.db.Save(&category).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan kategori layanan", err.Error())
		return
	}
	response.OK(c, "Kategori layanan berhasil diperbarui", category)
}

// DeleteCategory menangani DELETE /services/categories/:id (item ikut terhapus)
func (h *ServiceHandler) DeleteCategory(c *gin.Context) {
	var category model.ServiceCategory
	if err := h.db.First(&category, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kategori layanan tidak ditemukan")
		return
	}
	// Hapus item di dalamnya terlebih dahulu
	if err := h.db.Where("category_id = ?", category.ID).Delete(&model.ServiceItem{}).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus item layanan", err.Error())
		return
	}
	if err := h.db.Delete(&category).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus kategori layanan", err.Error())
		return
	}
	response.OK(c, "Kategori layanan berhasil dihapus", nil)
}

type itemPayload struct {
	CategoryID   int      `json:"category_id" binding:"required"`
	Title        string   `json:"title" binding:"required"`
	Requirements []string `json:"requirements"`
	Notes        []string `json:"notes"`
	Estimate     string   `json:"estimate"`
	Location     string   `json:"location"`
	OrderNo      int      `json:"order_no"`
	IsActive     *bool    `json:"is_active"`
}

// CreateItem menangani POST /services/items
func (h *ServiceHandler) CreateItem(c *gin.Context) {
	var body itemPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul layanan dan kategori wajib diisi", err.Error())
		return
	}

	var category model.ServiceCategory
	if err := h.db.First(&category, body.CategoryID).Error; err != nil {
		response.BadRequest(c, "Kategori layanan tidak ditemukan", "category_id tidak valid")
		return
	}

	item := model.ServiceItem{
		CategoryID:   body.CategoryID,
		Slug:         strings.Trim(nonAlnum.ReplaceAllString(strings.ToLower(body.Title), "-"), "-"),
		Title:        strings.TrimSpace(body.Title),
		Requirements: model.StringList(body.Requirements),
		Notes:        model.StringList(body.Notes),
		Estimate:     body.Estimate,
		Location:     body.Location,
		OrderNo:      body.OrderNo,
		IsActive:     true,
	}
	if body.IsActive != nil {
		item.IsActive = *body.IsActive
	}
	if err := h.db.Create(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan item layanan", err.Error())
		return
	}
	response.Created(c, "Item layanan berhasil dibuat", item)
}

// UpdateItem menangani PUT /services/items/:id
func (h *ServiceHandler) UpdateItem(c *gin.Context) {
	var item model.ServiceItem
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Item layanan tidak ditemukan")
		return
	}

	var body itemPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul layanan dan kategori wajib diisi", err.Error())
		return
	}

	item.CategoryID = body.CategoryID
	item.Title = strings.TrimSpace(body.Title)
	item.Slug = strings.Trim(nonAlnum.ReplaceAllString(strings.ToLower(body.Title), "-"), "-")
	item.Requirements = model.StringList(body.Requirements)
	item.Notes = model.StringList(body.Notes)
	item.Estimate = body.Estimate
	item.Location = body.Location
	item.OrderNo = body.OrderNo
	if body.IsActive != nil {
		item.IsActive = *body.IsActive
	}

	if err := h.db.Save(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan item layanan", err.Error())
		return
	}
	response.OK(c, "Item layanan berhasil diperbarui", item)
}

// DeleteItem menangani DELETE /services/items/:id
func (h *ServiceHandler) DeleteItem(c *gin.Context) {
	var item model.ServiceItem
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Item layanan tidak ditemukan")
		return
	}
	if err := h.db.Delete(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus item layanan", err.Error())
		return
	}
	response.OK(c, "Item layanan berhasil dihapus", nil)
}
