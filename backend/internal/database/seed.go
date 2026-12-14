package database

import (
	"encoding/json"
	"errors"
	"log"

	"strings"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/config"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/penempatan"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Seed mengisi data awal bila tabel masih kosong (idempotent).
func Seed(db *gorm.DB, cfg *config.Config) error {
	if err := seedUsers(db, cfg); err != nil {
		return err
	}
	// Isi kolom Roles untuk akun lama (migrasi single-role → multi-role).
	if err := backfillRoles(db); err != nil {
		return err
	}
	// Impor seluruh pegawai kecamatan + sinkronkan akun superadmin.
	if err := seedEmployees(db); err != nil {
		return err
	}
	// Lengkapi tanggal lahir ISO yang kosong (kompatibilitas DB lama).
	if err := backfillBirthISO(db); err != nil {
		return err
	}
	// Sinkronkan ulang tahun seluruh pegawai ke Kalender Kegiatan.
	if err := seedBirthdays(db); err != nil {
		return err
	}
	// Sematkan info (jabatan/unit/seksi/atasan) pada ulang tahun lama.
	if err := backfillBirthdayMeta(db); err != nil {
		return err
	}
	// Sinkronkan hari libur nasional & peringatan (tahun ini s/d 3 tahun ke depan).
	if err := SyncHolidays(db); err != nil {
		return err
	}
	if err := seedSettings(db); err != nil {
		return err
	}
	// Isi setting `kelurahan` dengan 8 Kantor Kelurahan bila belum ada/kosong,
	// agar dashboard SILITA sinkron dengan konten landing page.
	if err := seedKelurahanOffices(db); err != nil {
		return err
	}
	// Pindahkan direktori Bank Sampah dari `pemilahan_sampah` ke settingnya
	// sendiri. Harus berjalan SEBELUM admin menyentuh CMS — lihat catatan pada
	// fungsinya.
	if err := migrateBankSampahSetting(db); err != nil {
		return err
	}
	if err := seedServices(db); err != nil {
		return err
	}
	if err := seedLurah(db); err != nil {
		return err
	}
	if err := seedSuratKategori(db); err != nil {
		return err
	}
	if err := seedArsipKlasifikasi(db); err != nil {
		return err
	}
	if err := fixPenempatanPegawai(db); err != nil {
		return err
	}
	return nil
}

// fixPenempatanPegawai menyelaraskan Origin (unit kerja) & Section (Bagian/Seksi)
// profil pegawai dari unit kerja + jabatan (paket internal/penempatan).
// Idempotent. Bila pegawai memiliki work_unit — sumber kebenaran — Origin &
// Section SELALU diselaraskan ke hasil derivasi agar seluruh pegawai
// terekognisi konsisten pada pohon Disposisi; bila work_unit kosong, hanya
// nilai yang masih kosong yang dilengkapi (isian admin tidak dihapus).
// Dijalankan setiap boot agar pegawai baru otomatis ter-assign ke bagian/seksinya.
func fixPenempatanPegawai(db *gorm.DB) error {
	type row struct {
		UserID   int
		WorkUnit string
		Origin   string
		Section  string
		JobTitle string
		Position string
	}
	var rows []row
	if err := db.Table("silita_employee_profiles AS p").
		Select("p.user_id, p.work_unit, p.origin, p.section, p.job_title, u.position").
		Joins("JOIN silita_users AS u ON u.id = p.user_id").
		Scan(&rows).Error; err != nil {
		return err
	}
	fixed := 0
	for _, r := range rows {
		origin, section := penempatan.Derive(r.WorkUnit, r.JobTitle, r.Position)
		upd := map[string]any{}
		// Bila pegawai punya unit kerja (work_unit), itu adalah SUMBER
		// KEBENARAN Bagian/Seksi → selalu selaraskan (overwrite) origin &
		// section hasil derivasi agar seluruh pegawai terekognisi konsisten
		// pada pohon Disposisi. Bila work_unit kosong, hanya lengkapi yang
		// masih kosong (jangan menghapus isian admin).
		hasWorkUnit := strings.TrimSpace(r.WorkUnit) != ""
		if hasWorkUnit {
			if r.Origin != origin {
				upd["origin"] = origin
			}
			if r.Section != section {
				upd["section"] = section
			}
		} else {
			if strings.TrimSpace(r.Origin) == "" {
				upd["origin"] = origin
			}
			if strings.TrimSpace(r.Section) == "" {
				upd["section"] = section
			}
		}
		if len(upd) == 0 {
			continue
		}
		if err := db.Table("silita_employee_profiles").
			Where("user_id = ?", r.UserID).Updates(upd).Error; err != nil {
			return err
		}
		fixed++
	}
	// Pegawai aktif TANPA baris profil → buatkan profil minimal berisi
	// penempatan hasil derivasi agar tetap muncul di pohon disposisi.
	var orphans []struct {
		ID       int
		Position string
	}
	db.Raw(`SELECT u.id, u.position FROM silita_users u
		LEFT JOIN silita_employee_profiles p ON p.user_id = u.id
		WHERE p.user_id IS NULL AND u.is_active = true`).Scan(&orphans)
	for _, o := range orphans {
		origin, section := penempatan.Derive("", o.Position)
		db.Create(&model.EmployeeProfile{UserID: o.ID, Origin: origin, Section: section})
		fixed++
	}
	if fixed > 0 {
		log.Printf("[SILITA] Penempatan pegawai dilengkapi otomatis: %d profil (uker & bagian/seksi)", fixed)
	}
	return nil
}

// seedArsipKlasifikasi mengisi seluruh kode klasifikasi arsip bawaan dari
// SE Setda Kota Makassar No. 000.5.1/1/DK/I/2026 (2.967 kode, embedded).
// Hanya berjalan bila tabel masih kosong; insert per batch agar ringan.
func seedArsipKlasifikasi(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.ArsipKlasifikasi{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	seed, err := arsip.SeedKlasifikasi()
	if err != nil {
		return err
	}
	rows := make([]model.ArsipKlasifikasi, 0, len(seed))
	for _, k := range seed {
		rows = append(rows, model.ArsipKlasifikasi{
			Kode:       k.Kode,
			Label:      k.Label,
			ParentKode: arsip.ParentKode(k.Kode),
			Level:      arsip.LevelKode(k.Kode),
			IsSeed:     true,
		})
	}
	if err := db.CreateInBatches(rows, 500).Error; err != nil {
		return err
	}
	log.Printf("[SILITA] Seed kode klasifikasi arsip: %d kode (SE 2026)", len(rows))
	return nil
}

// seedUsers membuat akun bawaan: superadmin & admin website.
func seedUsers(db *gorm.DB, cfg *config.Config) error {
	var count int64
	if err := db.Model(&model.User{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	// Sandi yang tidak diatur lewat environment dibuat acak dan dicetak sekali.
	for _, s := range []struct {
		nama  string
		sandi *string
	}{{"superadmin", &cfg.SeedSuperadminPassword}, {"adminweb", &cfg.SeedAdminWebsitePassword}} {
		if *s.sandi == "" {
			*s.sandi = RandomPassword()
			log.Printf("[SILITA] Sandi awal akun %s: %s (segera ganti)", s.nama, *s.sandi)
		}
	}

	hash := func(pw string) string {
		h, _ := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)
		return string(h)
	}

	users := []model.User{
		{
			Username:     "superadmin",
			Name:         "Super Administrator",
			Email:        "superadmin@example.com",
			Roles:        model.RoleList{model.RoleStaff, model.RoleSuperadmin},
			PasswordHash: hash(cfg.SeedSuperadminPassword),
			IsActive:     true,
			IsProtected:  true, // superadmin utama — tidak bisa dihapus/dinonaktifkan
		},
		{
			Username:     "adminweb",
			Name:         "Admin Website Tamalanrea",
			Email:        "adminweb@example.com",
			Roles:        model.RoleList{model.RoleStaff, model.RoleAdminWebsite},
			PasswordHash: hash(cfg.SeedAdminWebsitePassword),
			IsActive:     true,
		},
	}
	for i := range users {
		users[i].SyncPrimaryRole()
	}
	if err := db.Create(&users).Error; err != nil {
		return err
	}
	log.Println("[SILITA] Seed pengguna bawaan selesai (superadmin, adminweb) — segera ganti kata sandi bawaan!")
	return nil
}

// seedSettings mengisi konten kontak & profil awal (diambil dari konten
// website publik tamalanreakec_web saat ini).
func seedSettings(db *gorm.DB) error {
	defaults := map[string]string{
		model.SettingKontak: `{
			"address": "Jl. Perintis Kemerdekaan KM. 10, Tamalanrea, Kota Makassar, Sulawesi Selatan 90245",
			"phone": "",
			"whatsapp_number": "628218869097",
			"whatsapp_display": "+62 821-8869-097",
			"email": "kecamatan.tamalanreaa@gmail.com",
			"office_hours": [
				{"day": "Senin - Kamis", "hours": "08.00 - 16.00 WITA"},
				{"day": "Jumat", "hours": "08.00 - 16.30 WITA"},
				{"day": "Sabtu - Minggu", "hours": "Tutup"}
			],
			"monitoring_url": "https://pelayanan.tamalanreakec.makassarkota.go.id"
		}`,
		model.SettingBeranda: `{
			"hero": {
				"images": ["/images/hero/hero-1.jpg", "/images/hero/hero-2.jpg", "/images/hero/hero-3.jpg"],
				"badge": "Portal Resmi Kecamatan Tamalanrea",
				"title_line1": "Melayani Warga",
				"title_highlight": "dengan",
				"title_line2": "Sepenuh Hati",
				"subtitle": "Kecamatan Tamalanrea berkomitmen memberikan pelayanan administrasi dan publik yang cepat, transparan, dan berkualitas bagi seluruh warga.",
				"cta_primary_label": "Jelajahi Layanan",
				"cta_primary_href": "/layanan",
				"cta_secondary_label": "Hubungi Kami",
				"cta_secondary_href": "/kontak"
			},
			"news_section": {
				"title": "Berita & Agenda Terkini",
				"subtitle": "Informasi terbaru seputar kegiatan, pengumuman, dan agenda di lingkungan Pemerintah Kecamatan Tamalanrea."
			},
			"commitments": {
				"badge": "Janji Layanan Kami",
				"title": "Komitmen Pelayanan Kecamatan Tamalanrea",
				"subtitle": "Empat prinsip yang kami pegang dalam melayani setiap warga: cepat, transparan, mudah diakses, dan ramah.",
				"items": [
					{"title": "Cepat & Tepat Waktu", "description": "Setiap layanan memiliki estimasi waktu yang jelas. Sebagian besar dokumen administrasi selesai dalam 1–3 hari kerja sesuai persyaratan yang lengkap."},
					{"title": "Transparan & Gratis", "description": "Persyaratan dan alur layanan terbuka untuk umum. Pelayanan administrasi di kecamatan tidak dipungut biaya."},
					{"title": "Mudah Diakses", "description": "Informasi layanan dan berita tersedia online. Dukungan KTP Digital (IKD) memudahkan urusan administrasi warga."},
					{"title": "Ramah & Profesional", "description": "Aparatur Kecamatan Tamalanrea siap melayani dengan sepenuh hati dan memberi panduan yang jelas untuk setiap kebutuhan administrasi warga."}
				]
			},
			"stats": {
				"items": [
					{"label": "Kelurahan", "value": 8, "suffix": ""},
					{"label": "Luas Wilayah", "value": 31.84, "suffix": " km²"},
					{"label": "Penduduk", "value": 117, "suffix": " Rb"},
					{"label": "Perguruan Tinggi", "value": 15, "suffix": "+"}
				]
			},
			"cta": {
				"title": "Siap Mengurus Administrasi Anda?",
				"subtitle": "Temukan informasi lengkap mengenai persyaratan, alur, dan estimasi waktu setiap layanan administrasi di Kecamatan Tamalanrea. Mudah, cepat, dan transparan.",
				"button_label": "Pelajari Lebih Lanjut",
				"button_href": "/layanan"
			}
		}`,
		model.SettingFooter: `{
			"about_text": "Kantor Kecamatan Tamalanrea melayani masyarakat di wilayah Kecamatan Tamalanrea, Kota Makassar, Sulawesi Selatan. Kami berkomitmen memberikan pelayanan terbaik.",
			"social": {
				"facebook": "",
				"instagram": "https://www.instagram.com/kecamatantamalanrea",
				"tiktok": "",
				"youtube": ""
			},
			"quick_links": [
				{"label": "Beranda", "href": "/"},
				{"label": "Profil", "href": "/profil"},
				{"label": "Berita", "href": "/berita"},
				{"label": "Layanan", "href": "/layanan"}
			],
			"service_links": [
				{"label": "Pembuatan KTP", "href": "/layanan#ktp-baru"},
				{"label": "Kartu Keluarga", "href": "/layanan#kartu-keluarga"},
				{"label": "Akta Kelahiran", "href": "/layanan#akta-kelahiran"},
				{"label": "Surat & Rekomendasi", "href": "/layanan#surat-rekomendasi"}
			],
			"copyright_text": "© 2026 Pemerintah Kota Makassar. Hak Cipta Dilindungi."
		}`,
		model.SettingProfil: `{
			"visi": "Terwujudnya Kecamatan Tamalanrea sebagai pusat pelayanan publik yang modern, transparan, dan berkualitas menuju Makassar Kota Dunia.",
			"misi": [
				"Memberikan pelayanan administrasi yang cepat, mudah, dan transparan kepada masyarakat.",
				"Mengoptimalkan pemanfaatan teknologi informasi (digitalisasi) dalam pelayanan publik.",
				"Mendorong partisipasi masyarakat dalam pembangunan wilayah dan menjaga ketertiban umum.",
				"Meningkatkan profesionalitas dan integritas aparatur kecamatan.",
				"Memperkuat sinergi dengan kelurahan dan instansi terkait di Kota Makassar."
			],
			"catatan": "Sejalan dengan Visi-Misi Wali Kota Makassar 2026."
		}`,
	}

	for key, value := range defaults {
		var count int64
		if err := db.Model(&model.SiteSetting{}).Where("key = ?", key).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			continue
		}
		setting := model.SiteSetting{
			Key:       key,
			Value:     model.JSONValue(value),
			UpdatedBy: "seed",
		}
		if err := db.Create(&setting).Error; err != nil {
			return err
		}
	}
	return nil
}

// seedKelurahanOfficesJSON adalah data awal 8 Kantor Kelurahan — porting dari
// konten statis `frontend/src/lib/data.ts` milik website publik
// tamalanreakec_web, sehingga dashboard SILITA & landing page sinkron sejak
// awal. `photo_url` sengaja kosong: landing page memakai foto statis miliknya
// sampai admin mengunggah foto lewat SILITA. Slug HARUS sama dengan slug
// halaman publik /kelurahan/[slug].
const seedKelurahanOfficesJSON = `{
	"offices": [
		{
			"id": "tamalanrea", "slug": "tamalanrea", "name": "Kelurahan Tamalanrea",
			"lurah": "Sulaeman, S.IP",
			"address": "Jl. Bumi Tamalanrea Permai No.1, Tamalanrea, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90245", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Tamalanrea+Makassar",
			"description": "Kelurahan Tamalanrea merupakan salah satu kelurahan inti di Kecamatan Tamalanrea, Kota Makassar, yang mencakup sebagian kawasan Perumahan Bumi Tamalanrea Permai (BTP). Kelurahan ini melayani administrasi kependudukan dan kemasyarakatan bagi warga di wilayahnya.",
			"order_no": 0
		},
		{
			"id": "tamalanrea-indah", "slug": "tamalanrea-indah", "name": "Kelurahan Tamalanrea Indah",
			"lurah": "Andi Izmuwardana Manggabarani, S.STP",
			"address": "Tamalanrea Indah, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90245", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Tamalanrea+Indah+Makassar",
			"description": "Kelurahan Tamalanrea Indah dikenal sebagai kawasan kampus Universitas Hasanuddin (Unhas) dan sekitarnya. Wilayah ini memadukan kawasan pendidikan, permukiman, dan ruang terbuka hijau.",
			"order_no": 1
		},
		{
			"id": "tamalanrea-jaya", "slug": "tamalanrea-jaya", "name": "Kelurahan Tamalanrea Jaya",
			"lurah": "Yulia Fitriyanti, S.E.",
			"address": "Jl. Al Ikhlas, Perumahan Dosen Unhas, Tamalanrea Jaya, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90245", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Tamalanrea+Jaya+Makassar",
			"description": "Kelurahan Tamalanrea Jaya meliputi kawasan permukiman padat termasuk Perumahan Dosen Unhas. Kelurahan ini aktif mendorong pelayanan administrasi yang cepat dan pemberdayaan masyarakat.",
			"order_no": 2
		},
		{
			"id": "buntusu", "slug": "buntusu", "name": "Kelurahan Buntusu",
			"lurah": "Nasrul M, S.Sos",
			"address": "Jl. Kesenangan 3 No.19, Blok G, Bumi Tamalanrea Permai (BTP), Kec. Tamalanrea, Kota Makassar",
			"postal_code": "", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Buntusu+Makassar",
			"description": "Kelurahan Buntusu berada di kawasan Bumi Tamalanrea Permai (BTP) dengan karakter wilayah permukiman yang berkembang pesat dan beragam fasilitas umum.",
			"order_no": 3
		},
		{
			"id": "kapasa", "slug": "kapasa", "name": "Kelurahan Kapasa",
			"lurah": "Norman Edianto, S.STP",
			"address": "Jl. Biring Romang Lrg. 7 No.73, Kapasa, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90241", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Kapasa+Makassar",
			"description": "Kelurahan Kapasa merupakan bagian dari kawasan industri dan pergudangan di utara Kota Makassar, sekaligus wilayah permukiman warga di Kecamatan Tamalanrea.",
			"order_no": 4
		},
		{
			"id": "kapasa-raya", "slug": "kapasa-raya", "name": "Kelurahan Kapasa Raya",
			"lurah": "M. Fitrah Ramadhan, S.IP",
			"address": "Kapasa Raya, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90241", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Kapasa+Raya+Makassar",
			"description": "Kelurahan Kapasa Raya merupakan kelurahan hasil pemekaran di Kecamatan Tamalanrea. Wilayahnya mencakup kawasan permukiman dan industri yang terus berkembang.",
			"order_no": 5
		},
		{
			"id": "bira", "slug": "bira", "name": "Kelurahan Bira",
			"lurah": "Andi Zakaria Razak, S.STP",
			"address": "Bira, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90244", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Bira+Makassar",
			"description": "Kelurahan Bira terletak di bagian utara Kecamatan Tamalanrea dan dikenal sebagai salah satu kawasan industri serta pergudangan, di samping wilayah pesisir dan permukiman warga.",
			"order_no": 6
		},
		{
			"id": "parangloe", "slug": "parangloe", "name": "Kelurahan Parangloe",
			"lurah": "Ali Taufan, S.St.Par",
			"address": "Jl. Dampang No.47, Parang Loe, Kec. Tamalanrea, Kota Makassar",
			"postal_code": "90241", "phone": "", "email": "", "photo_url": "",
			"map_url": "https://www.google.com/maps/search/Kantor+Kelurahan+Parangloe+Makassar",
			"description": "Kelurahan Parangloe berada di pesisir utara Kecamatan Tamalanrea, mencakup kawasan tambak, hutan bakau (mangrove) Lantebung, serta area industri dan permukiman.",
			"order_no": 7
		}
	]
}`

// seedKelurahanOffices mengisi setting `kelurahan` dengan 8 Kantor Kelurahan
// bila belum pernah diisi ATAU daftarnya kosong (mis. setting tersimpan
// sebagai {"offices": []} dari versi lama). Idempotent: data yang sudah
// pernah diisi admin tidak akan ditimpa.
func seedKelurahanOffices(db *gorm.DB) error {
	var setting model.SiteSetting
	err := db.Where("key = ?", model.SettingKelurahan).First(&setting).Error

	if err == nil {
		// Sudah ada — hanya timpa bila daftar office kosong.
		var current struct {
			Offices []json.RawMessage `json:"offices"`
		}
		if jsonErr := json.Unmarshal(setting.Value, &current); jsonErr == nil && len(current.Offices) > 0 {
			return nil
		}
		setting.Value = model.JSONValue(seedKelurahanOfficesJSON)
		setting.UpdatedBy = "seed"
		if err := db.Save(&setting).Error; err != nil {
			return err
		}
		log.Println("[SILITA] Seed Kantor Kelurahan: setting kosong diisi ulang (8 kelurahan)")
		return nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	setting = model.SiteSetting{
		Key:       model.SettingKelurahan,
		Value:     model.JSONValue(seedKelurahanOfficesJSON),
		UpdatedBy: "seed",
	}
	if err := db.Create(&setting).Error; err != nil {
		return err
	}
	log.Println("[SILITA] Seed Kantor Kelurahan selesai (8 kelurahan)")
	return nil
}

// seedServices mengisi katalog layanan awal — porting dari konten statis
// `frontend/src/lib/data.ts` milik website publik tamalanreakec_web.
func seedServices(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.ServiceCategory{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	categories := []model.ServiceCategory{
		{
			Slug: "surat-rekomendasi", Group: "kecamatan", Title: "Surat & Rekomendasi", Icon: "document", OrderNo: 1, IsActive: true,
			Description: "Layanan penerbitan surat keterangan dan rekomendasi resmi tingkat kecamatan.",
			Items: []model.ServiceItem{
				{Slug: "ahli-waris", Title: "Surat Pernyataan Ahli Waris / Kewarisan", OrderNo: 1, IsActive: true,
					Requirements: model.StringList{"Blanko dari kelurahan", "Blanko sidik jari (kiri & kanan)", "Fotokopi KTP & KK terakhir almarhum/almarhumah", "Fotokopi KTP & KK semua ahli waris", "Fotokopi bukti pelunasan PBB terbaru", "Fotokopi buku nikah", "Fotokopi surat kematian"},
					Notes:        model.StringList{"Jika ahli waris sakit/tidak bisa tanda tangan, lampirkan foto saat proses.", "Anak di bawah umur menggunakan sidik jari & lampirkan akta kelahiran."}},
				{Slug: "imb", Title: "Surat Keterangan IMB", OrderNo: 2, IsActive: true,
					Requirements: model.StringList{"Blanko IMB", "Fotokopi gambar/denah", "Fotokopi pelunasan PBB terbaru", "Fotokopi KTP pemilik", "Fotokopi alas hak (SHM/HGB/AJB)"},
					Notes:        model.StringList{"Jika alas hak berbeda dengan pemilik, isi surat keterangan keluasan di belakang blanko & lampirkan KTP penerima kuasa.", "Lingkari jenis bangunan/alas hak, isi luas & jumlah lantai."}},
				{Slug: "rekomendasi-nikah", Title: "Surat Rekomendasi Nikah", OrderNo: 3, IsActive: true,
					Requirements: model.StringList{"Blanko nikah (N1 dsb)", "Fotokopi KTP kedua mempelai", "KK & KTP kedua mempelai", "Ijazah & KTP kedua mempelai", "Akte cerai (jika janda/duda)", "Pas foto kedua mempelai", "Bukti hasil pemeriksaan puskesmas", "Format data diri kedua mempelai", "Fotokopi pelunasan PBB terbaru"}},
				{Slug: "taspen-pensiun", Title: "Taspen atau Pensiun", OrderNo: 4, IsActive: true,
					Requirements: model.StringList{"Blanko taspen/pensiun", "Fotokopi KK & KTP bersangkutan", "Fotokopi pelunasan PBB terbaru"}},
				{Slug: "perwalian-tni-polri", Title: "Surat Perwalian / Pendaftaran TNI-POLRI", OrderNo: 5, IsActive: true,
					Requirements: model.StringList{"Blanko surat pernyataan perwalian", "Fotokopi KK wali/mewakili", "Fotokopi KTP bersangkutan & wali", "Fotokopi pelunasan PBB terbaru"}},
			},
		},
		{
			Slug: "adminduk", Group: "kecamatan", Title: "Administrasi Kependudukan", Icon: "identity", OrderNo: 2, IsActive: true,
			Description: "Pengurusan dokumen kependudukan: KTP, Kartu Keluarga, Akta, dan jaminan kesehatan.",
			Items: []model.ServiceItem{
				{Slug: "ktp-baru", Title: "KTP Baru", OrderNo: 1, IsActive: true, Estimate: "1–2 hari",
					Requirements: model.StringList{"Ijazah", "Akta Kelahiran", "Kartu Keluarga (KK)"}},
				{Slug: "ktp-hilang", Title: "KTP Hilang", OrderNo: 2, IsActive: true,
					Requirements: model.StringList{"Surat Keterangan Hilang", "Fotokopi KK", "Membuat IKD di Android/iOS"}},
				{Slug: "kartu-keluarga", Title: "Kartu Keluarga (Data Baru)", OrderNo: 3, IsActive: true,
					Requirements: model.StringList{"Akta Kelahiran", "Surat Pengantar Kelurahan"}},
				{Slug: "akta-kelahiran", Title: "Akta Kelahiran", OrderNo: 4, IsActive: true, Estimate: "1–2 hari", Location: "Lantai 1 Kecamatan Tamalanrea",
					Requirements: model.StringList{"Surat keterangan lahir dari RS", "KK & KTP orang tua", "Buku nikah orang tua", "Formulir akta dari kelurahan/kecamatan"}},
				{Slug: "kis", Title: "Kartu Indonesia Sehat (KIS)", OrderNo: 5, IsActive: true, Estimate: "1–3 hari", Location: "Lantai 1 Kecamatan Tamalanrea",
					Requirements: model.StringList{"Kartu Keluarga (KK)", "Surat Keterangan Tidak Mampu dari Kelurahan"},
					Notes:        model.StringList{"Dari Mandiri ke BPJS pindah ke kelas 3."}},
			},
		},
		{
			Slug: "layanan-lainnya", Group: "kecamatan", Title: "Layanan Lainnya", Icon: "misc", OrderNo: 3, IsActive: true,
			Description: "Layanan terpadu lain yang dapat diurus di Kantor Kecamatan Tamalanrea.",
			Items: []model.ServiceItem{
				{Slug: "pajak-kendaraan", Title: "Bayar Pajak Kendaraan", OrderNo: 1, IsActive: true, Location: "Lantai 1 Kecamatan Tamalanrea",
					Requirements: model.StringList{}},
				{Slug: "izin-penelitian", Title: "Izin Penelitian", OrderNo: 2, IsActive: true, Estimate: "1–3 hari", Location: "Lantai 2 Kecamatan Tamalanrea",
					Requirements: model.StringList{"Surat Rekomendasi dari PTSP"}},
				{Slug: "rekomendasi-kegiatan", Title: "Rekomendasi Kegiatan", OrderNo: 3, IsActive: true, Estimate: "1 hari", Location: "Lantai 2 Kecamatan Tamalanrea",
					Requirements: model.StringList{"Surat Rekomendasi Kegiatan dari kelurahan"}},
				{Slug: "akta-tanah", Title: "Akta Tanah", OrderNo: 4, IsActive: true, Estimate: "1–2 hari", Location: "Lantai 1 Kecamatan Tamalanrea",
					Requirements: model.StringList{"KTP & KK masing-masing pihak", "Surat nikah penjual", "Alas hak pihak pertama", "Surat pernyataan bebas sengketa", "Surat pernyataan penguasaan fisik", "SPPT & bukti pelunasan PBB tahun terakhir", "Pelunasan BPHTB & PPH", "Pemetaan / cek plotting", "ZNT (Zona Nilai Tanah)", "Pengecekan sertifikat"}},
			},
		},
		{
			Slug: "surat-kelurahan", Group: "kelurahan", Title: "Surat Pengantar & Keterangan", Icon: "document", OrderNo: 4, IsActive: true,
			Description: "Surat pengantar dan keterangan yang diterbitkan di kantor kelurahan sesuai domisili, biasanya menjadi syarat awal pengurusan di kecamatan.",
			Items: []model.ServiceItem{
				{Slug: "surat-pengantar", Title: "Surat Pengantar", OrderNo: 1, IsActive: true, Location: "Kantor kelurahan sesuai domisili",
					Requirements: model.StringList{"Surat pengantar RT/RW", "Fotokopi KTP & KK"},
					Notes:        model.StringList{"Untuk pengurusan KTP, KK, akta, dan keperluan administrasi lainnya."}},
				{Slug: "sktm", Title: "Surat Keterangan Tidak Mampu (SKTM)", OrderNo: 2, IsActive: true, Location: "Kantor kelurahan sesuai domisili",
					Requirements: model.StringList{"Surat pengantar RT/RW", "Fotokopi KTP & KK"},
					Notes:        model.StringList{"Untuk pengurusan KIS/BPJS, bantuan sosial, atau keringanan biaya."}},
				{Slug: "sk-domisili", Title: "Surat Keterangan Domisili", OrderNo: 3, IsActive: true, Location: "Kantor kelurahan sesuai domisili",
					Requirements: model.StringList{"Surat pengantar RT/RW", "Fotokopi KTP & KK"}},
				{Slug: "sku", Title: "Surat Keterangan Usaha (SKU)", OrderNo: 4, IsActive: true, Location: "Kantor kelurahan sesuai domisili",
					Requirements: model.StringList{"Surat pengantar RT/RW", "Fotokopi KTP & KK", "Keterangan jenis usaha"}},
				{Slug: "pengantar-nikah", Title: "Surat Pengantar Nikah (N1–N4)", OrderNo: 5, IsActive: true, Location: "Kantor kelurahan sesuai domisili",
					Requirements: model.StringList{"Surat pengantar RT/RW", "Fotokopi KTP & KK", "Akta cerai (jika janda/duda)"}},
				{Slug: "sk-kelahiran-kematian", Title: "Surat Keterangan Kelahiran / Kematian", OrderNo: 6, IsActive: true, Location: "Kantor kelurahan sesuai domisili",
					Requirements: model.StringList{"Surat pengantar RT/RW", "Fotokopi KTP & KK", "Keterangan dari RS/bidan (kelahiran) atau keterangan kematian"}},
			},
		},
	}

	if err := db.Create(&categories).Error; err != nil {
		return err
	}
	log.Println("[SILITA] Seed katalog layanan selesai")
	return nil
}

// seedLurah menambahkan 8 Lurah se-Kecamatan Tamalanrea sebagai anggota
// struktur organisasi level 3 — SETARA dengan Kasubag/Kasi (bukan tingkat
// terpisah) — di bawah Camat. Idempotent: hanya berjalan bila belum ada
// anggota berjabatan "Lurah …" sama sekali, agar tidak menimpa data yang
// sudah diubah admin lewat menu Struktur Organisasi.
func seedLurah(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.Organization{}).Where("position LIKE ?", "Lurah %").Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	var camat model.Organization
	if err := db.Where("level = ?", 1).First(&camat).Error; err != nil {
		// Camat belum ada (struktur organisasi masih kosong) — lewati, akan
		// dicoba lagi pada startup berikutnya setelah Camat ditambahkan.
		return nil
	}

	lurah := []model.Organization{
		{Name: "Sulaeman, S.IP", Position: "Lurah Tamalanrea", Level: 3, ParentID: &camat.ID, OrderNo: 10},
		{Name: "Andi Izmuwardana Manggabarani, S.STP", Position: "Lurah Tamalanrea Indah", Level: 3, ParentID: &camat.ID, OrderNo: 11},
		{Name: "Yulia Fitriyanti, S.E.", Position: "Lurah Tamalanrea Jaya", Level: 3, ParentID: &camat.ID, OrderNo: 12},
		{Name: "Nasrul M, S.Sos", Position: "Lurah Buntusu", Level: 3, ParentID: &camat.ID, OrderNo: 13},
		{Name: "Norman Edianto, S.STP", Position: "Lurah Kapasa", Level: 3, ParentID: &camat.ID, OrderNo: 14},
		{Name: "M. Fitrah Ramadhan, S.IP", Position: "Lurah Kapasa Raya", Level: 3, ParentID: &camat.ID, OrderNo: 15},
		{Name: "Andi Zakaria Razak, S.STP", Position: "Lurah Bira", Level: 3, ParentID: &camat.ID, OrderNo: 16},
		{Name: "Ali Taufan, S.St.Par", Position: "Lurah Parangloe", Level: 3, ParentID: &camat.ID, OrderNo: 17},
	}
	if err := db.Create(&lurah).Error; err != nil {
		return err
	}
	log.Println("[SILITA] Seed Lurah se-Kecamatan selesai (8 kelurahan)")
	return nil
}
