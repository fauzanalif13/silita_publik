package handler

import (
	"fmt"
	"html"
	"log"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/mailer"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// CommentHandler menangani komentar warga pada berita (publik + moderasi admin).
type CommentHandler struct {
	db         *gorm.DB
	mail       *mailer.Mailer
	publicSite string
}

// NewCommentHandler membuat instance baru CommentHandler.
func NewCommentHandler(db *gorm.DB, mail *mailer.Mailer, publicSite string) *CommentHandler {
	return &CommentHandler{db: db, mail: mail, publicSite: strings.TrimRight(publicSite, "/")}
}

var emailRe = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

// ListPublic menangani GET /public/news/:slug/comments — komentar yang disetujui.
func (h *CommentHandler) ListPublic(c *gin.Context) {
	slug := c.Param("slug")
	var comments []model.Comment
	if err := h.db.
		Where("news_slug = ? AND is_approved = ?", slug, true).
		Order("created_at DESC").
		Find(&comments).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil komentar", err.Error())
		return
	}
	out := make([]model.PublicComment, 0, len(comments))
	for _, cm := range comments {
		out = append(out, cm.ToPublic())
	}
	response.OK(c, "Komentar", out)
}

type commentPayload struct {
	Name    string `json:"name" binding:"required"`
	Email   string `json:"email" binding:"required"`
	Message string `json:"message" binding:"required"`
}

// CreatePublic menangani POST /public/news/:slug/comments — kirim komentar
// tanpa login; email wajib (untuk verifikasi/kontak, tidak ditampilkan publik).
func (h *CommentHandler) CreatePublic(c *gin.Context) {
	slug := c.Param("slug")
	var body commentPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Nama, email, dan pesan wajib diisi", err.Error())
		return
	}
	email := strings.TrimSpace(strings.ToLower(body.Email))
	if !emailRe.MatchString(email) {
		response.BadRequest(c, "Format email tidak valid", "email invalid")
		return
	}
	if len(email) > 150 {
		response.BadRequest(c, "Alamat email terlalu panjang", "email length")
		return
	}
	name := strings.TrimSpace(body.Name)
	// Kolom `name` berukuran 100 karakter: tanpa pemeriksaan ini nama yang
	// lebih panjang ditolak oleh PostgreSQL dan berubah menjadi galat 500.
	if n := len([]rune(name)); n < 2 || n > 100 {
		response.BadRequest(c, "Nama minimal 2 dan maksimal 100 karakter", "name length")
		return
	}
	message := strings.TrimSpace(body.Message)
	if len(message) < 2 || len(message) > 2000 {
		response.BadRequest(c, "Pesan terlalu pendek atau terlalu panjang", "message length")
		return
	}
	// Komentar hanya boleh menempel pada berita yang benar-benar ada —
	// sebelumnya slug apa pun diterima sehingga tabel komentar bisa diisi
	// baris yatim yang tak pernah tampil di mana pun.
	var beritaAda int64
	if err := h.db.Model(&model.News{}).Where("slug = ?", slug).Count(&beritaAda).Error; err != nil {
		response.InternalServerError(c, "Gagal memeriksa berita", err.Error())
		return
	}
	if beritaAda == 0 {
		response.NotFound(c, "Berita tidak ditemukan")
		return
	}
	comment := model.Comment{
		NewsSlug:   slug,
		Name:       name,
		Email:      email,
		Message:    message,
		IsApproved: true, // langsung tampil; admin dapat menghapus bila perlu
	}
	if err := h.db.Create(&comment).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan komentar", err.Error())
		return
	}
	response.Created(c, "Komentar berhasil dikirim", comment.ToPublic())
}

type replyPayload struct {
	Reply string `json:"reply" binding:"required"`
}

// Reply menangani PUT /comments/:id/reply — admin/staff membalas komentar warga.
// Setelah tersimpan, kirim email notifikasi ke pengirim komentar (best-effort).
func (h *CommentHandler) Reply(c *gin.Context) {
	var comment model.Comment
	if err := h.db.First(&comment, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Komentar tidak ditemukan")
		return
	}
	var body replyPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Isi balasan wajib diisi", err.Error())
		return
	}
	reply := strings.TrimSpace(body.Reply)
	if reply == "" {
		response.BadRequest(c, "Isi balasan wajib diisi", "reply empty")
		return
	}
	now := time.Now()
	comment.AdminReply = reply
	comment.RepliedBy = c.GetString(middleware.CtxUsername)
	comment.RepliedAt = &now

	// Kirim email notifikasi ke pengirim komentar (best-effort, non-blok).
	if comment.Email != "" {
		if err := h.mail.SendHTML(comment.Email, "Balasan untuk komentar Anda — Kecamatan Tamalanrea", h.replyEmailHTML(comment)); err != nil {
			log.Printf("[comment] gagal kirim email notifikasi ke %s: %v", comment.Email, err)
		} else {
			comment.ReplyNotified = true
		}
	}

	if err := h.db.Save(&comment).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan balasan", err.Error())
		return
	}
	response.OK(c, "Balasan tersimpan", comment)
}

// replyEmailHTML menyusun isi email notifikasi balasan komentar.
func (h *CommentHandler) replyEmailHTML(cm model.Comment) string {
	link := h.publicSite + "/berita/" + cm.NewsSlug
	return fmt.Sprintf(`
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1E293B">
  <h2 style="color:#1E2A8C">Ada balasan untuk komentar Anda</h2>
  <p>Halo %s,</p>
  <p>Komentar Anda pada berita Kecamatan Tamalanrea telah dibalas oleh admin.</p>
  <blockquote style="border-left:4px solid #F5A623;margin:16px 0;padding:8px 16px;background:#F8FAFC">
    <p style="margin:0 0 8px"><strong>Komentar Anda:</strong><br/>%s</p>
    <p style="margin:0"><strong>Balasan admin:</strong><br/>%s</p>
  </blockquote>
  <p><a href="%s" style="display:inline-block;background:#1E2A8C;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Lihat berita &amp; balasan</a></p>
  <p style="color:#64748B;font-size:12px">Email ini dikirim otomatis oleh SILITA — Kecamatan Tamalanrea. Mohon tidak membalas email ini.</p>
</div>`,
		html.EscapeString(cm.Name), html.EscapeString(cm.Message), html.EscapeString(cm.AdminReply), link)
}

// ListAll menangani GET /comments — moderasi (superadmin & admin_website).
func (h *CommentHandler) ListAll(c *gin.Context) {
	var comments []model.Comment
	q := h.db.Order("created_at DESC")
	if slug := c.Query("slug"); slug != "" {
		q = q.Where("news_slug = ?", slug)
	}
	if err := q.Find(&comments).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil komentar", err.Error())
		return
	}
	response.OK(c, "Daftar komentar", comments)
}

// Delete menangani DELETE /comments/:id — hapus komentar (moderasi).
func (h *CommentHandler) Delete(c *gin.Context) {
	var comment model.Comment
	if err := h.db.First(&comment, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Komentar tidak ditemukan")
		return
	}
	if err := h.db.Delete(&comment).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus komentar", err.Error())
		return
	}
	response.OK(c, "Komentar dihapus", nil)
}
