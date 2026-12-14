package handler

import (
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Pengumuman & Arahan manual pada briefing (riwayat tersimpan permanen)
// ---------------------------------------------------------------------------

// announcementBlock menyusun blok teks pengumuman/arahan untuk pesan WhatsApp.
func announcementBlock(anns []model.BriefingAnnouncement) string {
	if len(anns) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("\n📢 *Pengumuman & Arahan*\n")
	for _, a := range anns {
		icon := "📢"
		if a.Kind == model.AnnouncementArahan {
			icon = "📌"
		}
		b.WriteString(icon + " " + strings.TrimSpace(a.Content) + "\n")
	}
	return b.String()
}

// activeAnnouncements memuat pengumuman/arahan yang sedang aktif (terbaru dulu).
func (h *BriefingHandler) activeAnnouncements() []model.BriefingAnnouncement {
	var anns []model.BriefingAnnouncement
	h.db.Where("active = ?", true).Order("created_at DESC").Find(&anns)
	if anns == nil {
		anns = []model.BriefingAnnouncement{}
	}
	return anns
}

// ListAnnouncements — GET /briefing/announcements?history=1. Tanpa history hanya
// entri aktif (untuk kartu); history=1 mengembalikan seluruh riwayat.
func (h *BriefingHandler) ListAnnouncements(c *gin.Context) {
	q := h.db.Model(&model.BriefingAnnouncement{})
	if c.Query("history") != "1" {
		q = q.Where("active = ?", true)
	}
	var items []model.BriefingAnnouncement
	q.Order("created_at DESC").Find(&items)
	response.OK(c, "Pengumuman briefing", items)
}

type announcementInput struct {
	Kind    string `json:"kind"`
	Content string `json:"content"`
	Active  *bool  `json:"active"`
}

// CreateAnnouncement — POST /briefing/announcements (Superadmin & Admin Kepegawaian).
func (h *BriefingHandler) CreateAnnouncement(c *gin.Context) {
	var in announcementInput
	if err := c.ShouldBindJSON(&in); err != nil || strings.TrimSpace(in.Content) == "" {
		response.BadRequest(c, "Isi pengumuman wajib diisi", "content kosong")
		return
	}
	kind := in.Kind
	if kind != model.AnnouncementArahan {
		kind = model.AnnouncementPengumuman
	}
	active := true
	if in.Active != nil {
		active = *in.Active
	}
	a := model.BriefingAnnouncement{
		Kind:          kind,
		Content:       strings.TrimSpace(in.Content),
		Active:        active,
		CreatedByID:   c.GetInt(middleware.CtxUserID),
		CreatedByName: firstNonEmpty(c.GetString(middleware.CtxName), c.GetString(middleware.CtxUsername)),
		CreatedByRole: c.GetString(middleware.CtxRole),
	}
	if err := h.db.Create(&a).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan pengumuman", err.Error())
		return
	}
	response.Created(c, "Pengumuman ditambahkan", a)
}

// UpdateAnnouncement — PUT /briefing/announcements/:id.
func (h *BriefingHandler) UpdateAnnouncement(c *gin.Context) {
	var a model.BriefingAnnouncement
	if err := h.db.First(&a, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengumuman tidak ditemukan")
		return
	}
	var in announcementInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	if strings.TrimSpace(in.Content) != "" {
		a.Content = strings.TrimSpace(in.Content)
	}
	if in.Kind == model.AnnouncementArahan || in.Kind == model.AnnouncementPengumuman {
		a.Kind = in.Kind
	}
	if in.Active != nil {
		a.Active = *in.Active
	}
	if err := h.db.Save(&a).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui pengumuman", err.Error())
		return
	}
	response.OK(c, "Pengumuman diperbarui", a)
}

// DeleteAnnouncement — DELETE /briefing/announcements/:id.
func (h *BriefingHandler) DeleteAnnouncement(c *gin.Context) {
	if err := h.db.Delete(&model.BriefingAnnouncement{}, c.Param("id")).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus pengumuman", err.Error())
		return
	}
	response.OK(c, "Pengumuman dihapus", nil)
}
