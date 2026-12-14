package handler

import (
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"

	"github.com/tamalanreakec/silita-backend/internal/aski"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Ekspor laporan Audit Kearsipan ke Excel
//
// Isinya SETARA lampiran resmi ASKI (Data Umum, Lembar Kerja, Risalah Hasil
// Audit Sementara, dan Rekapitulasi Nilai) sehingga dapat dikirim apa adanya
// ke tim pengawas — tetapi tampilannya dirancang ulang agar terbaca seperti
// laporan modern, bukan formulir fotokopi: kop berwarna, baris berselang,
// level bernomor sekaligus berwarna, kolom yang membungkus rapi, panel beku,
// dan penyaring otomatis pada tabel panjang.
// ---------------------------------------------------------------------------

// Palet warna laporan — dipusatkan agar seluruh lembar konsisten.
const (
	warnaTinta    = "0F172A" // slate-900 — teks utama
	warnaKopGelap = "1E293B" // slate-800 — pita judul
	warnaKopTeks  = "FFFFFF"
	warnaAksen    = "B45309" // amber-700 — aksen SILITA
	warnaSubtel   = "64748B" // slate-500 — teks sekunder
	warnaGaris    = "E2E8F0" // slate-200 — garis tipis
	warnaZebra    = "F8FAFC" // slate-50  — baris berselang
	warnaPanel    = "F1F5F9" // slate-100 — panel/kelompok
	fontLaporan   = "Calibri"
)

// warnaLevel memetakan level 0–4 → (latar, teks) chip nilai.
var warnaLevel = map[int][2]string{
	0: {"FEE2E2", "B91C1C"},
	1: {"FFEDD5", "C2410C"},
	2: {"FEF9C3", "A16207"},
	3: {"DBEAFE", "1D4ED8"},
	4: {"DCFCE7", "15803D"},
}

// gayaLaporan menampung seluruh style yang dipakai lintas lembar. Dibuat sekali
// per berkas — excelize menyimpan style sebagai indeks, jadi membuatnya di
// dalam perulangan baris akan menggelembungkan berkas tanpa alasan.
type gayaLaporan struct {
	judul, subjudul, kop, kopKanan int
	label, nilai, nilaiTebal       int
	kelompok, subKelompok          int
	sel, selTengah, selKecil       int
	zebra, zebraTengah             int
	level                          map[int]int
	skorBesar, predikat            int
	kaki                           int
}

func susunGaya(f *excelize.File) *gayaLaporan {
	nw := func(s *excelize.Style) int { id, _ := f.NewStyle(s); return id }
	tipis := []excelize.Border{
		{Type: "left", Color: warnaGaris, Style: 1}, {Type: "right", Color: warnaGaris, Style: 1},
		{Type: "top", Color: warnaGaris, Style: 1}, {Type: "bottom", Color: warnaGaris, Style: 1},
	}
	isi := func(warna string) excelize.Fill {
		return excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{warna}}
	}

	g := &gayaLaporan{level: map[int]int{}}
	g.judul = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 16, Color: warnaKopTeks, Family: fontLaporan},
		Fill:      isi(warnaKopGelap),
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", Indent: 1},
	})
	g.subjudul = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: "CBD5E1", Family: fontLaporan},
		Fill:      isi(warnaKopGelap),
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", Indent: 1},
	})
	g.kop = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: warnaKopTeks, Family: fontLaporan},
		Fill:      isi(warnaKopGelap),
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", WrapText: true, Indent: 1},
	})
	g.kopKanan = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: warnaKopTeks, Family: fontLaporan},
		Fill:      isi(warnaKopGelap),
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
	})
	g.label = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: warnaSubtel, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
	})
	g.nilai = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: warnaTinta, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
	})
	g.nilaiTebal = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: warnaTinta, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
	})
	g.kelompok = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 11, Color: warnaTinta, Family: fontLaporan},
		Fill:      isi(warnaPanel),
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", Indent: 1},
	})
	g.subKelompok = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 10, Color: warnaAksen, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center", Indent: 1},
	})
	g.sel = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: warnaTinta, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
		Border:    tipis,
	})
	g.selTengah = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: warnaTinta, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
		Border:    tipis,
	})
	g.selKecil = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 9, Color: warnaSubtel, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
		Border:    tipis,
	})
	g.zebra = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: warnaTinta, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
		Fill:      isi(warnaZebra), Border: tipis,
	})
	g.zebraTengah = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 10, Color: warnaTinta, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
		Fill:      isi(warnaZebra), Border: tipis,
	})
	for lv, w := range warnaLevel {
		g.level[lv] = nw(&excelize.Style{
			Font:      &excelize.Font{Bold: true, Size: 10, Color: w[1], Family: fontLaporan},
			Fill:      isi(w[0]),
			Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center"},
			Border:    tipis,
		})
	}
	g.skorBesar = nw(&excelize.Style{
		Font:         &excelize.Font{Bold: true, Size: 36, Color: warnaAksen, Family: fontLaporan},
		Alignment:    &excelize.Alignment{Horizontal: "center", Vertical: "center"},
		CustomNumFmt: strPtr("0.00"),
	})
	g.predikat = nw(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 12, Color: warnaKopTeks, Family: fontLaporan},
		Fill:      isi(warnaAksen),
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center"},
	})
	g.kaki = nw(&excelize.Style{
		Font:      &excelize.Font{Size: 9, Italic: true, Color: warnaSubtel, Family: fontLaporan},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	return g
}

func strPtr(s string) *string { return &s }

// ---------------------------------------------------------------------------
// Titik masuk
// ---------------------------------------------------------------------------

// Export — GET /aski/:id/export. Mengunduh laporan audit lengkap (.xlsx):
// Ringkasan, Data Umum, Lembar Kerja, Risalah, dan Rekapitulasi Nilai.
func (h *AskiHandler) Export(c *gin.Context) {
	a, ok := h.muat(c)
	if !ok {
		return
	}
	ins, err := instrumenAudit(a)
	if err != nil {
		response.InternalServerError(c, "Instrumen ASKI gagal dimuat", err.Error())
		return
	}
	jwb := indeksJawaban(a.Jawaban)
	rek := aski.Hitung(ins, petaJawaban(a.Jawaban), kondisiDari(a))

	f := excelize.NewFile()
	defer f.Close()
	g := susunGaya(f)

	f.SetSheetName("Sheet1", "Ringkasan")
	h.lembarRingkasan(f, g, "Ringkasan", a, ins, rek)
	for _, nama := range []string{"Data Umum", "Lembar Kerja", "Risalah", "Rekapitulasi"} {
		f.NewSheet(nama)
	}
	h.lembarDataUmum(f, g, "Data Umum", a, ins)
	h.lembarKerja(f, g, "Lembar Kerja", a, ins, jwb)
	h.lembarRisalah(f, g, "Risalah", a, ins, jwb)
	h.lembarRekapitulasi(f, g, "Rekapitulasi", a, rek)
	f.SetActiveSheet(0)

	nama := fmt.Sprintf("ASKI-%s-%s-%d.xlsx",
		strings.ToUpper(a.Unit), slugBerkas(a.NamaUnit), a.TahunPengawasan)
	c.Header("Content-Disposition", `attachment; filename="`+url.PathEscape(nama)+`"`)
	c.Header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	if err := f.Write(c.Writer); err != nil {
		response.InternalServerError(c, "Gagal menulis berkas Excel", err.Error())
	}
}

// indeksJawaban memetakan kode butir → baris jawaban lengkap (beserta bukti).
func indeksJawaban(rows []model.AskiJawaban) map[string]model.AskiJawaban {
	out := make(map[string]model.AskiJawaban, len(rows))
	for _, r := range rows {
		out[r.KodeButir] = r
	}
	return out
}

// slugBerkas menyusun potongan nama berkas yang aman untuk lintas sistem.
func slugBerkas(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return "unit"
	}
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case r >= 'A' && r <= 'Z':
			b.WriteRune(r + 32)
		case r == ' ' || r == '-' || r == '_':
			b.WriteByte('-')
		}
	}
	// Rapatkan tanda hubung beruntun: spasi ganda & karakter yang dibuang
	// tidak boleh menyisakan "seksi---pemerintahan".
	out := b.String()
	for strings.Contains(out, "--") {
		out = strings.ReplaceAll(out, "--", "-")
	}
	out = strings.Trim(out, "-")
	if out == "" {
		return "unit"
	}
	if len(out) > 48 {
		out = out[:48]
	}
	return out
}

// kop menggambar pita judul di puncak sebuah lembar dan mengembalikan baris
// pertama yang bebas dipakai isi.
func kopLembar(f *excelize.File, g *gayaLaporan, sheet, kolomAkhir, judul, sub string) int {
	f.SetRowHeight(sheet, 1, 30)
	f.SetRowHeight(sheet, 2, 18)
	f.MergeCell(sheet, "A1", kolomAkhir+"1")
	f.MergeCell(sheet, "A2", kolomAkhir+"2")
	f.SetCellValue(sheet, "A1", judul)
	f.SetCellValue(sheet, "A2", sub)
	f.SetCellStyle(sheet, "A1", kolomAkhir+"1", g.judul)
	f.SetCellStyle(sheet, "A2", kolomAkhir+"2", g.subjudul)
	return 4
}

// identitasAudit menyusun baris keterangan objek pengawasan.
func identitasAudit(a *model.AskiAudit) string {
	bagian := []string{aski.UnitLabels[aski.Unit(a.Unit)] + ": " + a.NamaUnit}
	if a.PerangkatDaerah != "" {
		bagian = append(bagian, a.PerangkatDaerah)
	}
	bagian = append(bagian,
		fmt.Sprintf("Tahun Pengawasan %d", a.TahunPengawasan),
		fmt.Sprintf("Masa Audit %d", a.MasaAudit))
	if v := strings.TrimSpace(a.LingkupUnitPengolah); v != "" {
		bagian = append(bagian, "Lingkup data: "+v)
	}
	return strings.Join(bagian, "  •  ")
}

// ---------------------------------------------------------------------------
// Lembar 1 — Ringkasan
// ---------------------------------------------------------------------------

func (h *AskiHandler) lembarRingkasan(f *excelize.File, g *gayaLaporan, sheet string,
	a *model.AskiAudit, ins *aski.Instrumen, rek aski.Rekapitulasi) {

	const akhir = "F"
	f.SetColWidth(sheet, "A", "A", 6)
	f.SetColWidth(sheet, "B", "B", 44)
	f.SetColWidth(sheet, "C", "E", 14)
	f.SetColWidth(sheet, "F", "F", 16)

	r := kopLembar(f, g, sheet, akhir, "LAPORAN AUDIT SISTEM KEARSIPAN INTERNAL", identitasAudit(a))

	// Panel nilai akhir — angka besar + predikat berwarna.
	f.MergeCell(sheet, "B"+itoa(r), "C"+itoa(r+2))
	f.SetCellValue(sheet, "B"+itoa(r), rek.NilaiAkhir)
	f.SetCellStyle(sheet, "B"+itoa(r), "C"+itoa(r+2), g.skorBesar)
	f.SetRowHeight(sheet, r+1, 22)

	f.MergeCell(sheet, "D"+itoa(r), akhir+itoa(r))
	f.SetCellValue(sheet, "D"+itoa(r), "NILAI AKHIR PENGAWASAN KEARSIPAN")
	f.SetCellStyle(sheet, "D"+itoa(r), akhir+itoa(r), g.label)
	f.MergeCell(sheet, "D"+itoa(r+1), akhir+itoa(r+1))
	f.SetCellValue(sheet, "D"+itoa(r+1), rek.Predikat)
	f.SetCellStyle(sheet, "D"+itoa(r+1), akhir+itoa(r+1), g.predikat)
	f.MergeCell(sheet, "D"+itoa(r+2), akhir+itoa(r+2))
	f.SetCellValue(sheet, "D"+itoa(r+2), fmt.Sprintf("%d dari %d butir terjawab • status %s",
		rek.JumlahDijawab, rek.JumlahButir, strings.ToUpper(a.Status)))
	f.SetCellStyle(sheet, "D"+itoa(r+2), akhir+itoa(r+2), g.label)
	r += 4

	// Tabel rekapitulasi ringkas.
	kepala := []string{"NO", "ASPEK / SUB-ASPEK", "NILAI STANDAR", "NILAI", "BOBOT", "NILAI TERBOBOT"}
	r = tulisKepala(f, g, sheet, r, kepala)
	for _, na := range rek.Aspek {
		f.SetCellValue(sheet, "A"+itoa(r), na.Kode+".")
		f.SetCellValue(sheet, "B"+itoa(r), na.Nama)
		f.SetCellValue(sheet, "C"+itoa(r), na.Standar)
		f.SetCellValue(sheet, "D"+itoa(r), na.Nilai)
		f.SetCellValue(sheet, "E"+itoa(r), persenTeks(na.Bobot))
		f.SetCellValue(sheet, "F"+itoa(r), bulatkan(na.Hasil*na.Bobot))
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
		r++
		for _, ns := range na.Sub {
			f.SetCellValue(sheet, "A"+itoa(r), "")
			f.SetCellValue(sheet, "B"+itoa(r), "   "+ns.Kode+". "+judulSub(ns.Nama))
			f.SetCellValue(sheet, "C"+itoa(r), ns.Standar)
			f.SetCellValue(sheet, "D"+itoa(r), ns.Nilai)
			f.SetCellValue(sheet, "E"+itoa(r), persenTeks(ns.Bobot))
			f.SetCellValue(sheet, "F"+itoa(r), bulatkan(ns.Hasil))
			f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.sel)
			f.SetCellStyle(sheet, "C"+itoa(r), akhir+itoa(r), g.selTengah)
			r++
		}
	}
	f.SetCellValue(sheet, "B"+itoa(r), "NILAI AKHIR")
	f.SetCellValue(sheet, "F"+itoa(r), rek.NilaiAkhir)
	f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
	r += 2

	// Sebaran level — memperlihatkan di mana perbaikan paling mendesak.
	sebaran := map[int]int{}
	for _, j := range a.Jawaban {
		if j.Level >= 0 && j.Level <= 4 {
			sebaran[j.Level]++
		}
	}
	f.SetCellValue(sheet, "B"+itoa(r), "SEBARAN LEVEL BUTIR")
	f.SetCellStyle(sheet, "B"+itoa(r), "B"+itoa(r), g.subKelompok)
	r++
	r = tulisKepala(f, g, sheet, r, []string{"LEVEL", "KETERANGAN", "SKOR", "JUMLAH BUTIR", "", ""})
	ket := [5]string{"Belum dilaksanakan", "Direncanakan", "Sebagian dilaksanakan", "Sebagian besar dilaksanakan", "Dilaksanakan seluruhnya"}
	for lv := 0; lv <= 4; lv++ {
		f.SetCellValue(sheet, "A"+itoa(r), lv)
		f.SetCellValue(sheet, "B"+itoa(r), ket[lv])
		f.SetCellValue(sheet, "C"+itoa(r), aski.SkorLevel[lv])
		f.SetCellValue(sheet, "D"+itoa(r), sebaran[lv])
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.sel)
		f.SetCellStyle(sheet, "A"+itoa(r), "A"+itoa(r), g.level[lv])
		f.SetCellStyle(sheet, "C"+itoa(r), "D"+itoa(r), g.selTengah)
		r++
	}
	r++
	f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
	f.SetCellValue(sheet, "A"+itoa(r), fmt.Sprintf(
		"Dihasilkan SILITA — %s • Instrumen: %s", tanggalIndo(time.Now()), ins.Judul))
	f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kaki)
}

// judulSub merapikan "SUB-ASPEK PEMELIHARAAN" → "Pemeliharaan".
func judulSub(nama string) string {
	s := strings.TrimSpace(strings.TrimPrefix(strings.ToUpper(nama), "SUB-ASPEK"))
	if s == "" {
		return nama
	}
	return strings.ToUpper(s[:1]) + strings.ToLower(s[1:])
}

func persenTeks(b float64) string { return fmt.Sprintf("%.0f%%", b*100) }

func bulatkan(v float64) float64 { return float64(int(v*100+0.5)) / 100 }

// tulisKepala menggambar satu baris kepala tabel dan mengembalikan baris isi
// pertama.
func tulisKepala(f *excelize.File, g *gayaLaporan, sheet string, r int, kepala []string) int {
	f.SetRowHeight(sheet, r, 26)
	for i, teks := range kepala {
		cell, _ := excelize.CoordinatesToCellName(i+1, r)
		f.SetCellValue(sheet, cell, teks)
		f.SetCellStyle(sheet, cell, cell, g.kopKanan)
	}
	if len(kepala) > 1 {
		c1, _ := excelize.CoordinatesToCellName(2, r)
		f.SetCellStyle(sheet, c1, c1, g.kop)
	}
	return r + 1
}

// ---------------------------------------------------------------------------
// Lembar 2 — Data Umum
// ---------------------------------------------------------------------------

func (h *AskiHandler) lembarDataUmum(f *excelize.File, g *gayaLaporan, sheet string,
	a *model.AskiAudit, ins *aski.Instrumen) {

	const akhir = "D"
	f.SetColWidth(sheet, "A", "A", 5)
	f.SetColWidth(sheet, "B", "B", 42)
	f.SetColWidth(sheet, "C", "D", 30)

	r := kopLembar(f, g, sheet, akhir, "DATA UMUM "+strings.ToUpper(aski.UnitLabels[aski.Unit(a.Unit)]),
		identitasAudit(a))

	baris := []struct{ label, nilai string }{
		{"Nama " + aski.UnitLabels[aski.Unit(a.Unit)], a.NamaUnit},
		{"Alamat", a.AlamatUnit},
		{"Nama Perangkat Daerah", a.PerangkatDaerah},
		{"Penanggung Jawab", a.PenanggungJawab},
		{"Jumlah Arsiparis", itoa(a.JumlahArsiparis)},
		{"Jumlah Pengelola Arsip", itoa(a.JumlahPengelola)},
		{"Volume Arsip Aktif", a.VolumeArsipAktif},
		{"Jumlah Arsip yang Telah Terdaftar", a.ArsipTerdaftar},
		{"Jumlah Pengguna Arsip (1 tahun terakhir)", itoa(a.JumlahPengguna)},
		{"Tahun Arsip Tertua yang Masih Disimpan", itoaKosong(a.TahunArsipTertua)},
		{"Narahubung", a.Narahubung},
		{"Nomor HP", a.NomorHP},
		{"Arsip Vital", a.ArsipVital},
		{"Arsip Terjaga", a.ArsipTerjaga},
		{"Arsip Non-Tekstual", a.ArsipNonTekstual},
		{"Naskah Dinas Khas yang Diciptakan", a.NaskahKhas},
	}
	no := 1
	for _, b := range baris {
		f.SetCellValue(sheet, "A"+itoa(r), no)
		f.SetCellValue(sheet, "B"+itoa(r), b.label)
		f.MergeCell(sheet, "C"+itoa(r), akhir+itoa(r))
		f.SetCellValue(sheet, "C"+itoa(r), tampil(b.nilai))
		gaya := g.sel
		if no%2 == 0 {
			gaya = g.zebra
		}
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), gaya)
		f.SetCellStyle(sheet, "A"+itoa(r), "A"+itoa(r), g.selTengah)
		r++
		no++
	}

	r++
	f.SetCellValue(sheet, "B"+itoa(r), "PERNYATAAN AWAL")
	f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
	r++
	awal := []struct {
		teks string
		ya   bool
	}{
		{"Unit masih menciptakan dan mengelola arsip konvensional", a.Konvensional},
		{"Unit menciptakan dan mengelola arsip sepenuhnya konvensional (tanpa aplikasi)", a.SepenuhnyaKonvensional},
		{"Masih terdapat pembuatan naskah dinas secara konvensional", a.NaskahKonvensional},
	}
	for i, p := range awal {
		if aski.Unit(a.Unit) == aski.UnitKearsipan {
			break // instrumen UK tidak memakai pernyataan awal
		}
		f.MergeCell(sheet, "A"+itoa(r), "C"+itoa(r))
		f.SetCellValue(sheet, "A"+itoa(r), p.teks)
		f.SetCellValue(sheet, akhir+itoa(r), yaTidak(p.ya))
		gaya := g.sel
		if i%2 == 1 {
			gaya = g.zebra
		}
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), gaya)
		f.SetCellStyle(sheet, akhir+itoa(r), akhir+itoa(r), g.selTengah)
		r++
	}

	r++
	f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
	f.SetCellValue(sheet, "A"+itoa(r), "Instrumen: "+ins.Judul)
	f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kaki)
}

func tampil(v string) string {
	if strings.TrimSpace(v) == "" {
		return "—"
	}
	return v
}

func itoaKosong(n int) string {
	if n <= 0 {
		return "—"
	}
	return itoa(n)
}

func yaTidak(v bool) string {
	if v {
		return "YA"
	}
	return "TIDAK"
}

// ---------------------------------------------------------------------------
// Lembar 3 — Lembar Kerja (butir + jawaban + bukti)
// ---------------------------------------------------------------------------

func (h *AskiHandler) lembarKerja(f *excelize.File, g *gayaLaporan, sheet string,
	a *model.AskiAudit, ins *aski.Instrumen, jwb map[string]model.AskiJawaban) {

	const akhir = "H"
	lebar := map[string]float64{"A": 9, "B": 58, "C": 8, "D": 8, "E": 8, "F": 46, "G": 34, "H": 30}
	for col, w := range lebar {
		f.SetColWidth(sheet, col, col, w)
	}

	r := kopLembar(f, g, sheet, akhir, "LEMBAR KERJA AUDIT SISTEM KEARSIPAN INTERNAL", identitasAudit(a))
	kepalaRow := r
	r = tulisKepala(f, g, sheet, r, []string{
		"NO", "PERNYATAAN", "OPSI", "LEVEL", "SKOR", "KONDISI FAKTUAL", "CATATAN TIM PENGAWAS", "BUKTI DUKUNG",
	})

	kondisi := kondisiDari(a)
	genap := false
	for ai := range ins.Aspek {
		asp := &ins.Aspek[ai]
		f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
		f.SetCellValue(sheet, "A"+itoa(r), asp.Kode+". "+asp.Nama)
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
		r++

		for si := range asp.Sub {
			sub := &asp.Sub[si]
			f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
			f.SetCellValue(sheet, "A"+itoa(r), sub.Kode+". "+sub.Nama)
			f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.subKelompok)
			r++

			for bi := range sub.Bagian {
				bag := &sub.Bagian[bi]
				berlaku := aski.BagianBerlaku(sub, bag, kondisi)
				if bag.Nama != "" {
					f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
					teks := bag.Kode + ". " + bag.Nama
					if !berlaku {
						teks += "  —  TIDAK BERLAKU (sesuai pernyataan awal)"
					}
					f.SetCellValue(sheet, "A"+itoa(r), teks)
					f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.subKelompok)
					r++
				}
				if !berlaku {
					continue
				}

				for pi := range bag.Pernyataan {
					p := &bag.Pernyataan[pi]
					j, ada := jwb[p.Kode]

					gaya := g.sel
					gayaTengah := g.selTengah
					if genap {
						gaya, gayaTengah = g.zebra, g.zebraTengah
					}
					genap = !genap

					f.SetCellValue(sheet, "A"+itoa(r), p.Kode)
					f.SetCellValue(sheet, "B"+itoa(r), teksButir(p, j, ada))
					f.SetCellValue(sheet, "F"+itoa(r), tampil(j.KondisiFaktual))
					f.SetCellValue(sheet, "G"+itoa(r), tampil(j.CatatanPengawas))
					f.SetCellValue(sheet, "H"+itoa(r), daftarBukti(j))
					f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), gaya)
					f.SetCellStyle(sheet, "A"+itoa(r), "A"+itoa(r), gayaTengah)

					if ada && j.Level >= 0 && j.Level <= 4 {
						f.SetCellValue(sheet, "C"+itoa(r), strings.ToUpper(j.Opsi))
						f.SetCellValue(sheet, "D"+itoa(r), j.Level)
						f.SetCellValue(sheet, "E"+itoa(r), aski.SkorUntukLevel(j.Level))
						f.SetCellStyle(sheet, "C"+itoa(r), "E"+itoa(r), g.level[j.Level])
					} else {
						f.SetCellValue(sheet, "C"+itoa(r), "—")
						f.SetCellValue(sheet, "D"+itoa(r), "—")
						f.SetCellValue(sheet, "E"+itoa(r), "—")
						f.SetCellStyle(sheet, "C"+itoa(r), "E"+itoa(r), gayaTengah)
					}
					f.SetRowHeight(sheet, r, 46)
					r++
				}
			}
		}
	}

	// Panel beku di bawah kepala tabel + penyaring — tabel ini panjang.
	f.SetPanes(sheet, &excelize.Panes{
		Freeze: true, Split: false, XSplit: 0, YSplit: kepalaRow,
		TopLeftCell: "A" + itoa(kepalaRow+1), ActivePane: "bottomLeft",
	})
	f.AutoFilter(sheet, "A"+itoa(kepalaRow)+":"+akhir+itoa(kepalaRow), nil)
}

// teksButir menyusun isi kolom pernyataan: bunyi butir, opsi terpilih, dan
// jejak saran sistem bila jawaban menyimpang darinya.
func teksButir(p *aski.Pernyataan, j model.AskiJawaban, ada bool) string {
	var b strings.Builder
	b.WriteString(p.Teks)
	if p.Prasyarat != "" {
		b.WriteString("\n\nPrasyarat: " + p.Prasyarat)
		if ada && j.PrasyaratTerpenuhi != nil {
			b.WriteString(" — " + yaTidak(*j.PrasyaratTerpenuhi))
		}
	}
	if ada && j.Level >= 0 && j.Level <= 4 {
		for _, o := range p.Opsi {
			if o.Level == j.Level {
				b.WriteString("\n\nPilihan " + strings.ToUpper(o.Huruf) + ". " + o.Teks)
				break
			}
		}
	}
	if ada && j.AutoLevel >= 0 && j.AutoLevel != j.Level {
		b.WriteString(fmt.Sprintf("\n\n[Saran sistem: level %d — ditetapkan auditor pada level %d]", j.AutoLevel, j.Level))
	}
	if p.TidakDinilai {
		b.WriteString("\n\n[Tidak dinilai — " + p.CatatanPenilaian + "]")
	} else if p.BerlakuBila != nil {
		b.WriteString("\n\n[Bersyarat — " + p.CatatanPenilaian + "]")
	}
	if p.DasarHukum != "" && p.DasarHukum != "-" {
		b.WriteString("\n\nDasar hukum: " + ringkas(p.DasarHukum, 220))
	}
	return b.String()
}

// daftarBukti menyusun daftar bukti dukung sebuah butir.
//
// Tautan ditulis LENGKAP, bukan hanya judulnya: laporan ini dikirim sebagai
// berkas ke tim pengawas, dan tautan yang hanya berupa teks judul tidak bisa
// mereka buka.
func daftarBukti(j model.AskiJawaban) string {
	if len(j.Bukti) == 0 {
		return "—"
	}
	baris := make([]string, 0, len(j.Bukti))
	for i, b := range j.Bukti {
		var isi string
		switch b.Jenis {
		case model.AskiBuktiTautan:
			isi = firstNonEmpty(b.Judul, "Tautan") + "\n" + b.Tautan
		case model.AskiBuktiCatatan:
			isi = firstNonEmpty(b.Judul, "Catatan") + "\n" + b.Keterangan
		default:
			isi = firstNonEmpty(b.Judul, b.FileName, b.Nomor, "Lampiran berkas")
			if b.Nomor != "" && b.Judul != b.Nomor {
				isi += " (" + b.Nomor + ")"
			}
		}
		baris = append(baris, fmt.Sprintf("%d. %s", i+1, strings.TrimSpace(isi)))
	}
	return strings.Join(baris, "\n")
}

// ringkas memotong teks panjang pada batas kata terdekat.
func ringkas(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) <= n {
		return s
	}
	potong := s[:n]
	if i := strings.LastIndex(potong, " "); i > n/2 {
		potong = potong[:i]
	}
	return potong + "…"
}

// ---------------------------------------------------------------------------
// Lembar 4 — Risalah Hasil Audit Kearsipan Internal Sementara (RHAS)
// ---------------------------------------------------------------------------

func (h *AskiHandler) lembarRisalah(f *excelize.File, g *gayaLaporan, sheet string,
	a *model.AskiAudit, ins *aski.Instrumen, jwb map[string]model.AskiJawaban) {

	const akhir = "F"
	lebar := map[string]float64{"A": 9, "B": 56, "C": 44, "D": 8, "E": 34, "F": 40}
	for col, w := range lebar {
		f.SetColWidth(sheet, col, col, w)
	}

	r := kopLembar(f, g, sheet, akhir,
		"RISALAH HASIL AUDIT KEARSIPAN INTERNAL SEMENTARA", identitasAudit(a))
	kepalaRow := r
	r = tulisKepala(f, g, sheet, r, []string{
		"NO", "ASPEK / PERNYATAAN", "KONDISI FAKTUAL", "LEVEL", "CATATAN TIM PENGAWAS", "REKOMENDASI",
	})

	kondisi := kondisiDari(a)
	genap := false
	for ai := range ins.Aspek {
		asp := &ins.Aspek[ai]
		f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
		f.SetCellValue(sheet, "A"+itoa(r), asp.Kode+". "+asp.Nama)
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
		r++
		for si := range asp.Sub {
			sub := &asp.Sub[si]
			f.MergeCell(sheet, "A"+itoa(r), akhir+itoa(r))
			f.SetCellValue(sheet, "A"+itoa(r), sub.Kode+". "+sub.Nama)
			f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.subKelompok)
			r++
			for bi := range sub.Bagian {
				bag := &sub.Bagian[bi]
				if !aski.BagianBerlaku(sub, bag, kondisi) {
					continue
				}
				for pi := range bag.Pernyataan {
					p := &bag.Pernyataan[pi]
					j, ada := jwb[p.Kode]
					gaya, gayaTengah := g.sel, g.selTengah
					if genap {
						gaya, gayaTengah = g.zebra, g.zebraTengah
					}
					genap = !genap

					f.SetCellValue(sheet, "A"+itoa(r), p.Kode)
					f.SetCellValue(sheet, "B"+itoa(r), p.Teks)
					f.SetCellValue(sheet, "C"+itoa(r), tampil(j.KondisiFaktual))
					f.SetCellValue(sheet, "E"+itoa(r), tampil(j.CatatanPengawas))
					f.SetCellValue(sheet, "F"+itoa(r), tampil(j.Rekomendasi))
					f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), gaya)
					f.SetCellStyle(sheet, "A"+itoa(r), "A"+itoa(r), gayaTengah)
					if ada && j.Level >= 0 && j.Level <= 4 {
						f.SetCellValue(sheet, "D"+itoa(r), j.Level)
						f.SetCellStyle(sheet, "D"+itoa(r), "D"+itoa(r), g.level[j.Level])
					} else {
						f.SetCellValue(sheet, "D"+itoa(r), "—")
						f.SetCellStyle(sheet, "D"+itoa(r), "D"+itoa(r), gayaTengah)
					}
					f.SetRowHeight(sheet, r, 42)
					r++
				}
			}
		}
	}

	f.SetPanes(sheet, &excelize.Panes{
		Freeze: true, YSplit: kepalaRow,
		TopLeftCell: "A" + itoa(kepalaRow+1), ActivePane: "bottomLeft",
	})
	f.AutoFilter(sheet, "A"+itoa(kepalaRow)+":"+akhir+itoa(kepalaRow), nil)

	// Blok tanda tangan mengikuti lampiran resmi.
	r += 2
	tandaTangan(f, g, sheet, "D", r, a)
}

// tandaTangan menggambar blok persetujuan di bawah risalah/rekapitulasi.
func tandaTangan(f *excelize.File, g *gayaLaporan, sheet, kol string, r int, a *model.AskiAudit) {
	tulis := func(teks string, gaya int) {
		f.SetCellValue(sheet, kol+itoa(r), teks)
		f.SetCellStyle(sheet, kol+itoa(r), kol+itoa(r), gaya)
		r++
	}
	tulis("Makassar, "+tanggalIndo(time.Now()), g.label)
	tulis("Menyetujui,", g.label)
	tulis("Kepala "+aski.UnitLabels[aski.Unit(a.Unit)], g.label)
	r += 3
	tulis(firstNonEmpty(a.PenanggungJawab, "……………………………………"), g.nilaiTebal)
}

// ---------------------------------------------------------------------------
// Lembar 5 — Rekapitulasi Nilai (format resmi)
// ---------------------------------------------------------------------------

func (h *AskiHandler) lembarRekapitulasi(f *excelize.File, g *gayaLaporan, sheet string,
	a *model.AskiAudit, rek aski.Rekapitulasi) {

	const akhir = "H"
	lebar := map[string]float64{"A": 7, "B": 46, "C": 14, "D": 10, "E": 14, "F": 15, "G": 12, "H": 14}
	for col, w := range lebar {
		f.SetColWidth(sheet, col, col, w)
	}

	r := kopLembar(f, g, sheet, akhir,
		"REKAPITULASI NILAI AUDIT SISTEM KEARSIPAN INTERNAL", identitasAudit(a))
	r = tulisKepala(f, g, sheet, r, []string{
		"NO", "ASPEK", "NILAI STANDAR", "NILAI", "BOBOT SUB-ASPEK", "NILAI SUB-ASPEK", "BOBOT ASPEK", "NILAI AKHIR",
	})

	for _, na := range rek.Aspek {
		f.SetCellValue(sheet, "A"+itoa(r), na.Kode+".")
		f.SetCellValue(sheet, "B"+itoa(r), na.Nama)
		f.SetCellValue(sheet, "C"+itoa(r), na.Standar)
		f.SetCellValue(sheet, "D"+itoa(r), na.Nilai)
		f.SetCellValue(sheet, "F"+itoa(r), bulatkan(na.Hasil))
		f.SetCellValue(sheet, "G"+itoa(r), persenTeks(na.Bobot))
		f.SetCellValue(sheet, "H"+itoa(r), bulatkan(na.Hasil*na.Bobot))
		f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
		r++
		for _, ns := range na.Sub {
			f.SetCellValue(sheet, "B"+itoa(r), "   "+ns.Kode+". "+ns.Nama)
			f.SetCellValue(sheet, "C"+itoa(r), ns.Standar)
			f.SetCellValue(sheet, "D"+itoa(r), ns.Nilai)
			f.SetCellValue(sheet, "E"+itoa(r), persenTeks(ns.Bobot))
			f.SetCellValue(sheet, "F"+itoa(r), bulatkan(ns.Hasil))
			f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.sel)
			f.SetCellStyle(sheet, "C"+itoa(r), akhir+itoa(r), g.selTengah)
			r++
		}
	}

	f.MergeCell(sheet, "A"+itoa(r), "F"+itoa(r))
	f.SetCellValue(sheet, "A"+itoa(r), "TOTAL NILAI AKHIR")
	f.SetCellValue(sheet, "H"+itoa(r), rek.NilaiAkhir)
	f.SetCellStyle(sheet, "A"+itoa(r), akhir+itoa(r), g.kelompok)
	r++
	f.MergeCell(sheet, "A"+itoa(r), "F"+itoa(r))
	f.SetCellValue(sheet, "A"+itoa(r), "PREDIKAT")
	f.MergeCell(sheet, "G"+itoa(r), akhir+itoa(r))
	f.SetCellValue(sheet, "G"+itoa(r), rek.Predikat)
	f.SetCellStyle(sheet, "A"+itoa(r), "F"+itoa(r), g.kelompok)
	f.SetCellStyle(sheet, "G"+itoa(r), akhir+itoa(r), g.predikat)
	f.SetRowHeight(sheet, r, 24)
	r += 2

	// Referensi nilai & level (bagian bawah formulir resmi).
	f.SetCellValue(sheet, "B"+itoa(r), "REFERENSI NILAI DAN LEVEL")
	f.SetCellStyle(sheet, "B"+itoa(r), "B"+itoa(r), g.subKelompok)
	r++
	r = tulisKepala(f, g, sheet, r, []string{"NO", "LEVEL", "SKOR", "", "", "", "", ""})
	for i := 0; i <= 4; i++ {
		f.SetCellValue(sheet, "A"+itoa(r), i+1)
		f.SetCellValue(sheet, "B"+itoa(r), i)
		f.SetCellValue(sheet, "C"+itoa(r), aski.SkorLevel[i])
		f.SetCellStyle(sheet, "A"+itoa(r), "C"+itoa(r), g.selTengah)
		f.SetCellStyle(sheet, "B"+itoa(r), "B"+itoa(r), g.level[i])
		r++
	}
	r += 2
	tandaTangan(f, g, sheet, "F", r, a)
}
