package handler

import (
	"bytes"
	"embed"
	"fmt"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"

	"github.com/tamalanreakec/silita-backend/internal/aski"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Ekspor "Model Lama" — formulir ASKI PEMDA 2025 apa adanya
//
// Berbeda dengan Export (aski_export.go) yang menyusun laporan baru dari nol,
// ekspor ini MEMBUKA berkas formulir resmi ANRI yang dipakai tim kearsipan
// (FORM ASKI PEMDA UP/UK 2025) lalu MENGISI sel-selnya. Seluruh rumus, lembar
// tersembunyi (RHAS, BAB II, REKAPITULASI), validasi, dan tata letak formulir
// tetap utuh — Excel menghitung sendiri LEVEL, SKOR, nilai sub-aspek, nilai
// akhir, dan predikatnya begitu tanda centang dituliskan.
//
// Yang diisi SILITA:
//   - lembar DATA UMUM (identitas objek pengawasan);
//   - PERNYATAAN AWAL & baris prasyarat butir (YA/TIDAK);
//   - tanda centang "√" pada kolom PILIHAN baris opsi yang dipilih auditor —
//     inilah yang menggerakkan seluruh rumus formulir;
//   - kolom CATATAN OBJEK PENGAWASAN (catatan, rekomendasi, bukti dukung);
//   - kolom KONDISI FAKTUAL & CATATAN TIM PENGAWAS pada lembar RHAS;
//   - kolom REKOMENDASI pada lembar BAB II;
//   - blok KALKULATOR, dari angka persuratan SILITA.
//
// Templat resmi mengirim RHAS, BAB II, dan REKAPITULASI dalam keadaan
// TERSEMBUNYI — itu wajar untuk berkas kosong, tetapi berkas yang sudah diisi
// justru dikirim tim kearsipan dengan seluruh lembarnya terbuka (lihat contoh
// isian Dinas Ketahanan Pangan). Karena itu semua lembar ditampilkan kembali
// sebelum berkas diunduh.
//
// Peta baris di bawah diturunkan langsung dari berkas templat; bila ANRI
// menerbitkan formulir versi baru, ganti berkas di template/ DAN perbarui
// peta ini — keduanya harus berjalan seiring.
// ---------------------------------------------------------------------------

//go:embed template/aski_up_2025.xlsx template/aski_uk_2025.xlsx
var formulirFS embed.FS

// tandaPilihan adalah karakter yang dipakai formulir resmi untuk menandai opsi
// terpilih pada kolom PILIHAN.
const tandaPilihan = "√"

// petaButir menautkan satu kode butir instrumen ke baris-barisnya di lembar
// kerja formulir resmi.
type petaButir struct {
	Baris      int            // baris pernyataan (kolom B) — acuan rumus LEVEL
	Prasyarat  int            // baris pernyataan YA/TIDAK pendahulu (0 = tidak ada)
	Opsi       map[string]int // huruf opsi → baris
	CatatanKol string         // kolom "CATATAN OBJEK PENGAWASAN" ("" = tidak ada)
	Rhas       int            // baris padanan di lembar RHAS (0 = tidak ada)
	Bab        int            // baris padanan di lembar BAB II (0 = tidak ada)
}

// petaFormulir menggambarkan satu berkas formulir resmi.
type petaFormulir struct {
	Berkas     string            // nama berkas templat pada formulirFS
	Lembar     string            // nama lembar kerja utama
	Rhas       string            // nama lembar risalah
	Bab        string            // nama lembar uraian hasil pengawasan (BAB II)
	DataUmum   map[string]string // label bidang → sel di lembar DATA UMUM
	Awal       map[string]string // label pernyataan awal → sel di lembar kerja
	Butir      map[string]petaButir
	Kalkulator func(f *excelize.File, lembar string, fk aski.Fakta)
}

// petaUP — FORM ASKI PEMDA UP 2025.
var petaUP = petaFormulir{
	Berkas: "template/aski_up_2025.xlsx",
	Lembar: "ASKI UP",
	Rhas:   "RHAS UP",
	Bab:    "BAB II ", // spasi di akhir nama lembar memang ada pada templat resmi
	DataUmum: map[string]string{
		"nama_unit":          "C10",
		"alamat_unit":        "C14",
		"perangkat_daerah":   "C18",
		"penanggung_jawab":   "C21",
		"jumlah_arsiparis":   "C24",
		"jumlah_pengelola":   "C27",
		"volume_arsip_aktif": "C30",
		"arsip_terdaftar":    "C33",
		"jumlah_pengguna":    "C36",
		"tahun_arsip_tertua": "C39",
		"narahubung":         "C43",
		"nomor_hp":           "C46",
		"arsip_vital":        "C49",
		"arsip_terjaga":      "C54",
		"arsip_non_tekstual": "C60",
		"naskah_khas":        "C64",
	},
	Awal: map[string]string{
		"konvensional":            "C7",
		"sepenuhnya_konvensional": "C8",
		"naskah_konvensional":     "C11",
	},
	Butir: map[string]petaButir{
		"1.1.A.1": {Baris: 14, Opsi: map[string]int{"a": 15, "b": 16, "c": 17, "d": 18, "e": 19}, CatatanKol: "M", Rhas: 12, Bab: 11},
		"1.1.A.2": {Baris: 23, Opsi: map[string]int{"a": 24, "b": 25, "c": 26, "d": 27, "e": 28}, CatatanKol: "M", Rhas: 13, Bab: 12},
		"1.1.A.3": {Baris: 32, Opsi: map[string]int{"a": 33, "b": 34, "c": 35, "d": 36, "e": 37}, CatatanKol: "M", Rhas: 14, Bab: 13},
		"1.1.A.4": {Baris: 50, Opsi: map[string]int{"a": 51, "b": 52, "c": 53, "d": 54, "e": 55}, CatatanKol: "M", Rhas: 15, Bab: 14},
		"1.1.B.1": {Baris: 69, Opsi: map[string]int{"a": 70, "b": 71, "c": 72, "d": 73, "e": 74}, CatatanKol: "M", Rhas: 17, Bab: 16},
		"1.1.B.2": {Baris: 78, Opsi: map[string]int{"a": 79, "b": 80, "c": 81, "d": 82, "e": 83}, CatatanKol: "N", Rhas: 18, Bab: 17},
		"1.1.B.3": {Baris: 87, Opsi: map[string]int{"a": 88, "b": 89, "c": 90, "d": 91, "e": 92}, CatatanKol: "N", Rhas: 19, Bab: 18},
		"1.2.A.1": {Baris: 106, Opsi: map[string]int{"a": 107, "b": 108, "c": 109, "d": 110, "e": 111}, CatatanKol: "N", Rhas: 26, Bab: 25},
		"1.2.B.1": {Baris: 123, Opsi: map[string]int{"a": 124, "b": 125, "c": 126, "d": 127, "e": 128}, CatatanKol: "M", Rhas: 28, Bab: 27},
		"1.3.A.1": {Baris: 139, Opsi: map[string]int{"a": 140, "b": 141, "c": 142, "d": 143, "e": 144}, CatatanKol: "M", Rhas: 35, Bab: 34},
		"1.3.A.2": {Baris: 148, Opsi: map[string]int{"a": 149, "b": 150, "c": 151, "d": 152, "e": 153}, CatatanKol: "M", Rhas: 36, Bab: 35},
		"1.3.A.3": {Baris: 162, Opsi: map[string]int{"a": 163, "b": 164, "c": 165, "d": 166, "e": 167}, CatatanKol: "M", Rhas: 37, Bab: 36},
		"1.3.A.4": {Baris: 171, Opsi: map[string]int{"a": 172, "b": 173, "c": 174, "d": 175, "e": 176}, CatatanKol: "M", Rhas: 38, Bab: 37},
		"1.3.B.1": {Baris: 187, Opsi: map[string]int{"a": 188, "b": 189, "c": 190, "d": 191, "e": 192}, CatatanKol: "M", Rhas: 40, Bab: 39},
		"1.3.B.2": {Baris: 196, Opsi: map[string]int{"a": 197, "b": 198, "c": 199, "d": 200, "e": 201}, CatatanKol: "M", Rhas: 41, Bab: 40},
		"1.3.B.3": {Baris: 205, Opsi: map[string]int{"a": 206, "b": 207, "c": 208, "d": 209, "e": 210}, CatatanKol: "M", Rhas: 42, Bab: 41},
		"1.3.B.4": {Baris: 216, Opsi: map[string]int{"a": 217, "b": 218, "c": 219, "d": 220, "e": 221}, CatatanKol: "M", Rhas: 43, Bab: 42},
		"1.3.B.5": {Baris: 225, Opsi: map[string]int{"a": 226, "b": 227, "c": 228, "d": 229, "e": 230}, CatatanKol: "N", Rhas: 44, Bab: 43},
		"1.3.B.6": {Baris: 236, Prasyarat: 237, Opsi: map[string]int{"a": 238, "b": 239, "c": 240, "d": 241, "e": 242}, CatatanKol: "N", Rhas: 45, Bab: 44},
		"1.3.B.7": {Baris: 257, Prasyarat: 258, Opsi: map[string]int{"a": 259, "b": 260, "c": 261, "d": 262, "e": 263}, CatatanKol: "N", Rhas: 46, Bab: 45},
		"1.4.A.1": {Baris: 274, Opsi: map[string]int{"a": 275, "b": 276, "c": 277, "d": 278, "e": 279}, CatatanKol: "M", Rhas: 53, Bab: 52},
		"1.4.B.1": {Baris: 289, Opsi: map[string]int{"a": 290, "b": 291, "c": 292, "d": 293, "e": 294}, CatatanKol: "N", Rhas: 55, Bab: 54},
		"1.4.B.2": {Baris: 299, Opsi: map[string]int{"a": 300, "b": 301, "c": 302, "d": 303, "e": 304}, CatatanKol: "M", Rhas: 56, Bab: 55},
		"2.1.1":   {Baris: 315, Opsi: map[string]int{"a": 316, "b": 317, "c": 318, "d": 319, "e": 320}, CatatanKol: "M", Rhas: 62, Bab: 63},
		"2.1.2":   {Baris: 324, Opsi: map[string]int{"a": 325, "b": 326, "c": 327, "d": 328, "e": 329}, CatatanKol: "M", Rhas: 63, Bab: 64},
		"2.1.3":   {Baris: 333, Opsi: map[string]int{"a": 334, "b": 335, "c": 336, "d": 337, "e": 338}, CatatanKol: "M", Rhas: 64, Bab: 65},
		"2.2.B.1": {Baris: 357, Opsi: map[string]int{"a": 358, "b": 359, "c": 360, "d": 361, "e": 362}, Rhas: 69, Bab: 71},
		"2.2.B.2": {Baris: 377, Prasyarat: 378, Opsi: map[string]int{"a": 379, "b": 380, "c": 381, "d": 382, "e": 383}, CatatanKol: "M", Rhas: 70, Bab: 72},
	},
	Kalkulator: kalkulatorUP,
}

// petaUK — FORM ASKI PEMDA UK 2025.
var petaUK = petaFormulir{
	Berkas: "template/aski_uk_2025.xlsx",
	Lembar: "ASKI UK",
	Rhas:   "RHAS UK",
	Bab:    "BAB II",
	DataUmum: map[string]string{
		"perangkat_daerah":   "C5",
		"nama_unit":          "C8",
		"alamat_unit":        "C11",
		"penanggung_jawab":   "C14",
		"jumlah_arsiparis":   "C17",
		"jumlah_pengelola":   "C20",
		"volume_arsip_aktif": "C23", // UK: volume arsip INAKTIF
		"arsip_terdaftar":    "C26",
		"jumlah_pengguna":    "C29",
		"tahun_arsip_tertua": "C32",
		"narahubung":         "C35",
		"nomor_hp":           "C38",
		"arsip_vital":        "C41", // UK: arsip berketerangan permanen
		"arsip_non_tekstual": "C46",
	},
	Awal: map[string]string{},
	Butir: map[string]petaButir{
		"1.1.1": {Baris: 9, Opsi: map[string]int{"a": 10, "b": 11, "c": 12, "d": 13, "e": 14}, CatatanKol: "N", Rhas: 11, Bab: 10},
		"1.1.2": {Baris: 18, Opsi: map[string]int{"a": 19, "b": 20, "c": 21, "d": 22, "e": 23}, CatatanKol: "N", Rhas: 12, Bab: 11},
		"1.2.1": {Baris: 34, Opsi: map[string]int{"a": 35, "b": 36, "c": 37, "d": 38, "e": 39}, CatatanKol: "M", Rhas: 14, Bab: 13},
		"1.3.1": {Baris: 50, Opsi: map[string]int{"a": 51, "b": 52, "c": 53, "d": 54, "e": 55}, CatatanKol: "M", Rhas: 16, Bab: 15},
		"1.3.2": {Baris: 63, Opsi: map[string]int{"a": 64, "b": 65, "c": 66, "d": 67, "e": 68}, CatatanKol: "M", Rhas: 17, Bab: 16},
		"1.3.3": {Baris: 76, Opsi: map[string]int{"a": 77, "b": 78, "c": 79, "d": 80, "e": 81}, CatatanKol: "M", Rhas: 18, Bab: 17},
		"1.3.4": {Baris: 90, Opsi: map[string]int{"a": 91, "b": 92, "c": 93, "d": 94, "e": 95}, CatatanKol: "M", Rhas: 19, Bab: 18},
		"1.3.5": {Baris: 99, Opsi: map[string]int{"a": 100, "b": 101, "c": 102, "d": 103, "e": 104}, CatatanKol: "M", Rhas: 20, Bab: 19},
		"1.3.6": {Baris: 119, Prasyarat: 120, Opsi: map[string]int{"a": 121, "b": 122, "c": 123, "d": 124, "e": 125}, CatatanKol: "N", Rhas: 21, Bab: 20},
		"1.4.1": {Baris: 147, Opsi: map[string]int{"a": 148, "b": 149, "c": 150, "d": 151, "e": 152}, CatatanKol: "M", Rhas: 23, Bab: 22},
		"1.4.2": {Baris: 157, Prasyarat: 158, Opsi: map[string]int{"a": 159, "b": 160, "c": 161, "d": 162, "e": 163}, Rhas: 24, Bab: 23},
		"1.4.3": {Baris: 169, Opsi: map[string]int{"a": 170, "b": 171, "c": 172, "d": 173, "e": 174}, CatatanKol: "O", Rhas: 25, Bab: 24},
		"1.4.4": {Baris: 191, Opsi: map[string]int{"a": 192, "b": 193, "c": 194, "d": 195, "e": 196}, CatatanKol: "O", Rhas: 26, Bab: 25},
		"2.1.1": {Baris: 216, Opsi: map[string]int{"a": 217, "b": 218, "c": 219, "d": 220, "e": 221}, CatatanKol: "M", Rhas: 32, Bab: 31},
		"2.1.2": {Baris: 225, Opsi: map[string]int{"a": 226, "b": 227, "c": 228, "d": 229, "e": 230}, CatatanKol: "M", Rhas: 33, Bab: 32},
		"2.1.3": {Baris: 234, Opsi: map[string]int{"a": 235, "b": 236, "c": 237, "d": 238, "e": 239}, CatatanKol: "M", Rhas: 34, Bab: 33},
		"2.1.4": {Baris: 243, Opsi: map[string]int{"a": 244, "b": 245, "c": 246, "d": 247, "e": 248}, CatatanKol: "M", Rhas: 35, Bab: 34},
		"2.2.1": {Baris: 259, Opsi: map[string]int{"a": 260, "b": 261, "c": 262, "d": 263, "e": 264}, CatatanKol: "N", Rhas: 37, Bab: 36},
		"2.2.2": {Baris: 268, Opsi: map[string]int{"a": 269, "b": 270, "c": 271, "d": 272, "e": 273}, CatatanKol: "N", Rhas: 38, Bab: 37},
	},
	Kalkulator: kalkulatorUK,
}

// petaUnit memilih peta formulir sesuai objek pengawasan.
func petaUnit(unit string) (petaFormulir, bool) {
	switch aski.Unit(unit) {
	case aski.UnitPengolah:
		return petaUP, true
	case aski.UnitKearsipan:
		return petaUK, true
	}
	return petaFormulir{}, false
}

// ---------------------------------------------------------------------------
// Titik masuk
// ---------------------------------------------------------------------------

// ExportModelLama — GET /aski/:id/export-model-lama. Mengunduh formulir ASKI
// PEMDA 2025 versi resmi (berkas templat kearsipan) yang sudah terisi.
func (h *AskiHandler) ExportModelLama(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	peta, ok := petaUnit(a.Unit)
	if !ok {
		response.BadRequest(c, "Unit tidak dikenal", "unit "+a.Unit)
		return
	}

	f, err := bukaFormulir(peta)
	if err != nil {
		response.InternalServerError(c, "Formulir ASKI model lama gagal dibuka", err.Error())
		return
	}
	defer f.Close()

	isiFormulirLama(f, peta, a, ins, indeksJawaban(a.Jawaban))
	if peta.Kalkulator != nil {
		peta.Kalkulator(f, peta.Lembar, susunFakta(h.db, a))
	}

	// Buang nilai hasil hitung yang tersimpan agar Excel menghitung ulang
	// seluruh rumus (LEVEL, SKOR, rekapitulasi, predikat) saat berkas dibuka.
	f.UpdateLinkedValue()
	if idx, err := f.GetSheetIndex(peta.Lembar); err == nil {
		f.SetActiveSheet(idx)
	}

	nama := fmt.Sprintf("FORM-ASKI-PEMDA-%s-%s-%d.xlsx",
		strings.ToUpper(a.Unit), slugBerkas(a.NamaUnit), a.TahunPengawasan)
	c.Header("Content-Disposition", `attachment; filename="`+url.PathEscape(nama)+`"`)
	c.Header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	if err := f.Write(c.Writer); err != nil {
		response.InternalServerError(c, "Gagal menulis berkas Excel", err.Error())
	}
}

// bukaFormulir membaca templat resmi dari berkas tertanam.
func bukaFormulir(peta petaFormulir) (*excelize.File, error) {
	raw, err := formulirFS.ReadFile(peta.Berkas)
	if err != nil {
		return nil, err
	}
	return excelize.OpenReader(bytes.NewReader(raw))
}

// ---------------------------------------------------------------------------
// Pengisian
// ---------------------------------------------------------------------------

// isiFormulirLama menuliskan seluruh isian SILITA ke atas templat resmi.
func isiFormulirLama(f *excelize.File, peta petaFormulir, a *model.AskiAudit,
	ins *aski.Instrumen, jwb map[string]model.AskiJawaban) {

	tampilkanSemuaLembar(f)
	isiDataUmum(f, peta, a)
	isiPernyataanAwal(f, peta, a)

	for _, asp := range ins.Aspek {
		for _, sub := range asp.Sub {
			for _, bag := range sub.Bagian {
				for i := range bag.Pernyataan {
					p := &bag.Pernyataan[i]
					pb, ada := peta.Butir[p.Kode]
					if !ada {
						continue
					}
					j, terisi := jwb[p.Kode]
					isiButir(f, peta, pb, p, j, terisi)
				}
			}
		}
	}
}

// isiDataUmum mengisi lembar DATA UMUM formulir.
func isiDataUmum(f *excelize.File, peta petaFormulir, a *model.AskiAudit) {
	const lembar = "DATA UMUM"
	set := func(bidang string, nilai any) {
		sel, ada := peta.DataUmum[bidang]
		if !ada {
			return
		}
		if s, ok := nilai.(string); ok && strings.TrimSpace(s) == "" {
			// Sel contoh pada templat ("BIDANG ABC") harus tetap dikosongkan
			// walau SILITA belum punya isinya.
			_ = f.SetCellValue(lembar, sel, "")
			return
		}
		_ = f.SetCellValue(lembar, sel, nilai)
	}
	set("nama_unit", a.NamaUnit)
	set("alamat_unit", a.AlamatUnit)
	set("perangkat_daerah", a.PerangkatDaerah)
	set("penanggung_jawab", a.PenanggungJawab)
	set("jumlah_arsiparis", a.JumlahArsiparis)
	set("jumlah_pengelola", a.JumlahPengelola)
	set("volume_arsip_aktif", firstNonEmpty(a.VolumeArsipAktif, "-"))
	set("arsip_terdaftar", firstNonEmpty(a.ArsipTerdaftar, "-"))
	set("jumlah_pengguna", a.JumlahPengguna)
	if a.TahunArsipTertua > 0 {
		set("tahun_arsip_tertua", a.TahunArsipTertua)
	} else {
		set("tahun_arsip_tertua", "-")
	}
	set("narahubung", a.Narahubung)
	set("nomor_hp", a.NomorHP)
	set("arsip_vital", a.ArsipVital)
	set("arsip_terjaga", a.ArsipTerjaga)
	set("arsip_non_tekstual", a.ArsipNonTekstual)
	set("naskah_khas", a.NaskahKhas)
}

// isiPernyataanAwal menuliskan jawaban YA/TIDAK yang menentukan butir mana
// yang berlaku (hanya ada pada formulir Unit Pengolah).
func isiPernyataanAwal(f *excelize.File, peta petaFormulir, a *model.AskiAudit) {
	nilai := map[string]bool{
		"konvensional":            a.Konvensional,
		"sepenuhnya_konvensional": a.SepenuhnyaKonvensional,
		"naskah_konvensional":     a.NaskahKonvensional,
	}
	for bidang, sel := range peta.Awal {
		v, ada := nilai[bidang]
		if !ada {
			continue
		}
		_ = f.SetCellValue(peta.Lembar, sel, yaTidak(v))
	}
}

// isiButir menuliskan satu butir: prasyarat, tanda pilihan, catatan objek
// pengawasan, serta baris padanannya pada lembar RHAS.
func isiButir(f *excelize.File, peta petaFormulir, pb petaButir,
	p *aski.Pernyataan, j model.AskiJawaban, terisi bool) {

	// Baris prasyarat YA/TIDAK.
	if pb.Prasyarat > 0 && terisi && j.PrasyaratTerpenuhi != nil {
		_ = f.SetCellValue(peta.Lembar, sel("C", pb.Prasyarat), yaTidak(*j.PrasyaratTerpenuhi))
	}

	// Tanda centang pada kolom PILIHAN. Dikosongkan lebih dulu supaya tidak
	// pernah ada dua opsi tertandai bila templat kelak dikirim setengah isi.
	for _, baris := range pb.Opsi {
		_ = f.SetCellValue(peta.Lembar, sel("C", baris), "")
	}
	if huruf := hurufOpsi(p, j, terisi); huruf != "" {
		if baris, ada := pb.Opsi[huruf]; ada {
			_ = f.SetCellValue(peta.Lembar, sel("C", baris), tandaPilihan)
		}
	}

	// Kolom CATATAN OBJEK PENGAWASAN pada lembar kerja memuat semuanya sekaligus
	// — di lembar itu tidak ada kolom rekomendasi tersendiri.
	if pb.CatatanKol != "" {
		if v := catatanButir(j, terisi, true); v != "" {
			_ = f.SetCellValue(peta.Lembar, sel(pb.CatatanKol, pb.Baris), v)
		}
	}
	if !terisi {
		return
	}

	// Lembar RHAS: kondisi faktual & catatan tim pengawas (tanpa rekomendasi —
	// RHAS memang risalah SEMENTARA, rekomendasinya ada di BAB II).
	if pb.Rhas > 0 {
		if v := strings.TrimSpace(j.KondisiFaktual); v != "" {
			_ = f.SetCellValue(peta.Rhas, sel("C", pb.Rhas), v)
		}
		if v := catatanButir(j, terisi, false); v != "" {
			_ = f.SetCellValue(peta.Rhas, sel("E", pb.Rhas), v)
		}
	}

	// Lembar BAB II: kolom A–E menyalin RHAS lewat rumus; hanya kolom
	// REKOMENDASI yang kosong dan memang diisi tim pengawas.
	if pb.Bab > 0 && peta.Bab != "" {
		if v := strings.TrimSpace(j.Rekomendasi); v != "" {
			_ = f.SetCellValue(peta.Bab, sel("F", pb.Bab), v)
		}
	}
}

// tampilkanSemuaLembar membuka lembar yang disembunyikan templat (RHAS, BAB II,
// REKAPITULASI) supaya penerima berkas langsung melihat rekapitulasi nilainya
// tanpa perlu "Unhide" satu per satu.
func tampilkanSemuaLembar(f *excelize.File) {
	for _, nama := range f.GetSheetList() {
		_ = f.SetSheetVisible(nama, true)
	}
}

// hurufOpsi menentukan huruf opsi yang harus ditandai: memakai Opsi yang
// tersimpan bila ada, jika tidak menurunkannya dari level jawaban.
func hurufOpsi(p *aski.Pernyataan, j model.AskiJawaban, terisi bool) string {
	if !terisi || j.Level < 0 {
		return ""
	}
	if h := strings.ToLower(strings.TrimSpace(j.Opsi)); h != "" {
		return h
	}
	for _, o := range p.Opsi {
		if o.Level == j.Level {
			return strings.ToLower(o.Huruf)
		}
	}
	return ""
}

// catatanButir merangkai catatan pengawas dan bukti dukung menjadi satu blok
// teks. Rekomendasi hanya disertakan bila lembar tujuannya tidak punya kolom
// rekomendasi sendiri (lembar kerja punya satu kolom catatan; BAB II punya
// kolom REKOMENDASI terpisah).
func catatanButir(j model.AskiJawaban, terisi, denganRekomendasi bool) string {
	if !terisi {
		return ""
	}
	var bagian []string
	if v := strings.TrimSpace(j.CatatanPengawas); v != "" {
		bagian = append(bagian, v)
	}
	if v := strings.TrimSpace(j.Rekomendasi); denganRekomendasi && v != "" {
		bagian = append(bagian, "Rekomendasi: "+v)
	}
	if len(j.Bukti) > 0 {
		bagian = append(bagian, "Bukti dukung:\n"+buktiRingkas(j))
	}
	return strings.Join(bagian, "\n\n")
}

// buktiRingkas menuliskan bukti dukung beserta tautannya — formulir resmi
// memang diisi tim kearsipan dengan tautan penyimpanan berkas.
func buktiRingkas(j model.AskiJawaban) string {
	baris := make([]string, 0, len(j.Bukti))
	for i, b := range j.Bukti {
		var isi string
		switch b.Jenis {
		case model.AskiBuktiTautan:
			isi = strings.TrimSpace(firstNonEmpty(b.Judul, "Tautan") + " — " + b.Tautan)
		case model.AskiBuktiCatatan:
			isi = strings.TrimSpace(firstNonEmpty(b.Judul, "Catatan") + " — " + b.Keterangan)
		default:
			isi = firstNonEmpty(b.Judul, b.FileName, b.Nomor, "Lampiran berkas")
			if b.FileURL != "" {
				isi += " — " + b.FileURL
			}
		}
		baris = append(baris, fmt.Sprintf("%d. %s", i+1, strings.TrimSpace(isi)))
	}
	return strings.Join(baris, "\n")
}

// sel menyusun rujukan sel dari kolom & nomor baris.
func sel(kol string, baris int) string { return kol + itoa(baris) }

// ---------------------------------------------------------------------------
// Blok KALKULATOR
//
// Formulir menyediakan kotak hitung kecil sebagai dasar pemilihan level. Nilai
// contoh bawaan templat SELALU ditimpa agar tidak ada angka milik instansi
// lain yang ikut terkirim.
// ---------------------------------------------------------------------------

func kalkulatorUP(f *excelize.File, lembar string, fk aski.Fakta) {
	set := func(s string, v any) { _ = f.SetCellValue(lembar, s, v) }

	// 1.1.A.3 — naskah dinas ditandatangani & dikirim (menu "Tandatangan Naskah").
	set("K40", fk.SuratKeluar)
	set("K41", 0)
	set("K42", 0)
	set("K43", 0)
	set("K44", 0)

	// 1.1.A.4 — naskah masuk yang ditindaklanjuti.
	set("K58", fk.SuratMasuk)
	set("K59", maksNol(fk.SuratMasuk-fk.SuratMasukTindak))

	// 1.3.A.2 — persentase pemberkasan naskah keluar & masuk.
	set("K156", bagi(fk.SuratKeluarBerkas, fk.SuratKeluar))
	set("K157", bagi(fk.ArsipAktifBerkas, fk.ArsipAktif))
}

func kalkulatorUK(f *excelize.File, lembar string, fk aski.Fakta) {
	set := func(s string, v any) { _ = f.SetCellValue(lembar, s, v) }

	// 1.3.4 — daftar arsip inaktif hasil pemindahan.
	set("K70", fk.Dipindahkan)
	set("K71", fk.ArsipInaktifTertata)

	// 1.3.5 — kesesuaian daftar arsip inaktif.
	set("K84", fk.ArsipInaktifTertata)
	set("K85", fk.ArsipInaktifLengkap)
}

// bagi menghitung pembagian yang aman untuk sel persentase.
func bagi(pembilang, penyebut int) float64 {
	if penyebut <= 0 {
		return 0
	}
	return float64(pembilang) / float64(penyebut)
}

func maksNol(n int) int {
	if n < 0 {
		return 0
	}
	return n
}
