package model

// Organization merepresentasikan satu jabatan/anggota struktur organisasi
// Kecamatan Tamalanrea. Memetakan tabel `organization_members` yang SAMA
// dengan backend tamalanreakec_web.
type Organization struct {
	ID          int    `gorm:"primaryKey;autoIncrement" json:"id"`
	Name        string `gorm:"size:150;not null" json:"name"`
	Position    string `gorm:"size:150;not null" json:"position"`
	NIP         string `gorm:"size:30" json:"nip,omitempty"`
	PhotoURL    string `gorm:"size:512" json:"photo_url,omitempty"`
	Level       int    `gorm:"index" json:"level"`     // 1 = paling atas (Camat)
	ParentID    *int   `gorm:"index" json:"parent_id"` // ID atasan langsung
	Description string `gorm:"type:text" json:"description,omitempty"`
	// MemberType menyatakan kelompok jabatan secara EKSPLISIT: "camat",
	// "sekretaris", "kasubag", "kasi", "lurah", atau "staf".
	//
	// Sebelumnya kelompok ditebak dari teks jabatan (`strings.HasPrefix(position,
	// "Lurah ")`) di DUA repo sekaligus. Tebakan itu peka huruf besar-kecil dan
	// spasi: jabatan "lurah Kapasa" atau "Lurah" tanpa spasi masuk kelompok yang
	// salah, dan anggota bisa hilang dari bagan publik.
	//
	// Kolom ini ADITIF dan boleh kosong. Nilai kosong = data lama; kedua frontend
	// jatuh ke aturan tebakan yang sama seperti sebelumnya, sehingga deploy
	// bertahap (hanya satu backend yang naik lebih dulu) tetap aman.
	MemberType string          `gorm:"size:20;index" json:"member_type,omitempty"`
	OrderNo    int             `gorm:"default:0" json:"order_no"`   // Urutan tampil pada level yang sama
	Children   []*Organization `gorm:"-" json:"children,omitempty"` // Bawahan langsung (dihitung, bukan kolom)
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas Organization.
func (Organization) TableName() string {
	return "organization_members"
}
