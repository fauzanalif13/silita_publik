package model

import "time"

// Jenis cuti ASN (mengacu PP Manajemen PNS & tata cara BKN yang dipakai
// Pemerintah Kota Makassar melalui SIASN/e-Cuti).
const (
	CutiTahunan       = "tahunan"        // 12 hari kerja/tahun (memotong saldo)
	CutiBesar         = "besar"          // ± 3 bulan, syarat masa kerja ≥5 tahun
	CutiSakit         = "sakit"          // wajib surat dokter untuk >2 hari
	CutiMelahirkan    = "melahirkan"     // ± 3 bulan
	CutiAlasanPenting = "alasan_penting" // maks 1 bulan (keluarga sakit/wafat, dll.)
	CutiCLTN          = "cltn"           // Cuti di Luar Tanggungan Negara (tanpa gaji)
)

// Status pengajuan cuti.
const (
	CutiStatusPending  = "pending"  // menunggu review Admin Kepegawaian
	CutiStatusApproved = "approved" // disetujui
	CutiStatusRejected = "rejected" // ditolak
	CutiStatusCanceled = "canceled" // dibatalkan pemohon
)

// LeaveRequest adalah satu pengajuan cuti oleh pegawai. Mengikuti isian Formulir
// Cuti (model 1C): jenis, lama & tanggal, alasan, alamat selama cuti, kontak,
// serta dokumen pendukung (mis. surat dokter untuk cuti sakit).
type LeaveRequest struct {
	ID        uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	UserID    int    `gorm:"index;not null" json:"user_id"`
	UserName  string `gorm:"size:150" json:"user_name"`
	NIP       string `gorm:"size:30" json:"nip,omitempty"`
	Jabatan   string `gorm:"size:200" json:"jabatan,omitempty"`
	UnitKerja string `gorm:"size:200" json:"unit_kerja,omitempty"`

	JenisCuti string `gorm:"size:30;index;not null" json:"jenis_cuti"`
	StartDate string `gorm:"size:10;index;not null" json:"start_date"` // ISO YYYY-MM-DD
	EndDate   string `gorm:"size:10;not null" json:"end_date"`
	// Days = jumlah hari kerja (tidak termasuk Sabtu/Minggu) dalam rentang.
	Days   int    `gorm:"not null" json:"days"`
	Year   int    `gorm:"index;not null" json:"year"` // tahun akuntansi saldo (dari StartDate)
	Reason string `gorm:"type:text" json:"reason,omitempty"`
	// AddressDuringLeave = alamat selama menjalankan cuti (wajib pada form 1C).
	AddressDuringLeave string `gorm:"size:400" json:"address_during_leave,omitempty"`
	Phone              string `gorm:"size:40" json:"phone,omitempty"`

	SupportingFileURL  string `gorm:"size:512" json:"supporting_file_url,omitempty"`
	SupportingFileName string `gorm:"size:255" json:"supporting_file_name,omitempty"`

	Status string `gorm:"size:20;index;default:pending" json:"status"`

	ReviewedByID   int        `json:"reviewed_by_id,omitempty"`
	ReviewedByName string     `gorm:"size:150" json:"reviewed_by_name,omitempty"`
	ReviewNote     string     `gorm:"size:500" json:"review_note,omitempty"`
	ReviewedAt     *time.Time `json:"reviewed_at,omitempty"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (LeaveRequest) TableName() string { return "silita_leave_requests" }

// LeaveBalance melacak saldo cuti tahunan per pegawai per tahun. Jenis cuti lain
// tidak memotong saldo ini.
type LeaveBalance struct {
	UserID int `gorm:"primaryKey" json:"user_id"`
	Year   int `gorm:"primaryKey" json:"year"`
	// Quota = jatah dasar tahun berjalan (default 12 hari kerja).
	Quota int `gorm:"not null;default:12" json:"quota"`
	// CarryOver = sisa cuti tahun sebelumnya yang dibawa (diisi admin bila ada).
	CarryOver int `gorm:"not null;default:0" json:"carry_over"`
	// Used = akumulasi hari cuti tahunan yang telah DISETUJUI pada tahun ini.
	Used      int       `gorm:"not null;default:0" json:"used"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (LeaveBalance) TableName() string { return "silita_leave_balances" }

// Remaining mengembalikan sisa saldo cuti tahunan.
func (b LeaveBalance) Remaining() int { return b.Quota + b.CarryOver - b.Used }
