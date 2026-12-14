// Package arsip memuat logika domain kearsipan SILITA: kode klasifikasi
// arsip (SE Setda Makassar No. 000.5.1/1/DK/I/2026 jo. Permendagri 83/2022),
// daur hidup arsip dinamis (UU 43/2009, PP 28/2012), retensi & nasib akhir
// (Permendagri 20/2024), serta klasifikasi keamanan/akses (SKKAAD).
//
// Paket ini sengaja bebas dependensi database/HTTP agar mudah diuji dan
// dipakai ulang — handler hanya merangkai fungsi-fungsi di sini.
package arsip

import "fmt"

// ---------------------------------------------------------------------------
// Status daur hidup arsip (state machine penyusutan)
// ---------------------------------------------------------------------------

// Status daur hidup arsip dinamis. Alur normal:
//
//	aktif → inaktif → usul_musnah → dimusnahkan   (nasib akhir: musnah)
//	              └─→ usul_serah  → diserahkan    (nasib akhir: permanen)
type Status string

const (
	StatusAktif       Status = "aktif"       // di Unit Pengolah (Central File)
	StatusInaktif     Status = "inaktif"     // dipindah ke Unit Kearsipan/Records Center
	StatusUsulMusnah  Status = "usul_musnah" // masuk Daftar Arsip Usul Musnah
	StatusUsulSerah   Status = "usul_serah"  // diusulkan serah ke Lembaga Kearsipan
	StatusDimusnahkan Status = "dimusnahkan" // selesai — dengan Berita Acara Pemusnahan
	StatusDiserahkan  Status = "diserahkan"  // selesai — dengan Berita Acara Penyerahan
)

// StatusLabels memetakan status → label tampilan.
var StatusLabels = map[Status]string{
	StatusAktif:       "Aktif",
	StatusInaktif:     "Inaktif",
	StatusUsulMusnah:  "Usul Musnah",
	StatusUsulSerah:   "Usul Serah",
	StatusDimusnahkan: "Dimusnahkan",
	StatusDiserahkan:  "Diserahkan",
}

// transitions mendefinisikan transisi status yang sah (state machine).
// Transisi mundur satu tahap diizinkan untuk koreksi kesalahan input,
// KECUALI dari status final (dimusnahkan/diserahkan) yang tak bisa kembali.
var transitions = map[Status][]Status{
	StatusAktif:      {StatusInaktif},
	StatusInaktif:    {StatusUsulMusnah, StatusUsulSerah, StatusAktif},
	StatusUsulMusnah: {StatusDimusnahkan, StatusInaktif},
	StatusUsulSerah:  {StatusDiserahkan, StatusInaktif},
	// dimusnahkan & diserahkan = final.
}

// ValidStatus memeriksa apakah sebuah string merupakan status arsip yang sah.
func ValidStatus(s string) bool {
	_, ok := StatusLabels[Status(s)]
	return ok
}

// CanTransition memeriksa keabsahan transisi status from → to.
func CanTransition(from, to Status) error {
	if from == to {
		return fmt.Errorf("status arsip sudah %q", StatusLabels[to])
	}
	for _, allowed := range transitions[from] {
		if allowed == to {
			return nil
		}
	}
	return fmt.Errorf("transisi %q → %q tidak diizinkan (alur: Aktif → Inaktif → Usul Musnah/Serah → Dimusnahkan/Diserahkan)", StatusLabels[from], StatusLabels[to])
}

// ---------------------------------------------------------------------------
// Enumerasi metadata arsip (Permendagri 20/2024 & format daftar penyusutan)
// ---------------------------------------------------------------------------

// Klasifikasi keamanan arsip dinamis (SKKAAD — Permendagri 20/2024 Pasal 7).
var KeamananOptions = []string{"Biasa/Terbuka", "Terbatas", "Rahasia"}

// Nasib akhir arsip pada JRA (Permendagri 20/2024 Pasal 5).
const (
	NasibMusnah         = "musnah"
	NasibPermanen       = "permanen"
	NasibDinilaiKembali = "dinilai_kembali"
)

// NasibAkhirLabels memetakan nasib akhir → label tampilan.
var NasibAkhirLabels = map[string]string{
	NasibMusnah:         "Musnah",
	NasibPermanen:       "Permanen (diserahkan)",
	NasibDinilaiKembali: "Dinilai Kembali",
}

// Tingkat perkembangan naskah (format daftar pemusnahan/penyerahan).
var TingkatPerkembanganOptions = []string{"Asli", "Tembusan", "Salinan", "Fotocopy"}

// Satuan jumlah arsip pada daftar penyusutan.
var SatuanArsipOptions = []string{"Lembar", "Berkas", "Boks", "Bundel", "Jilid"}

// ValidKeamanan memeriksa nilai klasifikasi keamanan ('' = belum diisi, sah).
func ValidKeamanan(v string) bool {
	if v == "" {
		return true
	}
	for _, o := range KeamananOptions {
		if o == v {
			return true
		}
	}
	return false
}

// ValidNasibAkhir memeriksa nilai nasib akhir ('' = belum diisi, sah).
func ValidNasibAkhir(v string) bool {
	return v == "" || v == NasibMusnah || v == NasibPermanen || v == NasibDinilaiKembali
}
