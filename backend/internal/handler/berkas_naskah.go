package handler

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Pipeline unggah berkas naskah (dipakai bersama)
//
// Registrasi surat masuk/keluar dan unggah bukti dukung Audit Kearsipan
// menerima jenis berkas yang sama (PDF hasil terbit, atau foto/scan naskah)
// dan tunduk pada batasan yang sama. Menyatukannya di sini menjamin keduanya
// tidak pernah berbeda perlakuan — mis. saat batas ukuran atau daftar format
// yang diizinkan diperbarui.
// ---------------------------------------------------------------------------

// formatNaskahDidukung adalah ekstensi berkas naskah yang boleh diunggah.
var formatNaskahDidukung = map[string]bool{
	".pdf": true, ".jpg": true, ".jpeg": true, ".png": true,
	".webp": true, ".tif": true, ".tiff": true,
}

// simpanBerkasNaskah memvalidasi & menyimpan berkas naskah unggahan ke
// <uploadsDir>/surat. Mengembalikan path tujuan, nama berkas tersimpan, dan
// nama asli dari klien; ok=false berarti respons error SUDAH dikirim.
func simpanBerkasNaskah(c *gin.Context, uploadsDir string) (dest, filename, origName string, ok bool) {
	// Batasi body SEBELUM multipart di-parse. Tanpa ini, kiriman raksasa
	// sudah tertulis ke berkas sementara sebelum pemeriksaan `fh.Size` di
	// bawah sempat menolaknya (risiko disk penuh).
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxSuratSize+multipartOverhead)

	fh, err := c.FormFile("file")
	if err != nil {
		response.BadRequest(c, "Berkas (PDF/foto) wajib disertakan", err.Error())
		return
	}
	if fh.Size > maxSuratSize {
		response.BadRequest(c, "Ukuran berkas maksimal 25 MB", "file terlalu besar")
		return
	}
	ext := strings.ToLower(filepath.Ext(fh.Filename))
	if !formatNaskahDidukung[ext] {
		response.BadRequest(c, "Format didukung: PDF atau foto (JPG/PNG/WEBP/TIFF)", "ekstensi tidak valid")
		return
	}

	dir := filepath.Join(uploadsDir, "surat")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		response.InternalServerError(c, "Gagal menyiapkan folder unggahan", err.Error())
		return
	}
	filename = fmt.Sprintf("%d-%s%s", time.Now().UnixMilli(), randomHex(6), ext)
	dest = filepath.Join(dir, filename)
	if err := c.SaveUploadedFile(fh, dest); err != nil {
		response.InternalServerError(c, "Gagal menyimpan berkas", err.Error())
		return
	}
	return dest, filename, fh.Filename, true
}

// urlBerkasNaskah menyusun URL publik sebuah berkas naskah tersimpan.
func urlBerkasNaskah(publicBaseURL, filename string) string {
	return fmt.Sprintf("%s/api/v1/uploads/surat/%s", strings.TrimRight(publicBaseURL, "/"), filename)
}
