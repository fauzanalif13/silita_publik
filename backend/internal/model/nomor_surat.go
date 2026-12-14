package model

import "time"

// Status sebuah nomor pada Buku Nomor Surat.
const (
	NomorStatusReserved = "reserved" // sudah diambil, belum dipakai/diunggah suratnya
	NomorStatusUsed     = "used"     // sudah dikaitkan dengan surat/berkas
	NomorStatusVoid     = "void"     // dibatalkan (tetap tercatat demi audit)
)

// Sumber sebuah nomor: otomatis (ambil dari sistem) atau input manual admin.
const (
	NomorSourceAuto   = "auto"
	NomorSourceManual = "manual"
)

// LetterNumberCounter adalah pencacah nomor urut per tahun. Satu baris per
// tahun; kolom LastSeq dinaikkan secara atomik (UPSERT ... RETURNING) sehingga
// dua permintaan bersamaan tidak pernah memperoleh nomor yang sama.
type LetterNumberCounter struct {
	Year    int `gorm:"primaryKey" json:"year"`
	LastSeq int `gorm:"not null;default:0" json:"last_seq"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (LetterNumberCounter) TableName() string { return "silita_letter_number_counters" }

// LetterNumber adalah satu entri pada "Buku Nomor Surat" — nomor surat keluar
// yang diambil/dipesan oleh staf. Diberi indeks (Seq) per tahun agar buku
// tersusun rapi & unik. Dapat dikaitkan ke sebuah Surat untuk melihat isinya.
type LetterNumber struct {
	ID   uint `gorm:"primaryKey;autoIncrement" json:"id"`
	Year int  `gorm:"index:idx_letter_year_seq_suffix,unique;not null" json:"year"`
	// Seq = nomor urut/indeks dalam buku pada tahun tsb (unik per tahun +
	// SeqSuffix). Nomor otomatis selalu SeqSuffix kosong.
	Seq int `gorm:"index:idx_letter_year_seq_suffix,unique;not null" json:"seq"`
	// SeqSuffix = sisipan huruf kecil (a–z) untuk menomori ulang nomor yang
	// sudah dipakai tanpa mengganggu urutan utama, mis. Seq 315 → "315a".
	// Kosong untuk nomor biasa.
	SeqSuffix string `gorm:"size:4;index:idx_letter_year_seq_suffix,unique;default:''" json:"seq_suffix,omitempty"`
	// NomorLengkap = nomor surat terformat, mis. "000.5.1/12/KCT/VII/2026" (SE 2026).
	NomorLengkap string `gorm:"size:190;index" json:"nomor_lengkap"`

	KlasifikasiKode  string `gorm:"size:40" json:"klasifikasi_kode,omitempty"`
	KlasifikasiLabel string `gorm:"size:160" json:"klasifikasi_label,omitempty"`
	JenisNaskah      string `gorm:"size:120" json:"jenis_naskah,omitempty"`
	Sifat            string `gorm:"size:40" json:"sifat,omitempty"`
	Hal              string `gorm:"size:500" json:"hal,omitempty"`
	Tujuan           string `gorm:"size:300" json:"tujuan,omitempty"`
	UnitPengolah     string `gorm:"size:200" json:"unit_pengolah,omitempty"`
	KodeUnit         string `gorm:"size:60" json:"kode_unit,omitempty"`
	Keterangan       string `gorm:"size:500" json:"keterangan,omitempty"`
	// KustomNomor = segmen kustom opsional yang disisipkan sebelum kode unit
	// (mis. "PANITIA") sehingga nomor menjadi "…/315/PANITIA/KCT/VII/2026".
	KustomNomor string `gorm:"size:60" json:"kustom_nomor,omitempty"`
	// Metadata surat keluar agar sejajar dengan registrasi surat masuk —
	// diteruskan ke arsip surat keluar (syncArsipKeluar).
	KategoriID *uint  `gorm:"index" json:"kategori_id,omitempty"`
	Acara      string `gorm:"size:300" json:"acara,omitempty"`
	Media      string `gorm:"size:60" json:"media,omitempty"`

	Status string `gorm:"size:20;index;default:reserved" json:"status"`
	Source string `gorm:"size:10;index;default:auto" json:"source"`

	RequestedByID   int    `gorm:"index" json:"requested_by_id"`
	RequestedByName string `gorm:"size:150" json:"requested_by_name"`

	// SuratID mengaitkan nomor ini dengan surat yang telah diunggah (opsional)
	// sehingga isi/berkas surat dapat dibuka langsung dari Buku Nomor Surat.
	SuratID *uint  `gorm:"index" json:"surat_id,omitempty"`
	Surat   *Surat `gorm:"foreignKey:SuratID" json:"surat,omitempty"`

	// Tanggal pengambilan/pencatatan (ISO YYYY-MM-DD).
	Tanggal   string    `gorm:"size:10;index" json:"tanggal"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (LetterNumber) TableName() string { return "silita_letter_numbers" }
