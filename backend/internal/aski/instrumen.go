// Package aski memuat instrumen dan mesin penilaian Audit Sistem Kearsipan
// Internal (ASKI) Pemerintah Daerah — formulir resmi ANRI untuk pengawasan
// kearsipan internal pada UNIT PENGOLAH (UP) dan UNIT KEARSIPAN (UK).
//
// Dasar: UU 43/2009, PP 28/2012, Perka/Peraturan ANRI tentang pengawasan
// kearsipan, serta Formulir ASKI PEMDA 2025 (Lembar Kerja UP & UK).
//
// Paket ini SENGAJA bebas dependensi database/HTTP agar mudah diuji dan
// dipakai ulang: handler hanya merangkai fungsi-fungsi di sini. Butir
// instrumen tidak ditulis sebagai kode, melainkan dibaca dari berkas JSON
// hasil ekstraksi formulir resmi (data/aski_up.json & data/aski_uk.json) —
// sehingga pembaruan formulir cukup mengganti berkas datanya.
package aski

import (
	"embed"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
)

//go:embed data/aski_up.json data/aski_uk.json
var instrumenFS embed.FS

// Unit adalah objek pengawasan: unit pengolah atau unit kearsipan.
type Unit string

const (
	UnitPengolah  Unit = "up" // Bidang/Seksi pencipta arsip (central file)
	UnitKearsipan Unit = "uk" // Unit Kearsipan / records center
)

// UnitLabels memetakan unit → label tampilan.
var UnitLabels = map[Unit]string{
	UnitPengolah:  "Unit Pengolah",
	UnitKearsipan: "Unit Kearsipan",
}

// ValidUnit memeriksa apakah string merupakan unit objek pengawasan yang sah.
func ValidUnit(s string) bool {
	_, ok := UnitLabels[Unit(s)]
	return ok
}

// ---------------------------------------------------------------------------
// Struktur instrumen (mengikuti hierarki formulir resmi)
//
//	Aspek → Sub-Aspek → Bagian (Elektronik/Konvensional) → Pernyataan → Opsi
//
// ---------------------------------------------------------------------------

// Opsi adalah satu pilihan jawaban (a–e) sebuah pernyataan. Level 0–4 dipetakan
// ke skor 0/20/50/70/100 sesuai tabel "REFERENSI NILAI DAN LEVEL".
type Opsi struct {
	Huruf      string `json:"huruf"` // "a".."e"
	Level      int    `json:"level"` // 0..4
	Skor       int    `json:"skor"`  // 0,20,50,70,100
	Teks       string `json:"teks"`
	Keterangan string `json:"keterangan,omitempty"`
}

// Pernyataan adalah satu butir yang dinilai auditor.
type Pernyataan struct {
	// Kode unik & stabil, mis. "1.3.B.6" (UP) atau "1.4.2" (UK). Dipakai
	// sebagai kunci jawaban di basis data — JANGAN diubah tanpa migrasi.
	Kode string `json:"kode"`
	No   int    `json:"no"`
	Teks string `json:"teks"`
	// Definisi operasional & bukti dukung yang diminta formulir.
	Definisi string `json:"definisi,omitempty"`
	// Dasar hukum butir ini.
	DasarHukum string `json:"dasar_hukum,omitempty"`
	// Prasyarat: pernyataan pendahulu berjawaban YA/TIDAK. Bila dijawab
	// TIDAK, butir ini TIDAK BERLAKU — dikeluarkan dari nilai maupun nilai
	// standar (mis. "Terdapat arsip vital di unit pengolah terkait").
	Prasyarat string `json:"prasyarat,omitempty"`
	// TidakDinilai menandai butir yang formulir resminya memberi tanda "-"
	// pada kolom LEVEL & SKOR — tetap ditampilkan sebagai bahan telaah, tetapi
	// tidak pernah masuk nilai maupun nilai standar.
	TidakDinilai bool `json:"tidak_dinilai,omitempty"`
	// BerlakuBila membuat butir ini bergantung pada JAWABAN butir lain, mis.
	// butir kompetensi pengelola arsip yang hanya dinilai bila unit menjawab
	// "tidak tersedia arsiparis" pada butir sebelumnya.
	BerlakuBila *SyaratButir `json:"berlaku_bila,omitempty"`
	// CatatanPenilaian menjelaskan aturan khusus di atas kepada auditor.
	CatatanPenilaian string `json:"catatan_penilaian,omitempty"`
	Opsi             []Opsi `json:"opsi"`
}

// SyaratButir menyatakan ketergantungan sebuah butir pada jawaban butir lain.
type SyaratButir struct {
	Kode string `json:"kode"` // kode butir acuan
	Opsi string `json:"opsi"` // huruf opsi yang harus terpilih pada butir acuan
}

// Bagian memisahkan butir bermedia elektronik (aplikasi SRIKANDI/sejenis) dari
// butir konvensional. Pada instrumen UK tidak ada pemisahan ini (Media "umum").
type Bagian struct {
	Kode       string       `json:"kode"` // "A" | "B" | ""
	Nama       string       `json:"nama"`
	Media      string       `json:"media"` // elektronik | konvensional | umum
	Pernyataan []Pernyataan `json:"pernyataan"`
}

// SubAspek adalah kelompok penilaian berbobot (mis. 1.3 Pemeliharaan).
type SubAspek struct {
	Kode string `json:"kode"`
	Nama string `json:"nama"`
	// Bobot dipakai saat unit MASIH mengelola arsip konvensional (campuran).
	Bobot float64 `json:"bobot"`
	// BobotElektronik dipakai saat unit sepenuhnya elektronik — formulir UP
	// mendistribusikan ulang bobot Penyusutan ke sub-aspek lain.
	BobotElektronik float64  `json:"bobot_elektronik"`
	Bagian          []Bagian `json:"bagian"`
}

// Aspek adalah kelompok tertinggi (Pengelolaan Arsip Dinamis / Sumber Daya).
type Aspek struct {
	Kode  string     `json:"kode"`
	Nama  string     `json:"nama"`
	Bobot float64    `json:"bobot"`
	Sub   []SubAspek `json:"sub"`
}

// Instrumen adalah satu lembar kerja ASKI utuh untuk sebuah unit.
type Instrumen struct {
	Unit  Unit    `json:"unit"`
	Nama  string  `json:"nama"`
	Judul string  `json:"judul"`
	Tahun int     `json:"tahun"`
	Aspek []Aspek `json:"aspek"`
}

// ---------------------------------------------------------------------------
// Pemuatan instrumen (sekali, lalu di-cache)
// ---------------------------------------------------------------------------

var (
	instrumenOnce sync.Once
	instrumenMap  map[Unit]*Instrumen
	instrumenErr  error
)

func loadInstrumen() {
	instrumenMap = make(map[Unit]*Instrumen, 2)
	for unit, file := range map[Unit]string{
		UnitPengolah:  "data/aski_up.json",
		UnitKearsipan: "data/aski_uk.json",
	} {
		raw, err := instrumenFS.ReadFile(file)
		if err != nil {
			instrumenErr = fmt.Errorf("instrumen ASKI %s tidak terbaca: %w", unit, err)
			return
		}
		var ins Instrumen
		if err := json.Unmarshal(raw, &ins); err != nil {
			instrumenErr = fmt.Errorf("instrumen ASKI %s tidak valid: %w", unit, err)
			return
		}
		instrumenMap[unit] = &ins
	}
}

// Get mengembalikan instrumen ASKI sebuah unit. Instrumen bersifat READ-ONLY —
// pemanggil tidak boleh memodifikasi isinya.
func Get(unit Unit) (*Instrumen, error) {
	instrumenOnce.Do(loadInstrumen)
	if instrumenErr != nil {
		return nil, instrumenErr
	}
	ins, ok := instrumenMap[unit]
	if !ok {
		return nil, fmt.Errorf("unit %q tidak dikenal (gunakan up atau uk)", unit)
	}
	return ins, nil
}

// ---------------------------------------------------------------------------
// Penelusuran butir
// ---------------------------------------------------------------------------

// ButirRef menautkan sebuah pernyataan ke induknya — dipakai saat menyusun
// rekapitulasi, risalah, dan hasil rekognisi otomatis.
type ButirRef struct {
	Aspek      *Aspek
	Sub        *SubAspek
	Bagian     *Bagian
	Pernyataan *Pernyataan
}

// Butir mengembalikan seluruh pernyataan instrumen beserta induknya, berurutan
// sesuai formulir.
func (ins *Instrumen) Butir() []ButirRef {
	out := make([]ButirRef, 0, 32)
	for ai := range ins.Aspek {
		a := &ins.Aspek[ai]
		for si := range a.Sub {
			s := &a.Sub[si]
			for bi := range s.Bagian {
				b := &s.Bagian[bi]
				for pi := range b.Pernyataan {
					out = append(out, ButirRef{Aspek: a, Sub: s, Bagian: b, Pernyataan: &b.Pernyataan[pi]})
				}
			}
		}
	}
	return out
}

// Cari menemukan satu pernyataan berdasarkan kodenya.
func (ins *Instrumen) Cari(kode string) (ButirRef, bool) {
	kode = strings.TrimSpace(kode)
	for _, ref := range ins.Butir() {
		if ref.Pernyataan.Kode == kode {
			return ref, true
		}
	}
	return ButirRef{}, false
}

// JumlahButir menghitung total pernyataan pada instrumen.
func (ins *Instrumen) JumlahButir() int { return len(ins.Butir()) }
