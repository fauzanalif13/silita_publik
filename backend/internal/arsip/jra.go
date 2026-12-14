package arsip

import "strings"

// ---------------------------------------------------------------------------
// Default metadata kearsipan otomatis (pola JRA — Permendagri 20/2024)
//
// Nilai default diturunkan dari pola umum Jadwal Retensi Arsip fasilitatif &
// substantif pada Permendagri 20/2024 (retensi aktif/inaktif, nasib akhir,
// klasifikasi keamanan) yang dipetakan ke kelompok kode klasifikasi arsip
// (Permendagri 83/2022 / SE Setda Makassar 2026) serta jenis & sifat naskah.
//
// Sistem HANYA mengisi field yang masih kosong — isian admin tidak pernah
// ditimpa, dan seluruh nilai tetap dapat diedit manual di form.
// ---------------------------------------------------------------------------

// Defaults adalah paket nilai default metadata kearsipan sebuah naskah.
type Defaults struct {
	RetensiAktif        int
	RetensiInaktif      int
	NasibAkhir          string // musnah | permanen | dinilai_kembali
	Keamanan            string // Biasa/Terbuka | Terbatas | Rahasia
	TingkatPerkembangan string // Asli (default naskah yang diterima/diterbitkan)
	Satuan              string // Lembar (default)
}

// groupDefault: default per KELOMPOK kode klasifikasi (3 digit pertama),
// mengikuti pola retensi JRA per fungsi.
var groupDefaults = map[string]Defaults{
	"000": {2, 3, NasibMusnah, "Biasa/Terbuka", "Asli", "Lembar"},          // Umum/ketatausahaan
	"100": {2, 3, NasibDinilaiKembali, "Biasa/Terbuka", "Asli", "Lembar"},  // Pemerintahan
	"200": {2, 3, NasibDinilaiKembali, "Biasa/Terbuka", "Asli", "Lembar"},  // Politik
	"300": {2, 3, NasibMusnah, "Terbatas", "Asli", "Lembar"},               // Keamanan & ketertiban
	"400": {2, 3, NasibMusnah, "Biasa/Terbuka", "Asli", "Lembar"},          // Kesejahteraan rakyat
	"500": {2, 3, NasibMusnah, "Biasa/Terbuka", "Asli", "Lembar"},          // Perekonomian
	"600": {2, 3, NasibMusnah, "Biasa/Terbuka", "Asli", "Lembar"},          // Pekerjaan umum
	"700": {2, 3, NasibDinilaiKembali, "Terbatas", "Asli", "Lembar"},       // Pengawasan
	"800": {2, 3, NasibMusnah, "Terbatas", "Asli", "Lembar"},               // Kepegawaian
	"900": {2, 8, NasibMusnah, "Terbatas", "Asli", "Lembar"},               // Keuangan (retensi panjang: pertanggungjawaban)
}

// fallbackDefault dipakai bila kelompok kode tidak dikenali.
var fallbackDefault = Defaults{2, 3, NasibMusnah, "Biasa/Terbuka", "Asli", "Lembar"}

// jenisRule menyesuaikan default berdasarkan JENIS naskah (lebih spesifik
// dari kelompok kode). Kunci dicocokkan sebagai substring nama jenis/kategori
// (huruf kecil).
type jenisRule struct {
	keyword        string
	retAktif       int
	retInaktif     int
	nasib          string
}

// Urutan penting: aturan lebih spesifik lebih dulu.
var jenisRules = []jenisRule{
	{"keputusan", 2, 3, NasibPermanen},     // SK = nilai guna sekunder → permanen
	{"berita acara", 2, 3, NasibPermanen},  // BA penyusutan/serah terima → permanen
	{"perjanjian", 2, 3, NasibPermanen},    // MoU/kerja sama
	{"mou", 2, 3, NasibPermanen},
	{"undangan", 1, 1, NasibMusnah},        // undangan: retensi pendek
	{"pengumuman", 1, 1, NasibMusnah},
	{"edaran", 1, 2, NasibMusnah},          // kopi edaran (master di pencipta)
	{"pemberitahuan", 1, 1, NasibMusnah},
	{"tugas", 1, 2, NasibMusnah},           // surat tugas/perintah
	{"perintah", 1, 2, NasibMusnah},
	{"nota dinas", 1, 2, NasibMusnah},
	{"pengantar", 1, 1, NasibMusnah},
	{"keterangan", 1, 2, NasibMusnah},
	{"pernyataan", 1, 2, NasibMusnah},
	{"rekomendasi", 1, 2, NasibMusnah},
	{"kuasa", 1, 2, NasibMusnah},
	{"cuti", 1, 2, NasibMusnah},
	{"laporan", 2, 3, NasibDinilaiKembali},
}

// DefaultsFor menghitung default metadata kearsipan sebuah naskah dari
// kode klasifikasi + jenis naskah/kategori + sifat naskah.
func DefaultsFor(kode, jenisNaskah, sifat string) Defaults {
	// 1) Basis: kelompok kode klasifikasi (3 digit pertama).
	d := fallbackDefault
	if len(kode) >= 3 {
		if g, ok := groupDefaults[kode[:3]]; ok {
			d = g
		}
	}
	// 2) Penyesuaian per jenis naskah (lebih spesifik).
	low := strings.ToLower(jenisNaskah)
	for _, r := range jenisRules {
		if strings.Contains(low, r.keyword) {
			d.RetensiAktif = r.retAktif
			d.RetensiInaktif = r.retInaktif
			d.NasibAkhir = r.nasib
			break
		}
	}
	// 3) Sifat naskah menentukan klasifikasi keamanan (SKKAAD).
	switch strings.ToLower(strings.TrimSpace(sifat)) {
	case "rahasia":
		d.Keamanan = "Rahasia"
	case "penting", "terbatas":
		d.Keamanan = "Terbatas"
	}
	return d
}

// ApplyDefaults mengisi HANYA field yang masih kosong pada nilai-nilai
// metadata (pointer) dari Defaults — isian admin tidak pernah ditimpa.
func (d Defaults) ApplyDefaults(retAktif, retInaktif *int, nasib, keamanan, tingkat, satuan *string) {
	if *retAktif == 0 && *retInaktif == 0 {
		*retAktif = d.RetensiAktif
		*retInaktif = d.RetensiInaktif
	}
	if strings.TrimSpace(*nasib) == "" {
		*nasib = d.NasibAkhir
	}
	if strings.TrimSpace(*keamanan) == "" {
		*keamanan = d.Keamanan
	}
	if strings.TrimSpace(*tingkat) == "" {
		*tingkat = d.TingkatPerkembangan
	}
	if strings.TrimSpace(*satuan) == "" {
		*satuan = d.Satuan
	}
}
