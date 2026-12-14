package database

import (
	"crypto/rand"
	"encoding/base64"
	"os"
	_ "embed"
	"encoding/json"
	"fmt"
	"log"
	"strings"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// employeesJSON adalah data pegawai Kecamatan Tamalanrea yang di-embed ke
// binary (di-generate dari "DATA PEGAWAI KECAMATAN TAMALANREA.xlsx").
//
//go:embed employees.json
var employeesJSON []byte

// DefaultEmployeePassword membaca kata sandi awal pegawai dari environment
// DEFAULT_EMPLOYEE_PASSWORD. Sengaja tidak ada nilai bawaan di kode.
func DefaultEmployeePassword() string {
	return os.Getenv("DEFAULT_EMPLOYEE_PASSWORD")
}

// RandomPassword membuat kata sandi acak 16 karakter.
func RandomPassword() string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

type importedProfile struct {
	NIP            string `json:"nip"`
	BirthPlace     string `json:"birth_place"`
	BirthDate      string `json:"birth_date"`
	WorkUnit       string `json:"work_unit"`
	Origin         string `json:"origin"`
	Section        string `json:"section"`
	Rank           string `json:"rank"`
	RankTMT        string `json:"rank_tmt"`
	Eselon         string `json:"eselon"`
	JobTitle       string `json:"job_title"`
	JobTMT         string `json:"job_tmt"`
	EmployeeStatus string `json:"employee_status"`
	EmployeeTMT    string `json:"employee_tmt"`
	ServiceYears   string `json:"service_years"`
	ServiceMonths  string `json:"service_months"`
	Gender         string `json:"gender"`
	Religion       string `json:"religion"`
	MaritalStatus  string `json:"marital_status"`
	EducationFirst string `json:"education_first"`
	EducationLast  string `json:"education_last"`
	Askes          string `json:"askes"`
	NPWP           string `json:"npwp"`
	KTP            string `json:"ktp"`
	Address        string `json:"address"`
	Phone          string `json:"phone"`
	Mobile         string `json:"mobile"`
}

func (p importedProfile) toModel(userID int) *model.EmployeeProfile {
	return &model.EmployeeProfile{
		UserID: userID, NIP: p.NIP, BirthPlace: p.BirthPlace, BirthDate: p.BirthDate,
		WorkUnit: p.WorkUnit, Origin: p.Origin, Section: p.Section,
		Rank: p.Rank, RankTMT: p.RankTMT, Eselon: p.Eselon,
		JobTitle: p.JobTitle, JobTMT: p.JobTMT, EmployeeStatus: p.EmployeeStatus,
		EmployeeTMT: p.EmployeeTMT, ServiceYears: p.ServiceYears, ServiceMonths: p.ServiceMonths,
		Gender: p.Gender, Religion: p.Religion, MaritalStatus: p.MaritalStatus,
		EducationFirst: p.EducationFirst, EducationLast: p.EducationLast,
		Askes: p.Askes, NPWP: p.NPWP, KTP: p.KTP, Address: p.Address,
		Phone: p.Phone, Mobile: p.Mobile,
	}
}

type importedEmployee struct {
	Username     string          `json:"username"`
	Name         string          `json:"name"`
	Email        string          `json:"email"`
	Roles        []string        `json:"roles"`
	IsSuperadmin bool            `json:"is_superadmin"`
	BirthISO     string          `json:"birth_iso"` // tanggal lahir YYYY-MM-DD (untuk kalender)
	Position     string          `json:"position"`
	Profile      importedProfile `json:"profile"`
}

// seedEmployees mengimpor seluruh pegawai kecamatan sebagai akun SILITA.
// Idempotent: hanya berjalan bila belum ada satu pun profil kepegawaian, agar
// tidak menimpa data yang sudah diubah admin/pengguna.
//
// Akun Superadmin tidak dibuat baru — datanya disinkronkan
// ke akun superadmin sistem yang sudah ada (terlindungi).
func seedEmployees(db *gorm.DB) error {
	var profileCount int64
	if err := db.Model(&model.EmployeeProfile{}).Count(&profileCount).Error; err != nil {
		return err
	}
	if profileCount > 0 {
		return nil // sudah pernah diimpor
	}

	var employees []importedEmployee
	if err := json.Unmarshal(employeesJSON, &employees); err != nil {
		return fmt.Errorf("gagal membaca data pegawai embed: %w", err)
	}
	if len(employees) == 0 {
		return nil
	}

	password := DefaultEmployeePassword()
	if password == "" {
		// Tanpa DEFAULT_EMPLOYEE_PASSWORD, akun diberi sandi acak yang tidak
		// dicatat; Superadmin mengaturnya lewat menu Manajemen Pengguna.
		password = RandomPassword()
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("gagal hash kata sandi default: %w", err)
	}
	pwHash := string(hash)

	created, synced := 0, 0
	for i := range employees {
		emp := employees[i]

		if emp.IsSuperadmin {
			if err := syncSuperadmin(db, emp, pwHash); err != nil {
				return err
			}
			synced++
			continue
		}

		username := strings.ToLower(strings.TrimSpace(emp.Username))
		var exists int64
		db.Model(&model.User{}).Where("username = ?", username).Count(&exists)
		if exists > 0 {
			continue // jangan gandakan
		}

		user := model.User{
			Username:     username,
			Name:         strings.TrimSpace(emp.Name),
			Email:        strings.TrimSpace(emp.Email),
			Position:     strings.TrimSpace(emp.Position),
			Roles:        model.NormalizeRoles(emp.Roles),
			PasswordHash: pwHash,
			IsActive:     true,
		}
		user.SyncPrimaryRole()
		if err := db.Create(&user).Error; err != nil {
			return fmt.Errorf("gagal membuat pengguna %s: %w", username, err)
		}
		prof := emp.Profile.toModel(user.ID)
		prof.BirthDateISO = strings.TrimSpace(emp.BirthISO)
		if err := db.Create(prof).Error; err != nil {
			return fmt.Errorf("gagal membuat profil %s: %w", username, err)
		}
		created++
	}

	log.Printf("[SILITA] Impor pegawai selesai: %d akun dibuat, %d akun superadmin disinkronkan",
		created, synced)
	return nil
}

// syncSuperadmin menyinkronkan data pegawai pemilik akun ke akun superadmin sistem
// yang sudah ada (terlindungi). Bila belum ada, akun dibuat baru & dilindungi.
func syncSuperadmin(db *gorm.DB, emp importedEmployee, pwHash string) error {
	email := strings.TrimSpace(emp.Email)
	roles := model.NormalizeRoles(emp.Roles)

	var user model.User
	err := db.Where("is_protected = ? OR role = ?", true, string(model.RoleSuperadmin)).
		Order("is_protected DESC").First(&user).Error

	if err != nil {
		// Belum ada superadmin — buat baru & lindungi.
		user = model.User{
			Username:     strings.ToLower(strings.TrimSpace(emp.Username)),
			Name:         strings.TrimSpace(emp.Name),
			Email:        email,
			Position:     strings.TrimSpace(emp.Position),
			Roles:        roles,
			PasswordHash: pwHash,
			IsActive:     true,
			IsProtected:  true,
		}
		user.SyncPrimaryRole()
		if err := db.Create(&user).Error; err != nil {
			return fmt.Errorf("gagal membuat superadmin: %w", err)
		}
	} else {
		// Sinkronkan identitas pemilik ke akun superadmin yang ada.
		user.Name = strings.TrimSpace(emp.Name)
		if email != "" {
			user.Email = email
		}
		user.Position = strings.TrimSpace(emp.Position)
		user.Roles = roles
		user.PasswordHash = pwHash
		user.IsActive = true
		user.IsProtected = true
		user.SyncPrimaryRole()
		if err := db.Save(&user).Error; err != nil {
			return fmt.Errorf("gagal menyinkronkan superadmin: %w", err)
		}
	}

	// Upsert profil kepegawaian untuk akun superadmin.
	prof := emp.Profile.toModel(user.ID)
	prof.BirthDateISO = strings.TrimSpace(emp.BirthISO)
	if err := db.Save(prof).Error; err != nil {
		return fmt.Errorf("gagal menyimpan profil superadmin: %w", err)
	}
	return nil
}

// backfillBirthISO mengisi birth_date_iso yang kosong dari data embed
// (dicocokkan via NIP) — menjaga kompatibilitas dengan DB yang diimpor sebelum
// kolom ini ada. Idempotent.
func backfillBirthISO(db *gorm.DB) error {
	var missing int64
	if err := db.Model(&model.EmployeeProfile{}).
		Where("birth_date_iso = '' AND n_ip <> ''").Count(&missing).Error; err != nil {
		return err
	}
	if missing == 0 {
		return nil
	}
	var employees []importedEmployee
	if err := json.Unmarshal(employeesJSON, &employees); err != nil {
		return err
	}
	for _, emp := range employees {
		iso := strings.TrimSpace(emp.BirthISO)
		nip := strings.TrimSpace(emp.Profile.NIP)
		if iso == "" || nip == "" {
			continue
		}
		db.Model(&model.EmployeeProfile{}).
			Where("n_ip = ? AND birth_date_iso = ''", nip).
			Update("birth_date_iso", iso)
	}
	return nil
}

// seedBirthdays menyinkronkan ulang tahun seluruh pegawai ke Kalender Kegiatan
// (kategori "ulang_tahun"). Idempotent: hanya berjalan bila belum ada satu pun
// kegiatan ulang tahun. Tanggal disimpan sebagai tanggal lahir asli; kalender
// menayangkannya ulang setiap tahun (lihat proyeksi di handler Activity.List).
func seedBirthdays(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.Activity{}).
		Where("category = ?", model.ActivityUlangTahun).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	var employees []importedEmployee
	if err := json.Unmarshal(employeesJSON, &employees); err != nil {
		return fmt.Errorf("gagal membaca data pegawai embed: %w", err)
	}

	var activities []model.Activity
	for _, emp := range employees {
		iso := strings.TrimSpace(emp.BirthISO)
		if len(iso) != 10 {
			continue
		}
		short := strings.TrimSpace(strings.Split(emp.Name, ",")[0]) // nama tanpa gelar
		activities = append(activities, model.Activity{
			Title:       "🎂 Ulang Tahun " + short,
			Description: "Ulang tahun " + strings.TrimSpace(emp.Name),
			Category:    model.ActivityUlangTahun,
			StartDate:   iso,
			AllDay:      true,
			Recurring:   true,
			Meta:        birthdayMeta(emp),
			CreatedBy:   "seed",
		})
	}
	if len(activities) == 0 {
		return nil
	}
	if err := db.CreateInBatches(&activities, 100).Error; err != nil {
		return fmt.Errorf("gagal menyimpan ulang tahun ke kalender: %w", err)
	}
	log.Printf("[SILITA] Sinkron ulang tahun pegawai ke kalender selesai: %d entri", len(activities))
	return nil
}

// birthdayMeta membangun JSON info ulang tahun (jabatan, unit, seksi, penanda
// atasan) untuk disematkan pada Activity.Meta.
func birthdayMeta(emp importedEmployee) string {
	atasan := false
	for _, r := range emp.Roles {
		if r == string(model.RoleAtasan) {
			atasan = true
			break
		}
	}
	b, _ := json.Marshal(map[string]interface{}{
		"name":     strings.TrimSpace(emp.Name),
		"position": strings.TrimSpace(emp.Position),
		"origin":   strings.TrimSpace(emp.Profile.Origin),
		"section":  strings.TrimSpace(emp.Profile.Section),
		"atasan":   atasan,
	})
	return string(b)
}

// backfillBirthdayMeta menyematkan info ulang tahun (Meta) pada kegiatan ulang
// tahun yang dibuat sebelum kolom Meta ada. Idempotent: hanya memproses entri
// yang Meta-nya masih kosong, dicocokkan via deskripsi ("Ulang tahun <nama>").
func backfillBirthdayMeta(db *gorm.DB) error {
	var missing int64
	if err := db.Model(&model.Activity{}).
		Where("category = ? AND (meta = '' OR meta IS NULL)", model.ActivityUlangTahun).
		Count(&missing).Error; err != nil {
		return err
	}
	if missing == 0 {
		return nil
	}
	var employees []importedEmployee
	if err := json.Unmarshal(employeesJSON, &employees); err != nil {
		return err
	}
	for _, emp := range employees {
		desc := "Ulang tahun " + strings.TrimSpace(emp.Name)
		db.Model(&model.Activity{}).
			Where("category = ? AND description = ? AND (meta = '' OR meta IS NULL)",
				model.ActivityUlangTahun, desc).
			Update("meta", birthdayMeta(emp))
	}
	return nil
}

// backfillRoles mengisi kolom Roles untuk akun lama yang hanya memiliki Role
// tunggal (mis. hasil seed versi sebelumnya). Idempotent.
func backfillRoles(db *gorm.DB) error {
	var users []model.User
	if err := db.Find(&users).Error; err != nil {
		return err
	}
	for i := range users {
		u := users[i]
		if len(u.Roles) > 0 {
			continue
		}
		roles := model.RoleList{model.RoleStaff}
		if u.Role != "" && u.Role != model.RoleStaff {
			roles = model.RoleList{model.RoleStaff, u.Role}
		}
		u.Roles = roles
		u.SyncPrimaryRole()
		// Pakai Select berbasis struct agar serializer JSON pada Roles diterapkan.
		if err := db.Model(&u).Select("Roles", "Role").Updates(u).Error; err != nil {
			return err
		}
	}
	return nil
}
