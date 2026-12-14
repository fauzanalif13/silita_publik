package handler

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// DashboardHandler menyediakan ringkasan statistik untuk halaman dashboard.
type DashboardHandler struct {
	db *gorm.DB
}

// NewDashboardHandler membuat instance baru DashboardHandler
func NewDashboardHandler(db *gorm.DB) *DashboardHandler {
	return &DashboardHandler{db: db}
}

// Stats menangani GET /dashboard/stats
func (h *DashboardHandler) Stats(c *gin.Context) {
	var (
		newsTotal     int64
		newsPublished int64
		newsDraft     int64
		orgTotal      int64
		serviceTotal  int64
		userTotal     int64
	)

	h.db.Model(&model.News{}).Count(&newsTotal)
	h.db.Model(&model.News{}).Where("is_published = true").Count(&newsPublished)
	h.db.Model(&model.News{}).Where("is_published = false").Count(&newsDraft)
	h.db.Model(&model.Organization{}).Count(&orgTotal)
	h.db.Model(&model.ServiceItem{}).Count(&serviceTotal)
	h.db.Model(&model.User{}).Count(&userTotal)

	// 5 berita terbaru untuk pratinjau cepat
	var latestNews []model.News
	h.db.Order("published_at DESC, id DESC").Limit(5).Find(&latestNews)

	response.OK(c, "Statistik dashboard", gin.H{
		"news_total":     newsTotal,
		"news_published": newsPublished,
		"news_draft":     newsDraft,
		"org_total":      orgTotal,
		"service_total":  serviceTotal,
		"user_total":     userTotal,
		"latest_news":    latestNews,
	})
}
