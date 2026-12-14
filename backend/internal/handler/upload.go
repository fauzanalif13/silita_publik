package handler

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// UploadHandler menangani unggah berkas gambar (foto struktur organisasi,
// gambar berita, hero beranda, dll.) — disimpan di disk (volume persisten)
// dan disajikan lewat static route `/api/v1/uploads` (harus di bawah `/api/`
// karena gateway nginx bersama hanya meneruskan prefiks itu ke silita_backend;
// domain lain jatuh ke SPA frontend dan mengembalikan index.html).
type UploadHandler struct {
	uploadsDir    string
	publicBaseURL string
}

// NewUploadHandler membuat instance baru UploadHandler
func NewUploadHandler(uploadsDir, publicBaseURL string) *UploadHandler {
	return &UploadHandler{uploadsDir: uploadsDir, publicBaseURL: publicBaseURL}
}

const maxUploadSize = 5 << 20 // 5 MB

var allowedUploadExt = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".webp": true, ".gif": true, ".pdf": true,
}

// allowedCategories membatasi subfolder tujuan agar tidak sembarangan (path traversal-safe).
var allowedCategories = map[string]bool{
	"organization": true,
	"news":         true,
	"beranda":      true,
	"profile":      true,
	"document":     true,
	"misc":         true,
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// Upload menangani POST /uploads — form-data field "file", opsional "category".
func (h *UploadHandler) Upload(c *gin.Context) {
	category := c.DefaultPostForm("category", "misc")
	if !allowedCategories[category] {
		category = "misc"
	}

	// Batasi body sebelum multipart di-parse (lihat catatan pada modul surat).
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxUploadSize+(1<<20))

	fileHeader, err := c.FormFile("file")
	if err != nil {
		response.BadRequest(c, "Berkas gambar wajib disertakan", err.Error())
		return
	}
	if fileHeader.Size > maxUploadSize {
		response.BadRequest(c, "Ukuran gambar maksimal 5 MB", "file terlalu besar")
		return
	}

	ext := strings.ToLower(filepath.Ext(fileHeader.Filename))
	if !allowedUploadExt[ext] {
		response.BadRequest(c, "Format berkas tidak didukung (gunakan JPG, PNG, WEBP, GIF, atau PDF)", "ekstensi tidak valid")
		return
	}

	dir := filepath.Join(h.uploadsDir, category)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		response.InternalServerError(c, "Gagal menyiapkan folder unggahan", err.Error())
		return
	}

	filename := fmt.Sprintf("%d-%s%s", time.Now().UnixMilli(), randomHex(6), ext)
	dest := filepath.Join(dir, filename)

	if err := saveUploadedFile(fileHeader, dest); err != nil {
		response.InternalServerError(c, "Gagal menyimpan berkas", err.Error())
		return
	}

	url := fmt.Sprintf("%s/api/v1/uploads/%s/%s", strings.TrimRight(h.publicBaseURL, "/"), category, filename)
	response.OK(c, "Berkas berhasil diunggah", gin.H{"url": url})
}

func saveUploadedFile(fh *multipart.FileHeader, dest string) error {
	src, err := fh.Open()
	if err != nil {
		return err
	}
	defer src.Close()

	out, err := os.OpenFile(dest, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, src)
	return err
}
