package handler

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/jelita"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

const tokenTTL = 12 * time.Hour

// dummyHash dipakai saat username tidak ditemukan agar durasi respons login
// konsisten (mencegah user-enumeration via timing attack).
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("dummy-timing-equalizer"), bcrypt.DefaultCost)

// AuthHandler menangani autentikasi pengguna SILITA
type AuthHandler struct {
	db     *gorm.DB
	secret string
	jelita *jelita.Engine
}

// NewAuthHandler membuat instance baru AuthHandler. jeng dipakai untuk login
// dengan WhatsApp (OTP); boleh nil bila fitur tidak dipakai (mis. pengujian).
func NewAuthHandler(db *gorm.DB, secret string, jeng *jelita.Engine) *AuthHandler {
	return &AuthHandler{db: db, secret: secret, jelita: jeng}
}

func (h *AuthHandler) signToken(u *model.User) (string, error) {
	claims := jwt.MapClaims{
		"sub":   u.Username,
		"uid":   u.ID,
		"role":  string(u.Role), // role utama (kompatibilitas)
		"roles": u.Roles.Strings(),
		"name":  u.Name,
		"exp":   time.Now().Add(tokenTTL).Unix(),
		"iat":   time.Now().Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(h.secret))
}

// Login menangani POST /auth/login
func (h *AuthHandler) Login(c *gin.Context) {
	var body struct {
		Username string `json:"username" binding:"required"`
		Password string `json:"password" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Nama pengguna dan kata sandi wajib diisi", err.Error())
		return
	}

	// Login bisa memakai username, email, ATAU NIP
	username := strings.ToLower(strings.TrimSpace(body.Username))
	inputNIP := strings.ReplaceAll(username, " ", "")

	var user model.User
	if err := h.db.Preload("Profile").
		Joins("LEFT JOIN silita_employee_profiles profile ON profile.user_id = silita_users.id").
		Where("silita_users.username = ? OR LOWER(silita_users.email) = ? OR REPLACE(profile.n_ip, ' ', '') = ?", username, username, inputNIP).
		First(&user).Error; err != nil {
		// Samakan durasi dengan verifikasi sungguhan (anti timing attack)
		_ = bcrypt.CompareHashAndPassword(dummyHash, []byte(body.Password))
		response.Unauthorized(c, "Nama pengguna atau kata sandi salah")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(body.Password)) != nil {
		response.Unauthorized(c, "Nama pengguna atau kata sandi salah")
		return
	}
	if !user.IsActive {
		response.Forbidden(c, "Akun Anda dinonaktifkan, hubungi Superadmin")
		return
	}

	token, err := h.signToken(&user)
	if err != nil {
		response.InternalServerError(c, "Gagal membuat token", err.Error())
		return
	}

	// Catat waktu login terakhir (best-effort)
	now := time.Now()
	h.db.Model(&user).Update("last_login_at", now)
	user.LastLoginAt = &now

	response.OK(c, "Login berhasil", gin.H{
		"token": token,
		"user":  user,
	})
}

// ---------------------------------------------------------------------------
// Login dengan WhatsApp (OTP)
// ---------------------------------------------------------------------------

// WAStatus menangani GET /auth/wa/status — apakah tab WhatsApp perlu tampil.
func (h *AuthHandler) WAStatus(c *gin.Context) {
	enabled := h.jelita != nil && h.jelita.LoginEnabled()
	response.OK(c, "OK", gin.H{"enabled": enabled})
}

// WAStart menangani POST /auth/wa/start — kirim kode ke WhatsApp akun.
// Identifier dapat berupa username, email, NIP, atau nomor WhatsApp terdaftar.
func (h *AuthHandler) WAStart(c *gin.Context) {
	if h.jelita == nil || !h.jelita.LoginEnabled() {
		response.Error(c, http.StatusServiceUnavailable,
			"Login dengan WhatsApp belum diaktifkan", "aktifkan di menu Asisten JELITA atau isi WA_URL/WA_SECRET")
		return
	}
	var body struct {
		Identifier string `json:"identifier" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Isi username, email, NIP, atau nomor WhatsApp Anda", err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 100*time.Second)
	defer cancel()
	challenge, expires, err := h.jelita.LoginStart(ctx, body.Identifier)
	switch {
	case errors.Is(err, jelita.ErrLoginDisabled):
		response.Error(c, http.StatusServiceUnavailable, "Login dengan WhatsApp belum diaktifkan", err.Error())
		return
	case errors.Is(err, jelita.ErrTooMany):
		response.Error(c, http.StatusTooManyRequests, "Terlalu banyak permintaan. Coba lagi dalam 15 menit.", "")
		return
	case err != nil:
		response.Error(c, http.StatusBadGateway, "Kode gagal dikirim", err.Error())
		return
	}
	// Pesan sengaja generik: tidak membocorkan apakah akun/nomor terdaftar.
	response.OK(c, "Jika akun Anda memiliki nomor WhatsApp terdaftar, kode telah dikirim.", gin.H{
		"challenge":  challenge,
		"expires_at": expires,
	})
}

// WAVerify menangani POST /auth/wa/verify — tukar kode OTP dengan sesi.
func (h *AuthHandler) WAVerify(c *gin.Context) {
	if h.jelita == nil {
		response.Error(c, http.StatusServiceUnavailable, "Login dengan WhatsApp belum diaktifkan", "")
		return
	}
	var body struct {
		Challenge string `json:"challenge" binding:"required"`
		Code      string `json:"code" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Kode verifikasi wajib diisi", err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()
	user, err := h.jelita.LoginVerify(ctx, body.Challenge, body.Code)
	if err != nil {
		// Pesan sama untuk semua kegagalan (salah, kedaluwarsa, terlalu banyak).
		response.Unauthorized(c, "Kode salah atau sudah kedaluwarsa. Minta kode baru bila perlu.")
		return
	}
	token, err := h.signToken(user)
	if err != nil {
		response.InternalServerError(c, "Gagal membuat token", err.Error())
		return
	}
	response.OK(c, "Login berhasil", gin.H{"token": token, "user": user})
}

// Me menangani GET /auth/me — profil pengguna yang sedang login
func (h *AuthHandler) Me(c *gin.Context) {
	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	response.OK(c, "Profil pengguna", gin.H{"user": user})
}

// UpdateProfile menangani PUT /auth/profile — setiap pengguna (peran apa pun)
// boleh mengubah data pribadinya sendiri: nama tampilan, foto, kontak, serta
// beberapa field profil kepegawaian yang bersifat personal (alamat, telepon,
// pendidikan, dsb). Field administratif/kepegawaian resmi (NIP, golongan,
// eselon, jabatan, unit kerja, status pegawai) hanya dapat diubah Superadmin
// lewat Manajemen Pengguna — begitu pula username, role, & status aktif.
func (h *AuthHandler) UpdateProfile(c *gin.Context) {
	var body struct {
		Name     string `json:"name" binding:"required"`
		PhotoURL string `json:"photo_url"`
		Email    string `json:"email"`
		// Field profil personal yang boleh diubah sendiri
		BirthPlace     *string `json:"birth_place"`
		BirthDate      *string `json:"birth_date"`
		Gender         *string `json:"gender"`
		Religion       *string `json:"religion"`
		MaritalStatus  *string `json:"marital_status"`
		EducationFirst *string `json:"education_first"`
		EducationLast  *string `json:"education_last"`
		Address        *string `json:"address"`
		Phone          *string `json:"phone"`
		Mobile         *string `json:"mobile"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Nama wajib diisi", err.Error())
		return
	}

	var user model.User
	if err := h.db.Preload("Profile").First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	user.Name = strings.TrimSpace(body.Name)
	user.PhotoURL = body.PhotoURL
	user.Email = strings.TrimSpace(body.Email)
	if err := h.db.Model(&user).Select("Name", "PhotoURL", "Email").Updates(user).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan profil", err.Error())
		return
	}

	// Perbarui/siapkan profil kepegawaian (upsert) untuk field personal.
	prof := user.Profile
	if prof == nil {
		prof = &model.EmployeeProfile{UserID: user.ID}
	}
	setIf(&prof.BirthPlace, body.BirthPlace)
	setIf(&prof.BirthDate, body.BirthDate)
	setIf(&prof.Gender, body.Gender)
	setIf(&prof.Religion, body.Religion)
	setIf(&prof.MaritalStatus, body.MaritalStatus)
	setIf(&prof.EducationFirst, body.EducationFirst)
	setIf(&prof.EducationLast, body.EducationLast)
	setIf(&prof.Address, body.Address)
	setIf(&prof.Phone, body.Phone)
	setIf(&prof.Mobile, body.Mobile)
	if err := h.db.Save(prof).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan data profil", err.Error())
		return
	}
	user.Profile = prof
	response.OK(c, "Profil berhasil disimpan", gin.H{"user": user})
}

// setIf menyalin nilai bila pointer sumber tidak nil (field dikirim klien).
func setIf(dst *string, src *string) {
	if src != nil {
		*dst = strings.TrimSpace(*src)
	}
}

// ChangePassword menangani PUT /auth/password — ganti kata sandi sendiri
func (h *AuthHandler) ChangePassword(c *gin.Context) {
	var body struct {
		OldPassword string `json:"old_password" binding:"required"`
		NewPassword string `json:"new_password" binding:"required,min=8"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Kata sandi baru minimal 8 karakter", err.Error())
		return
	}

	var user model.User
	if err := h.db.First(&user, c.GetInt(middleware.CtxUserID)).Error; err != nil {
		response.NotFound(c, "Pengguna tidak ditemukan")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(body.OldPassword)) != nil {
		response.Unauthorized(c, "Kata sandi lama salah")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(body.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		response.InternalServerError(c, "Gagal memproses kata sandi", err.Error())
		return
	}
	if err := h.db.Model(&user).Update("password_hash", string(hash)).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan kata sandi", err.Error())
		return
	}
	response.OK(c, "Kata sandi berhasil diubah", nil)
}

// Logout menangani POST /auth/logout — mem-blacklist token saat ini
func (h *AuthHandler) Logout(c *gin.Context) {
	// Ambil token dari header Authorization (sudah divalidasi oleh middleware AuthRequired)
	header := c.GetHeader("Authorization")
	tokenStr := strings.TrimPrefix(header, "Bearer ")

	// Ambil waktu kadaluwarsa dari klaim (middleware sudah memastikan token valid)
	// Kita bisa asumsikan exp ada di context atau decode ulang dengan aman
	tok, _ := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
		return []byte(h.secret), nil
	})

	if claims, ok := tok.Claims.(jwt.MapClaims); ok {
		if exp, ok := claims["exp"].(float64); ok {
			blacklisted := model.BlacklistedToken{
				Token:     tokenStr,
				ExpiresAt: time.Unix(int64(exp), 0),
			}
			if err := h.db.Create(&blacklisted).Error; err != nil {
				response.InternalServerError(c, "Gagal memproses logout", err.Error())
				return
			}
		}
	}

	response.OK(c, "Logout berhasil", nil)
}
