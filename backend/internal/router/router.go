package router

import (
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/asisten"
	"github.com/tamalanreakec/silita-backend/internal/config"
	"github.com/tamalanreakec/silita-backend/internal/handler"
	"github.com/tamalanreakec/silita-backend/internal/jelita"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/mailer"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// Setup menginisialisasi router dan mendaftarkan semua route SILITA.
func Setup(cfg *config.Config, db *gorm.DB, eng *asisten.Engine, jeng *jelita.Engine) *gin.Engine {
	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.New()

	// Detail error internal (pesan driver/DB) tidak dibocorkan ke klien saat
	// production — hanya tercatat di log server.
	response.SetProduction(cfg.Env == "production")

	// Proxy tepercaya: secara bawaan Gin mempercayai SEMUA proxy sehingga
	// header X-Forwarded-For kiriman klien dipakai sebagai ClientIP. Itu
	// membuat rate limit per-IP bisa dilewati hanya dengan mengganti header.
	// Daftar proxy diambil dari konfigurasi (kosong = tidak ada proxy yang
	// dipercaya, ClientIP memakai alamat koneksi langsung).
	if err := r.SetTrustedProxies(cfg.TrustedProxies); err != nil {
		log.Printf("[SILITA] Daftar trusted proxy tidak valid (%v) — memakai alamat koneksi langsung", err)
		_ = r.SetTrustedProxies(nil)
	}

	// Middleware global
	r.Use(gin.Recovery())
	r.Use(middleware.LoggerMiddleware())
	r.Use(middleware.CORSMiddleware(cfg.AllowedOrigins))
	r.Use(middleware.RateLimitMiddleware(cfg.RateLimitRPS, cfg.RateLimitBurst))

	// Inisialisasi handler (modular per fitur)
	authHandler := handler.NewAuthHandler(db, cfg.JWTSecret, jeng)
	userHandler := handler.NewUserHandler(db)
	newsHandler := handler.NewNewsHandler(db)
	orgHandler := handler.NewOrgHandler(db)
	serviceHandler := handler.NewServiceHandler(db)
	settingHandler := handler.NewSettingHandler(db)
	activityHandler := handler.NewActivityHandler(db)
	mailerSvc := mailer.New(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPassword, cfg.SMTPFrom, cfg.SMTPFromName, cfg.MailEnabled())
	commentHandler := handler.NewCommentHandler(db, mailerSvc, cfg.PublicSiteURL)
	dashboardHandler := handler.NewDashboardHandler(db)
	uploadHandler := handler.NewUploadHandler(cfg.UploadsDir, cfg.PublicBaseURL)
	suratHandler := handler.NewSuratHandler(db, cfg.UploadsDir, cfg.PublicBaseURL)
	arsipHandler := handler.NewArsipHandler(db, cfg.UploadsDir)
	askiHandler := handler.NewAskiHandler(db, cfg.UploadsDir, cfg.PublicBaseURL)
	kepegawaianHandler := handler.NewKepegawaianHandler(db)
	notifHandler := handler.NewNotificationHandler(db)
	briefingHandler := handler.NewBriefingHandler(db, cfg.PublicBaseURL)
	nomorHandler := handler.NewNomorSuratHandler(db, cfg.UploadsDir)
	cutiHandler := handler.NewCutiHandler(db)
	assignHandler := handler.NewAssignmentHandler(db)
	supportHandler := handler.NewSupportTicketHandler(db)
	attendanceHandler := handler.NewAttendanceHandler(db)
	officeDocHandler := handler.NewOfficeDocumentHandler(db)
	publicSuratHandler := handler.NewPublicSuratHandler(db)
	asistenHandler := handler.NewAsistenHandler(db, eng)
	inboundSecret := cfg.JelitaWASecret
	if inboundSecret == "" {
		inboundSecret = cfg.WASecret
	}
	jelitaHandler := handler.NewJelitaHandler(db, jeng, inboundSecret)

	// Role yang boleh mengelola konten CMS website tamalanreakec
	contentRoles := []string{
		string(model.RoleSuperadmin),
		string(model.RoleAdminWebsite),
	}

	v1 := r.Group("/api/v1")
	{
		// Health check (publik)
		v1.GET("/health", func(c *gin.Context) {
			response.OK(c, "SILITA berjalan dengan baik", gin.H{
				"status":  "healthy",
				"service": "SILITA - Sistem Informasi Internal Lingkup Tamalanrea",
				"version": "0.1.0",
			})
		})

		// Sajikan berkas yang diunggah sebagai file statis publik.
		v1.Static("/uploads", cfg.UploadsDir)

		// Autentikasi (publik, dilindungi rate limit global)
		v1.POST("/auth/login", authHandler.Login)
		// Login dengan WhatsApp (OTP). Kode dikirim lewat gateway silita_wa.
		v1.GET("/auth/wa/status", authHandler.WAStatus)
		v1.POST("/auth/wa/start", authHandler.WAStart)
		v1.POST("/auth/wa/verify", authHandler.WAVerify)

		// Webhook pesan masuk dari gateway WhatsApp JELITA (internal).
		// Autentikasi memakai Bearer WA_SECRET, bukan JWT pengguna.
		v1.POST("/internal/jelita/wa", jelitaHandler.Inbound)

		// Komentar warga pada berita — publik (tanpa login).
		v1.GET("/public/news/:slug/comments", commentHandler.ListPublic)
		v1.POST("/public/news/:slug/comments", commentHandler.CreatePublic)

		// Konten publik yang dikelola dari SILITA (dibaca situs tamalanreakec)
		v1.GET("/public/settings/:key", settingHandler.GetPublic)

		// Kalender publik pekanan (tautan unik dari briefing) — tanpa login.
		// Menampilkan agenda & petugas; detail lengkap butuh login (mendorong
		// pengunjung masuk ke SILITA).
		v1.GET("/public/calendar/:token", briefingHandler.PublicCalendar)

		// Register surat publik (tanpa login) — keterbukaan informasi publik.
		// Berkas surat Rahasia/Terbatas dikecualikan di level handler.
		v1.GET("/public/surat-keluar", publicSuratHandler.SuratKeluar)
		v1.GET("/public/buku-surat", publicSuratHandler.BukuSurat)
		v1.GET("/public/surat-masuk", publicSuratHandler.SuratMasuk)
		v1.GET("/public/surat-masuk/:id", publicSuratHandler.SuratMasukDetail)
		v1.GET("/public/surat-years", publicSuratHandler.Years)

		// Route terproteksi — wajib login
		auth := v1.Group("")
		auth.Use(middleware.AuthRequired(cfg.JWTSecret, db))
		{
			auth.GET("/auth/me", authHandler.Me)
			auth.PUT("/auth/password", authHandler.ChangePassword)
			auth.PUT("/auth/profile", authHandler.UpdateProfile)
			auth.POST("/auth/logout", authHandler.Logout)

			// Dashboard — semua role yang login boleh melihat ringkasan
			auth.GET("/dashboard/stats", dashboardHandler.Stats)

			// Unggah gambar — tersedia untuk semua role yang login.
			auth.POST("/uploads", uploadHandler.Upload)

			// Template watermark — dibaca semua pengguna (untuk menerapkan
			// watermark saat memotret); disetel Superadmin lewat /settings/watermark.
			auth.GET("/watermark", settingHandler.GetWatermark)

			// Absensi Acara Kegiatan — foto lokasi ter-watermark. Semua pengguna
			// yang login boleh mengisi & melihat riwayatnya; Superadmin & Admin
			// Kepegawaian melihat seluruh catatan.
			auth.GET("/absensi", attendanceHandler.List)
			auth.POST("/absensi", attendanceHandler.Create)
			auth.DELETE("/absensi/:id", attendanceHandler.Delete)

			// Review Eviden Acara — konfirmasi "dibaca & valid" + kehadiran di
			// kalender. Khusus Superadmin & Admin Kepegawaian.
			absensiAdmin := auth.Group("")
			absensiAdmin.Use(middleware.RequireRoles(string(model.RoleSuperadmin), string(model.RoleAdminKepegawaian)))
			{
				absensiAdmin.POST("/absensi/:id/review", attendanceHandler.Review)
			}

			// Dokumen Kantor non-surat (SK, MoU, blanko) — semua pengguna yang
			// login dapat MELIHAT dokumen sesuai hak akses per role; pengelolaan
			// (tambah/edit/versi/hapus) khusus Admin Surat & Superadmin (di bawah).
			auth.GET("/dokumen-kantor", officeDocHandler.List)
			auth.GET("/dokumen-kantor/:id", officeDocHandler.Get)

			// Kalender Kegiatan Kecamatan — semua role yang login boleh MELIHAT.
			auth.GET("/activities", activityHandler.List)
			auth.GET("/activities/birthdays", activityHandler.Birthdays)
			auth.POST("/activities/suggestions", activityHandler.CreateSuggestion)

			// ===== Briefing Kegiatan (WhatsApp) =====
			// Kartu ringkasan briefing dapat dilihat semua staf yang login.
			auth.GET("/briefing/overview", briefingHandler.Overview)
			// Pesan siap-salin (mingguan, harian, ucapan ultah) — hanya
			// Superadmin, Admin Surat, dan Admin Kepegawaian.
			briefingRoles := []string{
				string(model.RoleSuperadmin),
				string(model.RoleAdminSurat),
				string(model.RoleAdminKepegawaian),
			}
			brief := auth.Group("")
			brief.Use(middleware.RequireRoles(briefingRoles...))
			{
				brief.GET("/briefing/messages", briefingHandler.Messages)
			}

			// Pengumuman & arahan briefing (riwayat dapat dilihat semua staf;
			// kelola hanya Superadmin & Admin Kepegawaian).
			auth.GET("/briefing/announcements", briefingHandler.ListAnnouncements)
			editBriefRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminKepegawaian)}
			briefEdit := auth.Group("")
			briefEdit.Use(middleware.RequireRoles(editBriefRoles...))
			{
				briefEdit.POST("/briefing/announcements", briefingHandler.CreateAnnouncement)
				briefEdit.PUT("/briefing/announcements/:id", briefingHandler.UpdateAnnouncement)
				briefEdit.DELETE("/briefing/announcements/:id", briefingHandler.DeleteAnnouncement)
			}

			// Penugasan dari surat masuk — Superadmin, Admin Kepegawaian, Atasan.
			assignRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminKepegawaian), string(model.RoleAtasan)}
			asg := auth.Group("")
			asg.Use(middleware.RequireRoles(assignRoles...))
			{
				asg.GET("/assignments", assignHandler.List)
				asg.GET("/assignments/staff", assignHandler.Staff)
				asg.POST("/assignments/:id/assign", assignHandler.Assign)
			}

			// ===== Buku Nomor Surat =====
			// Seluruh staf yang login boleh mengambil (reservasi) nomor surat
			// tanpa persetujuan, dan melihat Buku Nomor Surat lengkap.
			auth.GET("/nomor-surat", nomorHandler.List)
			auth.GET("/nomor-surat/years", nomorHandler.Years)
			auth.GET("/nomor-surat/options", nomorHandler.Options)
			auth.GET("/nomor-surat/next-suffix", nomorHandler.NextSuffix)
			// Export Buku Surat Keluar (.xlsx) mengikuti filter aktif.
			auth.GET("/nomor-surat-export", nomorHandler.Export)
			// Hapus permanen: pemilik nomor / superadmin (dicek di handler).
			auth.DELETE("/nomor-surat/:id/permanen", nomorHandler.DeletePermanent)
			auth.GET("/nomor-surat/:id", nomorHandler.Get)
			auth.POST("/nomor-surat/ambil", nomorHandler.Ambil)
			// Kelola (input manual, edit, batalkan) — Admin Surat & Superadmin.
			suratAdminRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminSurat)}
			nomorAdmin := auth.Group("")
			nomorAdmin.Use(middleware.RequireRoles(suratAdminRoles...))
			{
				nomorAdmin.POST("/nomor-surat/manual", nomorHandler.Manual)
				nomorAdmin.PUT("/nomor-surat/:id", nomorHandler.Update)
				nomorAdmin.DELETE("/nomor-surat/:id", nomorHandler.Void)
			}

			// ===== Cuti (semua pegawai mengajukan; Admin Kepegawaian mereview) =====
			auth.GET("/cuti/me", cutiHandler.MyRequests)
			auth.GET("/cuti/balance", cutiHandler.MyBalance)
			auth.GET("/cuti/types", cutiHandler.Types)
			auth.POST("/cuti", cutiHandler.Create)
			auth.GET("/cuti/:id", cutiHandler.Get)
			auth.POST("/cuti/:id/cancel", cutiHandler.Cancel)
			cutiAdminRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminKepegawaian)}
			cutiAdmin := auth.Group("")
			cutiAdmin.Use(middleware.RequireRoles(cutiAdminRoles...))
			{
				cutiAdmin.GET("/cuti", cutiHandler.ListAll)
				cutiAdmin.POST("/cuti/:id/review", cutiHandler.Review)
				cutiAdmin.PUT("/cuti-balance", cutiHandler.SetBalance)
			}

			calendarRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminSurat)}
			cal := auth.Group("")
			cal.Use(middleware.RequireRoles(calendarRoles...))
			{
				cal.POST("/activities", activityHandler.Create)
				cal.PUT("/activities/:id", activityHandler.Update)
				cal.DELETE("/activities/:id", activityHandler.Delete)
				cal.GET("/activities/suggestions", activityHandler.ListSuggestions)
				cal.PUT("/activities/suggestions/:id", activityHandler.UpdateSuggestion)
				cal.DELETE("/activities/suggestions/:id", activityHandler.DeleteSuggestion)
			}

			// ===== Tiket Support =====
			// Semua pengguna yang login boleh mengajukan & melihat tiketnya
			// sendiri; Superadmin melihat & menindaklanjuti seluruh tiket.
			auth.POST("/support/tickets", supportHandler.Create)
			auth.GET("/support/tickets", supportHandler.List)
			auth.GET("/support/tickets/:id", supportHandler.Get)
			supportAdmin := auth.Group("")
			supportAdmin.Use(middleware.RequireRoles(string(model.RoleSuperadmin)))
			{
				supportAdmin.PUT("/support/tickets/:id", supportHandler.Update)
				supportAdmin.DELETE("/support/tickets/:id", supportHandler.Delete)
			}

			// ===== Kepegawaian =====
			auth.GET("/kepegawaian/me", kepegawaianHandler.Me)
			auth.GET("/kepegawaian/kgb", kepegawaianHandler.MyKGB)
			auth.GET("/kepegawaian/kp", kepegawaianHandler.MyKP)
			auth.GET("/kepegawaian/pensiun", kepegawaianHandler.MyPensiun)

			kepegRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminKepegawaian)}
			kepeg := auth.Group("")
			kepeg.Use(middleware.RequireRoles(kepegRoles...))
			{
				kepeg.GET("/kepegawaian/employees", kepegawaianHandler.ListEmployees)
				kepeg.PUT("/kepegawaian/employees/:id/kgb", kepegawaianHandler.SetKGB)
				kepeg.GET("/kepegawaian/kp/employees", kepegawaianHandler.ListKP)
				kepeg.GET("/kepegawaian/pensiun/employees", kepegawaianHandler.ListPensiun)
			}

			// ===== Notifikasi internal =====
			auth.GET("/notifications", notifHandler.List)
			auth.GET("/notifications/unread-count", notifHandler.UnreadCount)
			auth.POST("/notifications/:id/read", notifHandler.MarkRead)
			auth.POST("/notifications/read-all", notifHandler.MarkAllRead)

			notifAdmin := auth.Group("")
			notifAdmin.Use(middleware.RequireRoles(kepegRoles...))
			{
				notifAdmin.POST("/notifications", notifHandler.Create)
				notifAdmin.GET("/notifications/manage", notifHandler.ManageList)
				notifAdmin.DELETE("/notifications/:id", notifHandler.Delete)
			}

			// ===== CMS Website Tamalanrea (superadmin & admin_website) =====
			cms := auth.Group("")
			cms.Use(middleware.RequireRoles(contentRoles...))
			{
				cms.GET("/news", newsHandler.List)
				cms.GET("/news/:id", newsHandler.Get)
				cms.POST("/news", newsHandler.Create)
				cms.PUT("/news/:id", newsHandler.Update)
				cms.DELETE("/news/:id", newsHandler.Delete)

				cms.GET("/organization", orgHandler.List)
				cms.GET("/organization/tree", orgHandler.Tree)
				cms.POST("/organization", orgHandler.Create)
				cms.PUT("/organization/:id", orgHandler.Update)
				cms.DELETE("/organization/:id", orgHandler.Delete)

				cms.GET("/services", serviceHandler.ListCategories)
				cms.POST("/services/categories", serviceHandler.CreateCategory)
				cms.PUT("/services/categories/:id", serviceHandler.UpdateCategory)
				cms.DELETE("/services/categories/:id", serviceHandler.DeleteCategory)
				cms.POST("/services/items", serviceHandler.CreateItem)
				cms.PUT("/services/items/:id", serviceHandler.UpdateItem)
				cms.DELETE("/services/items/:id", serviceHandler.DeleteItem)

				cms.GET("/settings/:key", settingHandler.Get)
				cms.PUT("/settings/:key", settingHandler.Update)

				cms.GET("/comments", commentHandler.ListAll)
				cms.PUT("/comments/:id/reply", commentHandler.Reply)
				cms.DELETE("/comments/:id", commentHandler.Delete)
			}

			// ===== Buku Surat: MEMBACA terbuka untuk seluruh pegawai =====
			//
			// Buku Surat adalah register naskah dinas kecamatan — daftar surat
			// masuk & keluar beserta nomor, perihal, dan status kearsipannya.
			// Seluruh pegawai yang sudah login boleh MEMBACANYA: mereka memang
			// perlu menelusuri surat yang menyangkut pekerjaannya tanpa harus
			// menitip ke petugas kearsipan.
			//
			// Yang tetap dibatasi adalah MENGUBAH isinya (lihat grup di bawah):
			// pencatatan surat masuk, penyuntingan, dan penghapusan. Jadi
			// batasnya "siapa yang boleh mencatat", bukan "siapa yang boleh
			// melihat" — dan bukan pula "siapa yang boleh mengunggah berkas".
			//
			// Catatan kerahasiaan: daftar ini hanya terbuka di balik login
			// (pegawai kecamatan). Halaman publik tanpa login punya endpoint
			// tersendiri di /public/* yang menyensor naskah Rahasia/Terbatas.
			auth.GET("/surat", suratHandler.List)
			auth.GET("/surat/:id", suratHandler.Get)
			auth.GET("/surat-export", suratHandler.Export)

			// Unggah & rekognisi BERKAS naskah — terbuka untuk seluruh pegawai.
			//
			// PERNAH JADI BUG: kedua endpoint ini dulu ikut dibatasi peran
			// Kearsipan, padahal Registrasi Surat Keluar terbuka untuk semua
			// peran (lihat auth.POST "/nomor-surat/ambil") DAN form-nya
			// MEWAJIBKAN berkas surat diunggah. Akibatnya pegawai non-Kearsipan
			// menemui jalan buntu: unggahan ditolak 403, berkas wajib tidak
			// pernah terlampir, sehingga nomor surat keluar tidak bisa
			// diregistrasi sama sekali.
			//
			// Keduanya hanya MENYIMPAN BERKAS dan membaca isinya; tidak satu pun
			// menulis baris surat ke basis data — pencatatan surat masuk tetap
			// dibatasi peran Kearsipan pada grup di bawah. Batas ukuran & daftar
			// format tetap berlaku (lihat simpanBerkasNaskah).
			auth.POST("/surat-parse", suratHandler.ParseUpload)
			auth.POST("/surat-upload", suratHandler.UploadOnly)

			// Pohon penempatan pegawai (Unit Kerja → Bagian/Seksi → Staf).
			// Dipakai dua form: Disposisi Surat Masuk (peran Kearsipan) DAN
			// Unit Pengelola pada Registrasi Surat Keluar (semua peran). Karena
			// dulu dibatasi peran Kearsipan, pilihan Bagian/Seksi pada form
			// surat keluar tampil KOSONG bagi pegawai lain — hook-nya menelan
			// galat 403 dan mengembalikan daftar hampa tanpa pesan apa pun.
			// Isinya nama & penempatan pegawai aktif, setara data yang sudah
			// terbuka di Briefing dan Aktivitas.
			auth.GET("/surat-disposisi-options", suratHandler.DisposisiOptions)
			// Daftar kategori dipakai filter Buku Surat — ikut terbuka agar
			// penyaringnya tidak kosong bagi pegawai non-kearsipan.
			auth.GET("/surat-kategori", suratHandler.ListKategori)

			// ===== Kearsipan (superadmin & admin_surat) — MENGUBAH data =====
			suratRoles := []string{string(model.RoleSuperadmin), string(model.RoleAdminSurat)}
			srt := auth.Group("")
			srt.Use(middleware.RequireRoles(suratRoles...))
			{
				srt.POST("/surat", suratHandler.Create)
				srt.PUT("/surat/:id", suratHandler.Update)
				srt.DELETE("/surat/:id", suratHandler.Delete)

				// Dokumen Kantor non-surat — pengelolaan (Admin Surat/Superadmin).
				srt.POST("/dokumen-kantor", officeDocHandler.Create)
				srt.PUT("/dokumen-kantor/:id", officeDocHandler.Update)
				srt.POST("/dokumen-kantor/:id/versi", officeDocHandler.AddVersion)
				srt.DELETE("/dokumen-kantor/:id", officeDocHandler.Delete)

				srt.POST("/surat-kategori", suratHandler.CreateKategori)
				srt.PUT("/surat-kategori/:id", suratHandler.UpdateKategori)
				srt.DELETE("/surat-kategori/:id", suratHandler.DeleteKategori)

				// ===== Kearsipan (daur hidup arsip dinamis) =====
				srt.GET("/arsip", arsipHandler.List)
				srt.GET("/arsip-summary", arsipHandler.Summary)
				srt.GET("/arsip-due", arsipHandler.ListDue)
				srt.GET("/arsip-options", arsipHandler.Options)
				srt.POST("/arsip/:id/status", arsipHandler.SetStatus)
				srt.POST("/arsip-status-batch", arsipHandler.SetStatusBatch)
				srt.GET("/arsip/:id/log", arsipHandler.Log)
				srt.DELETE("/arsip/:id/file", arsipHandler.RemoveFile)
				srt.GET("/arsip-export", arsipHandler.Export)

				// ===== Audit Kearsipan (ASKI) — Unit Pengolah & Unit Kearsipan =====
				// Instrumen bersifat statis; sisanya menyunting dokumen audit.
				srt.GET("/aski-instrumen", askiHandler.Instrumen)
				srt.GET("/aski-lingkup", askiHandler.Lingkup)
				srt.GET("/aski", askiHandler.List)
				srt.POST("/aski", askiHandler.Create)
				srt.GET("/aski/:id", askiHandler.Get)
				srt.PUT("/aski/:id", askiHandler.Update)
				srt.DELETE("/aski/:id", askiHandler.Delete)
				srt.POST("/aski/:id/status", askiHandler.SetStatus)
				srt.PUT("/aski/:id/jawaban", askiHandler.SimpanJawaban)
				// Rekognisi otomatis dari data persuratan & kearsipan SILITA.
				srt.GET("/aski/:id/rekognisi", askiHandler.Rekognisi)
				srt.POST("/aski/:id/rekognisi/terapkan", askiHandler.TerapkanRekognisi)
				// Bukti dukung — memakai ulang pipeline unggah & rekognisi surat.
				srt.POST("/aski-bukti-parse", askiHandler.ParseBukti)
				srt.POST("/aski/:id/bukti", askiHandler.TambahBukti)
				srt.PUT("/aski-bukti/:buktiID", askiHandler.UbahBukti)
				srt.DELETE("/aski-bukti/:buktiID", askiHandler.HapusBukti)
				// Laporan lengkap (.xlsx): Ringkasan, Data Umum, Lembar Kerja,
				// Risalah, dan Rekapitulasi Nilai.
				srt.GET("/aski/:id/export", askiHandler.Export)
				// Formulir resmi ANRI (FORM ASKI PEMDA UP/UK 2025) apa adanya,
				// terisi — format yang dipakai tim kearsipan ("Model Lama").
				srt.GET("/aski/:id/export-model-lama", askiHandler.ExportModelLama)

				srt.GET("/arsip-klasifikasi", arsipHandler.ListKlasifikasi)
				srt.POST("/arsip-klasifikasi", arsipHandler.CreateKlasifikasi)
				srt.DELETE("/arsip-klasifikasi/:id", arsipHandler.DeleteKlasifikasi)
			}

			// ===== Asisten Notifikasi (khusus Superadmin) =====
			// Tautkan WhatsApp, penerima (grup & pribadi), Srikandi & Lontara+.
			asst := auth.Group("/asisten")
			asst.Use(middleware.RequireRoles(string(model.RoleSuperadmin)))
			{
				asst.GET("", asistenHandler.Overview)
				asst.PUT("/config", asistenHandler.UpdateConfig)
				asst.GET("/wa/status", asistenHandler.WAStatus)
				asst.POST("/wa/connect", asistenHandler.WAConnect)
				asst.POST("/wa/pair", asistenHandler.WAPair)
				asst.POST("/wa/logout", asistenHandler.WALogout)
				asst.GET("/wa/groups", asistenHandler.WAGroups)
				asst.POST("/penerima", asistenHandler.CreatePenerima)
				asst.PUT("/penerima/:id", asistenHandler.UpdatePenerima)
				asst.DELETE("/penerima/:id", asistenHandler.DeletePenerima)
				asst.POST("/penerima/:id/uji", asistenHandler.TestPenerima)
				asst.POST("/srikandi/sambung", asistenHandler.SrikandiSambung)
				asst.POST("/srikandi/putus", asistenHandler.SrikandiPutus)
				asst.POST("/srikandi/periksa", asistenHandler.SrikandiPeriksa)
				asst.PUT("/lontara", asistenHandler.LontaraAkun)
				asst.POST("/lontara/periksa", asistenHandler.LontaraPeriksa)
				asst.GET("/lontara/tiket", asistenHandler.LontaraTiket)
				asst.POST("/lontara/putus", asistenHandler.LontaraPutus)
				asst.POST("/kirim", asistenHandler.KirimSekarang)
				asst.POST("/pratinjau", asistenHandler.Pratinjau)
				asst.GET("/log", asistenHandler.Riwayat)
				asst.GET("/kabar", asistenHandler.Kabar)
			}

			// ===== Asisten JELITA (khusus Superadmin) =====
			// Bot WhatsApp layanan publik: basis pengetahuan, AI, percakapan,
			// uji coba, dan penautan nomor.
			jel := auth.Group("/jelita")
			jel.Use(middleware.RequireRoles(string(model.RoleSuperadmin)))
			{
				jel.GET("", jelitaHandler.Overview)
				jel.PUT("/config", jelitaHandler.UpdateConfig)
				jel.PUT("/ai", jelitaHandler.SaveAI)
				jel.POST("/ai/test", jelitaHandler.TestAI)
				jel.GET("/kb", jelitaHandler.GetKB)
				jel.POST("/topik", jelitaHandler.CreateTopik)
				jel.PUT("/topik/:slug", jelitaHandler.UpdateTopik)
				jel.DELETE("/topik/:slug", jelitaHandler.DeleteTopik)
				jel.POST("/menu", jelitaHandler.CreateMenu)
				jel.PUT("/menu/:slug", jelitaHandler.UpdateMenu)
				jel.GET("/percakapan", jelitaHandler.Chats)
				jel.GET("/percakapan/:chatID", jelitaHandler.Conversation)
				jel.POST("/percakapan/:chatID/mode", jelitaHandler.ChatMode)
				jel.POST("/percakapan/:chatID/kirim", jelitaHandler.SendManual)
				jel.POST("/uji", jelitaHandler.Simulate)
				jel.GET("/wa/status", jelitaHandler.WAStatus)
				jel.POST("/wa/connect", jelitaHandler.WAConnect)
				jel.POST("/wa/pair", jelitaHandler.WAPair)
				jel.POST("/wa/logout", jelitaHandler.WALogout)
			}

			// ===== Manajemen pengguna (khusus superadmin) =====
			admin := auth.Group("")
			admin.Use(middleware.RequireRoles(string(model.RoleSuperadmin)))
			{
				admin.GET("/surat-kategori-pending", suratHandler.ListKategoriPending)
				admin.POST("/surat-kategori/:id/approve", suratHandler.ApproveKategori)

				admin.GET("/users", userHandler.List)
				admin.GET("/users/filters", userHandler.FilterOptions)
				admin.GET("/users/:id", userHandler.Get)
				admin.POST("/users", userHandler.Create)
				admin.PUT("/users/:id", userHandler.Update)
				admin.POST("/users/:id/active", userHandler.SetActive)
				admin.POST("/users/:id/reset-password", userHandler.ResetPassword)
				admin.DELETE("/users/:id", userHandler.Delete)
			}
		}
	}

	// Handle 404
	r.NoRoute(func(c *gin.Context) {
		response.Error(c, http.StatusNotFound,
			"Halaman tidak ditemukan",
			"route yang diminta tidak tersedia",
		)
	})

	return r
}
