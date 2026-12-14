package model

import "time"

// ============================================================================
// Notifikasi internal SILITA — pesan dari Superadmin / Admin Kepegawaian ke
// pegawai. Target dapat berupa: semua pegawai, pemegang role tertentu, atau
// daftar pengguna spesifik. Status "dibaca" dilacak per pengguna pada tabel
// terpisah (NotificationRead) agar satu notifikasi cukup disimpan sekali.
// ============================================================================

// Jenis target penerima notifikasi.
const (
	NotifTargetAll   = "all"   // seluruh pengguna aktif
	NotifTargetRole  = "role"  // pemegang role tertentu (TargetRole)
	NotifTargetUsers = "users" // daftar pengguna spesifik (TargetUserIDs)
)

// Kategori notifikasi — menentukan ikon/warna di frontend.
const (
	NotifCategoryInfo        = "info"        // informasi umum
	NotifCategoryPenting     = "penting"     // penting/mendesak
	NotifCategoryKepegawaian = "kepegawaian" // urusan kepegawaian (KGB, dsb.)
	NotifCategoryAgenda      = "agenda"      // agenda/kegiatan
)

// ValidNotifCategories berisi kategori notifikasi yang dikenal sistem.
var ValidNotifCategories = []string{
	NotifCategoryInfo, NotifCategoryPenting, NotifCategoryKepegawaian, NotifCategoryAgenda,
}

// IsValidNotifCategory mengecek kategori notifikasi.
func IsValidNotifCategory(s string) bool {
	for _, v := range ValidNotifCategories {
		if v == s {
			return true
		}
	}
	return false
}

// Notification adalah satu pesan notifikasi internal.
type Notification struct {
	ID       int    `gorm:"primaryKey;autoIncrement" json:"id"`
	Title    string `gorm:"size:200;not null" json:"title"`
	Body     string `gorm:"type:text" json:"body"`
	Category string `gorm:"size:30;index;default:info" json:"category"`

	// Target penerima: all | role | users.
	TargetType string `gorm:"size:10;index;default:all" json:"target_type"`
	// TargetRole diisi bila TargetType == "role" (mis. "atasan").
	TargetRole string `gorm:"size:30" json:"target_role,omitempty"`
	// TargetUserIDs diisi bila TargetType == "users".
	TargetUserIDs []int `gorm:"serializer:json" json:"target_user_ids,omitempty"`

	// SuratID menautkan notifikasi ke surat sumbernya (bila notifikasi lahir
	// dari sinkronisasi surat — mis. "penugasan diperlukan"). Nullable: kosong
	// untuk notifikasi manual. Dipakai agar atribut turunan (mis. nomor surat)
	// tetap tersinkron saat surat disunting/dihapus.
	SuratID *int `gorm:"index" json:"surat_id,omitempty"`

	CreatedBy     int       `gorm:"index" json:"created_by"`
	CreatedByName string    `gorm:"size:150" json:"created_by_name"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas Notification.
func (Notification) TableName() string {
	return "silita_notifications"
}

// IsForUser mengecek apakah notifikasi ditujukan untuk pengguna tertentu
// (berdasarkan id & kumpulan role yang dipegangnya).
func (n *Notification) IsForUser(userID int, roles []string) bool {
	switch n.TargetType {
	case NotifTargetAll, "":
		return true
	case NotifTargetRole:
		for _, r := range roles {
			if r == n.TargetRole {
				return true
			}
		}
	case NotifTargetUsers:
		for _, id := range n.TargetUserIDs {
			if id == userID {
				return true
			}
		}
	}
	return false
}

// NotificationRead menandai bahwa seorang pengguna telah membaca notifikasi.
type NotificationRead struct {
	NotificationID int       `gorm:"primaryKey" json:"notification_id"`
	UserID         int       `gorm:"primaryKey;index" json:"user_id"`
	ReadAt         time.Time `json:"read_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas NotificationRead.
func (NotificationRead) TableName() string {
	return "silita_notification_reads"
}
