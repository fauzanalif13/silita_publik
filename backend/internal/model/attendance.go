package model

import "time"

// Attendance menyimpan satu catatan Absensi Acara Kegiatan: foto lokasi yang
// telah diberi watermark (diambil langsung dari kamera), beserta metadata acara
// & lokasi. Dipetakan ke tabel `event_attendances`.
type Attendance struct {
	ID          int      `gorm:"primaryKey;autoIncrement" json:"id"`
	EventName   string   `gorm:"size:200;not null" json:"event_name"`
	Location    string   `gorm:"size:300" json:"location,omitempty"`
	Latitude    *float64 `json:"latitude,omitempty"`
	Longitude   *float64 `json:"longitude,omitempty"`
	Note        string   `gorm:"type:text" json:"note,omitempty"`
	PhotoURL    string   `gorm:"size:512;not null" json:"photo_url"`
	TakenBy     string   `gorm:"size:60;index" json:"taken_by"`      // username
	TakenByName string   `gorm:"size:150" json:"taken_by_name"`      // nama pegawai
	TakenByUnit string   `gorm:"size:150" json:"taken_by_unit,omitempty"`
	// TakenAt = waktu foto diambil (dari perangkat). Bila kosong, pakai CreatedAt.
	TakenAt *time.Time `json:"taken_at,omitempty"`

	// ===== Review oleh Admin Kepegawaian / Superadmin =====
	// Reviewed menandai eviden telah DIBACA & dikonfirmasi valid oleh admin.
	Reviewed   bool       `gorm:"default:false;index" json:"reviewed"`
	ReviewedBy string     `gorm:"size:150" json:"reviewed_by,omitempty"`
	ReviewedAt *time.Time `json:"reviewed_at,omitempty"`
	// ActivityID = kegiatan pada Kalender yang dikonfirmasi dihadiri (opsional,
	// bila kegiatan sudah ada di kalender). ConfirmedEvent = judul kegiatan yang
	// dikonfirmasi (dipakai juga bila kegiatan belum ada di kalender / "Lainnya").
	ActivityID     *int   `gorm:"index" json:"activity_id,omitempty"`
	ConfirmedEvent string `gorm:"size:200" json:"confirmed_event,omitempty"`

	CreatedAt time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas Attendance.
func (Attendance) TableName() string { return "event_attendances" }
