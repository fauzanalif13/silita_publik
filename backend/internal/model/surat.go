package model

import "time"

// SuratStatus menandai tahap verifikasi sebuah surat.
type SuratStatus string

const (
	SuratStatusDraft    SuratStatus = "draft"    // hasil rekognisi, belum diperiksa admin
	SuratStatusVerified SuratStatus = "verified" // sudah dicek / diedit admin
)

// Surat merepresentasikan satu surat masuk yang diunggah Admin Surat.
// Seluruh field hasil rekognisi otomatis (paket internal/surat) dapat diedit
// ulang oleh admin lewat form — sistem TIDAK memakai AI/LLM, hanya ekstraksi
// teks & pencocokan pola.
// Arah surat pada buku agenda/arsip.
const (
	SuratJenisMasuk  = "masuk"  // surat diterima dari luar
	SuratJenisKeluar = "keluar" // naskah dinas terbit (dari Buku Nomor Surat)
)

type Surat struct {
	ID    uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	Nomor string `gorm:"size:190;index" json:"nomor"`
	// ExternalRef menautkan surat yang didaftarkan otomatis ke sumbernya,
	// mis. "srikandi:<id>". Unik agar pemeriksaan berulang tidak mendaftarkan
	// naskah yang sama dua kali.
	ExternalRef string `gorm:"size:120;uniqueIndex" json:"external_ref,omitempty"`
	// Jenis: "masuk" (default) atau "keluar". Surat keluar dibuat OTOMATIS
	// saat nomor diregistrasi di Buku Nomor Surat sehingga langsung terindeks
	// pada kearsipan (satu sumber kebenaran arsip).
	Jenis string `gorm:"size:10;default:masuk;index" json:"jenis"`
	// LetterNumberID menautkan arsip surat keluar ke entri Buku Nomor Surat
	// asalnya (idempotent: satu nomor ↔ satu arsip).
	LetterNumberID *uint `gorm:"index" json:"letter_number_id,omitempty"`
	Perihal      string     `gorm:"size:500" json:"perihal"`
	AsalInstansi string     `gorm:"size:300" json:"asal_instansi"`
	Pengirim     string     `gorm:"size:200" json:"pengirim"`
	Tujuan       string     `gorm:"size:300" json:"tujuan"` // penerima pada isi surat
	Lampiran     string     `gorm:"size:200" json:"lampiran,omitempty"`
	Acara        string     `gorm:"size:300" json:"acara,omitempty"`  // nama acara/agenda
	Lokasi       string     `gorm:"size:300" json:"lokasi,omitempty"` // tempat pelaksanaan
	TanggalSurat *time.Time `gorm:"index" json:"tanggal_surat,omitempty"`
	TanggalAcara *time.Time `json:"tanggal_acara,omitempty"`
	JamAcara     string     `gorm:"size:5" json:"jam_acara,omitempty"` // "HH:MM" (opsional)

	// Metadata registrasi surat masuk (buku agenda) — terutama untuk
	// registrasi manual, mengikuti praktik tata naskah dinas.
	TanggalDiterima *time.Time `gorm:"index" json:"tanggal_diterima,omitempty"` // tgl surat diterima
	Sifat           string     `gorm:"size:30" json:"sifat,omitempty"`          // Biasa/Segera/Sangat Segera/Rahasia
	Media           string     `gorm:"size:30" json:"media,omitempty"`          // fisik/email/whatsapp/fax/aplikasi
	Ringkasan       string     `gorm:"type:text" json:"ringkasan,omitempty"`    // ringkasan isi surat
	Catatan         string     `gorm:"type:text" json:"catatan,omitempty"`      // catatan internal admin

	// ===== Metadata KEARSIPAN (daur hidup arsip dinamis) =====
	// Dasar: UU 43/2009, PP 28/2012, Permendagri 20/2024 (JRA & SKKAAD),
	// Permendagri 83/2022 + SE Setda Makassar 000.5.1/1/DK/I/2026 (kode
	// klasifikasi), serta format daftar berkas/penyusutan baku.
	KlasifikasiKode     string     `gorm:"size:40;index" json:"klasifikasi_kode,omitempty"`   // mis. "000.5.1"
	IndeksArsip         string     `gorm:"size:60" json:"indeks_arsip,omitempty"`             // mis. "SE", "UND"
	TingkatPerkembangan string     `gorm:"size:20" json:"tingkat_perkembangan,omitempty"`     // Asli/Tembusan/Salinan/Fotocopy
	JumlahArsip         int        `json:"jumlah_arsip,omitempty"`                            // angka jumlah
	SatuanArsip         string     `gorm:"size:20" json:"satuan_arsip,omitempty"`             // Lembar/Berkas/Boks/...
	KlasifikasiKeamanan string     `gorm:"size:20" json:"klasifikasi_keamanan,omitempty"`     // Biasa/Terbuka, Terbatas, Rahasia
	RetensiAktif        int        `json:"retensi_aktif,omitempty"`                           // tahun (JRA)
	RetensiInaktif      int        `json:"retensi_inaktif,omitempty"`                         // tahun (JRA)
	NasibAkhir          string     `gorm:"size:20" json:"nasib_akhir,omitempty"`              // musnah/permanen/dinilai_kembali
	StatusArsip         string     `gorm:"size:20;default:aktif;index" json:"status_arsip"`   // aktif/inaktif/usul_musnah/usul_serah/dimusnahkan/diserahkan
	NomorBoks           string     `gorm:"size:40" json:"nomor_boks,omitempty"`               // saat inaktif
	LokasiSimpan        string     `gorm:"size:150" json:"lokasi_simpan,omitempty"`           // rak/ruang simpan
	UnitPengolah        string     `gorm:"size:150" json:"unit_pengolah,omitempty"`           // seksi/subbag pengolah
	TanggalInaktif      *time.Time `json:"tanggal_inaktif,omitempty"`                         // saat pindah inaktif
	TanggalPenyusutan   *time.Time `json:"tanggal_penyusutan,omitempty"`                      // saat musnah/serah
	NomorBeritaAcara    string     `gorm:"size:120" json:"nomor_berita_acara,omitempty"`      // BA pemusnahan/penyerahan

	// Disposisi / penunjukan internal ke staf terkait (opsional — kosong bila
	// tidak ditunjuk ke siapa pun).
	DisposisiUker    string `gorm:"size:150" json:"disposisi_uker,omitempty"`
	DisposisiSeksi   string `gorm:"size:150" json:"disposisi_seksi,omitempty"`
	DisposisiStaff   string `gorm:"size:200" json:"disposisi_staff,omitempty"`
	DisposisiStaffID *int   `json:"disposisi_staff_id,omitempty"`

	KategoriID *uint          `gorm:"index" json:"kategori_id,omitempty"`
	Kategori   *SuratKategori `gorm:"foreignKey:KategoriID" json:"kategori,omitempty"`

	// IsPengumuman: surat bersifat pengumuman/edaran tanpa tanggal kegiatan.
	// Informasinya ditampilkan sebagai Pengumuman (briefing & dashboard) — TIDAK
	// dipatok sebagai agenda bertanggal di Kalender Kegiatan.
	IsPengumuman bool `gorm:"default:false;index" json:"is_pengumuman"`

	// Extra menyimpan nilai form field dinamis (didefinisikan per kategori pada
	// SuratKategori.Fields) sebagai objek JSON {key: value}.
	Extra JSONValue `gorm:"type:jsonb" json:"extra,omitempty"`

	// Berkas surat asli (PDF) + hasil ekstraksi teks untuk audit/pencarian.
	FileURL       string      `gorm:"size:512" json:"file_url"`
	FileName      string      `gorm:"size:255" json:"file_name"`
	ExtractedText string      `gorm:"type:text" json:"extracted_text,omitempty"`
	ExtractMethod string      `gorm:"size:20" json:"extract_method,omitempty"`  // "text" | "ocr"
	ExtractMeta   JSONValue   `gorm:"type:jsonb" json:"extract_meta,omitempty"` // confidence per field
	Status        SuratStatus `gorm:"size:20;default:draft;index" json:"status"`
	UploadedBy    string      `gorm:"size:60" json:"uploaded_by,omitempty"`
	CreatedAt     time.Time   `json:"created_at"`
	UpdatedAt     time.Time   `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas Surat.
func (Surat) TableName() string { return "surat" }

// SuratKategori adalah kategori surat (mis. Undangan, Surat Edaran). Sistem
// "belajar sendiri": kata kunci baru ditambahkan otomatis saat admin
// mengonfirmasi kategori sebuah surat (lihat SuratKategoriKeyword.Source).
type SuratKategori struct {
	ID        uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	Nama      string `gorm:"size:120;not null" json:"nama"`
	Slug      string `gorm:"size:140;uniqueIndex;not null" json:"slug"`
	Deskripsi string `gorm:"size:300" json:"deskripsi,omitempty"`
	IsSystem  bool   `gorm:"default:false" json:"is_system"` // bawaan — tak bisa dihapus
	// IsApproved: kategori usulan (dari pilihan "Lainnya") baru muncul di
	// dropdown setelah disetujui Superadmin. Kategori bawaan otomatis approved.
	IsApproved bool   `gorm:"default:true;index" json:"is_approved"`
	ProposedBy string `gorm:"size:60" json:"proposed_by,omitempty"`
	// Fields adalah definisi form field dinamis kategori ini (JSON array of
	// FieldDef — lihat internal/surat/fieldschema.go). Form surat menyesuaikan
	// otomatis saat kategori dipilih; admin bebas menambah/mengubah field
	// (sistem modular).
	Fields JSONValue `gorm:"type:jsonb" json:"fields,omitempty"`

	// Default metadata KEARSIPAN per kategori — otomatis mengisi form saat
	// kategori dipilih (dapat diubah admin per surat). Meniru pola JRA:
	// tiap jenis arsip punya retensi & nasib akhir bakunya.
	DefaultKlasifikasiKode string `gorm:"size:40" json:"default_klasifikasi_kode,omitempty"`
	DefaultRetensiAktif    int    `json:"default_retensi_aktif,omitempty"`
	DefaultRetensiInaktif  int    `json:"default_retensi_inaktif,omitempty"`
	DefaultNasibAkhir      string `gorm:"size:20" json:"default_nasib_akhir,omitempty"`
	DefaultKeamanan        string `gorm:"size:20" json:"default_keamanan,omitempty"`
	Keywords  []SuratKategoriKeyword `gorm:"foreignKey:KategoriID;constraint:OnDelete:CASCADE" json:"keywords,omitempty"`
	CreatedAt time.Time              `json:"created_at"`
	UpdatedAt time.Time              `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas SuratKategori.
func (SuratKategori) TableName() string { return "surat_kategori" }

// SuratKategoriKeyword adalah satu kata kunci yang memetakan teks surat ke
// sebuah kategori. `Source` menandai kata kunci bawaan (seed) atau dipelajari
// sistem (learned). Unik per (kategori, keyword).
type SuratKategoriKeyword struct {
	ID         uint      `gorm:"primaryKey;autoIncrement" json:"id"`
	KategoriID uint      `gorm:"not null;uniqueIndex:idx_surat_kat_keyword" json:"kategori_id"`
	Keyword    string    `gorm:"size:80;not null;uniqueIndex:idx_surat_kat_keyword" json:"keyword"`
	Weight     int       `gorm:"default:1" json:"weight"`
	Source     string    `gorm:"size:20;default:seed" json:"source"` // "seed" | "learned"
	CreatedAt  time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas SuratKategoriKeyword.
func (SuratKategoriKeyword) TableName() string { return "surat_kategori_keyword" }
