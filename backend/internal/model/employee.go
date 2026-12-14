package model

import "time"

// EmployeeProfile menyimpan data kepegawaian lengkap seorang pengguna SILITA,
// diimpor dari "DATA PEGAWAI KECAMATAN TAMALANREA". Relasi 1:1 ke User agar
// tabel akun (silita_users) tetap ramping untuk kebutuhan autentikasi,
// sementara data administratif dipisah & dapat di-preload saat diperlukan.
type EmployeeProfile struct {
	UserID int `gorm:"primaryKey" json:"user_id"`

	// Identitas & kepegawaian
	NIP        string `gorm:"size:30;index" json:"nip,omitempty"`
	BirthPlace string `gorm:"size:100" json:"birth_place,omitempty"`
	BirthDate  string `gorm:"size:60" json:"birth_date,omitempty"`
	// BirthDateISO = tanggal lahir YYYY-MM-DD (untuk kalkulasi kalender/ultah).
	BirthDateISO string `gorm:"size:10;index" json:"birth_date_iso,omitempty"`
	WorkUnit     string `gorm:"size:200;index" json:"work_unit,omitempty"`
	Rank         string `gorm:"size:40" json:"rank,omitempty"`     // Golongan/Pangkat, mis. IV/a
	RankTMT      string `gorm:"size:60" json:"rank_tmt,omitempty"` // TMT Golongan
	Eselon       string `gorm:"size:40" json:"eselon,omitempty"`
	// Origin = asal penempatan (Kecamatan Tamalanrea / Kelurahan X).
	// Section = kelompok Bagian/Seksi ringkas (mis. "Pemerintahan").
	// Keduanya diturunkan dari WorkUnit saat impor untuk memudahkan
	// pengelompokan & filter, namun tetap dapat diubah oleh Superadmin.
	Origin         string `gorm:"size:100;index" json:"origin,omitempty"`
	Section        string `gorm:"size:100;index" json:"section,omitempty"`
	JobTitle       string `gorm:"size:200" json:"job_title,omitempty"`            // Nama Jabatan
	JobTMT         string `gorm:"size:60" json:"job_tmt,omitempty"`               // TMT Jabatan
	EmployeeStatus string `gorm:"size:30;index" json:"employee_status,omitempty"` // PNS / PPPK
	EmployeeTMT    string `gorm:"size:60" json:"employee_tmt,omitempty"`          // TMT Pegawai
	// KGBLastTMT = TMT Kenaikan Gaji Berkala terakhir (sesuai SK KGB).
	// Bila terisi, jadwal KGB berikutnya dihitung dari tanggal ini; bila
	// kosong, sistem MENGESTIMASI dari TMT Pegawai (siklus 2 tahunan).
	KGBLastTMT    string `gorm:"size:60" json:"kgb_last_tmt,omitempty"`
	ServiceYears  string `gorm:"size:10" json:"service_years,omitempty"`  // Masa kerja (tahun)
	ServiceMonths string `gorm:"size:10" json:"service_months,omitempty"` // Masa kerja (bulan)

	// Data pribadi
	Gender         string `gorm:"size:20" json:"gender,omitempty"`
	Religion       string `gorm:"size:30" json:"religion,omitempty"`
	MaritalStatus  string `gorm:"size:30" json:"marital_status,omitempty"`
	EducationFirst string `gorm:"size:120" json:"education_first,omitempty"`
	EducationLast  string `gorm:"size:120" json:"education_last,omitempty"`

	// Nomor identitas & kontak
	Askes   string `gorm:"size:40" json:"askes,omitempty"`
	NPWP    string `gorm:"size:40" json:"npwp,omitempty"`
	KTP     string `gorm:"size:40" json:"ktp,omitempty"`
	Address string `gorm:"size:400" json:"address,omitempty"`
	Phone   string `gorm:"size:40" json:"phone,omitempty"`
	Mobile  string `gorm:"size:40" json:"mobile,omitempty"`

	UpdatedAt time.Time `json:"updated_at,omitempty"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas EmployeeProfile.
func (EmployeeProfile) TableName() string {
	return "silita_employee_profiles"
}
