package arsip

import (
	_ "embed"
	"encoding/json"
	"strings"
)

// KodeKlasifikasi adalah satu entri kode klasifikasi arsip hierarkis,
// mis. {Kode: "000.1.2", Label: "Perjalanan Dinas Dalam Negeri"}.
type KodeKlasifikasi struct {
	Kode  string `json:"kode"`
	Label string `json:"label"`
}

// klasifikasiJSON: seluruh kode klasifikasi arsip (2.967 entri) hasil
// ekstraksi Lampiran A SE Setda Kota Makassar No. 000.5.1/1/DK/I/2026
// (berdasarkan Permendagri 83/2022). Catatan normalisasi: kode "270.04.05"
// pada dokumen asli adalah salah ketik dan dinormalkan menjadi "200.2.4.5".
//
//go:embed data/klasifikasi_se2026.json
var klasifikasiJSON []byte

// SeedKlasifikasi mengurai seluruh kode klasifikasi bawaan dari SE 2026.
func SeedKlasifikasi() ([]KodeKlasifikasi, error) {
	var out []KodeKlasifikasi
	if err := json.Unmarshal(klasifikasiJSON, &out); err != nil {
		return nil, err
	}
	return out, nil
}

// ParentKode mengembalikan kode induk sebuah kode klasifikasi
// ("000.1.2" → "000.1"; kode level teratas → "").
func ParentKode(kode string) string {
	if i := strings.LastIndex(kode, "."); i > 0 {
		return kode[:i]
	}
	return ""
}

// LevelKode menghitung kedalaman kode (level 1 = "000", level 2 = "000.1", dst.).
func LevelKode(kode string) int {
	if kode == "" {
		return 0
	}
	return strings.Count(kode, ".") + 1
}

// ValidKode memeriksa format kode klasifikasi: tiga digit lalu segmen
// numerik dipisah titik (mis. "000", "100.2", "800.1.2.3").
func ValidKode(kode string) bool {
	if len(kode) < 3 {
		return false
	}
	for i, seg := range strings.Split(kode, ".") {
		if seg == "" {
			return false
		}
		if i == 0 && len(seg) != 3 {
			return false
		}
		for _, r := range seg {
			if r < '0' || r > '9' {
				return false
			}
		}
	}
	return true
}

// ---------------------------------------------------------------------------
// Singkatan perangkat daerah (Lampiran B SE 2026) — lingkup Tamalanrea
// ---------------------------------------------------------------------------

// SingkatanKecamatan adalah kode Kecamatan Tamalanrea pada penomoran naskah
// dinas lingkup Pemerintah Kota Makassar.
const SingkatanKecamatan = "KCT"

// SingkatanKelurahan memetakan kelurahan di Kecamatan Tamalanrea → singkatan
// resmi sesuai Lampiran B SE 2026.
var SingkatanKelurahan = map[string]string{
	"Bira":             "BR",
	"Parangloe":        "PRL",
	"Kapasa":           "KPS",
	"Kapasa Raya":      "KKR",
	"Tamalanrea":       "TMR",
	"Buntusu":          "KBS",
	"Tamalanrea Jaya":  "TJ",
	"Tamalanrea Indah": "TI",
}
