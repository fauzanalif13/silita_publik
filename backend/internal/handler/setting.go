package handler

import (
	"encoding/json"
	"io"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// allowedSettingKeys membatasi kunci pengaturan yang boleh diakses via API.
var allowedSettingKeys = map[string]bool{
	model.SettingKontak:           true,
	model.SettingProfil:           true,
	model.SettingBeranda:          true,
	model.SettingFooter:           true,
	model.SettingKelurahan:        true,
	model.SettingBerita:           true,
	model.SettingLayanan:          true,
	model.SettingStandarPelayanan: true,
	model.SettingMaklumat:         true,
	model.SettingKodeEtik:         true,
	model.SettingSKM:              true,
	model.SettingPemilahanSampah:  true,
	model.SettingBankSampah:       true,
	model.SettingFaq:              true,
	model.SettingWatermark:        true,
}

// SettingHandler menangani konten situs berbasis key-value (kontak, profil).
type SettingHandler struct {
	db *gorm.DB
}

// NewSettingHandler membuat instance baru SettingHandler
func NewSettingHandler(db *gorm.DB) *SettingHandler {
	return &SettingHandler{db: db}
}

// Get menangani GET /settings/:key
func (h *SettingHandler) Get(c *gin.Context) {
	key := c.Param("key")
	if !allowedSettingKeys[key] {
		response.NotFound(c, "Pengaturan tidak dikenal")
		return
	}
	var setting model.SiteSetting
	if err := h.db.First(&setting, "key = ?", key).Error; err != nil {
		response.NotFound(c, "Pengaturan belum tersedia")
		return
	}
	response.OK(c, "Pengaturan "+key, setting)
}

// GetPublic menangani GET /public/settings/:key — dibaca tanpa login untuk
// konten yang memang dipublikasikan (Standar Pelayanan, Maklumat Pelayanan).
func (h *SettingHandler) GetPublic(c *gin.Context) {
	key := c.Param("key")
	if !model.PublicSettingKeys[key] {
		response.NotFound(c, "Pengaturan tidak dikenal")
		return
	}
	var setting model.SiteSetting
	if err := h.db.First(&setting, "key = ?", key).Error; err != nil {
		response.NotFound(c, "Pengaturan belum tersedia")
		return
	}
	response.OK(c, "Pengaturan "+key, setting)
}

// GetWatermark menangani GET /watermark — template watermark absensi. Dapat
// dibaca SEMUA pengguna yang login agar bisa diterapkan di sisi klien saat
// memotret (write tetap khusus Superadmin lewat PUT /settings/watermark).
func (h *SettingHandler) GetWatermark(c *gin.Context) {
	var setting model.SiteSetting
	if err := h.db.First(&setting, "key = ?", model.SettingWatermark).Error; err != nil {
		response.NotFound(c, "Template watermark belum diatur")
		return
	}
	response.OK(c, "Template watermark", setting)
}

// Update menangani PUT /settings/:key — body berupa JSON bebas.
//
// Menerima query opsional `?since=<RFC3339>` berisi `updated_at` versi yang
// dimuat klien. Bila nilai di basis data ternyata lebih baru, permintaan
// ditolak 409 Conflict.
//
// MENGAPA PERLU: seluruh isi sebuah kunci disimpan sebagai SATU dokumen JSON,
// jadi menyimpan berarti menimpa dokumen utuh. Bila dua admin membuka halaman
// yang sama, yang menyimpan belakangan diam-diam menghapus seluruh suntingan
// yang pertama — tanpa jejak. Pemeriksaan ini mengubahnya menjadi pesan yang
// bisa ditindaklanjuti.
func (h *SettingHandler) Update(c *gin.Context) {
	key := c.Param("key")
	if !allowedSettingKeys[key] {
		response.NotFound(c, "Pengaturan tidak dikenal")
		return
	}

	body, err := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20)) // maks 1 MB
	if err != nil || len(body) == 0 || !json.Valid(body) {
		response.BadRequest(c, "Isi pengaturan harus berupa JSON yang valid", "payload tidak valid")
		return
	}

	if since := c.Query("since"); since != "" {
		loadedAt, parseErr := time.Parse(time.RFC3339Nano, since)
		if parseErr != nil {
			response.BadRequest(c, "Parameter since harus berformat RFC3339", parseErr.Error())
			return
		}
		var current model.SiteSetting
		// Belum ada baris = belum pernah disimpan → tidak mungkin bentrok.
		if err := h.db.Select("updated_at").First(&current, "key = ?", key).Error; err == nil {
			// Toleransi 1 detik: sebagian klien/basis data membulatkan presisi
			// sub-detik, dan selisih pembulatan bukanlah suntingan orang lain.
			if current.UpdatedAt.Sub(loadedAt) > time.Second {
				response.Conflict(c,
					"Pengaturan ini baru saja diubah orang lain. Muat ulang halaman agar perubahan mereka tidak terhapus.",
					"updated_at pada basis data lebih baru daripada versi yang dimuat klien")
				return
			}
		}
	}

	setting := model.SiteSetting{
		Key:       key,
		Value:     model.JSONValue(body),
		UpdatedBy: c.GetString(middleware.CtxUsername),
		UpdatedAt: time.Now(),
	}
	// Upsert: buat bila belum ada, perbarui bila sudah ada
	if err := h.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "key"}},
		DoUpdates: clause.AssignmentColumns([]string{"value", "updated_by", "updated_at"}),
	}).Create(&setting).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan pengaturan", err.Error())
		return
	}

	response.OK(c, "Pengaturan berhasil disimpan", setting)
}
