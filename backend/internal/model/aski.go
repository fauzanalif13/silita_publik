package model

import "time"

// ---------------------------------------------------------------------------
// Audit Sistem Kearsipan Internal (ASKI)
//
// Satu AskiAudit = satu lembar kerja formulir ASKI untuk SATU unit (Unit
// Pengolah atau Unit Kearsipan) pada SATU tahun pengawasan. Jawaban per butir
// disimpan terpisah (AskiJawaban) agar dapat disunting bertahap tanpa menulis
// ulang seluruh dokumen, dan bukti dukung disimpan sebagai lampiran (AskiBukti)
// yang memakai kembali pipeline unggah berkas surat.
// ---------------------------------------------------------------------------

// Status penggarapan audit.
const (
	AskiStatusDraft = "draft" // masih disunting
	AskiStatusFinal = "final" // ditetapkan — jawaban dikunci
)

// AskiAudit adalah kepala dokumen audit sekaligus "DATA UMUM" formulir.
type AskiAudit struct {
	ID uint `gorm:"primaryKey;autoIncrement" json:"id"`

	// Unit objek pengawasan: "up" (Unit Pengolah) atau "uk" (Unit Kearsipan).
	// Satu unit hanya boleh punya SATU audit per tahun pengawasan — dijaga
	// indeks unik gabungan agar tidak ada dua rekapitulasi yang bersaing.
	Unit string `gorm:"size:4;not null;uniqueIndex:idx_aski_unit_tahun_nama" json:"unit"`
	// TahunPengawasan: tahun kegiatan pengawasan dilaksanakan (mis. 2025).
	TahunPengawasan int `gorm:"not null;index;uniqueIndex:idx_aski_unit_tahun_nama" json:"tahun_pengawasan"`
	// NamaUnit: nama unit pengolah/kearsipan yang diaudit.
	NamaUnit string `gorm:"size:200;not null;uniqueIndex:idx_aski_unit_tahun_nama" json:"nama_unit"`

	// MasaAudit: rentang waktu penilaian kinerja (mis. 2024).
	MasaAudit int `gorm:"index" json:"masa_audit"`
	// KurunTahun: kurun waktu yang dihitung mundur dari masa audit (default 5).
	KurunTahun int `gorm:"default:5" json:"kurun_tahun"`
	// LingkupUnitPengolah menyaring data surat yang dibaca mesin rekognisi ke
	// SATU unit pengolah (nilai kolom "Unit Pengolah" pada registrasi surat).
	//
	// Tanpa ini, audit sebuah Seksi akan dihitung dari seluruh surat kecamatan
	// — angka yang benar untuk Unit Kearsipan, tetapi keliru untuk Unit
	// Pengolah. Kosong berarti seluruh kecamatan.
	LingkupUnitPengolah string `gorm:"size:150" json:"lingkup_unit_pengolah,omitempty"`

	// ----- DATA UMUM (formulir halaman pertama) -----
	AlamatUnit       string `gorm:"size:300" json:"alamat_unit,omitempty"`
	PerangkatDaerah  string `gorm:"size:200" json:"perangkat_daerah,omitempty"`
	PenanggungJawab  string `gorm:"size:200" json:"penanggung_jawab,omitempty"`
	JumlahArsiparis  int    `json:"jumlah_arsiparis"`
	JumlahPengelola  int    `json:"jumlah_pengelola"`
	VolumeArsipAktif string `gorm:"size:60" json:"volume_arsip_aktif,omitempty"` // teks: "-" bila belum diberkaskan
	ArsipTerdaftar   string `gorm:"size:60" json:"arsip_terdaftar,omitempty"`
	JumlahPengguna   int    `json:"jumlah_pengguna"`
	TahunArsipTertua int    `json:"tahun_arsip_tertua"`
	Narahubung       string `gorm:"size:150" json:"narahubung,omitempty"`
	NomorHP          string `gorm:"size:40" json:"nomor_hp,omitempty"`
	ArsipVital       string `gorm:"type:text" json:"arsip_vital,omitempty"`
	ArsipTerjaga     string `gorm:"type:text" json:"arsip_terjaga,omitempty"`
	ArsipNonTekstual string `gorm:"type:text" json:"arsip_non_tekstual,omitempty"`
	NaskahKhas       string `gorm:"type:text" json:"naskah_khas,omitempty"`

	// ----- PERNYATAAN AWAL (menentukan butir mana yang berlaku) -----
	Konvensional           bool `gorm:"default:true" json:"konvensional"`
	SepenuhnyaKonvensional bool `gorm:"default:false" json:"sepenuhnya_konvensional"`
	NaskahKonvensional     bool `gorm:"default:true" json:"naskah_konvensional"`

	// ----- Hasil perhitungan (disimpan agar daftar audit tidak perlu
	// menghitung ulang seluruh jawaban tiap kali dimuat) -----
	NilaiAkhir float64 `json:"nilai_akhir"`
	Predikat   string  `gorm:"size:40" json:"predikat,omitempty"`
	Dijawab    int     `json:"dijawab"`
	TotalButir int     `json:"total_butir"`

	Status       string     `gorm:"size:10;default:draft;index" json:"status"`
	Catatan      string     `gorm:"type:text" json:"catatan,omitempty"`
	DitetapkanAt *time.Time `json:"ditetapkan_at,omitempty"`
	DibuatOleh   string     `gorm:"size:60" json:"dibuat_oleh,omitempty"`

	Jawaban   []AskiJawaban `gorm:"foreignKey:AuditID;constraint:OnDelete:CASCADE" json:"jawaban,omitempty"`
	CreatedAt time.Time     `json:"created_at"`
	UpdatedAt time.Time     `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AskiAudit) TableName() string { return "aski_audit" }

// AskiJawaban adalah isian auditor untuk SATU butir pernyataan.
//
// Baris hanya dibuat ketika auditor menyentuh butirnya — ketidakhadiran baris
// berarti "belum dijawab", bukan "level 0". Perbedaan ini menjaga rekapitulasi
// tidak menampilkan audit setengah jadi sebagai audit bernilai rendah.
type AskiJawaban struct {
	ID      uint `gorm:"primaryKey;autoIncrement" json:"id"`
	AuditID uint `gorm:"not null;uniqueIndex:idx_aski_jawaban" json:"audit_id"`
	// KodeButir mengikuti kode instrumen, mis. "1.3.B.6" — stabil lintas versi.
	KodeButir string `gorm:"size:20;not null;uniqueIndex:idx_aski_jawaban" json:"kode_butir"`

	// Level 0–4 (-1 = belum dijawab, mis. baris dibuat hanya untuk prasyarat).
	//
	// SENGAJA tanpa tag `default:-1`: GORM menganggap 0 sebagai "nilai kosong"
	// dan menggantinya dengan default saat INSERT/upsert, sehingga opsi A
	// (Level 0) diam-diam tersimpan sebagai -1 ("Belum diisi"). Setiap pembuat
	// baris wajib mengisi Level secara eksplisit (-1 bila belum dijawab).
	Level int `json:"level"`
	// Opsi huruf a–e yang dipilih (redundan dengan Level, disimpan untuk
	// keterbacaan ekspor & risalah).
	Opsi string `gorm:"size:2" json:"opsi,omitempty"`
	// PrasyaratTerpenuhi menjawab baris prasyarat butir. Nil = tidak relevan.
	PrasyaratTerpenuhi *bool `json:"prasyarat_terpenuhi,omitempty"`

	// KondisiFaktual & CatatanPengawas mengisi kolom risalah (RHAS/BAB II).
	KondisiFaktual  string `gorm:"type:text" json:"kondisi_faktual,omitempty"`
	CatatanPengawas string `gorm:"type:text" json:"catatan_pengawas,omitempty"`
	Rekomendasi     string `gorm:"type:text" json:"rekomendasi,omitempty"`

	// ----- Jejak rekognisi otomatis -----
	// AutoLevel adalah level yang DISARANKAN sistem saat jawaban terakhir
	// disimpan (-1 bila sistem tidak menyarankan). Disimpan agar terlihat bila
	// auditor menyimpang dari saran — bahan telaah tim pengawas.
	// Tanpa `default:-1` karena alasan yang sama dengan Level di atas.
	AutoLevel     int    `json:"auto_level"`
	AutoRingkasan string `gorm:"type:text" json:"auto_ringkasan,omitempty"`
	AutoSumber    string `gorm:"size:16" json:"auto_sumber,omitempty"` // otomatis|manual|data_kurang
	// SumberJawaban menandai apakah level akhir mengikuti saran sistem
	// ("otomatis") atau ditetapkan auditor ("manual").
	SumberJawaban string `gorm:"size:16;default:manual" json:"sumber_jawaban"`

	Bukti     []AskiBukti `gorm:"foreignKey:JawabanID;constraint:OnDelete:CASCADE" json:"bukti,omitempty"`
	DiisiOleh string      `gorm:"size:60" json:"diisi_oleh,omitempty"`
	CreatedAt time.Time   `json:"created_at"`
	UpdatedAt time.Time   `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AskiJawaban) TableName() string { return "aski_jawaban" }

// Jenis bukti dukung.
const (
	// AskiBuktiBerkas: berkas diunggah ke SILITA (PDF/foto/dokumen).
	AskiBuktiBerkas = "berkas"
	// AskiBuktiTautan: tautan ke berkas di luar SILITA — Google Drive,
	// SRIKANDI, atau situs resmi. Banyak bukti dukung ASKI berupa map berisi
	// puluhan berkas yang memang lebih wajar dibagikan sebagai tautan.
	AskiBuktiTautan = "tautan"
	// AskiBuktiCatatan: keterangan tertulis tanpa lampiran — mis. rujukan ke
	// dokumen fisik ("Berita Acara No. 005/... arsip Subbag Umum, boks 12").
	AskiBuktiCatatan = "catatan"
)

// AskiBukti adalah satu bukti dukung sebuah butir. Bentuknya bisa BERKAS yang
// diunggah (dibaca lewat pipeline rekognisi surat, POST /aski-bukti-parse),
// TAUTAN ke penyimpanan luar, atau sekadar CATATAN tertulis.
type AskiBukti struct {
	ID        uint `gorm:"primaryKey;autoIncrement" json:"id"`
	JawabanID uint `gorm:"index;not null" json:"jawaban_id"`

	// Jenis: berkas | tautan | catatan.
	Jenis string `gorm:"size:10;default:berkas;index" json:"jenis"`

	// Diisi bila Jenis = berkas.
	FileURL  string `gorm:"size:512" json:"file_url,omitempty"`
	FileName string `gorm:"size:255" json:"file_name,omitempty"`
	// Tautan diisi bila Jenis = tautan (URL http/https).
	Tautan string `gorm:"size:1000" json:"tautan,omitempty"`
	// Keterangan: penjelasan bebas — wajib bila Jenis = catatan.
	Keterangan string `gorm:"type:text" json:"keterangan,omitempty"`
	// Judul bukti dukung (mis. "Tangkapan layar Daftar Naskah Keluar").
	Judul string `gorm:"size:255" json:"judul,omitempty"`

	// Hasil rekognisi berkas — diisi otomatis, dapat disunting auditor.
	Nomor        string     `gorm:"size:190" json:"nomor,omitempty"`
	Perihal      string     `gorm:"size:500" json:"perihal,omitempty"`
	TanggalSurat *time.Time `json:"tanggal_surat,omitempty"`
	// SuratID menautkan bukti ke arsip surat SILITA bila berkasnya memang
	// surat yang sudah terdaftar (rekognisi menemukan nomor yang cocok).
	SuratID *uint `gorm:"index" json:"surat_id,omitempty"`

	ExtractMethod string    `gorm:"size:20" json:"extract_method,omitempty"` // text | ocr
	DiunggahOleh  string    `gorm:"size:60" json:"diunggah_oleh,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AskiBukti) TableName() string { return "aski_bukti" }
