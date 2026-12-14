package model

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"time"
)

// StringList adalah tipe bantu untuk menyimpan []string sebagai kolom JSONB.
type StringList []string

// Value mengubah StringList menjadi nilai JSONB untuk disimpan ke PostgreSQL.
func (s StringList) Value() (driver.Value, error) {
	if s == nil {
		s = StringList{}
	}
	return json.Marshal(s)
}

// Scan membaca nilai JSONB dari PostgreSQL menjadi StringList.
func (s *StringList) Scan(value interface{}) error {
	if value == nil {
		*s = StringList{}
		return nil
	}
	var bytes []byte
	switch v := value.(type) {
	case []byte:
		bytes = v
	case string:
		bytes = []byte(v)
	default:
		return errors.New("tipe kolom JSONB tidak dikenali")
	}
	return json.Unmarshal(bytes, s)
}

// ServiceCategory merepresentasikan kategori layanan (mis. "Surat & Rekomendasi").
// Struktur meniru bentuk data layanan pada website publik tamalanreakec_web
// sehingga siap dikonsumsi oleh frontend publik pada tahap integrasi berikutnya.
type ServiceCategory struct {
	ID          int           `gorm:"primaryKey;autoIncrement" json:"id"`
	Slug        string        `gorm:"size:100;uniqueIndex;not null" json:"slug"`
	Group       string        `gorm:"size:30;index;not null" json:"group"` // "kecamatan" | "kelurahan"
	Title       string        `gorm:"size:150;not null" json:"title"`
	Description string        `gorm:"type:text" json:"description"`
	Icon        string        `gorm:"size:30;default:document" json:"icon"` // "document" | "identity" | "misc"
	OrderNo     int           `gorm:"default:0" json:"order_no"`
	IsActive    bool          `gorm:"default:true" json:"is_active"`
	Items       []ServiceItem `gorm:"foreignKey:CategoryID;constraint:OnDelete:CASCADE" json:"items"`
	CreatedAt   time.Time     `json:"created_at"`
	UpdatedAt   time.Time     `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas ServiceCategory.
func (ServiceCategory) TableName() string {
	return "service_categories"
}

// ServiceItem merepresentasikan satu jenis layanan beserta persyaratannya.
type ServiceItem struct {
	ID           int        `gorm:"primaryKey;autoIncrement" json:"id"`
	CategoryID   int        `gorm:"index;not null" json:"category_id"`
	Slug         string     `gorm:"size:100;index;not null" json:"slug"`
	Title        string     `gorm:"size:200;not null" json:"title"`
	Requirements StringList `gorm:"type:jsonb" json:"requirements"`
	Notes        StringList `gorm:"type:jsonb" json:"notes,omitempty"`
	Estimate     string     `gorm:"size:60" json:"estimate,omitempty"` // Estimasi waktu penyelesaian
	Location     string     `gorm:"size:150" json:"location,omitempty"`
	OrderNo      int        `gorm:"default:0" json:"order_no"`
	IsActive     bool       `gorm:"default:true" json:"is_active"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas ServiceItem.
func (ServiceItem) TableName() string {
	return "service_items"
}
