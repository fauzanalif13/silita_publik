package handler

import (
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ActivityHandler menangani CRUD Kalender Kegiatan Kecamatan.
type ActivityHandler struct {
	db *gorm.DB
}

// NewActivityHandler membuat instance baru ActivityHandler.
func NewActivityHandler(db *gorm.DB) *ActivityHandler {
	return &ActivityHandler{db: db}
}

// isValidDate memvalidasi format tanggal ISO YYYY-MM-DD.
func isValidDate(s string) bool {
	if s == "" {
		return false
	}
	_, err := time.Parse("2006-01-02", s)
	return err == nil
}

// List menangani GET /activities — opsional filter rentang tanggal ?from=&to=.
//
// Ulang tahun (kategori "ulang_tahun") bersifat tahunan: hanya disimpan sekali
// dengan tanggal lahir asli, lalu "diproyeksikan" ke tahun yang sedang dilihat
// bila rentang from/to diberikan — sehingga muncul setiap tahun tanpa duplikasi
// data.
func (h *ActivityHandler) List(c *gin.Context) {
	from := c.Query("from")
	to := c.Query("to")
	hasRange := isValidDate(from) && isValidDate(to)

	if !hasRange {
		q := h.db.Model(&model.Activity{})
		if isValidDate(from) {
			q = q.Where("start_date >= ?", from)
		}
		if isValidDate(to) {
			q = q.Where("start_date <= ?", to)
		}
		var items []model.Activity
		if err := q.Order("start_date, start_time, id").Find(&items).Error; err != nil {
			response.InternalServerError(c, "Gagal mengambil kegiatan", err.Error())
			return
		}
		response.OK(c, "Daftar kegiatan", items)
		return
	}

	// Kegiatan sekali-jalan (non-recurring) di dalam rentang.
	var items []model.Activity
	if err := h.db.
		Where("recurring = ? AND category <> ? AND start_date >= ? AND start_date <= ?",
			false, model.ActivityUlangTahun, from, to).
		Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil kegiatan", err.Error())
		return
	}

	// Agenda tahunan (ulang tahun, libur/peringatan tetap): proyeksikan ke
	// rentang tampilan berdasarkan bulan-tanggal.
	var recurring []model.Activity
	if err := h.db.
		Where("recurring = ? OR category = ?", true, model.ActivityUlangTahun).
		Find(&recurring).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil agenda tahunan", err.Error())
		return
	}
	items = append(items, projectRecurring(recurring, from, to)...)

	// Urutkan: tanggal, jam, lalu ID.
	sort.SliceStable(items, func(i, j int) bool {
		if items[i].StartDate != items[j].StartDate {
			return items[i].StartDate < items[j].StartDate
		}
		if items[i].StartTime != items[j].StartTime {
			return items[i].StartTime < items[j].StartTime
		}
		return items[i].ID < items[j].ID
	})

	response.OK(c, "Daftar kegiatan", items)
}

// projectRecurring memetakan tiap agenda tahunan (ulang tahun, libur/peringatan
// tetap) ke tanggal pada tahun yang tercakup rentang [from,to] (mencocokkan
// bulan-tanggal). ID asli dipertahankan agar edit/hapus tetap mengacu ke satu
// record sumber.
func projectRecurring(bdays []model.Activity, from, to string) []model.Activity {
	fromY, err1 := strconv.Atoi(from[:4])
	toY, err2 := strconv.Atoi(to[:4])
	if err1 != nil || err2 != nil {
		return nil
	}
	out := make([]model.Activity, 0, len(bdays))
	for _, b := range bdays {
		if len(b.StartDate) != 10 {
			continue
		}
		md := b.StartDate[5:] // MM-DD
		for y := fromY; y <= toY; y++ {
			cand := fmt.Sprintf("%04d-%s", y, md)
			if _, err := time.Parse("2006-01-02", cand); err != nil {
				continue // mis. 29 Feb pada tahun non-kabisat
			}
			if cand >= from && cand <= to {
				bb := b
				bb.StartDate = cand
				out = append(out, bb)
			}
		}
	}
	return out
}

// BirthdayEntry adalah ringkasan ulang tahun seorang pegawai untuk summary bulan.
type BirthdayEntry struct {
	Name     string `json:"name"`
	Origin   string `json:"origin"`
	Section  string `json:"section"`
	Position string `json:"position"`
	IsAtasan bool   `json:"is_atasan"`
	Month    int    `json:"month"`
	Day      int    `json:"day"`
}

// Birthdays menangani GET /activities/birthdays?month=M — daftar ulang tahun
// pegawai pada bulan tertentu, lengkap dengan unit & seksi (untuk summary bulan
// pada Kalender Kegiatan). Tersedia untuk semua pengguna yang login.
func (h *ActivityHandler) Birthdays(c *gin.Context) {
	m, err := strconv.Atoi(c.Query("month"))
	if err != nil || m < 1 || m > 12 {
		response.BadRequest(c, "Parameter bulan tidak valid (1-12)", "month invalid")
		return
	}
	mm := fmt.Sprintf("%02d", m)

	var users []model.User
	if err := h.db.Preload("Profile").
		Joins("JOIN silita_employee_profiles p ON p.user_id = silita_users.id").
		Where("p.birth_date_iso LIKE ?", "____-"+mm+"-%").
		Find(&users).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil ulang tahun", err.Error())
		return
	}

	entries := make([]BirthdayEntry, 0, len(users))
	for _, u := range users {
		if u.Profile == nil || len(u.Profile.BirthDateISO) != 10 {
			continue
		}
		day, _ := strconv.Atoi(u.Profile.BirthDateISO[8:10])
		entries = append(entries, BirthdayEntry{
			Name:     u.Name,
			Origin:   u.Profile.Origin,
			Section:  u.Profile.Section,
			Position: u.Position,
			IsAtasan: u.Roles.Has(model.RoleAtasan),
			Month:    m,
			Day:      day,
		})
	}
	sort.SliceStable(entries, func(i, j int) bool { return entries[i].Day < entries[j].Day })

	response.OK(c, "Ulang tahun bulan ini", entries)
}

type activityPayload struct {
	Title       string `json:"title" binding:"required"`
	Description string `json:"description"`
	Category    string `json:"category"`
	StartDate   string `json:"start_date" binding:"required"`
	EndDate     string `json:"end_date"`
	AllDay      *bool  `json:"all_day"`
	Recurring   *bool  `json:"recurring"`
	StartTime   string `json:"start_time"`
	EndTime     string `json:"end_time"`
	Location    string `json:"location"`
}

// bind memetakan payload ke model dengan validasi dasar; kembalikan false bila invalid.
func (p *activityPayload) apply(a *model.Activity, c *gin.Context) bool {
	if !isValidDate(p.StartDate) {
		response.BadRequest(c, "Tanggal mulai tidak valid (format YYYY-MM-DD)", "start_date invalid")
		return false
	}
	if p.EndDate != "" && !isValidDate(p.EndDate) {
		response.BadRequest(c, "Tanggal selesai tidak valid (format YYYY-MM-DD)", "end_date invalid")
		return false
	}
	category := strings.TrimSpace(p.Category)
	if category == "" {
		category = model.ActivityKegiatan
	}
	allDay := true
	if p.AllDay != nil {
		allDay = *p.AllDay
	}
	a.Title = strings.TrimSpace(p.Title)
	a.Description = p.Description
	a.Category = category
	a.StartDate = p.StartDate
	a.EndDate = p.EndDate
	a.AllDay = allDay
	if p.Recurring != nil {
		a.Recurring = *p.Recurring
	}
	a.StartTime = strings.TrimSpace(p.StartTime)
	a.EndTime = strings.TrimSpace(p.EndTime)
	a.Location = strings.TrimSpace(p.Location)
	return true
}

// Create menangani POST /activities.
func (h *ActivityHandler) Create(c *gin.Context) {
	var body activityPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dan tanggal mulai wajib diisi", err.Error())
		return
	}
	var item model.Activity
	if !body.apply(&item, c) {
		return
	}
	item.CreatedBy = c.GetString(middleware.CtxUsername)
	if err := h.db.Create(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan kegiatan", err.Error())
		return
	}
	response.Created(c, "Kegiatan berhasil ditambahkan", item)
}

// Update menangani PUT /activities/:id.
func (h *ActivityHandler) Update(c *gin.Context) {
	var item model.Activity
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kegiatan tidak ditemukan")
		return
	}
	var body activityPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dan tanggal mulai wajib diisi", err.Error())
		return
	}
	if !body.apply(&item, c) {
		return
	}
	if err := h.db.Save(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan kegiatan", err.Error())
		return
	}
	response.OK(c, "Kegiatan berhasil diperbarui", item)
}

// ===== Saran Kalender (usulan agenda dari pengguna biasa) =====

type suggestionPayload struct {
	Title        string `json:"title" binding:"required"`
	Description  string `json:"description"`
	Category     string `json:"category"`
	ProposedDate string `json:"proposed_date"`
	ProposedTime string `json:"proposed_time"`
	Location     string `json:"location"`
}

// CreateSuggestion menangani POST /activities/suggestions — semua pengguna yang
// login boleh mengirim usulan agenda. Usulan hanya terlihat oleh Superadmin &
// Admin Surat.
func (h *ActivityHandler) CreateSuggestion(c *gin.Context) {
	var body suggestionPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul saran wajib diisi", err.Error())
		return
	}
	if body.ProposedDate != "" && !isValidDate(body.ProposedDate) {
		response.BadRequest(c, "Tanggal usulan tidak valid (format YYYY-MM-DD)", "proposed_date invalid")
		return
	}
	s := model.CalendarSuggestion{
		Title:           strings.TrimSpace(body.Title),
		Description:     strings.TrimSpace(body.Description),
		Category:        strings.TrimSpace(body.Category),
		ProposedDate:    strings.TrimSpace(body.ProposedDate),
		ProposedTime:    strings.TrimSpace(body.ProposedTime),
		Location:        strings.TrimSpace(body.Location),
		SuggestedBy:     c.GetString(middleware.CtxUsername),
		SuggestedByName: c.GetString(middleware.CtxName),
		Status:          model.SuggestionPending,
	}
	if err := h.db.Create(&s).Error; err != nil {
		response.InternalServerError(c, "Gagal mengirim saran", err.Error())
		return
	}
	response.Created(c, "Saran berhasil dikirim ke pengelola kalender", s)
}

// ListSuggestions menangani GET /activities/suggestions — hanya Superadmin &
// Admin Surat. Opsional filter ?status=pending.
func (h *ActivityHandler) ListSuggestions(c *gin.Context) {
	q := h.db.Model(&model.CalendarSuggestion{})
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}
	var items []model.CalendarSuggestion
	if err := q.Order("created_at DESC").Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil saran", err.Error())
		return
	}
	response.OK(c, "Daftar saran kalender", items)
}

// UpdateSuggestion menangani PUT /activities/suggestions/:id — ubah status
// (mis. tandai handled/rejected). Hanya Superadmin & Admin Surat.
func (h *ActivityHandler) UpdateSuggestion(c *gin.Context) {
	var s model.CalendarSuggestion
	if err := h.db.First(&s, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Saran tidak ditemukan")
		return
	}
	var body struct {
		Status string `json:"status"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Status tidak valid", err.Error())
		return
	}
	if err := h.db.Model(&s).Update("status", strings.TrimSpace(body.Status)).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui saran", err.Error())
		return
	}
	s.Status = body.Status
	response.OK(c, "Saran diperbarui", s)
}

// DeleteSuggestion menangani DELETE /activities/suggestions/:id — hapus saran.
// Hanya Superadmin & Admin Surat.
func (h *ActivityHandler) DeleteSuggestion(c *gin.Context) {
	if err := h.db.Delete(&model.CalendarSuggestion{}, c.Param("id")).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus saran", err.Error())
		return
	}
	response.OK(c, "Saran dihapus", nil)
}

// Delete menangani DELETE /activities/:id.
func (h *ActivityHandler) Delete(c *gin.Context) {
	var item model.Activity
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kegiatan tidak ditemukan")
		return
	}
	if err := h.db.Delete(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus kegiatan", err.Error())
		return
	}
	response.OK(c, "Kegiatan berhasil dihapus", nil)
}
