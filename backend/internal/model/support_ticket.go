package model

import "time"

// Status sebuah tiket support.
const (
	TicketStatusOpen       = "open"        // baru masuk, belum ditangani
	TicketStatusInProgress = "in_progress" // sedang ditangani Superadmin
	TicketStatusResolved   = "resolved"    // selesai
	TicketStatusClosed     = "closed"      // ditutup (tanpa tindak lanjut)
)

// Prioritas tiket support.
const (
	TicketPriorityLow    = "low"
	TicketPriorityNormal = "normal"
	TicketPriorityHigh   = "high"
)

// Kategori tiket support (bebas, disediakan sebagai pilihan di UI).
const (
	TicketCategoryBug     = "bug"     // ada yang error/rusak
	TicketCategoryFeature = "feature" // usulan fitur
	TicketCategoryAccount = "account" // akun/akses
	TicketCategoryOther   = "other"   // lainnya
)

// SupportTicket adalah tiket bantuan yang diajukan pengguna SILITA dan ditangani
// oleh Superadmin. Riwayat tersimpan permanen agar penanganan dapat dilacak.
type SupportTicket struct {
	ID uint `gorm:"primaryKey;autoIncrement" json:"id"`

	Subject     string `gorm:"size:200;not null" json:"subject"`
	Category    string `gorm:"size:20;index;default:other" json:"category"`
	Priority    string `gorm:"size:10;index;default:normal" json:"priority"`
	Description string `gorm:"type:text;not null" json:"description"`

	Status string `gorm:"size:20;index;default:open" json:"status"`

	// Pengaju
	CreatedByID   int    `gorm:"index" json:"created_by_id"`
	CreatedByName string `gorm:"size:150" json:"created_by_name"`

	// Tanggapan/catatan penanganan dari Superadmin.
	AdminNote     string     `gorm:"type:text" json:"admin_note,omitempty"`
	HandledByID   int        `json:"handled_by_id,omitempty"`
	HandledByName string     `gorm:"size:150" json:"handled_by_name,omitempty"`
	ResolvedAt    *time.Time `json:"resolved_at,omitempty"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (SupportTicket) TableName() string { return "silita_support_tickets" }
