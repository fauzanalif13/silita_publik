package model

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"time"
)

// Kunci pengaturan yang dikenal sistem
const (
	SettingKontak    = "kontak"    // alamat, telepon, whatsapp, email, jam layanan
	SettingProfil    = "profil"    // visi, misi, sambutan
	SettingBeranda   = "beranda"   // hero, section berita, kartu komitmen, statistik, CTA
	SettingFooter    = "footer"    // teks tentang, sosial media, tautan cepat, tautan layanan
	SettingKelurahan = "kelurahan" // daftar Kantor Kelurahan: foto & informasi tiap kelurahan
	SettingBerita    = "berita"    // konten halaman Berita (mis. gambar hero)
	SettingLayanan   = "layanan"   // konten halaman Layanan (mis. gambar hero)
	// SettingStandarPelayanan menyimpan daftar Standar Pelayanan (5 layanan)
	// beserta seluruh komponennya sebagai JSON.
	SettingStandarPelayanan = "standar_pelayanan"
	// SettingMaklumat menyimpan Maklumat Pelayanan (pernyataan komitmen + PDF).
	SettingMaklumat = "maklumat"
	// SettingKodeEtik menyimpan Kode Etik Pelayanan ASN (judul, deskripsi,
	// daftar butir kode etik, dan tautan PDF resmi) — tampil di halaman
	// Layanan website publik.
	SettingKodeEtik = "kode_etik"
	// SettingSKM menyimpan laporan Survei Kepuasan Masyarakat (nilai konversi,
	// indeks, mutu, periode, responden, unsur tertinggi/terendah, PDF) —
	// tampil di halaman Berita website publik.
	SettingSKM = "skm"
	// SettingPemilahanSampah menyimpan panduan Gerakan Pemilahan Sampah
	// (tenggat TPA Tamangapa, 4 jenis sampah beserta cara pengolahannya,
	// kewajiban, sanksi, dasar hukum, direktori titik Bank Sampah Unit per
	// kelurahan, dan lampiran PDF Instruksi Wali Kota) — tampil di halaman
	// Berita website publik. Nilainya JSON bebas, jadi penambahan field baru
	// tidak memerlukan migrasi maupun perubahan handler.
	SettingPemilahanSampah = "pemilahan_sampah"
	// SettingBankSampah menyimpan direktori titik Bank Sampah Unit (BSU) per
	// kelurahan — judul bagian, pengantar, dan daftar titiknya (nama, alamat,
	// RT/RW, pengelola, kontak, koordinat) — tampil di halaman Berita website
	// publik dan dikelola lewat submenu Berita → Bank Sampah.
	//
	// Dipisahkan dari SettingPemilahanSampah: daftar ini berubah jauh lebih
	// sering daripada panduan pemilahannya, sedangkan menyimpan satu setting
	// berarti MENIMPA seluruh dokumen JSON-nya. Digabung, setiap penyuntingan
	// direktori berisiko menghapus suntingan panduan admin lain.
	SettingBankSampah = "bank_sampah"
	// SettingFaq menyimpan daftar Tanya Jawab (FAQ) halaman /faq website
	// publik: kategori, pertanyaan, jawaban, urutan, dan penanda sembunyi.
	//
	// Halaman FAQ dibuat untuk menangkap pencarian Google berbentuk pertanyaan
	// ("kecamatan tamalanrea buka jam berapa"), jadi isinya perlu bisa
	// disesuaikan admin tanpa deploy ulang.
	SettingFaq = "faq"
	// SettingWatermark menyimpan template watermark foto Absensi Acara Kegiatan
	// (teks, logo, stempel tanggal/jam/lokasi, posisi & tampilan).
	SettingWatermark = "watermark"
)

// PublicSettingKeys adalah kunci pengaturan yang boleh dibaca publik (tanpa
// login) untuk ditampilkan di website tamalanreakec.
var PublicSettingKeys = map[string]bool{
	SettingFaq:              true,
	SettingStandarPelayanan: true,
	SettingMaklumat:         true,
	SettingKodeEtik:         true,
	SettingSKM:              true,
	SettingPemilahanSampah:  true,
	SettingBankSampah:       true,
}

// JSONValue menyimpan payload JSON bebas pada kolom JSONB.
// Dipakai agar struktur konten (kontak/profil) fleksibel tanpa migrasi skema.
type JSONValue json.RawMessage

// Value mengubah JSONValue menjadi nilai JSONB untuk PostgreSQL.
func (j JSONValue) Value() (driver.Value, error) {
	if len(j) == 0 {
		return []byte("{}"), nil
	}
	return []byte(j), nil
}

// Scan membaca nilai JSONB dari PostgreSQL.
func (j *JSONValue) Scan(value interface{}) error {
	if value == nil {
		*j = JSONValue("{}")
		return nil
	}
	switch v := value.(type) {
	case []byte:
		*j = JSONValue(append([]byte(nil), v...))
	case string:
		*j = JSONValue(v)
	default:
		return errors.New("tipe kolom JSONB tidak dikenali")
	}
	return nil
}

// MarshalJSON membuat JSONValue diserialisasi apa adanya (bukan base64).
func (j JSONValue) MarshalJSON() ([]byte, error) {
	if len(j) == 0 {
		return []byte("null"), nil
	}
	return j, nil
}

// UnmarshalJSON menyimpan JSON mentah apa adanya.
func (j *JSONValue) UnmarshalJSON(data []byte) error {
	*j = JSONValue(append([]byte(nil), data...))
	return nil
}

// SiteSetting menyimpan konten situs berbasis key-value (kontak, profil, dll).
type SiteSetting struct {
	Key       string    `gorm:"primaryKey;size:60" json:"key"`
	Value     JSONValue `gorm:"type:jsonb;not null" json:"value"`
	UpdatedBy string    `gorm:"size:60" json:"updated_by,omitempty"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas SiteSetting.
func (SiteSetting) TableName() string {
	return "site_settings"
}
