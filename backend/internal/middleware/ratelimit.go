package middleware

import (
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
)

// clientLimiter menyimpan limiter per alamat IP
type clientLimiter struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

// exemptPrefixes adalah prefiks path yang TIDAK dihitung terhadap kuota rate
// limit. Berkas statis hasil unggahan (`/api/v1/uploads/...`) disajikan lewat
// route API karena gateway hanya meneruskan prefiks `/api/`, tetapi sifatnya
// murni aset — bukan operasi API.
//
// PENTING (pernah jadi bug): saat admin mengunggah 5 gambar berita, setiap
// gambar memicu 1 POST + 1 GET pratinjau, ditambah pemuatan ulang thumbnail
// pada grid. Semuanya menguras token bucket yang sama sehingga unggahan
// terakhir ditolak 429 — dan baru berhasil setelah menunggu bucket terisi
// kembali. Mengecualikan aset statis menghilangkan sumber kuras utama itu.
var exemptPrefixes = []string{
	"/api/v1/uploads/",
}

// isExempt mengembalikan true bila request tidak perlu dibatasi.
func isExempt(c *gin.Context) bool {
	// Hanya pembacaan aset (GET/HEAD) yang dikecualikan. POST /uploads (unggah
	// berkas) tetap dibatasi agar tidak bisa disalahgunakan.
	if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
		return false
	}
	path := c.Request.URL.Path
	for _, p := range exemptPrefixes {
		if strings.HasPrefix(path, p) {
			return true
		}
	}
	return false
}

// RateLimitMiddleware membatasi jumlah request per IP (token bucket).
// Aset statis hasil unggahan dikecualikan — lihat `exemptPrefixes`.
func RateLimitMiddleware(rps float64, burst int) gin.HandlerFunc {
	var (
		mu      sync.Mutex
		clients = make(map[string]*clientLimiter)
	)

	// Bersihkan entri lama secara berkala agar map tidak membengkak
	go func() {
		for {
			time.Sleep(5 * time.Minute)
			mu.Lock()
			for ip, cl := range clients {
				if time.Since(cl.lastSeen) > 10*time.Minute {
					delete(clients, ip)
				}
			}
			mu.Unlock()
		}
	}()

	return func(c *gin.Context) {
		if isExempt(c) {
			c.Next()
			return
		}

		ip := c.ClientIP()

		mu.Lock()
		cl, exists := clients[ip]
		if !exists {
			cl = &clientLimiter{limiter: rate.NewLimiter(rate.Limit(rps), burst)}
			clients[ip] = cl
		}
		cl.lastSeen = time.Now()
		mu.Unlock()

		if !cl.limiter.Allow() {
			// Beri tahu klien berapa lama harus menunggu agar bisa mencoba
			// ulang secara otomatis alih-alih menampilkan error ke admin.
			// Penjaga rps <= 0: pembagian nol menghasilkan +Inf dan konversi
			// int(+Inf) di Go tidak terdefinisi.
			retryAfter := 1
			if rps > 0 {
				retryAfter = int(1/rps) + 1
			}
			c.Header("Retry-After", strconv.Itoa(retryAfter))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"success": false,
				"message": "Terlalu banyak permintaan, silakan coba lagi nanti",
			})
			return
		}

		c.Next()
	}
}
