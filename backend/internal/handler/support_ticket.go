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

// SupportTicketHandler menangani "Tiket Support": pengguna mengajukan tiket
// bantuan, Superadmin melihat & menindaklanjuti (ubah status + catatan).
type SupportTicketHandler struct {
	db *gorm.DB
}

// NewSupportTicketHandler membuat instance baru SupportTicketHandler.
func NewSupportTicketHandler(db *gorm.DB) *SupportTicketHandler {
	return &SupportTicketHandler{db: db}
}

func normalizeCategory(v string) string {
	switch strings.TrimSpace(v) {
	case model.TicketCategoryBug, model.TicketCategoryFeature, model.TicketCategoryAccount:
		return strings.TrimSpace(v)
	default:
		return model.TicketCategoryOther
	}
}

func normalizePriority(v string) string {
	switch strings.TrimSpace(v) {
	case model.TicketPriorityLow, model.TicketPriorityHigh:
		return strings.TrimSpace(v)
	default:
		return model.TicketPriorityNormal
	}
}

type createTicketInput struct {
	Subject     string `json:"subject"`
	Category    string `json:"category"`
	Priority    string `json:"priority"`
	Description string `json:"description"`
}

// Create — POST /support/tickets. Semua pengguna yang login boleh mengajukan.
func (h *SupportTicketHandler) Create(c *gin.Context) {
	var in createTicketInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tiket tidak valid", err.Error())
		return
	}
	if strings.TrimSpace(in.Subject) == "" || strings.TrimSpace(in.Description) == "" {
		response.BadRequest(c, "Judul & deskripsi wajib diisi", "subject/description kosong")
		return
	}
	uname := c.GetString(middleware.CtxName)
	if uname == "" {
		uname = c.GetString(middleware.CtxUsername)
	}
	t := model.SupportTicket{
		Subject:       strings.TrimSpace(in.Subject),
		Category:      normalizeCategory(in.Category),
		Priority:      normalizePriority(in.Priority),
		Description:   strings.TrimSpace(in.Description),
		Status:        model.TicketStatusOpen,
		CreatedByID:   c.GetInt(middleware.CtxUserID),
		CreatedByName: uname,
	}
	if err := h.db.Create(&t).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan tiket", err.Error())
		return
	}
	response.Created(c, "Tiket support terkirim", t)
}

// List — GET /support/tickets?status=&mine=. Superadmin melihat semua tiket;
// pengguna lain hanya tiket miliknya sendiri.
func (h *SupportTicketHandler) List(c *gin.Context) {
	tx := h.db.Model(&model.SupportTicket{})
	admin := isSuperadmin(c)
	if !admin || c.Query("mine") == "1" {
		tx = tx.Where("created_by_id = ?", c.GetInt(middleware.CtxUserID))
	}
	if s := strings.TrimSpace(c.Query("status")); s != "" {
		tx = tx.Where("status = ?", s)
	}
	var items []model.SupportTicket
	if err := tx.Order("CASE status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, created_at DESC").
		Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat tiket", err.Error())
		return
	}
	response.OK(c, "Daftar tiket support", items)
}

// Get — GET /support/tickets/:id. Superadmin atau pemilik tiket.
func (h *SupportTicketHandler) Get(c *gin.Context) {
	var t model.SupportTicket
	if err := h.db.First(&t, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Tiket tidak ditemukan")
		return
	}
	if !isSuperadmin(c) && t.CreatedByID != c.GetInt(middleware.CtxUserID) {
		response.Forbidden(c, "Anda tidak berhak mengakses tiket ini")
		return
	}
	response.OK(c, "Detail tiket", t)
}

type updateTicketInput struct {
	Status    *string `json:"status"`
	AdminNote *string `json:"admin_note"`
	Priority  *string `json:"priority"`
}

// Update — PUT /support/tickets/:id. Khusus Superadmin: ubah status, catatan,
// dan prioritas penanganan.
func (h *SupportTicketHandler) Update(c *gin.Context) {
	var t model.SupportTicket
	if err := h.db.First(&t, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Tiket tidak ditemukan")
		return
	}
	var in updateTicketInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data perubahan tidak valid", err.Error())
		return
	}
	if in.Status != nil {
		st := strings.TrimSpace(*in.Status)
		switch st {
		case model.TicketStatusOpen, model.TicketStatusInProgress,
			model.TicketStatusResolved, model.TicketStatusClosed:
			t.Status = st
			if st == model.TicketStatusResolved || st == model.TicketStatusClosed {
				now := time.Now()
				t.ResolvedAt = &now
			} else {
				t.ResolvedAt = nil
			}
		}
	}
	if in.AdminNote != nil {
		t.AdminNote = strings.TrimSpace(*in.AdminNote)
	}
	if in.Priority != nil {
		t.Priority = normalizePriority(*in.Priority)
	}
	uname := c.GetString(middleware.CtxName)
	if uname == "" {
		uname = c.GetString(middleware.CtxUsername)
	}
	t.HandledByID = c.GetInt(middleware.CtxUserID)
	t.HandledByName = uname
	if err := h.db.Save(&t).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui tiket", err.Error())
		return
	}
	response.OK(c, "Tiket diperbarui", t)
}

// Delete — DELETE /support/tickets/:id. Khusus Superadmin.
func (h *SupportTicketHandler) Delete(c *gin.Context) {
	if err := h.db.Delete(&model.SupportTicket{}, c.Param("id")).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus tiket", err.Error())
		return
	}
	response.OK(c, "Tiket dihapus", nil)
}
