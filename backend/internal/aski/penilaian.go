package aski

import (
	"math"
	"strings"
)

// ---------------------------------------------------------------------------
// Mesin penilaian ASKI
//
// Alur perhitungan (persis formulir REKAPITULASI):
//
//	skor butir      = tabel level → skor (0/20/50/70/100)
//	nilai sub-aspek = (Σ skor butir / nilai standar) × bobot sub-aspek × 100
//	nilai aspek     = Σ nilai sub-aspek
//	nilai akhir     = Σ (nilai aspek × bobot aspek)
//	predikat        = tangga AA/A/BB/B/CC/C/D
//
// "Nilai standar" adalah 100 × jumlah butir YANG BERLAKU. Butir tidak berlaku
// bila bagiannya dimatikan oleh pernyataan awal, atau prasyaratnya dijawab
// TIDAK — perlakuan yang sama dengan formulir, namun dinyatakan sebagai aturan
// tunggal alih-alih rumus per sel sehingga tidak perlu diubah saat jumlah butir
// bertambah.
// ---------------------------------------------------------------------------

// SkorLevel memetakan level 0–4 → skor, sesuai "REFERENSI NILAI DAN LEVEL".
var SkorLevel = [5]int{0, 20, 50, 70, 100}

// SkorUntukLevel mengembalikan skor sebuah level; level di luar 0–4 → 0.
func SkorUntukLevel(level int) int {
	if level < 0 || level > 4 {
		return 0
	}
	return SkorLevel[level]
}

// Kondisi adalah "PERNYATAAN AWAL" formulir — jawaban di sini menentukan
// bagian mana yang berlaku dan bobot sub-aspek mana yang dipakai.
type Kondisi struct {
	// Konvensional: unit MASIH menciptakan & mengelola arsip konvensional
	// (tidak ada surat pernyataan bebas arsip konvensional). Formulir UP sel C7.
	Konvensional bool `json:"konvensional"`
	// SepenuhnyaKonvensional: unit sama sekali tidak memakai aplikasi
	// (SRIKANDI/sejenis). Formulir UP sel C8.
	SepenuhnyaKonvensional bool `json:"sepenuhnya_konvensional"`
	// NaskahKonvensional: masih terdapat pembuatan naskah dinas secara
	// konvensional. Formulir UP sel C11 — khusus Sub-Aspek Penciptaan.
	NaskahKonvensional bool `json:"naskah_konvensional"`
}

// KondisiDefault adalah keadaan paling umum di Kecamatan Tamalanrea: naskah
// dinas sudah elektronik lewat SILITA, namun arsip konvensional masih dikelola.
func KondisiDefault() Kondisi {
	return Kondisi{Konvensional: true, SepenuhnyaKonvensional: false, NaskahKonvensional: true}
}

// Jawaban adalah isian auditor untuk satu pernyataan.
type Jawaban struct {
	Kode string `json:"kode"`
	// Level 0–4 (-1 = belum dijawab).
	Level int `json:"level"`
	// Opsi huruf a–e yang dipilih — dipakai butir lain yang bergantung pada
	// jawaban ini (lihat Pernyataan.BerlakuBila).
	Opsi string `json:"opsi,omitempty"`
	// PrasyaratTerpenuhi menjawab baris prasyarat butir (bila ada). Nil =
	// dianggap terpenuhi, agar butir tanpa prasyarat tidak perlu isian.
	PrasyaratTerpenuhi *bool `json:"prasyarat_terpenuhi,omitempty"`
}

// Terjawab menandai jawaban yang levelnya sudah dipilih.
func (j Jawaban) Terjawab() bool { return j.Level >= 0 && j.Level <= 4 }

// ---------------------------------------------------------------------------
// Keberlakuan butir
// ---------------------------------------------------------------------------

// BagianBerlaku memutuskan apakah sebuah bagian dinilai pada kondisi tertentu.
//
//   - Bagian ELEKTRONIK gugur bila unit sama sekali tidak memakai aplikasi.
//   - Bagian KONVENSIONAL gugur bila unit sudah bebas arsip konvensional;
//     khusus Sub-Aspek Penciptaan, juga gugur bila tidak ada lagi pembuatan
//     naskah dinas secara konvensional.
func BagianBerlaku(sub *SubAspek, b *Bagian, k Kondisi) bool {
	switch b.Media {
	case "elektronik":
		return !k.SepenuhnyaKonvensional
	case "konvensional":
		if !k.Konvensional {
			return false
		}
		if isPenciptaan(sub) && !k.NaskahKonvensional {
			return false
		}
		return true
	default: // "umum" — instrumen Unit Kearsipan tidak memisahkan media.
		return true
	}
}

// isPenciptaan menandai Sub-Aspek Penciptaan (1.1 pada instrumen UP), satu-
// satunya sub-aspek yang bagian konvensionalnya dikunci pernyataan awal C11.
func isPenciptaan(sub *SubAspek) bool { return sub != nil && sub.Kode == "1.1" }

// ButirBerlaku memutuskan apakah satu pernyataan ikut dinilai. Sebuah butir
// gugur bila salah satu dari empat hal berikut terjadi:
//
//  1. formulir resmi memberinya tanda "-" (TidakDinilai);
//  2. bagiannya dimatikan oleh pernyataan awal;
//  3. prasyaratnya dijawab TIDAK; atau
//  4. butir acuannya (BerlakuBila) tidak dijawab pada opsi yang disyaratkan.
//
// Butir yang gugur dikeluarkan dari nilai DAN dari nilai standar, sehingga
// tidak menyeret turun nilai unit yang memang tidak berkewajiban memenuhinya.
func ButirBerlaku(ref ButirRef, jawaban map[string]Jawaban, k Kondisi) bool {
	p := ref.Pernyataan
	if p.TidakDinilai {
		return false
	}
	if !BagianBerlaku(ref.Sub, ref.Bagian, k) {
		return false
	}
	if j, ada := jawaban[p.Kode]; ada && p.Prasyarat != "" &&
		j.PrasyaratTerpenuhi != nil && !*j.PrasyaratTerpenuhi {
		return false
	}
	if !syaratButirTerpenuhi(p, jawaban) {
		return false
	}
	return true
}

// bobotSub memilih bobot sub-aspek sesuai kondisi: unit yang sudah bebas arsip
// konvensional memakai bobot hasil redistribusi.
func bobotSub(s *SubAspek, k Kondisi) float64 {
	if k.Konvensional {
		return s.Bobot
	}
	return s.BobotElektronik
}

// ---------------------------------------------------------------------------
// Hasil perhitungan
// ---------------------------------------------------------------------------

// NilaiSubAspek adalah baris rekapitulasi sebuah sub-aspek.
type NilaiSubAspek struct {
	Kode string `json:"kode"`
	Nama string `json:"nama"`
	// Standar = 100 × jumlah butir berlaku.
	Standar int `json:"nilai_standar"`
	// Nilai = Σ skor butir berlaku yang sudah dijawab.
	Nilai   int     `json:"nilai"`
	Bobot   float64 `json:"bobot"`
	Hasil   float64 `json:"nilai_sub_aspek"`
	Butir   int     `json:"jumlah_butir"`
	Dijawab int     `json:"jumlah_dijawab"`
}

// NilaiAspek adalah baris rekapitulasi sebuah aspek.
type NilaiAspek struct {
	Kode  string          `json:"kode"`
	Nama  string          `json:"nama"`
	Bobot float64         `json:"bobot"`
	Sub   []NilaiSubAspek `json:"sub"`
	// Hasil = Σ nilai sub-aspek (sebelum dikali bobot aspek).
	Hasil float64 `json:"nilai_aspek"`
	// Akhir = Hasil × Bobot.
	Akhir   int `json:"-"`
	Standar int `json:"nilai_standar"`
	Nilai   int `json:"nilai"`
}

// Rekapitulasi adalah hasil penilaian satu audit secara utuh.
type Rekapitulasi struct {
	Aspek []NilaiAspek `json:"aspek"`
	// NilaiAkhir 0–100 (dibulatkan 2 desimal).
	NilaiAkhir float64 `json:"nilai_akhir"`
	Predikat   string  `json:"predikat"`
	// Kelengkapan pengisian, untuk peringatan "audit belum lengkap".
	JumlahButir   int `json:"jumlah_butir"`
	JumlahDijawab int `json:"jumlah_dijawab"`
}

// Lengkap menandai seluruh butir berlaku sudah dijawab.
func (r Rekapitulasi) Lengkap() bool {
	return r.JumlahButir > 0 && r.JumlahDijawab >= r.JumlahButir
}

// Hitung menyusun rekapitulasi nilai dari kumpulan jawaban.
//
// Jawaban dikirim sebagai peta kode → jawaban; kode yang tidak dikenal
// diabaikan, dan butir yang belum dijawab tetap menambah nilai standar (agar
// audit setengah jadi tidak tampak bernilai sempurna).
func Hitung(ins *Instrumen, jawaban map[string]Jawaban, k Kondisi) Rekapitulasi {
	rek := Rekapitulasi{Aspek: make([]NilaiAspek, 0, len(ins.Aspek))}

	for ai := range ins.Aspek {
		a := &ins.Aspek[ai]
		na := NilaiAspek{Kode: a.Kode, Nama: a.Nama, Bobot: a.Bobot, Sub: make([]NilaiSubAspek, 0, len(a.Sub))}

		for si := range a.Sub {
			s := &a.Sub[si]
			ns := NilaiSubAspek{Kode: s.Kode, Nama: s.Nama, Bobot: bobotSub(s, k)}

			for bi := range s.Bagian {
				b := &s.Bagian[bi]
				for pi := range b.Pernyataan {
					p := &b.Pernyataan[pi]
					// Butir yang belum pernah disentuh auditor TIDAK ada di peta
					// jawaban. Membedakannya dari level 0 (opsi "a") penting:
					// keduanya bernilai 0, tetapi hanya yang kedua boleh dihitung
					// sebagai "sudah dijawab".
					j, dijawab := jawaban[p.Kode]
					ref := ButirRef{Aspek: a, Sub: s, Bagian: b, Pernyataan: p}
					if !ButirBerlaku(ref, jawaban, k) {
						continue
					}
					ns.Butir++
					ns.Standar += 100
					if dijawab && j.Terjawab() {
						ns.Dijawab++
						ns.Nilai += SkorUntukLevel(j.Level)
					}
				}
			}

			if ns.Standar > 0 {
				ns.Hasil = (float64(ns.Nilai) / float64(ns.Standar)) * ns.Bobot * 100
			}
			na.Standar += ns.Standar
			na.Nilai += ns.Nilai
			na.Hasil += ns.Hasil
			rek.JumlahButir += ns.Butir
			rek.JumlahDijawab += ns.Dijawab
			na.Sub = append(na.Sub, ns)
		}

		rek.NilaiAkhir += na.Hasil * na.Bobot
		rek.Aspek = append(rek.Aspek, na)
	}

	rek.NilaiAkhir = bulat2(rek.NilaiAkhir)
	rek.Predikat = Predikat(rek.NilaiAkhir)
	return rek
}

// bulat2 membulatkan ke 2 desimal — menghindari ekor pecahan biner pada
// tampilan & ekspor (mis. 78.30000000000001).
func bulat2(v float64) float64 { return math.Round(v*100) / 100 }

// Predikat memetakan nilai akhir → kategori pengawasan kearsipan ANRI.
func Predikat(nilai float64) string {
	switch {
	case nilai > 90:
		return "AA (SANGAT MEMUASKAN)"
	case nilai > 80:
		return "A (MEMUASKAN)"
	case nilai > 70:
		return "BB (SANGAT BAIK)"
	case nilai > 60:
		return "B (BAIK)"
	case nilai > 50:
		return "CC (CUKUP)"
	case nilai > 30:
		return "C (KURANG)"
	default:
		return "D (SANGAT KURANG)"
	}
}

// ---------------------------------------------------------------------------
// Keberlakuan per butir (dipakai antarmuka & ekspor)
// ---------------------------------------------------------------------------

// AlasanGugur menjelaskan MENGAPA sebuah butir tidak ikut dinilai.
type AlasanGugur string

const (
	GugurTidakDinilai AlasanGugur = "tidak_dinilai" // formulir resmi menandainya "-"
	GugurBagian       AlasanGugur = "bagian"        // dimatikan pernyataan awal
	GugurPrasyarat    AlasanGugur = "prasyarat"     // prasyarat dijawab TIDAK
	GugurSyaratButir  AlasanGugur = "syarat_butir"  // bergantung jawaban butir lain
)

// StatusButir merangkum keadaan satu butir bagi antarmuka: berlaku atau tidak,
// alasannya bila gugur, dan apakah sudah dijawab.
//
// Aturan keberlakuan hanya ditulis SEKALI (di ButirBerlaku); antarmuka membaca
// hasilnya dari sini alih-alih menirukan logikanya di sisi klien — supaya
// daftar "butir belum terisi" tidak pernah berbeda dari yang dihitung mesin
// penilaian.
type StatusButir struct {
	Kode       string      `json:"kode"`
	Berlaku    bool        `json:"berlaku"`
	Alasan     AlasanGugur `json:"alasan,omitempty"`
	Penjelasan string      `json:"penjelasan,omitempty"`
	Dijawab    bool        `json:"dijawab"`
	// ButuhPrasyarat menandai butir berlaku yang baris prasyaratnya belum
	// dijawab sama sekali — auditor harus menjawabnya lebih dulu.
	ButuhPrasyarat bool `json:"butuh_prasyarat"`
}

// Keberlakuan menghitung StatusButir untuk SELURUH butir instrumen.
func Keberlakuan(ins *Instrumen, jawaban map[string]Jawaban, k Kondisi) map[string]StatusButir {
	out := make(map[string]StatusButir, ins.JumlahButir())
	for _, ref := range ins.Butir() {
		p := ref.Pernyataan
		j, ada := jawaban[p.Kode]
		st := StatusButir{Kode: p.Kode, Dijawab: ada && j.Terjawab()}

		switch {
		case p.TidakDinilai:
			st.Alasan, st.Penjelasan = GugurTidakDinilai, penjelasanGugur(p, GugurTidakDinilai)
		case !BagianBerlaku(ref.Sub, ref.Bagian, k):
			st.Alasan, st.Penjelasan = GugurBagian, penjelasanGugur(p, GugurBagian)
		case ada && p.Prasyarat != "" && j.PrasyaratTerpenuhi != nil && !*j.PrasyaratTerpenuhi:
			st.Alasan, st.Penjelasan = GugurPrasyarat, penjelasanGugur(p, GugurPrasyarat)
		case p.BerlakuBila != nil && !syaratButirTerpenuhi(p, jawaban):
			st.Alasan, st.Penjelasan = GugurSyaratButir, penjelasanGugur(p, GugurSyaratButir)
		default:
			st.Berlaku = true
			st.ButuhPrasyarat = p.Prasyarat != "" && (!ada || j.PrasyaratTerpenuhi == nil)
		}
		out[p.Kode] = st
	}
	return out
}

// syaratButirTerpenuhi memeriksa ketergantungan sebuah butir pada butir lain.
func syaratButirTerpenuhi(p *Pernyataan, jawaban map[string]Jawaban) bool {
	sy := p.BerlakuBila
	if sy == nil {
		return true
	}
	acuan, ada := jawaban[sy.Kode]
	return ada && acuan.Terjawab() && acuan.Opsi == strings.ToLower(sy.Opsi)
}

// penjelasanGugur menyusun kalimat siap tampil untuk sebuah alasan gugur.
func penjelasanGugur(p *Pernyataan, a AlasanGugur) string {
	if p.CatatanPenilaian != "" {
		return p.CatatanPenilaian
	}
	switch a {
	case GugurTidakDinilai:
		return "Formulir resmi menandai butir ini \"-\" — tidak masuk penilaian."
	case GugurBagian:
		return "Bagian ini tidak berlaku bagi unit Anda sesuai jawaban Pernyataan Awal."
	case GugurPrasyarat:
		return "Prasyarat butir dijawab TIDAK, sehingga butir dikeluarkan dari nilai maupun nilai standar."
	case GugurSyaratButir:
		return "Butir ini hanya dinilai pada kondisi tertentu yang belum terpenuhi."
	}
	return ""
}
