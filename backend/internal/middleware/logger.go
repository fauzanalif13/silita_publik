package middleware

import (
	"log"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// LoggerMiddleware mencatat setiap request: method, path, status, durasi, dan
// alamat IP klien.
//
// IP klien sengaja ikut dicatat karena nilai itulah yang dipakai rate limiter.
// Bila setelah deploy seluruh baris log menampilkan IP yang sama (mis. alamat
// gateway/CDN), berarti daftar TRUSTED_PROXIES belum mencakup proxy terdepan —
// akibatnya semua pengguna berbagi satu kuota rate limit dan mudah kena 429.
//
// Middleware ini juga menuliskan galat yang dikumpulkan handler lewat
// c.Error(). Sejak detail error internal disembunyikan dari respons pada mode
// production, log inilah SATU-SATUNYA tempat pesan asli dari database/driver
// masih terbaca — tanpa ini, kegagalan 5xx di production tidak meninggalkan
// jejak apa pun untuk ditelusuri.
func LoggerMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		path := c.Request.URL.Path
		if raw := c.Request.URL.RawQuery; raw != "" {
			path += "?" + raw
		}

		c.Next()

		status := c.Writer.Status()
		log.Printf("[SILITA] %s %s → %d (%v) ip=%s",
			c.Request.Method, path, status, time.Since(start), c.ClientIP())

		if len(c.Errors) > 0 {
			var b strings.Builder
			for i, e := range c.Errors {
				if i > 0 {
					b.WriteString(" | ")
				}
				b.WriteString(e.Error())
			}
			log.Printf("[SILITA] ↳ galat %s %s: %s", c.Request.Method, path, b.String())
		}
	}
}
