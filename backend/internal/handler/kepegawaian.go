package handler

import (
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/karier"
	"github.com/tamalanreakec/silita-backend/internal/kgb"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ============================================================================
// KepegawaianHandler — modul Kepegawaian:
//   - Setiap pegawai melihat data kepegawaiannya sendiri (menu "Kepegawaian").
//   - Submenu KGB menghitung jadwal Kenaikan Gaji Berkala (logika di paket kgb).
//   - Superadmin & Admin Kepegawaian memonitor jadwal KGB seluruh pegawai dan
//     mencatat TMT KGB terakhir sesuai SK.
// ============================================================================

// KepegawaianHandler menangani endpoint modul Kepegawaian.
type KepegawaianHandler struct {
	db *gorm.DB
}

// NewKepegawaianHandler membuat instance baru KepegawaianHandler.
func NewKepegawaianHandler(db *gorm.DB) *KepegawaianHandler {
	return &KepegawaianHandler{db: db}
}

// Me menangani GET /kepegawaian/me — data kepegawaian milik sendiri.
func (h *KepegawaianHandler) Me(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	response.OK(c, "Data kepegawaian Anda", user)
}

// kgbInputFromProfile menyusun input perhitungan KGB dari profil pegawai.
func kgbInputFromProfile(p *model.EmployeeProfile) kgb.Input {
	if p == nil {
		return kgb.Input{}
	}
	return kgb.Input{
		EmployeeStatus: p.EmployeeStatus,
		Rank:           p.Rank,
		KGBLastTMT:     p.KGBLastTMT,
		EmployeeTMT:    p.EmployeeTMT,
		RankTMT:        p.RankTMT,
	}
}

// MyKGB menangani GET /kepegawaian/kgb — jadwal KGB milik sendiri.
func (h *KepegawaianHandler) MyKGB(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}

	sch, err := kgb.Compute(kgbInputFromProfile(user.Profile), time.Now())
	if err != nil {
		response.OK(c, "Jadwal KGB belum dapat dihitung", gin.H{
			"schedule": nil,
			"reason":   "Data TMT (KGB terakhir / TMT Pegawai / TMT Golongan) belum tercatat. Hubungi pengelola kepegawaian.",
			"profile":  user.Profile,
		})
		return
	}
	response.OK(c, "Jadwal KGB Anda", gin.H{"schedule": sch, "profile": user.Profile})
}

// EmployeeKGBRow adalah satu baris monitoring KGB (untuk admin).
type EmployeeKGBRow struct {
	UserID     int           `json:"user_id"`
	Name       string        `json:"name"`
	NIP        string        `json:"nip,omitempty"`
	Rank       string        `json:"rank,omitempty"`
	Status     string        `json:"employee_status,omitempty"`
	Origin     string        `json:"origin,omitempty"`
	Section    string        `json:"section,omitempty"`
	JobTitle   string        `json:"job_title,omitempty"`
	KGBLastTMT string        `json:"kgb_last_tmt,omitempty"`
	Schedule   *kgb.Schedule `json:"schedule,omitempty"`
	// Reason diisi bila jadwal tidak dapat dihitung.
	Reason string `json:"reason,omitempty"`
}

// ListEmployees menangani GET /kepegawaian/employees — monitoring KGB seluruh
// pegawai (Superadmin & Admin Kepegawaian). Filter: ?q= (nama/NIP) dan
// ?due=90 (hanya yang jadwal KGB-nya ≤ N hari lagi / sudah lewat).
func (h *KepegawaianHandler) ListEmployees(c *gin.Context) {
	q := strings.TrimSpace(c.Query("q"))

	var users []model.User
	query := h.db.Preload("Profile").Where("is_active = ?", true).Order("name")
	if err := query.Find(&users).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil data pegawai", err.Error())
		return
	}

	now := time.Now()
	rows := make([]EmployeeKGBRow, 0, len(users))
	for i := range users {
		u := &users[i]
		if q != "" {
			hay := strings.ToLower(u.Name)
			nip := ""
			if u.Profile != nil {
				nip = u.Profile.NIP
			}
			if !strings.Contains(hay, strings.ToLower(q)) && !strings.Contains(nip, q) {
				continue
			}
		}

		row := EmployeeKGBRow{UserID: u.ID, Name: u.Name}
		if p := u.Profile; p != nil {
			row.NIP, row.Rank, row.Status = p.NIP, p.Rank, p.EmployeeStatus
			row.Origin, row.Section, row.JobTitle = p.Origin, p.Section, p.JobTitle
			row.KGBLastTMT = p.KGBLastTMT
		}
		if sch, err := kgb.Compute(kgbInputFromProfile(u.Profile), now); err == nil {
			row.Schedule = sch
		} else {
			row.Reason = "Data TMT belum lengkap"
		}
		rows = append(rows, row)
	}

	response.OK(c, "Monitoring KGB pegawai", rows)
}

// ---------------------------------------------------------------------------
// Kenaikan Pangkat (KP) & Batas Usia Pensiun (BUP)
// ---------------------------------------------------------------------------

func kpInputFromProfile(p *model.EmployeeProfile) karier.KPInput {
	if p == nil {
		return karier.KPInput{}
	}
	return karier.KPInput{
		EmployeeStatus: p.EmployeeStatus,
		Rank:           p.Rank,
		RankTMT:        p.RankTMT,
		JobTitle:       p.JobTitle,
	}
}

func pensiunInputFromProfile(p *model.EmployeeProfile, position string) karier.PensiunInput {
	if p == nil {
		return karier.PensiunInput{Position: position}
	}
	return karier.PensiunInput{
		BirthDateISO:   p.BirthDateISO,
		BirthDate:      p.BirthDate,
		JobTitle:       p.JobTitle,
		Eselon:         p.Eselon,
		Position:       position,
		EmployeeStatus: p.EmployeeStatus,
	}
}

// MyKP menangani GET /kepegawaian/kp — perkiraan jadwal KP milik sendiri.
func (h *KepegawaianHandler) MyKP(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	sch, ok := karier.ComputeKP(kpInputFromProfile(user.Profile), time.Now())
	if !ok {
		response.OK(c, "Jadwal KP belum dapat dihitung", gin.H{
			"schedule": nil,
			"reason":   "TMT Golongan belum tercatat. Hubungi pengelola kepegawaian.",
			"profile":  user.Profile,
		})
		return
	}
	response.OK(c, "Perkiraan jadwal KP Anda", gin.H{"schedule": sch, "profile": user.Profile})
}

// MyPensiun menangani GET /kepegawaian/pensiun — perhitungan BUP milik sendiri.
func (h *KepegawaianHandler) MyPensiun(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	sch, ok := karier.ComputePensiun(pensiunInputFromProfile(user.Profile, user.Position), time.Now())
	if !ok {
		response.OK(c, "BUP belum dapat dihitung", gin.H{
			"schedule": nil,
			"reason":   "Tanggal lahir belum tercatat. Hubungi pengelola kepegawaian.",
			"profile":  user.Profile,
		})
		return
	}
	response.OK(c, "Perhitungan pensiun (BUP) Anda", gin.H{"schedule": sch, "profile": user.Profile})
}

// EmployeeKPRow adalah satu baris monitoring KP (untuk admin).
type EmployeeKPRow struct {
	UserID   int                `json:"user_id"`
	Name     string             `json:"name"`
	NIP      string             `json:"nip,omitempty"`
	Rank     string             `json:"rank,omitempty"`
	Status   string             `json:"employee_status,omitempty"`
	Origin   string             `json:"origin,omitempty"`
	JobTitle string             `json:"job_title,omitempty"`
	RankTMT  string             `json:"rank_tmt,omitempty"`
	Schedule *karier.KPSchedule `json:"schedule,omitempty"`
	Reason   string             `json:"reason,omitempty"`
}

// EmployeePensiunRow adalah satu baris monitoring pensiun (untuk admin).
type EmployeePensiunRow struct {
	UserID   int                     `json:"user_id"`
	Name     string                  `json:"name"`
	NIP      string                  `json:"nip,omitempty"`
	Rank     string                  `json:"rank,omitempty"`
	Origin   string                  `json:"origin,omitempty"`
	JobTitle string                  `json:"job_title,omitempty"`
	Schedule *karier.PensiunSchedule `json:"schedule,omitempty"`
	Reason   string                  `json:"reason,omitempty"`
}

// activeEmployees memuat seluruh pegawai aktif beserta profilnya, terfilter ?q=.
func (h *KepegawaianHandler) activeEmployees(c *gin.Context) ([]model.User, bool) {
	var users []model.User
	if err := h.db.Preload("Profile").Where("is_active = ?", true).Order("name").Find(&users).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil data pegawai", err.Error())
		return nil, false
	}
	q := strings.TrimSpace(strings.ToLower(c.Query("q")))
	if q == "" {
		return users, true
	}
	out := users[:0]
	for _, u := range users {
		nip := ""
		if u.Profile != nil {
			nip = u.Profile.NIP
		}
		if strings.Contains(strings.ToLower(u.Name), q) || strings.Contains(nip, q) {
			out = append(out, u)
		}
	}
	return out, true
}

// ListKP menangani GET /kepegawaian/kp/employees — monitoring KP seluruh pegawai.
func (h *KepegawaianHandler) ListKP(c *gin.Context) {
	users, ok := h.activeEmployees(c)
	if !ok {
		return
	}
	now := time.Now()
	rows := make([]EmployeeKPRow, 0, len(users))
	for i := range users {
		u := &users[i]
		row := EmployeeKPRow{UserID: u.ID, Name: u.Name}
		if p := u.Profile; p != nil {
			row.NIP, row.Rank, row.Status = p.NIP, p.Rank, p.EmployeeStatus
			row.Origin, row.JobTitle, row.RankTMT = p.Origin, p.JobTitle, p.RankTMT
		}
		if sch, ok := karier.ComputeKP(kpInputFromProfile(u.Profile), now); ok {
			row.Schedule = sch
		} else {
			row.Reason = "TMT Golongan belum tercatat"
		}
		rows = append(rows, row)
	}
	response.OK(c, "Monitoring Kenaikan Pangkat", rows)
}

// ListPensiun menangani GET /kepegawaian/pensiun/employees — monitoring BUP.
func (h *KepegawaianHandler) ListPensiun(c *gin.Context) {
	users, ok := h.activeEmployees(c)
	if !ok {
		return
	}
	now := time.Now()
	rows := make([]EmployeePensiunRow, 0, len(users))
	for i := range users {
		u := &users[i]
		row := EmployeePensiunRow{UserID: u.ID, Name: u.Name}
		if p := u.Profile; p != nil {
			row.NIP, row.Rank, row.Origin, row.JobTitle = p.NIP, p.Rank, p.Origin, p.JobTitle
		}
		if sch, ok := karier.ComputePensiun(pensiunInputFromProfile(u.Profile, u.Position), now); ok {
			row.Schedule = sch
		} else {
			row.Reason = "Tanggal lahir belum tercatat"
		}
		rows = append(rows, row)
	}
	response.OK(c, "Monitoring Pensiun (BUP)", rows)
}

// SetKGB menangani PUT /kepegawaian/employees/:id/kgb — mencatat TMT KGB
// terakhir seorang pegawai sesuai SK (Superadmin & Admin Kepegawaian).
func (h *KepegawaianHandler) SetKGB(c *gin.Context) {
	var body struct {
		KGBLastTMT string `json:"kgb_last_tmt"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}

	tmt := strings.TrimSpace(body.KGBLastTMT)
	if tmt != "" {
		if _, ok := kgb.ParseTMT(tmt); !ok {
			response.BadRequest(c, "Format tanggal TMT KGB tidak dikenali",
				"gunakan format YYYY-MM-DD, mis. 2024-04-01")
			return
		}
	}

	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}

	prof := user.Profile
	if prof == nil {
		prof = &model.EmployeeProfile{UserID: user.ID}
	}
	prof.KGBLastTMT = tmt
	if err := h.db.Save(prof).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan TMT KGB", err.Error())
		return
	}

	// Kembalikan jadwal terbaru agar UI langsung ter-update.
	row := EmployeeKGBRow{
		UserID: user.ID, Name: user.Name,
		NIP: prof.NIP, Rank: prof.Rank, Status: prof.EmployeeStatus,
		Origin: prof.Origin, Section: prof.Section, JobTitle: prof.JobTitle,
		KGBLastTMT: prof.KGBLastTMT,
	}
	if sch, err := kgb.Compute(kgbInputFromProfile(prof), time.Now()); err == nil {
		row.Schedule = sch
	} else {
		row.Reason = "Data TMT belum lengkap"
	}
	response.OK(c, "TMT KGB tersimpan", row)
}
