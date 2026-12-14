package model

import "time"

// Comment menyimpan komentar/pesan warga pada sebuah berita. Warga tidak perlu
// login, namun wajib mengisi email (tidak ditampilkan ke publik). Dipetakan ke
// tabel `news_comments`.
type Comment struct {
	ID         int        `gorm:"primaryKey;autoIncrement" json:"id"`
	NewsSlug   string     `gorm:"size:255;index;not null" json:"news_slug"`
	Name       string     `gorm:"size:100;not null" json:"name"`
	Email      string     `gorm:"size:150;not null" json:"email,omitempty"`
	Message    string     `gorm:"type:text;not null" json:"message"`
	IsApproved bool       `gorm:"default:true;index" json:"is_approved"`
	// Balasan admin/staff (opsional).
	AdminReply string     `gorm:"type:text" json:"admin_reply,omitempty"`
	RepliedBy  string     `gorm:"size:100" json:"replied_by,omitempty"`
	RepliedAt  *time.Time `json:"replied_at,omitempty"`
	// Penanda apakah email notifikasi balasan sudah dikirim ke pengirim komentar.
	ReplyNotified bool    `gorm:"default:false" json:"reply_notified"`
	CreatedAt     time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas Comment.
func (Comment) TableName() string {
	return "news_comments"
}

// PublicComment adalah bentuk aman untuk ditampilkan ke publik (tanpa email).
type PublicComment struct {
	ID         int        `json:"id"`
	Name       string     `json:"name"`
	Message    string     `json:"message"`
	AdminReply string     `json:"admin_reply,omitempty"`
	RepliedBy  string     `json:"replied_by,omitempty"`
	RepliedAt  *time.Time `json:"replied_at,omitempty"`
	CreatedAt  time.Time  `json:"created_at"`
}

// ToPublic mengubah Comment menjadi bentuk aman untuk publik.
func (c Comment) ToPublic() PublicComment {
	return PublicComment{
		ID: c.ID, Name: c.Name, Message: c.Message,
		AdminReply: c.AdminReply, RepliedBy: c.RepliedBy, RepliedAt: c.RepliedAt, CreatedAt: c.CreatedAt,
	}
}
