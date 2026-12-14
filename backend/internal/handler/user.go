package handler

import (
	"strings"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/database"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// UserHandler menangani manajemen pengguna (khusus Superadmin)
type UserHandler struct {
	db *gorm.DB
}

// NewUserHandler membuat instance baru UserHandler
func NewUserHandler(db *gorm.DB) *UserHandler {
	return &UserHandler{db: db}
}

// List menangani GET /users — mendukung pencarian (q) & filter (role, unit,
// status pegawai). Profil kepegawaian di-preload agar tabel dapat menampilkan
// unit kerja, jabatan, & NIP tiap pengguna.
func (h *UserHandler) List(c *gin.Context) {
	q := h.db.Preload("Profile").
		Joins("LEFT JOIN silita_employee_profiles p ON p.user_id = silita_users.id").
		Order("silita_users.role, silita_users.name")

	// Filter role (memakai kolom Roles JSON — cocokkan sebagai substring aman)
	if role := c.Query("role"); role != "" && model.IsValidRole(role) {
		q = q.Where(`silita_users.roles::text LIKE ?`, "%\""+role+"\"%")
	}
	// Filter asal penempatan (Kecamatan / Kelurahan)
	if origin := c.Query("origin"); origin != "" {
		q = q.Where("p.origin = ?", origin)
	}
	// Filter Bagian / Seksi
	if section := c.Query("section"); section != "" {
		q = q.Where("p.section = ?", section)
	}
	// Filter status pegawai (PNS / PPPK)
	if status := c.Query("status"); status != "" {
		q = q.Where("p.employee_status = ?", status)
	}
	// Pencarian bebas
	if term := strings.TrimSpace(c.Query("q")); term != "" {
		like := "%" + strings.ToLower(term) + "%"
		q = q.Where(`
			LOWER(silita_users.name) LIKE ? OR
			LOWER(silita_users.username) LIKE ? OR
			LOWER(silita_users.email) LIKE ? OR
			LOWER(silita_users.position) LIKE ? OR
			LOWER(p.n_ip) LIKE ? OR
			LOWER(p.work_unit) LIKE ? OR
			LOWER(p.job_title) LIKE ?`,
			like, like, like, like, like, like, like)
	}

	var users []model.User
	if err := q.Find(&users).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil daftar pengguna", err.Error())
		return
	}
	response.OK(c, "Daftar pengguna", users)
}

// FilterOptions menangani GET /users/filters — opsi dropdown filter:
// asal penempatan (origins) & Bagian/Seksi (sections), keduanya unik & ringkas.
func (h *UserHandler) FilterOptions(c *gin.Context) {
	var origins, sections []string
	h.db.Model(&model.EmployeeProfile{}).
		Where("origin <> ''").Distinct().Order("origin").Pluck("origin", &origins)
	h.db.Model(&model.EmployeeProfile{}).
		Where("section <> ''").Distinct().Order("section").Pluck("section", &sections)
	response.OK(c, "Opsi filter pengguna", gin.H{
		"origins":  origins,
		"sections": sections,
	})
}

// Get menangani GET /users/:id — detail lengkap satu pengguna (+ profil).
func (h *UserHandler) Get(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	response.OK(c, "Detail pengguna", user)
}

// profilePayload memetakan data kepegawaian pada request create/update.
type profilePayload struct {
	NIP            string `json:"nip"`
	BirthPlace     string `json:"birth_place"`
	BirthDate      string `json:"birth_date"`
	WorkUnit       string `json:"work_unit"`
	Origin         string `json:"origin"`
	Section        string `json:"section"`
	Rank           string `json:"rank"`
	RankTMT        string `json:"rank_tmt"`
	Eselon         string `json:"eselon"`
	JobTitle       string `json:"job_title"`
	JobTMT         string `json:"job_tmt"`
	EmployeeStatus string `json:"employee_status"`
	EmployeeTMT    string `json:"employee_tmt"`
	KGBLastTMT     string `json:"kgb_last_tmt"`
	ServiceYears   string `json:"service_years"`
	ServiceMonths  string `json:"service_months"`
	Gender         string `json:"gender"`
	Religion       string `json:"religion"`
	MaritalStatus  string `json:"marital_status"`
	EducationFirst string `json:"education_first"`
	EducationLast  string `json:"education_last"`
	Askes          string `json:"askes"`
	NPWP           string `json:"npwp"`
	KTP            string `json:"ktp"`
	Address        string `json:"address"`
	Phone          string `json:"phone"`
	Mobile         string `json:"mobile"`
}

func (p *profilePayload) apply(prof *model.EmployeeProfile) {
	prof.NIP = strings.TrimSpace(p.NIP)
	prof.BirthPlace = strings.TrimSpace(p.BirthPlace)
	prof.BirthDate = strings.TrimSpace(p.BirthDate)
	prof.WorkUnit = strings.TrimSpace(p.WorkUnit)
	prof.Origin = strings.TrimSpace(p.Origin)
	prof.Section = strings.TrimSpace(p.Section)
	prof.Rank = strings.TrimSpace(p.Rank)
	prof.RankTMT = strings.TrimSpace(p.RankTMT)
	prof.Eselon = strings.TrimSpace(p.Eselon)
	prof.JobTitle = strings.TrimSpace(p.JobTitle)
	prof.JobTMT = strings.TrimSpace(p.JobTMT)
	prof.EmployeeStatus = strings.TrimSpace(p.EmployeeStatus)
	prof.EmployeeTMT = strings.TrimSpace(p.EmployeeTMT)
	prof.KGBLastTMT = strings.TrimSpace(p.KGBLastTMT)
	prof.ServiceYears = strings.TrimSpace(p.ServiceYears)
	prof.ServiceMonths = strings.TrimSpace(p.ServiceMonths)
	prof.Gender = strings.TrimSpace(p.Gender)
	prof.Religion = strings.TrimSpace(p.Religion)
	prof.MaritalStatus = strings.TrimSpace(p.MaritalStatus)
	prof.EducationFirst = strings.TrimSpace(p.EducationFirst)
	prof.EducationLast = strings.TrimSpace(p.EducationLast)
	prof.Askes = strings.TrimSpace(p.Askes)
	prof.NPWP = strings.TrimSpace(p.NPWP)
	prof.KTP = strings.TrimSpace(p.KTP)
	prof.Address = strings.TrimSpace(p.Address)
	prof.Phone = strings.TrimSpace(p.Phone)
	prof.Mobile = strings.TrimSpace(p.Mobile)
}

type userPayload struct {
	Username string          `json:"username" binding:"required,min=3"`
	Name     string          `json:"name" binding:"required"`
	Email    string          `json:"email"`
	Position string          `json:"position"`
	Roles    []string        `json:"roles"`
	Password string          `json:"password"`
	IsActive *bool           `json:"is_active"`
	Profile  *profilePayload `json:"profile"`
}

// Create menangani POST /users
func (h *UserHandler) Create(c *gin.Context) {
	var body userPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Data pengguna tidak lengkap", err.Error())
		return
	}
	roles := model.NormalizeRoles(body.Roles)

	// Kata sandi: bila kosong, pakai kata sandi default pegawai.
	password := body.Password
	if password == "" {
		password = database.DefaultEmployeePassword()
	}
	if len(password) < 8 {
		response.BadRequest(c, "Kata sandi minimal 8 karakter", "password terlalu pendek")
		return
	}

	username := strings.ToLower(strings.TrimSpace(body.Username))
	var count int64
	h.db.Model(&model.User{}).Where("username = ?", username).Count(&count)
	if count > 0 {
		response.Conflict(c, "Username sudah digunakan", "pilih username lain")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		response.InternalServerError(c, "Gagal memproses kata sandi", err.Error())
		return
	}

	user := model.User{
		Username:     username,
		Name:         strings.TrimSpace(body.Name),
		Email:        strings.TrimSpace(body.Email),
		Position:     strings.TrimSpace(body.Position),
		Roles:        roles,
		PasswordHash: string(hash),
		IsActive:     true,
	}
	user.SyncPrimaryRole()
	if body.IsActive != nil {
		user.IsActive = *body.IsActive
	}

	if err := h.db.Create(&user).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan pengguna", err.Error())
		return
	}
	// Simpan profil kepegawaian bila dikirim.
	if body.Profile != nil {
		prof := &model.EmployeeProfile{UserID: user.ID}
		body.Profile.apply(prof)
		if err := h.db.Create(prof).Error; err != nil {
			response.InternalServerError(c, "Gagal menyimpan data kepegawaian", err.Error())
			return
		}
		user.Profile = prof
	}
	response.Created(c, "Pengguna berhasil dibuat", user)
}

// Update menangani PUT /users/:id
func (h *UserHandler) Update(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}

	var body userPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Data pengguna tidak lengkap", err.Error())
		return
	}
	roles := model.NormalizeRoles(body.Roles)

	// Akun sistem terlindungi (superadmin utama): role superadmin tidak boleh
	// dicabut & akun tidak boleh dinonaktifkan — oleh siapa pun.
	if user.IsProtected {
		if !roles.Has(model.RoleSuperadmin) {
			response.BadRequest(c, "Akun superadmin utama tidak dapat dicabut role superadmin-nya", "akun terlindungi")
			return
		}
		if body.IsActive != nil && !*body.IsActive {
			response.BadRequest(c, "Akun superadmin utama tidak dapat dinonaktifkan", "akun terlindungi")
			return
		}
	}

	// Lindungi diri sendiri: superadmin tidak bisa mencabut role superadmin-nya
	// sendiri atau menonaktifkan akunnya sendiri.
	if user.ID == c.GetInt(middleware.CtxUserID) {
		if !roles.Has(model.RoleSuperadmin) || (body.IsActive != nil && !*body.IsActive) {
			response.BadRequest(c, "Tidak dapat mengubah role/status akun sendiri", "gunakan akun superadmin lain")
			return
		}
	}

	username := strings.ToLower(strings.TrimSpace(body.Username))
	var count int64
	h.db.Model(&model.User{}).Where("username = ? AND id <> ?", username, user.ID).Count(&count)
	if count > 0 {
		response.Conflict(c, "Username sudah digunakan", "pilih username lain")
		return
	}

	user.Username = username
	user.Name = strings.TrimSpace(body.Name)
	user.Email = strings.TrimSpace(body.Email)
	user.Position = strings.TrimSpace(body.Position)
	user.Roles = roles
	user.SyncPrimaryRole()
	if body.IsActive != nil {
		user.IsActive = *body.IsActive
	}
	if body.Password != "" {
		if len(body.Password) < 8 {
			response.BadRequest(c, "Kata sandi minimal 8 karakter", "password terlalu pendek")
			return
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
		if err != nil {
			response.InternalServerError(c, "Gagal memproses kata sandi", err.Error())
			return
		}
		user.PasswordHash = string(hash)
	}

	if err := h.db.Save(&user).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan pengguna", err.Error())
		return
	}

	// Upsert profil kepegawaian bila dikirim.
	if body.Profile != nil {
		prof := user.Profile
		if prof == nil {
			prof = &model.EmployeeProfile{UserID: user.ID}
		}
		body.Profile.apply(prof)
		prof.UserID = user.ID
		if err := h.db.Save(prof).Error; err != nil {
			response.InternalServerError(c, "Gagal menyimpan data kepegawaian", err.Error())
			return
		}
		user.Profile = prof
	}
	response.OK(c, "Pengguna berhasil diperbarui", user)
}

// ResetPassword menangani POST /users/:id/reset-password — Superadmin
// mengatur ulang kata sandi seorang pengguna. Bila body kosong, memakai kata
// sandi default pegawai (DEFAULT_EMPLOYEE_PASSWORD) atau sandi acak.
func (h *UserHandler) ResetPassword(c *gin.Context) {
	var user model.User
	if err := h.db.First(&user, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}

	var body struct {
		Password string `json:"password"`
	}
	_ = c.ShouldBindJSON(&body)

	password := strings.TrimSpace(body.Password)
	if password == "" {
		password = database.DefaultEmployeePassword()
	}
	if password == "" {
		password = database.RandomPassword()
	}
	if len(password) < 8 {
		response.BadRequest(c, "Kata sandi minimal 8 karakter", "password terlalu pendek")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		response.InternalServerError(c, "Gagal memproses kata sandi", err.Error())
		return
	}
	if err := h.db.Model(&user).Update("password_hash", string(hash)).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan kata sandi", err.Error())
		return
	}
	response.OK(c, "Kata sandi berhasil direset", gin.H{"password": password})
}

// SetActive menangani POST /users/:id/active — Superadmin mengaktifkan atau
// menonaktifkan sebuah akun. Bila body.is_active tidak dikirim, status
// di-toggle otomatis. Akun terlindungi & akun sendiri tidak boleh dinonaktifkan.
func (h *UserHandler) SetActive(c *gin.Context) {
	var user model.User
	if err := h.db.First(&user, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}

	var body struct {
		IsActive *bool `json:"is_active"`
	}
	_ = c.ShouldBindJSON(&body)

	target := !user.IsActive // default: toggle
	if body.IsActive != nil {
		target = *body.IsActive
	}

	if !target {
		if user.IsProtected {
			response.BadRequest(c, "Akun superadmin utama tidak dapat dinonaktifkan", "akun terlindungi")
			return
		}
		if user.ID == c.GetInt(middleware.CtxUserID) {
			response.BadRequest(c, "Tidak dapat menonaktifkan akun sendiri", "gunakan akun superadmin lain")
			return
		}
	}

	if err := h.db.Model(&user).Update("is_active", target).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui status akun", err.Error())
		return
	}
	user.IsActive = target
	msg := "Akun diaktifkan"
	if !target {
		msg = "Akun dinonaktifkan"
	}
	response.OK(c, msg, user)
}

// Delete menangani DELETE /users/:id
func (h *UserHandler) Delete(c *gin.Context) {
	var user model.User
	if err := h.db.First(&user, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	if user.IsProtected {
		response.BadRequest(c, "Akun superadmin utama tidak dapat dihapus", "akun terlindungi")
		return
	}
	if user.ID == c.GetInt(middleware.CtxUserID) {
		response.BadRequest(c, "Tidak dapat menghapus akun sendiri", "gunakan akun superadmin lain")
		return
	}
	// Hapus profil kepegawaian terkait (bila ada) lalu akun.
	h.db.Where("user_id = ?", user.ID).Delete(&model.EmployeeProfile{})
	if err := h.db.Delete(&user).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus pengguna", err.Error())
		return
	}
	response.OK(c, "Pengguna berhasil dihapus", nil)
}
