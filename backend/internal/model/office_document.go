package model

import "time"

// Kategori (folder) dokumen kantor non-surat.
const (
	DocCategorySK     = "sk"         // Surat Keputusan
	DocCategoryMoU    = "mou"        // MoU / Perjanjian Kerja Sama
	DocCategoryBlanko = "blanko"     // Blanko / formulir
	DocCategoryNota   = "nota_dinas" // Nota dinas / edaran internal
	DocCategoryLain   = "lainnya"
)

// OfficeDocument merepresentasikan dokumen kantor NON-SURAT (SK, MoU, blanko,
// nota dinas, dll) — Fase 3 kearsipan. Dikelompokkan per kategori/folder,
// memiliki hak akses per-role, pratinjau berkas, dan riwayat versi. Field
// Current* mencerminkan versi terakhir. Dipetakan ke tabel `office_documents`.
type OfficeDocument struct {
	ID          int    `gorm:"primaryKey;autoIncrement" json:"id"`
	Title       string `gorm:"size:250;not null" json:"title"`
	Category    string `gorm:"size:40;index;default:'lainnya'" json:"category"`
	Description string `gorm:"type:text" json:"description,omitempty"`
	// AccessRoles: daftar role (dipisah koma) yang boleh MELIHAT dokumen. Kosong
	// = semua pengguna yang login. Superadmin selalu boleh.
	AccessRoles    string                  `gorm:"size:250" json:"access_roles,omitempty"`
	CurrentVersion int                     `gorm:"default:1" json:"current_version"`
	FileURL        string                  `gorm:"size:512" json:"file_url"`
	FileName       string                  `gorm:"size:255" json:"file_name"`
	UploadedBy     string                  `gorm:"size:60" json:"uploaded_by,omitempty"`
	CreatedAt      time.Time               `json:"created_at"`
	UpdatedAt      time.Time               `json:"updated_at"`
	Versions       []OfficeDocumentVersion `gorm:"foreignKey:DocumentID;constraint:OnDelete:CASCADE" json:"versions,omitempty"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas OfficeDocument.
func (OfficeDocument) TableName() string { return "office_documents" }

// OfficeDocumentVersion menyimpan satu versi berkas dokumen kantor (riwayat).
type OfficeDocumentVersion struct {
	ID         int       `gorm:"primaryKey;autoIncrement" json:"id"`
	DocumentID int       `gorm:"index;not null" json:"document_id"`
	Version    int       `json:"version"`
	FileURL    string    `gorm:"size:512" json:"file_url"`
	FileName   string    `gorm:"size:255" json:"file_name"`
	Note       string    `gorm:"size:300" json:"note,omitempty"`
	UploadedBy string    `gorm:"size:60" json:"uploaded_by,omitempty"`
	CreatedAt  time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas OfficeDocumentVersion.
func (OfficeDocumentVersion) TableName() string { return "office_document_versions" }
