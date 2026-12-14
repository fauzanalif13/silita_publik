package model

import "time"

// Status saran kalender.
const (
	SuggestionPending  = "pending"  // belum ditindaklanjuti
	SuggestionHandled  = "handled"  // sudah dijadikan kegiatan
	SuggestionRejected = "rejected" // ditolak/diabaikan
)

// CalendarSuggestion adalah usulan agenda dari pengguna biasa untuk Kalender
// Kegiatan. Hanya dapat dibuat oleh pengguna yang login, dan hanya terlihat
// oleh Superadmin & Admin Surat (pengelola kalender).
type CalendarSuggestion struct {
	ID              int       `gorm:"primaryKey;autoIncrement" json:"id"`
	Title           string    `gorm:"size:200;not null" json:"title"`
	Description     string    `gorm:"type:text" json:"description,omitempty"`
	Category        string    `gorm:"size:40" json:"category,omitempty"`
	ProposedDate    string    `gorm:"size:10" json:"proposed_date,omitempty"` // YYYY-MM-DD
	ProposedTime    string    `gorm:"size:5" json:"proposed_time,omitempty"`  // HH:MM
	Location        string    `gorm:"size:200" json:"location,omitempty"`
	SuggestedBy     string    `gorm:"size:60;index" json:"suggested_by,omitempty"`      // username
	SuggestedByName string    `gorm:"size:150" json:"suggested_by_name,omitempty"`       // nama tampilan
	Status          string    `gorm:"size:20;index;default:'pending'" json:"status"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas CalendarSuggestion.
func (CalendarSuggestion) TableName() string {
	return "silita_calendar_suggestions"
}
