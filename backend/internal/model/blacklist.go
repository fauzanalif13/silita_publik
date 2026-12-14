package model

import "time"

// BlacklistedToken menyimpan token JWT yang telah di-logout agar tidak bisa dipakai lagi.
type BlacklistedToken struct {
	Token     string    `gorm:"primaryKey;type:text"`
	ExpiresAt time.Time `gorm:"not null;index"`
	CreatedAt time.Time `gorm:"autoCreateTime"`
}
