package handler

import (
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ============================================================================
// NotificationHandler — notifikasi internal SILITA.
//   - Semua pengguna: melihat notifikasi miliknya (lonceng di header),
//     menandai dibaca (satuan/semua), dan melihat jumlah belum dibaca.
//   - Superadmin & Admin Kepegawaian: membuat, memantau, dan menghapus
//     notifikasi lewat menu Administrasi.
// Pencocokan target dilakukan di Go (bukan SQL JSON) karena volume notifikasi
// lingkup kecamatan kecil — lebih sederhana & portabel antar-database.
// ============================================================================

// notifFetchLimit membatasi jumlah notifikasi terbaru yang dipindai/dtampilkan.
const notifFetchLimit = 200

// NotificationHandler menangani endpoint notifikasi.
type NotificationHandler struct {
	db *gorm.DB
}

// NewNotificationHandler membuat instance baru NotificationHandler.
func NewNotificationHandler(db *gorm.DB) *NotificationHandler {
	return &NotificationHandler{db: db}
}

// NotificationItem = notifikasi + status baca untuk pengguna saat ini.
type NotificationItem struct {
	model.Notification
	IsRead bool       `json:"is_read"`
	ReadAt *time.Time `json:"read_at,omitempty"`
}

// forUser mengambil notifikasi terbaru yang ditujukan ke pengguna saat ini.
func (h *NotificationHandler) forUser(c *gin.Context) ([]NotificationItem, error) {
	userID := c.GetInt(middleware.CtxUserID)
	roles := rolesFromCtx(c)

	var all []model.Notification
	if err := h.db.Order("created_at DESC, id DESC").Limit(notifFetchLimit).Find(&all).Error; err != nil {
		return nil, err
	}

	// Status baca milik pengguna — dipetakan per id notifikasi.
	var reads []model.NotificationRead
	if err := h.db.Where("user_id = ?", userID).Find(&reads).Error; err != nil {
		return nil, err
	}
	readAt := make(map[int]time.Time, len(reads))
	for _, r := range reads {
		readAt[r.NotificationID] = r.ReadAt
	}

	items := make([]NotificationItem, 0, len(all))
	for i := range all {
		n := all[i]
		if !n.IsForUser(userID, roles) {
			continue
		}
		item := NotificationItem{Notification: n}
		if t, ok := readAt[n.ID]; ok {
			item.IsRead = true
			item.ReadAt = &t
		}
		items = append(items, item)
	}
	return items, nil
}

// rolesFromCtx mengambil daftar role pengguna dari context (fallback role tunggal).
func rolesFromCtx(c *gin.Context) []string {
	if v, ok := c.Get(middleware.CtxRoles); ok {
		if roles, ok := v.([]string); ok && len(roles) > 0 {
			return roles
		}
	}
	if r := c.GetString(middleware.CtxRole); r != "" {
		return []string{r}
	}
	return nil
}

// List menangani GET /notifications — daftar notifikasi pengguna saat ini.
// Opsional ?page= & ?limit= (paginasi setelah filter target) untuk halaman
// "Semua Notifikasi"; tanpa parameter, seluruh hasil dikembalikan seperti
// semula (dipakai panel lonceng).
func (h *NotificationHandler) List(c *gin.Context) {
	items, err := h.forUser(c)
	if err != nil {
		response.InternalServerError(c, "Gagal mengambil notifikasi", err.Error())
		return
	}

	limit, _ := strconv.Atoi(c.Query("limit"))
	if limit <= 0 {
		response.OK(c, "Notifikasi Anda", items)
		return
	}
	if limit > 100 {
		limit = 100
	}
	page, _ := strconv.Atoi(c.Query("page"))
	if page < 1 {
		page = 1
	}

	total := len(items)
	start := (page - 1) * limit
	if start > total {
		start = total
	}
	end := start + limit
	if end > total {
		end = total
	}
	response.Paginated(c, "Notifikasi Anda", items[start:end], int64(total), page, limit)
}

// UnreadCount menangani GET /notifications/unread-count.
func (h *NotificationHandler) UnreadCount(c *gin.Context) {
	items, err := h.forUser(c)
	if err != nil {
		response.InternalServerError(c, "Gagal menghitung notifikasi", err.Error())
		return
	}
	count := 0
	for _, it := range items {
		if !it.IsRead {
			count++
		}
	}
	response.OK(c, "Jumlah belum dibaca", gin.H{"count": count})
}

// MarkRead menangani POST /notifications/:id/read.
func (h *NotificationHandler) MarkRead(c *gin.Context) {
	userID := c.GetInt(middleware.CtxUserID)

	var notif model.Notification
	if err := h.db.First(&notif, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Notifikasi tidak ditemukan")
		return
	}
	if !notif.IsForUser(userID, rolesFromCtx(c)) {
		response.Forbidden(c, "Notifikasi ini bukan untuk Anda")
		return
	}

	read := model.NotificationRead{NotificationID: notif.ID, UserID: userID, ReadAt: time.Now()}
	// Idempoten: abaikan bila sudah pernah ditandai dibaca.
	if err := h.db.Where("notification_id = ? AND user_id = ?", notif.ID, userID).
		FirstOrCreate(&read).Error; err != nil {
		response.InternalServerError(c, "Gagal menandai dibaca", err.Error())
		return
	}
	response.OK(c, "Ditandai dibaca", nil)
}

// MarkAllRead menangani POST /notifications/read-all.
func (h *NotificationHandler) MarkAllRead(c *gin.Context) {
	userID := c.GetInt(middleware.CtxUserID)
	items, err := h.forUser(c)
	if err != nil {
		response.InternalServerError(c, "Gagal mengambil notifikasi", err.Error())
		return
	}
	now := time.Now()
	for _, it := range items {
		if it.IsRead {
			continue
		}
		read := model.NotificationRead{NotificationID: it.ID, UserID: userID, ReadAt: now}
		if err := h.db.Where("notification_id = ? AND user_id = ?", it.ID, userID).
			FirstOrCreate(&read).Error; err != nil {
			response.InternalServerError(c, "Gagal menandai dibaca", err.Error())
			return
		}
	}
	response.OK(c, "Semua notifikasi ditandai dibaca", nil)
}

// notifPayload adalah body create notifikasi.
type notifPayload struct {
	Title         string `json:"title" binding:"required"`
	Body          string `json:"body"`
	Category      string `json:"category"`
	TargetType    string `json:"target_type"`
	TargetRole    string `json:"target_role"`
	TargetUserIDs []int  `json:"target_user_ids"`
}

// Create menangani POST /notifications — Superadmin & Admin Kepegawaian.
func (h *NotificationHandler) Create(c *gin.Context) {
	var body notifPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}

	title := strings.TrimSpace(body.Title)
	if title == "" {
		response.BadRequest(c, "Judul notifikasi wajib diisi", "title kosong")
		return
	}

	category := strings.TrimSpace(body.Category)
	if category == "" {
		category = model.NotifCategoryInfo
	}
	if !model.IsValidNotifCategory(category) {
		response.BadRequest(c, "Kategori notifikasi tidak dikenal", category)
		return
	}

	targetType := strings.TrimSpace(body.TargetType)
	if targetType == "" {
		targetType = model.NotifTargetAll
	}
	switch targetType {
	case model.NotifTargetAll:
		body.TargetRole, body.TargetUserIDs = "", nil
	case model.NotifTargetRole:
		if !model.IsValidRole(body.TargetRole) {
			response.BadRequest(c, "Role target tidak dikenal", body.TargetRole)
			return
		}
		body.TargetUserIDs = nil
	case model.NotifTargetUsers:
		if len(body.TargetUserIDs) == 0 {
			response.BadRequest(c, "Pilih minimal satu pegawai penerima", "target_user_ids kosong")
			return
		}
		body.TargetRole = ""
	default:
		response.BadRequest(c, "Jenis target tidak dikenal", targetType)
		return
	}

	notif := model.Notification{
		Title:         title,
		Body:          strings.TrimSpace(body.Body),
		Category:      category,
		TargetType:    targetType,
		TargetRole:    body.TargetRole,
		TargetUserIDs: body.TargetUserIDs,
		CreatedBy:     c.GetInt(middleware.CtxUserID),
		CreatedByName: c.GetString(middleware.CtxName),
	}
	if err := h.db.Create(&notif).Error; err != nil {
		response.InternalServerError(c, "Gagal membuat notifikasi", err.Error())
		return
	}
	response.Created(c, "Notifikasi terkirim", notif)
}

// ManageList menangani GET /notifications/manage — seluruh notifikasi untuk
// halaman kelola (Superadmin & Admin Kepegawaian), beserta jumlah pembaca.
func (h *NotificationHandler) ManageList(c *gin.Context) {
	var all []model.Notification
	if err := h.db.Order("created_at DESC, id DESC").Limit(notifFetchLimit).Find(&all).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil notifikasi", err.Error())
		return
	}

	// Jumlah pembaca per notifikasi (satu query agregat).
	type readCount struct {
		NotificationID int
		Total          int64
	}
	var counts []readCount
	h.db.Model(&model.NotificationRead{}).
		Select("notification_id, COUNT(*) AS total").
		Group("notification_id").Scan(&counts)
	readTotal := make(map[int]int64, len(counts))
	for _, rc := range counts {
		readTotal[rc.NotificationID] = rc.Total
	}

	type manageItem struct {
		model.Notification
		ReadCount int64 `json:"read_count"`
	}
	items := make([]manageItem, 0, len(all))
	for i := range all {
		items = append(items, manageItem{Notification: all[i], ReadCount: readTotal[all[i].ID]})
	}
	response.OK(c, "Daftar notifikasi", items)
}

// Delete menangani DELETE /notifications/:id — pembuatnya sendiri atau
// Superadmin yang boleh menghapus.
func (h *NotificationHandler) Delete(c *gin.Context) {
	var notif model.Notification
	if err := h.db.First(&notif, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Notifikasi tidak ditemukan")
		return
	}

	isSuperadmin := false
	for _, r := range rolesFromCtx(c) {
		if r == string(model.RoleSuperadmin) {
			isSuperadmin = true
			break
		}
	}
	if !isSuperadmin && notif.CreatedBy != c.GetInt(middleware.CtxUserID) {
		response.Forbidden(c, "Hanya pembuat notifikasi atau Superadmin yang dapat menghapus")
		return
	}

	if err := h.db.Delete(&notif).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus notifikasi", err.Error())
		return
	}
	h.db.Where("notification_id = ?", notif.ID).Delete(&model.NotificationRead{})
	response.OK(c, "Notifikasi dihapus", nil)
}
