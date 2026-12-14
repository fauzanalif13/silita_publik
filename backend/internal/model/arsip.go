package model

import "time"

// ArsipKlasifikasi adalah satu kode klasifikasi arsip hierarkis sesuai
// SE Setda Kota Makassar No. 000.5.1/1/DK/I/2026 (Permendagri 83/2022).
// Kode bawaan (IsSeed) tidak dapat dihapus; admin dapat menambah kode
// kustom bila SE diperbarui.
type ArsipKlasifikasi struct {
	ID   uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	Kode string `gorm:"size:40;uniqueIndex;not null" json:"kode"`
	// Label memakai TEXT, bukan varchar berbatas. Dua kode pada SE 2026
	// (500.14.2.2 dan 900.1.9) memiliki uraian sepanjang 720 & 860 karakter,
	// sehingga batas 600 membuat seeding GAGAL TOTAL pada basis data baru —
	// dan karena Seed() memanggil log.Fatalf, server tidak mau start sama
	// sekali. TEXT di PostgreSQL tidak punya penalti kinerja dibanding
	// varchar, jadi tidak ada alasan membatasinya.
	Label      string    `gorm:"type:text;not null" json:"label"`
	ParentKode string    `gorm:"size:40;index" json:"parent_kode,omitempty"`
	Level      int       `gorm:"index" json:"level"` // 1="000", 2="000.1", dst.
	IsSeed     bool      `gorm:"default:false" json:"is_seed"`
	CreatedAt  time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (ArsipKlasifikasi) TableName() string { return "arsip_klasifikasi" }

// ArsipLog adalah jejak audit perubahan status daur hidup arsip sebuah
// surat (aktif → inaktif → usul musnah/serah → dimusnahkan/diserahkan).
// Wajib ada untuk akuntabilitas penyusutan (PP 28/2012).
type ArsipLog struct {
	ID         uint      `gorm:"primaryKey;autoIncrement" json:"id"`
	SuratID    uint      `gorm:"index;not null" json:"surat_id"`
	DariStatus string    `gorm:"size:20" json:"dari_status"`
	KeStatus   string    `gorm:"size:20" json:"ke_status"`
	Catatan    string    `gorm:"size:500" json:"catatan,omitempty"` // mis. nomor Berita Acara
	Oleh       string    `gorm:"size:60" json:"oleh,omitempty"`
	CreatedAt  time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (ArsipLog) TableName() string { return "arsip_log" }
