package response

import (
	"fmt"
	"net/http"
	"sync/atomic"

	"github.com/gin-gonic/gin"
)

// hideInternalError menandai mode production: detail teknis (pesan error dari
// database/driver) TIDAK dikirim ke klien karena dapat membocorkan struktur
// tabel, nama kolom, atau path server. Pesan ramah tetap dikirim; detailnya
// tercatat di log server.
var hideInternalError atomic.Bool

// SetProduction dipanggil sekali saat bootstrap router. Bila true, field
// "error" pada respons 5xx diganti pesan generik.
func SetProduction(on bool) { hideInternalError.Store(on) }

// safeDetail menyaring detail error sesuai mode.
func safeDetail(statusCode int, err string) string {
	if hideInternalError.Load() && statusCode >= http.StatusInternalServerError {
		return "terjadi kesalahan pada server"
	}
	return err
}

// APIResponse adalah format standar untuk semua response API SILITA.
// Format ini konsisten dengan backend tamalanreakec_web agar mudah diintegrasikan.
type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Message string      `json:"message"`
	Error   string      `json:"error,omitempty"`
}

// PaginatedResponse untuk response dengan paginasi
type PaginatedResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Message string      `json:"message"`
	Total   int64       `json:"total"`
	Page    int         `json:"page"`
	Limit   int         `json:"limit"`
}

// Success mengirim response sukses
func Success(c *gin.Context, statusCode int, message string, data interface{}) {
	c.JSON(statusCode, APIResponse{
		Success: true,
		Data:    data,
		Message: message,
	})
}

// Error mengirim response error. Detail teknis pada respons 5xx disaring saat
// production (lihat SetProduction) agar tidak bocor ke klien.
func Error(c *gin.Context, statusCode int, message string, err string) {
	if statusCode >= http.StatusInternalServerError && err != "" {
		// Tetap catat detail aslinya untuk penelusuran di sisi server.
		_ = c.Error(fmt.Errorf("%s: %s", message, err))
	}
	c.JSON(statusCode, APIResponse{
		Success: false,
		Message: message,
		Error:   safeDetail(statusCode, err),
	})
}

// OK mengirim response 200 dengan data
func OK(c *gin.Context, message string, data interface{}) {
	Success(c, http.StatusOK, message, data)
}

// Created mengirim response 201
func Created(c *gin.Context, message string, data interface{}) {
	Success(c, http.StatusCreated, message, data)
}

// Paginated mengirim response 200 dengan info paginasi
func Paginated(c *gin.Context, message string, data interface{}, total int64, page, limit int) {
	c.JSON(http.StatusOK, PaginatedResponse{
		Success: true,
		Data:    data,
		Message: message,
		Total:   total,
		Page:    page,
		Limit:   limit,
	})
}

// BadRequest mengirim response 400
func BadRequest(c *gin.Context, message string, err string) {
	Error(c, http.StatusBadRequest, message, err)
}

// Unauthorized mengirim response 401
func Unauthorized(c *gin.Context, message string) {
	Error(c, http.StatusUnauthorized, message, "tidak terautentikasi")
}

// Forbidden mengirim response 403
func Forbidden(c *gin.Context, message string) {
	Error(c, http.StatusForbidden, message, "akses ditolak")
}

// NotFound mengirim response 404
func NotFound(c *gin.Context, message string) {
	Error(c, http.StatusNotFound, message, "resource tidak ditemukan")
}

// Conflict mengirim response 409
func Conflict(c *gin.Context, message string, err string) {
	Error(c, http.StatusConflict, message, err)
}

// InternalServerError mengirim response 500
func InternalServerError(c *gin.Context, message string, err string) {
	Error(c, http.StatusInternalServerError, message, err)
}
