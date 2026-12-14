package middleware

import (
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// Kunci context yang di-set oleh AuthRequired
const (
	CtxUserID   = "user_id"
	CtxUsername = "username"
	CtxRole     = "role"  // role utama (kompatibilitas)
	CtxRoles    = "roles" // daftar role (multi-role)
	CtxName     = "name"
)

// superadminRole disalin di sini agar middleware tidak bergantung pada paket
// model (menghindari import cycle) — nilainya harus konsisten dengan
// model.RoleSuperadmin.
const superadminRole = "superadmin"

// AuthRequired memvalidasi header Authorization: Bearer <JWT>.
// Klaim penting (id, username, role) disimpan ke context request.
func AuthRequired(secret string, db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		if !strings.HasPrefix(header, "Bearer ") {
			response.Unauthorized(c, "Sesi tidak ditemukan, silakan login")
			c.Abort()
			return
		}
		tokenStr := strings.TrimPrefix(header, "Bearer ")

		// Cek blacklist — hanya entri yang belum kedaluwarsa yang relevan
		// (token kedaluwarsa sudah ditolak oleh validasi exp di bawah).
		var count int64
		if err := db.Model(&model.BlacklistedToken{}).
			Where("token = ? AND expires_at > ?", tokenStr, time.Now()).
			Count(&count).Error; err == nil && count > 0 {
			response.Unauthorized(c, "Sesi Anda telah berakhir (logout), silakan login ulang")
			c.Abort()
			return
		}

		tok, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, jwt.ErrSignatureInvalid
			}
			return []byte(secret), nil
		})
		if err != nil || !tok.Valid {
			response.Unauthorized(c, "Sesi tidak valid atau telah berakhir, silakan login ulang")
			c.Abort()
			return
		}
		claims, ok := tok.Claims.(jwt.MapClaims)
		if !ok {
			response.Unauthorized(c, "Sesi tidak valid, silakan login ulang")
			c.Abort()
			return
		}

		// Klaim uid WAJIB: tanpa itu handler akan berjalan dengan user id 0
		// (mis. filter "punya saya" jadi salah sasaran).
		uid, ok := claims["uid"].(float64)
		if !ok || uid <= 0 {
			response.Unauthorized(c, "Sesi tidak valid, silakan login ulang")
			c.Abort()
			return
		}
		c.Set(CtxUserID, int(uid))
		if sub, ok := claims["sub"].(string); ok {
			c.Set(CtxUsername, sub)
		}
		if role, ok := claims["role"].(string); ok {
			c.Set(CtxRole, role)
		}
		// Klaim roles (array) — sumber kebenaran hak akses multi-role.
		if raw, ok := claims["roles"].([]interface{}); ok {
			roles := make([]string, 0, len(raw))
			for _, r := range raw {
				if s, ok := r.(string); ok {
					roles = append(roles, s)
				}
			}
			c.Set(CtxRoles, roles)
		}
		if name, ok := claims["name"].(string); ok {
			c.Set(CtxName, name)
		}

		c.Next()
	}
}

// ctxRoles mengambil daftar role dari context. Bila klaim `roles` tidak ada
// (token lama), jatuh kembali ke role tunggal `role`.
func ctxRoles(c *gin.Context) []string {
	if v, ok := c.Get(CtxRoles); ok {
		if roles, ok := v.([]string); ok && len(roles) > 0 {
			return roles
		}
	}
	if r := c.GetString(CtxRole); r != "" {
		return []string{r}
	}
	return nil
}

// RequireRoles membatasi akses hanya untuk role tertentu. Akses diberikan bila
// pengguna memegang SALAH SATU role yang diizinkan (multi-role, additive).
// Superadmin selalu diizinkan (secara implisit memegang semua hak akses).
// Harus dipasang SETELAH AuthRequired.
func RequireRoles(roles ...string) gin.HandlerFunc {
	allowed := make(map[string]bool, len(roles))
	for _, r := range roles {
		allowed[r] = true
	}
	return func(c *gin.Context) {
		for _, r := range ctxRoles(c) {
			if r == superadminRole || allowed[r] {
				c.Next()
				return
			}
		}
		response.Forbidden(c, "Anda tidak memiliki hak akses untuk fitur ini")
		c.Abort()
	}
}
