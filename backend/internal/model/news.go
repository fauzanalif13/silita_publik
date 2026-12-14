package model

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"time"
)

// StringArray adalah daftar string yang disimpan sebagai JSON pada kolom text.
// Dipakai agar satu berita bisa memuat beberapa gambar (galeri) tanpa menambah
// dependensi driver array Postgres. Skemanya identik dengan model di backend
// publik sehingga aman dibaca berdampingan pada tabel `news` yang sama.
type StringArray []string

// Value menserialisasi ke JSON untuk disimpan di kolom text.
func (a StringArray) Value() (driver.Value, error) {
	if a == nil {
		return "[]", nil
	}
	b, err := json.Marshal([]string(a))
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

// Scan mem-parsing JSON dari kolom text menjadi slice string.
func (a *StringArray) Scan(src any) error {
	if src == nil {
		*a = nil
		return nil
	}
	var data []byte
	switch v := src.(type) {
	case []byte:
		data = v
	case string:
		data = []byte(v)
	default:
		return fmt.Errorf("StringArray: tipe tidak didukung %T", src)
	}
	if len(data) == 0 {
		*a = nil
		return nil
	}
	return json.Unmarshal(data, (*[]string)(a))
}

// News merepresentasikan berita/informasi Kecamatan Tamalanrea.
// PENTING: struktur ini memetakan tabel `news` yang SAMA dengan backend
// tamalanreakec_web — CRUD dari SILITA langsung tampil di website publik.
type News struct {
	ID          int       `gorm:"primaryKey;autoIncrement" json:"id"`
	Title       string    `gorm:"size:255;not null" json:"title"`
	Slug        string    `gorm:"size:255;uniqueIndex;not null" json:"slug"`
	Content     string    `gorm:"type:text" json:"content"`
	Summary     string    `gorm:"type:text" json:"summary"`
	Category    string    `gorm:"size:50;index" json:"category"`
	Author      string    `gorm:"size:120" json:"author"`
	ImageURL    string    `gorm:"size:512" json:"image_url,omitempty"`
	// Images menyimpan hingga 10 gambar berita (galeri). Gambar pertama = utama
	// (biasanya sama dengan ImageURL). Kolom text berisi JSON array URL.
	Images      StringArray `gorm:"type:text" json:"images"`
	// ImageAlts menyimpan teks alternatif (alt) tiap gambar galeri, SEJAJAR
	// INDEKS dengan Images. Entri kosong berarti website publik memakai judul
	// berita sebagai alt.
	//
	// MENGAPA ADA: sebelum kolom ini, seluruh gambar galeri di website publik
	// memakai judul berita sebagai alt. Untuk berita dengan 10 foto,
	// kesepuluhnya beralt sama — Google Images tidak bisa membedakannya dan
	// pengguna pembaca layar hanya mendengar judul yang sama sepuluh kali.
	//
	// AMAN UNTUK DATA LAMA: kolom ditambahkan AutoMigrate sebagai text yang
	// boleh NULL. Baris lama bernilai NULL, `Scan` memetakannya ke nil, dan JSON
	// yang terkirim adalah `null` — website publik sudah menanganinya dengan
	// jatuh ke judul berita. Tidak ada backfill yang diperlukan.
	//
	// SKEMA BERSAMA: definisi ini WAJIB identik dengan
	// tamalanreakec_web/backend/internal/model/news.go karena kedua backend
	// memetakan tabel `news` yang SAMA.
	ImageAlts   StringArray `gorm:"type:text" json:"image_alts"`
	// Regions mengaitkan berita ke satu atau beberapa wilayah (1 kecamatan +
	// 8 kelurahan — lihat news_taxonomy.go). Disimpan sebagai JSON array slug
	// pada kolom text, sama seperti Images. Kosong = tidak dikaitkan.
	Regions StringArray `gorm:"type:text" json:"regions"`
	// AspectRatio menentukan rasio tampil seluruh gambar berita ini di website
	// publik: "16:9", "4:5" (feed Instagram 1080x1350), atau "9:16". Kosong
	// pada berita lama — dinormalisasi ke default saat dibaca.
	AspectRatio string `gorm:"size:10" json:"aspect_ratio"`
	IsPublished bool      `gorm:"index;default:true" json:"is_published"`
	// IsPinned menandai berita yang disematkan manual di section "Berita &
	// Agenda Terkini" pada beranda website publik. Bila tidak ada yang
	// disematkan, beranda otomatis menampilkan berita terbaru.
	IsPinned    bool      `gorm:"index;default:false" json:"is_pinned"`
	PinOrder    int       `gorm:"default:0" json:"pin_order"`
	PublishedAt time.Time `gorm:"index" json:"published_at"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas News.
func (News) TableName() string {
	return "news"
}

// NewsCategories mendefinisikan kategori berita yang dikenal website publik
var NewsCategories = []string{"pengumuman", "kegiatan", "pelayanan", "pembangunan", "pemberdayaan"}
