package model

import "time"

// CalendarShareToken adalah tautan publik unik untuk melihat Kalender Kegiatan
// satu pekan tanpa login. Tautan dibuat sekali per pekan (berdasarkan tanggal
// Senin pekan tersebut) lalu dipakai ulang; isinya selalu sinkron real-time
// karena endpoint publik membaca langsung dari database saat diakses.
//
// Dipakai oleh fitur Briefing (WhatsApp) — pesan briefing mingguan & harian
// menyertakan tautan ini di bagian akhir.
type CalendarShareToken struct {
	ID uint `gorm:"primaryKey;autoIncrement" json:"id"`
	// Token acak yang muncul di URL publik (mis. /kal/ab12cd34...).
	Token string `gorm:"size:48;uniqueIndex;not null" json:"token"`
	// WeekStart = tanggal Senin (ISO YYYY-MM-DD) pekan yang ditautkan. Unik
	// sehingga tiap pekan hanya punya satu token permanen.
	WeekStart string    `gorm:"size:10;uniqueIndex;not null" json:"week_start"`
	CreatedBy string    `gorm:"size:60" json:"created_by,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas CalendarShareToken.
func (CalendarShareToken) TableName() string { return "silita_calendar_share_tokens" }

// Jenis catatan manual pada briefing.
const (
	AnnouncementPengumuman = "pengumuman" // pengumuman umum (mis. dari atasan)
	AnnouncementArahan     = "arahan"     // arahan/instruksi pimpinan
)

// BriefingAnnouncement adalah catatan manual (pengumuman/arahan) yang disematkan
// ke briefing oleh Superadmin & Admin Kepegawaian. Disimpan permanen sehingga
// arahan-arahan sebelumnya dapat dilacak (riwayat). Hanya entri berstatus Active
// yang ikut tampil di kartu briefing & pesan WhatsApp.
type BriefingAnnouncement struct {
	ID            uint      `gorm:"primaryKey;autoIncrement" json:"id"`
	Kind          string    `gorm:"size:20;index;default:pengumuman" json:"kind"`
	Content       string    `gorm:"type:text;not null" json:"content"`
	Active        bool      `gorm:"default:true;index" json:"active"`
	// SuratID terisi bila pengumuman dibuat otomatis dari modul Persuratan
	// (surat pengumuman/edaran tanpa tanggal kegiatan). Dipakai untuk sinkron
	// idempotent: satu surat ↔ maksimal satu pengumuman.
	SuratID       *uint     `gorm:"index" json:"surat_id,omitempty"`
	CreatedByID   int       `json:"created_by_id"`
	CreatedByName string    `gorm:"size:150" json:"created_by_name"`
	CreatedByRole string    `gorm:"size:40" json:"created_by_role,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (BriefingAnnouncement) TableName() string { return "silita_briefing_announcements" }
