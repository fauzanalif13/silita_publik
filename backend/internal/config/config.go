package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

// Config menyimpan semua konfigurasi aplikasi SILITA
type Config struct {
	// Server
	Port string
	Env  string

	// Database (PostgreSQL) — database yang SAMA dengan tamalanreakec_web,
	// sehingga perubahan konten (berita, organisasi, dll.) langsung tampil
	// di website publik Kecamatan Tamalanrea.
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string

	// Auth
	JWTSecret string
	// Kata sandi awal akun bawaan (hanya dipakai saat seeding pertama kali)
	SeedSuperadminPassword   string
	SeedAdminWebsitePassword string

	// CORS
	AllowedOrigins []string

	// Rate limiting
	RateLimitRPS   float64
	RateLimitBurst int

	// Proxy tepercaya (CIDR/IP) untuk membaca X-Forwarded-For. Kosong berarti
	// TIDAK ada proxy yang dipercaya — ClientIP memakai alamat koneksi
	// langsung, sehingga rate limit tidak bisa dilewati dengan memalsukan
	// header. Isi dengan alamat reverse proxy/nginx bila ada, mis.
	// TRUSTED_PROXIES="172.16.0.0/12,10.0.0.0/8".
	TrustedProxies []string

	// Upload berkas (foto struktur organisasi, gambar berita, dll.)
	UploadsDir    string // direktori penyimpanan di server (butuh volume persisten)
	PublicBaseURL string // dipakai membangun URL absolut hasil unggahan

	// SMTP — notifikasi email balasan komentar warga (opsional; bila kosong,
	// pengiriman email dilewati secara aman/no-op).
	SMTPHost     string
	SMTPPort     string
	SMTPUser     string
	SMTPPassword string
	SMTPFrom     string
	SMTPFromName string
	// URL situs publik untuk menyusun tautan berita pada email notifikasi.
	PublicSiteURL string

	// Asisten Notifikasi — gateway WhatsApp (layanan silita_wa, folder wa/).
	// Kosong = fitur kirim WhatsApp nonaktif (dashboard tetap bisa dibuka).
	WAURL    string
	WASecret string
	// Gateway khusus JELITA (opsional). Bila diisi, JELITA memakai nomor
	// WhatsApp terpisah dari Asisten Notifikasi; bila kosong, memakai WAURL &
	// WASecret yang sama (satu nomor untuk keduanya).
	JelitaWAURL    string
	JelitaWASecret string
	// Kunci enkripsi rahasia asisten (token Srikandi, sandi Lontara+, kunci AI).
	// Kosong → diturunkan dari JWT_SECRET (lihat internal/asisten/secret.go).
	AsistenKey string
}

// MailEnabled menandakan konfigurasi SMTP tersedia sehingga email bisa dikirim.
func (c *Config) MailEnabled() bool {
	return c.SMTPHost != "" && c.SMTPFrom != ""
}

// Load membaca konfigurasi dari environment variables
func Load() *Config {
	cfg := &Config{
		Port: getEnv("PORT", "8081"),
		Env:  getEnv("APP_ENV", "development"),

		DBHost:     getEnv("DB_HOST", "localhost"),
		DBPort:     getEnv("DB_PORT", "5432"),
		DBUser:     getEnv("DB_USER", "postgres"),
		DBPassword: getEnv("DB_PASSWORD", "postgres"),
		DBName:     getEnv("DB_NAME", "tamalanrea"),
		DBSSLMode:  getEnv("DB_SSLMODE", "disable"),

		JWTSecret:                getEnv("JWT_SECRET", ""),
		SeedSuperadminPassword:   getEnv("SEED_SUPERADMIN_PASSWORD", ""),
		SeedAdminWebsitePassword: getEnv("SEED_ADMINWEB_PASSWORD", ""),

		AllowedOrigins: getEnvList("ALLOWED_ORIGINS", []string{
			"http://localhost:5173",
			"http://localhost:3000",
			"https://silita.tamalanreakec.makassarkota.go.id",
			"https://tamalanreakec.makassarkota.go.id",
		}),

		// Burst dinaikkan dari 20 → 40: satu layar dashboard SILITA dapat
		// memicu belasan request sekaligus (statistik, notifikasi, daftar), dan
		// alur unggah galeri berita menambah beberapa POST beruntun. Burst 20
		// terlalu ketat sehingga unggahan gambar ke-4/ke-5 sempat ditolak 429.
		RateLimitRPS:   getEnvFloat("RATE_LIMIT_RPS", 10),
		RateLimitBurst: getEnvInt("RATE_LIMIT_BURST", 40),

		// Bawaan: docker bridge & jaringan privat tempat nginx berjalan.
		TrustedProxies: getEnvList("TRUSTED_PROXIES", []string{
			"127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16",
		}),

		UploadsDir:    getEnv("UPLOADS_DIR", "/app/uploads"),
		PublicBaseURL: getEnv("PUBLIC_BASE_URL", "https://silita.tamalanreakec.makassarkota.go.id"),

		SMTPHost:      getEnv("SMTP_HOST", ""),
		SMTPPort:      getEnv("SMTP_PORT", "587"),
		SMTPUser:      getEnv("SMTP_USER", ""),
		SMTPPassword:  getEnv("SMTP_PASSWORD", ""),
		SMTPFrom:      getEnv("SMTP_FROM", ""),
		SMTPFromName:  getEnv("SMTP_FROM_NAME", "Kecamatan Tamalanrea"),
		PublicSiteURL: getEnv("PUBLIC_SITE_URL", "https://tamalanreakec.makassarkota.go.id"),

		WAURL:          getEnv("WA_URL", ""),
		WASecret:       getEnv("WA_SECRET", ""),
		JelitaWAURL:    getEnv("JELITA_WA_URL", ""),
		JelitaWASecret: getEnv("JELITA_WA_SECRET", ""),
		AsistenKey:     getEnv("ASISTEN_KEY", ""),
	}

	return cfg
}

// DatabaseDSN menyusun connection string PostgreSQL
func (c *Config) DatabaseDSN() string {
	return fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s TimeZone=Asia/Makassar",
		c.DBHost, c.DBPort, c.DBUser, c.DBPassword, c.DBName, c.DBSSLMode,
	)
}

func getEnv(key, defaultValue string) string {
	if value, exists := os.LookupEnv(key); exists && value != "" {
		return value
	}
	return defaultValue
}

func getEnvList(key string, defaultValue []string) []string {
	if value, exists := os.LookupEnv(key); exists && value != "" {
		parts := strings.Split(value, ",")
		out := make([]string, 0, len(parts))
		for _, p := range parts {
			if trimmed := strings.TrimSpace(p); trimmed != "" {
				out = append(out, trimmed)
			}
		}
		if len(out) > 0 {
			return out
		}
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value, exists := os.LookupEnv(key); exists {
		if parsed, err := strconv.Atoi(value); err == nil {
			return parsed
		}
	}
	return defaultValue
}

func getEnvFloat(key string, defaultValue float64) float64 {
	if value, exists := os.LookupEnv(key); exists {
		if parsed, err := strconv.ParseFloat(value, 64); err == nil {
			return parsed
		}
	}
	return defaultValue
}
