package database

import (
	"fmt"
	"log"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/config"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Connect membuka koneksi ke PostgreSQL (database yang sama dengan
// tamalanreakec_web) dan mengonfigurasi connection pool.
func Connect(cfg *config.Config) (*gorm.DB, error) {
	logLevel := logger.Warn
	if cfg.Env == "development" {
		logLevel = logger.Info
	}

	db, err := gorm.Open(postgres.Open(cfg.DatabaseDSN()), &gorm.Config{
		Logger: logger.Default.LogMode(logLevel),
	})
	if err != nil {
		return nil, fmt.Errorf("gagal terhubung ke PostgreSQL: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("gagal mengambil handle database: %w", err)
	}
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(5)
	sqlDB.SetConnMaxLifetime(5 * time.Minute)

	log.Println("[SILITA] Berhasil terhubung ke PostgreSQL")
	return db, nil
}

// Migrate menjalankan auto-migration untuk semua entitas SILITA.
func Migrate(db *gorm.DB) error {
	if err := db.AutoMigrate(
		&model.User{},
		&model.EmployeeProfile{},
		&model.News{},
		&model.Organization{},
		&model.ServiceCategory{},
		&model.ServiceItem{},
		&model.SiteSetting{},
		&model.Activity{},
		&model.CalendarSuggestion{},
		&model.Comment{},
		&model.BlacklistedToken{},
		&model.Surat{},
		&model.SuratKategori{},
		&model.SuratKategoriKeyword{},
		&model.Notification{},
		&model.NotificationRead{},
		&model.CalendarShareToken{},
		&model.LetterNumber{},
		&model.LetterNumberCounter{},
		&model.LeaveRequest{},
		&model.LeaveBalance{},
		&model.TaskAssignment{},
		&model.BriefingAnnouncement{},
		&model.SupportTicket{},
		&model.ArsipKlasifikasi{},
		&model.ArsipLog{},
		&model.AskiAudit{},
		&model.AskiJawaban{},
		&model.AskiBukti{},
		&model.Attendance{},
		&model.OfficeDocument{},
		&model.OfficeDocumentVersion{},
		&model.AsistenSetting{},
		&model.AsistenPenerima{},
		&model.AsistenItem{},
		&model.AsistenLog{},
		&model.AsistenKabar{},
		// Asisten JELITA (bot WhatsApp layanan publik) + login OTP WhatsApp.
		&model.JelitaSetting{},
		&model.JelitaKB{},
		&model.JelitaChat{},
		&model.JelitaMessage{},
		&model.JelitaLog{},
		&model.WALoginChallenge{},
	); err != nil {
		return err
	}

	// Indeks unik lama (year, seq) digantikan (year, seq, seq_suffix) agar nomor
	// dengan sisipan huruf (mis. 315a) dapat berdampingan dengan 315. Aman
	// dijalankan berulang.
	db.Exec("DROP INDEX IF EXISTS idx_letter_year_seq")

	// Surat yang tercipta sebelum kolom daur hidup arsip ada bisa berstatus
	// NULL/kosong. Baris seperti itu tak pernah muncul di tab mana pun pada
	// menu Arsip & Penyusutan DAN tidak terhitung pada butir Audit Kearsipan
	// yang menyaring status_arsip — jadi arsipnya seolah lenyap. Aman
	// dijalankan berulang.
	db.Exec("UPDATE surat SET status_arsip = 'aktif' WHERE status_arsip IS NULL OR status_arsip = ''")

	// Bukti dukung Audit Kearsipan yang tercipta sebelum jenisnya dibedakan
	// (berkas/tautan/catatan) semuanya berupa berkas unggahan.
	db.Exec("UPDATE aski_bukti SET jenis = 'berkas' WHERE jenis IS NULL OR jenis = ''")

	// Kolom baru "dijeda" (Asisten Notifikasi) ditambahkan tanpa tag default
	// sesuai konvensi model, sehingga baris lama bernilai NULL. Isi false agar
	// pemindaian bool aman dan status lama tetap "aktif". Aman dijalankan
	// berulang.
	db.Exec("UPDATE silita_asisten_settings SET dijeda = false WHERE dijeda IS NULL")
	// Fitur daftar otomatis surat Srikandi dinyalakan untuk baris lama (baru
	// ditambahkan), sesuai permintaan: surat baru langsung teregister.
	db.Exec("UPDATE silita_asisten_settings SET srikandi_auto_daftar = true WHERE srikandi_auto_daftar IS NULL")

	// Nama kolom lama yang salah dari strategi penamaan GORM (AIProvider →
	// a_iprovider). Model kini memakai tag column eksplisit ai_provider.
	// Aman dijalankan berulang; membuang kolom yatim bila sempat tercipta.
	db.Exec("ALTER TABLE silita_jelita_settings DROP COLUMN IF EXISTS a_iprovider")
	return nil
}

// StartTokenJanitor menghapus token logout yang sudah kedaluwarsa secara
// berkala. Tanpa ini tabel blacklist tumbuh selamanya, padahal setiap request
// terautentikasi melakukan satu query ke tabel tersebut — makin besar tabelnya,
// makin lambat SELURUH API. Token yang sudah lewat masa berlakunya tidak perlu
// disimpan karena validasi `exp` pada JWT sudah menolaknya.
func StartTokenJanitor(db *gorm.DB) {
	purge := func() {
		if err := db.Where("expires_at < ?", time.Now()).
			Delete(&model.BlacklistedToken{}).Error; err != nil {
			log.Printf("[SILITA] Gagal membersihkan token kedaluwarsa: %v", err)
		}
	}
	purge() // sekali saat boot
	go func() {
		ticker := time.NewTicker(6 * time.Hour)
		defer ticker.Stop()
		for range ticker.C {
			purge()
		}
	}()
}
