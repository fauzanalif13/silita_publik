package model

import "time"

// Kategori kegiatan yang dikenal (dipakai untuk warna & filter di kalender).
const (
	ActivityRapat      = "rapat"        // rapat/koordinasi
	ActivityKegiatan   = "kegiatan"     // kegiatan kantor/lapangan
	ActivityUlangTahun = "ulang_tahun"  // ulang tahun staf
	ActivityLibur      = "libur"        // hari libur nasional/cuti bersama (tanggal merah)
	ActivityPeringatan = "peringatan"   // hari besar/peringatan nasional (tidak libur)
	ActivityKunjungan  = "kunjungan"    // kunjungan/tamu
	ActivityLainnya    = "lainnya"      // lain-lain
)

// Activity merepresentasikan satu agenda/kegiatan pada Kalender Kegiatan
// Kecamatan (rapat, ulang tahun staf, kegiatan kantor, dll). Tanggal disimpan
// sebagai string ISO (YYYY-MM-DD) agar bebas masalah zona waktu dan mudah
// dibandingkan di sisi kalender.
type Activity struct {
	ID          int       `gorm:"primaryKey;autoIncrement" json:"id"`
	Title       string    `gorm:"size:200;not null" json:"title"`
	Description string    `gorm:"type:text" json:"description,omitempty"`
	Category    string    `gorm:"size:40;index;default:'kegiatan'" json:"category"`
	StartDate   string    `gorm:"size:10;index;not null" json:"start_date"` // YYYY-MM-DD
	EndDate     string    `gorm:"size:10" json:"end_date,omitempty"`         // YYYY-MM-DD (opsional, multi-hari)
	AllDay      bool      `gorm:"default:true" json:"all_day"`
	// Recurring menandai agenda tahunan (ulang tahun, hari libur/peringatan
	// bertanggal tetap). Disimpan sekali lalu diproyeksikan ke tiap tahun oleh
	// handler List berdasarkan bulan-tanggal (MM-DD).
	Recurring bool `gorm:"default:false;index" json:"recurring"`
	StartTime   string    `gorm:"size:5" json:"start_time,omitempty"` // HH:MM
	EndTime     string    `gorm:"size:5" json:"end_time,omitempty"`   // HH:MM
	Location    string    `gorm:"size:200" json:"location,omitempty"`
	// Meta menyimpan data tambahan berbentuk JSON (mis. untuk ulang tahun:
	// jabatan, unit kerja, seksi, penanda atasan) agar ringkasan bulan bisa
	// menampilkan info lengkap tanpa query tambahan.
	Meta        string    `gorm:"type:text" json:"meta,omitempty"`
	CreatedBy   string    `gorm:"size:60" json:"created_by,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas Activity.
func (Activity) TableName() string {
	return "activities"
}
