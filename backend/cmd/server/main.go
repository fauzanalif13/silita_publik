package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"log"

	"github.com/tamalanreakec/silita-backend/internal/asisten"
	"github.com/tamalanreakec/silita-backend/internal/config"
	"github.com/tamalanreakec/silita-backend/internal/database"
	"github.com/tamalanreakec/silita-backend/internal/jelita"
	"github.com/tamalanreakec/silita-backend/internal/router"
)

func main() {
	// 1. Muat konfigurasi dari environment
	cfg := config.Load()

	// JWT secret wajib di production; di development dibuatkan secret acak
	// (sesi gugur saat server restart — aman untuk pengembangan lokal).
	if cfg.JWTSecret == "" {
		if cfg.Env == "production" {
			log.Fatal("[SILITA] JWT_SECRET wajib di-set pada environment production")
		}
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err != nil {
			log.Fatalf("[SILITA] Gagal membuat secret acak: %v", err)
		}
		cfg.JWTSecret = hex.EncodeToString(buf)
		log.Println("[SILITA] JWT_SECRET tidak di-set — memakai secret acak (development)")
	}

	// 2. Koneksi ke PostgreSQL (database yang sama dengan tamalanreakec_web)
	db, err := database.Connect(cfg)
	if err != nil {
		log.Fatalf("[SILITA] %v", err)
	}

	// 3. Auto-migration & seeding data awal
	if err := database.Migrate(db); err != nil {
		log.Fatalf("[SILITA] Gagal migrasi database: %v", err)
	}
	if err := database.Seed(db, cfg); err != nil {
		log.Fatalf("[SILITA] Gagal seeding data awal: %v", err)
	}

	// 4. Pembersih berkala token logout yang sudah kedaluwarsa
	database.StartTokenJanitor(db)

	// 5. Asisten Notifikasi: pantau Srikandi & Lontara+, kabari lewat WhatsApp.
	//    Rahasia dienkripsi dengan ASISTEN_KEY (bawaan: turunan JWT_SECRET).
	boxKey := cfg.AsistenKey
	if boxKey == "" {
		boxKey = "jwt:" + cfg.JWTSecret
	}
	box, err := asisten.NewBox(boxKey)
	if err != nil {
		log.Fatalf("[SILITA] Kunci asisten tidak valid: %v", err)
	}
	wa := asisten.NewWA(cfg.WAURL, cfg.WASecret)
	eng := asisten.NewEngine(db, box, wa, cfg.UploadsDir, cfg.PublicBaseURL)
	eng.Start(context.Background())

	// 6. Asisten JELITA: bot WhatsApp layanan publik (pengganti n8n).
	//    Memakai gateway WhatsApp yang sama, kecuali JELITA_WA_URL diisi untuk
	//    nomor terpisah. Pesan masuk diteruskan gateway ke webhook internal.
	jwaURL, jwaSecret := cfg.JelitaWAURL, cfg.JelitaWASecret
	if jwaURL == "" {
		jwaURL = cfg.WAURL
	}
	if jwaSecret == "" {
		jwaSecret = cfg.WASecret
	}
	jeng := jelita.NewEngine(db, box, asisten.NewWA(jwaURL, jwaSecret), cfg.JWTSecret)
	jeng.Start(context.Background())
	if cfg.WAURL == "" {
		log.Println("[SILITA] WA_URL kosong — Asisten Notifikasi & JELITA berjalan tanpa WhatsApp")
	}

	// 7. Jalankan HTTP server
	r := router.Setup(cfg, db, eng, jeng)
	log.Printf("[SILITA] Server berjalan di port %s (env: %s)", cfg.Port, cfg.Env)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatalf("[SILITA] Server berhenti: %v", err)
	}
}
