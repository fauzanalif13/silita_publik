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

// AttendanceHandler menangani Absensi Acara Kegiatan (foto lokasi ter-watermark).
type AttendanceHandler struct{ db *gorm.DB }

// NewAttendanceHandler membuat instance baru AttendanceHandler.
func NewAttendanceHandler(db *gorm.DB) *AttendanceHandler { return &AttendanceHandler{db: db} }

// canSeeAllAttendance menandai peran yang boleh melihat SELURUH absensi
// (Superadmin & Admin Kepegawaian); pengguna lain hanya melihat miliknya.
func canSeeAllAttendance(c *gin.Context) bool {
	if v, ok := c.Get(middleware.CtxRoles); ok {
		if roles, ok := v.([]string); ok {
			for _, r := range roles {
				if r == string(model.RoleSuperadmin) || r == string(model.RoleAdminKepegawaian) {
					return true
				}
			}
		}
	}
	return c.GetString(middleware.CtxRole) == string(model.RoleSuperadmin)
}

// List — GET /absensi. Superadmin/Admin Kepegawaian melihat semua; lainnya
// hanya catatan sendiri. Opsional filter ?event=.
func (h *AttendanceHandler) List(c *gin.Context) {
	q := h.db.Model(&model.Attendance{}).Order("created_at DESC")
	if !canSeeAllAttendance(c) {
		q = q.Where("taken_by = ?", c.GetString(middleware.CtxUsername))
	}
	if ev := strings.TrimSpace(c.Query("event")); ev != "" {
		q = q.Where("event_name ILIKE ?", "%"+ev+"%")
	}
	var rows []model.Attendance
	if err := q.Limit(500).Find(&rows).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil absensi", err.Error())
		return
	}
	response.OK(c, "Daftar absensi", rows)
}

type attendancePayload struct {
	EventName string   `json:"event_name" binding:"required"`
	Location  string   `json:"location"`
	Latitude  *float64 `json:"latitude"`
	Longitude *float64 `json:"longitude"`
	Note      string   `json:"note"`
	PhotoURL  string   `json:"photo_url" binding:"required"`
	TakenAt   string   `json:"taken_at"` // ISO opsional (waktu foto diambil)
}

// Create — POST /absensi. Foto sudah di-watermark di sisi klien & diunggah
// lewat /uploads; endpoint ini menyimpan catatannya.
func (h *AttendanceHandler) Create(c *gin.Context) {
	var body attendancePayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Nama acara & foto wajib diisi", err.Error())
		return
	}
	rec := model.Attendance{
		EventName:   strings.TrimSpace(body.EventName),
		Location:    strings.TrimSpace(body.Location),
		Latitude:    body.Latitude,
		Longitude:   body.Longitude,
		Note:        strings.TrimSpace(body.Note),
		PhotoURL:    body.PhotoURL,
		TakenBy:     c.GetString(middleware.CtxUsername),
		TakenByName: c.GetString(middleware.CtxName),
	}
	if body.TakenAt != "" {
		if t, err := time.Parse(time.RFC3339, body.TakenAt); err == nil {
			rec.TakenAt = &t
		}
	}
	if err := h.db.Create(&rec).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan absensi", err.Error())
		return
	}
	response.Created(c, "Absensi berhasil disimpan", rec)
}

type reviewPayload struct {
	ActivityID     *int   `json:"activity_id"`
	ConfirmedEvent string `json:"confirmed_event"`
}

// Review — POST /absensi/:id/review (Admin Kepegawaian/Superadmin). Menandai
// eviden telah DIBACA & valid, mengonfirmasi kegiatan yang dihadiri, lalu —
// bila kegiatan ada di Kalender — menandai kehadiran pengirim pada kegiatan itu.
func (h *AttendanceHandler) Review(c *gin.Context) {
	var rec model.Attendance
	if err := h.db.First(&rec, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Eviden tidak ditemukan")
		return
	}
	var body reviewPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Data konfirmasi tidak valid", err.Error())
		return
	}
	now := time.Now()
	rec.Reviewed = true
	rec.ReviewedBy = c.GetString(middleware.CtxName)
	rec.ReviewedAt = &now
	rec.ActivityID = body.ActivityID
	confirmed := strings.TrimSpace(body.ConfirmedEvent)

	// Bila ditautkan ke kegiatan kalender, ambil judulnya & tandai kehadiran.
	if body.ActivityID != nil {
		var act model.Activity
		if err := h.db.First(&act, *body.ActivityID).Error; err == nil {
			if confirmed == "" {
				confirmed = act.Title
			}
			h.markActivityAttendance(&act, firstNonEmpty(rec.TakenByName, rec.TakenBy))
		}
	}
	rec.ConfirmedEvent = confirmed
	if err := h.db.Save(&rec).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan konfirmasi", err.Error())
		return
	}
	response.OK(c, "Eviden dikonfirmasi", rec)
}

// markActivityAttendance menambahkan baris "Hadir (eviden): {nama}" pada
// deskripsi kegiatan secara idempoten (tidak menduplikasi) — agar kehadiran
// tampil di Kalender & briefing.
func (h *AttendanceHandler) markActivityAttendance(act *model.Activity, name string) {
	if strings.TrimSpace(name) == "" {
		return
	}
	line := "Hadir (eviden): " + name
	if strings.Contains(act.Description, line) {
		return
	}
	if strings.TrimSpace(act.Description) != "" {
		act.Description += "\n"
	}
	act.Description += line
	h.db.Model(act).Update("description", act.Description)
}

// Delete — DELETE /absensi/:id. Hanya pemilik atau admin.
func (h *AttendanceHandler) Delete(c *gin.Context) {
	var rec model.Attendance
	if err := h.db.First(&rec, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Absensi tidak ditemukan")
		return
	}
	if rec.TakenBy != c.GetString(middleware.CtxUsername) && !canSeeAllAttendance(c) {
		response.Forbidden(c, "Hanya pemilik atau admin yang dapat menghapus")
		return
	}
	if err := h.db.Delete(&rec).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus absensi", err.Error())
		return
	}
	response.OK(c, "Absensi dihapus", nil)
}
