package handler

import (
	"fmt"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// unitArsip: identitas unit pada kop daftar arsip.
const unitArsip = "KECAMATAN TAMALANREA KOTA MAKASSAR"

// jabatanPenandatangan: pejabat yang "mengetahui" daftar arsip (Kepala bagian /
// Camat Tamalanrea). Nama & NIP diambil dinamis dari basis data pegawai.
const jabatanPenandatangan = "CAMAT TAMALANREA"

// ---------------------------------------------------------------------------
// Nilai kolom (helper murni)
// ---------------------------------------------------------------------------

// seriesArsip menyusun kolom "Jenis/Series Arsip" persis gaya lampiran:
// perihal digabung dengan asal surat (bila ada).
func seriesArsip(s model.Surat) string {
	base := strings.TrimSpace(s.Perihal)
	if base == "" {
		base = strings.TrimSpace(s.Ringkasan)
	}
	if base == "" {
		base = strings.TrimSpace(s.Nomor)
	}
	if asal := strings.TrimSpace(s.AsalInstansi); asal != "" {
		if base == "" {
			return "Asal surat dari " + asal
		}
		return base + ", Asal surat dari " + asal
	}
	return base
}

// tahunArsip mengembalikan tahun (kurun waktu) arsip.
func tahunArsip(s model.Surat) string {
	if s.TanggalSurat != nil {
		return s.TanggalSurat.Format("2006")
	}
	return s.CreatedAt.Format("2006")
}

// jumlahAngka & satuanArsip memisah "jumlah" menjadi angka + satuan agar cocok
// dengan format lampiran (kolom JUMLAH terbagi dua: angka | satuan).
func jumlahAngka(s model.Surat) any {
	if s.JumlahArsip <= 0 {
		return ""
	}
	return s.JumlahArsip
}
func satuanArsip(s model.Surat) string {
	if s.JumlahArsip <= 0 {
		return ""
	}
	if sat := strings.TrimSpace(s.SatuanArsip); sat != "" {
		return sat
	}
	return "Lembar"
}

// kurunWaktu menampilkan tanggal lengkap arsip (dipakai daftar berkas aktif).
func kurunWaktu(s model.Surat) string {
	if s.TanggalSurat != nil {
		return s.TanggalSurat.Format("02 January 2006")
	}
	return s.CreatedAt.Format("2006")
}

// jumlahArsip menampilkan "N Satuan" (dipakai daftar berkas aktif).
func jumlahArsip(s model.Surat) string {
	if s.JumlahArsip <= 0 {
		return ""
	}
	sat := s.SatuanArsip
	if sat == "" {
		sat = "Lembar"
	}
	return strconv.Itoa(s.JumlahArsip) + " " + sat
}

// uraian menampilkan perihal (fallback ringkasan/nomor).
func uraian(s model.Surat) string {
	if s.Perihal != "" {
		return s.Perihal
	}
	if s.Ringkasan != "" {
		return s.Ringkasan
	}
	return s.Nomor
}

func retensiLabel(tahun int) string {
	if tahun <= 0 {
		return ""
	}
	return strconv.Itoa(tahun) + " Tahun"
}

// tahunRentang menyusun label "TAHUN" dari daftar tahun unik (desc, mis. "2019, 2018").
func tahunRentang(items []model.Surat) string {
	seen := map[string]bool{}
	var years []string
	for _, s := range items {
		y := tahunArsip(s)
		if y != "" && !seen[y] {
			seen[y] = true
			years = append(years, y)
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(years)))
	return strings.Join(years, ", ")
}

// ---------------------------------------------------------------------------
// Spesifikasi daftar
// ---------------------------------------------------------------------------

// exportSpec mendefinisikan satu jenis daftar arsip baku.
//   - Lampiran=true → format PERSIS lampiran resmi (Daftar Pemusnahan/Penyerahan
//     & daftar inaktif): kolom No | Jenis/Series | Tingkat Perkembangan | Kurun
//     Waktu | Jumlah (angka+satuan) | Keterangan Nasib Akhir, dengan blok tanda
//     tangan "Mengetahui" di bawahnya.
//   - Lampiran=false → daftar berkas aktif yang lebih rinci (kolom kearsipan).
type exportSpec struct {
	Judul    string
	Status   arsip.Status
	Lampiran bool
	// Nasib: label tetap kolom "Keterangan Nasib Akhir" untuk gaya lampiran.
	// Kosong → pakai nasib akhir per-arsip.
	Nasib string
	// Kolom & baris untuk daftar berkas aktif (Lampiran=false).
	Headers []string
	Row     func(no int, s model.Surat) []any
}

var exportSpecs = map[string]exportSpec{
	// DAFTAR ARSIP AKTIF — DAFTAR BERKAS (rinci, bukan gaya lampiran)
	"berkas": {
		Judul:  "DAFTAR ARSIP AKTIF (DAFTAR BERKAS)",
		Status: arsip.StatusAktif,
		Headers: []string{"No. Berkas", "Kode Klasifikasi", "Indeks", "Uraian Informasi Arsip",
			"Kurun Waktu", "Jumlah", "Klasifikasi Keamanan", "Retensi Aktif", "Retensi Inaktif", "Nasib Akhir"},
		Row: func(no int, s model.Surat) []any {
			return []any{no, s.KlasifikasiKode, s.IndeksArsip, uraian(s), kurunWaktu(s), jumlahArsip(s),
				s.KlasifikasiKeamanan, retensiLabel(s.RetensiAktif), retensiLabel(s.RetensiInaktif),
				arsip.NasibAkhirLabels[s.NasibAkhir]}
		},
	},
	// DAFTAR ARSIP INAKTIF (list inaktif) — gaya lampiran
	"usul_pindah": {
		Judul:    "DAFTAR ARSIP DINAMIS INAKTIF",
		Status:   arsip.StatusInaktif,
		Lampiran: true,
	},
	// DAFTAR ARSIP USUL MUSNAH — gaya lampiran
	"usul_musnah": {
		Judul:    "DAFTAR ARSIP USUL MUSNAH",
		Status:   arsip.StatusUsulMusnah,
		Lampiran: true,
		Nasib:    "Musnah",
	},
	// DAFTAR ARSIP USUL SERAH — gaya lampiran
	"usul_serah": {
		Judul:    "DAFTAR ARSIP USUL SERAH",
		Status:   arsip.StatusUsulSerah,
		Lampiran: true,
		Nasib:    "Diserahkan",
	},
	// DAFTAR PEMUSNAHAN (jadwal pemusnahan) — gaya lampiran
	"pemusnahan": {
		Judul:    "DAFTAR PEMUSNAHAN ARSIP DINAMIS (Inaktif)",
		Status:   arsip.StatusDimusnahkan,
		Lampiran: true,
		Nasib:    "Musnah",
	},
	// DAFTAR PENYERAHAN — gaya lampiran
	"penyerahan": {
		Judul:    "DAFTAR PENYERAHAN ARSIP DINAMIS (Inaktif)",
		Status:   arsip.StatusDiserahkan,
		Lampiran: true,
		Nasib:    "Diserahkan",
	},
}

// ---------------------------------------------------------------------------
// Penandatangan (diambil dari basis data pegawai)
// ---------------------------------------------------------------------------

// signerInfo memuat identitas pejabat penandatangan daftar arsip.
type signerInfo struct {
	Name string
	Rank string
	NIP  string
}

// resolveCamat mencari Camat Tamalanrea aktif (nama, pangkat, NIP) dari data
// pegawai. Mengecualikan Sekretaris Camat & mengabaikan kata "kecamatan".
func resolveCamat(db *gorm.DB) signerInfo {
	var s signerInfo
	db.Table("silita_users AS u").
		Select("u.name AS name, p.rank AS rank, p.nip AS nip").
		Joins("LEFT JOIN silita_employee_profiles AS p ON p.user_id = u.id").
		Where("u.is_active = ?", true).
		Where("(u.position ILIKE ? OR COALESCE(p.job_title,'') ILIKE ?)", "%camat%", "%camat%").
		Where("u.position NOT ILIKE ? AND u.position NOT ILIKE ?", "%kecamatan%", "%sekretaris%").
		Where("COALESCE(p.job_title,'') NOT ILIKE ? AND COALESCE(p.job_title,'') NOT ILIKE ?", "%kecamatan%", "%sekretaris%").
		Order("length(u.position) ASC").
		Limit(1).
		Scan(&s)
	return s
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

// Export — GET /arsip-export?jenis=berkas|usul_pindah|usul_musnah|usul_serah|pemusnahan|penyerahan
// Setiap jenis menghasilkan SATU berkas Excel terpisah (bukan multi-sheet).
func (h *ArsipHandler) Export(c *gin.Context) {
	jenis := c.Query("jenis")
	spec, ok := exportSpecs[jenis]
	if !ok {
		response.BadRequest(c, "Jenis daftar tidak dikenal", "gunakan: berkas, usul_pindah, usul_musnah, usul_serah, pemusnahan, penyerahan")
		return
	}

	var items []model.Surat
	if err := h.db.Where("status_arsip = ?", string(spec.Status)).
		Order("klasifikasi_kode ASC, COALESCE(tanggal_surat, created_at) ASC").
		Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat data arsip", err.Error())
		return
	}

	f := excelize.NewFile()
	defer f.Close()
	sheet := "Daftar"
	f.SetSheetName("Sheet1", sheet)

	if spec.Lampiran {
		h.renderLampiran(f, sheet, spec, items)
	} else {
		h.renderBerkas(f, sheet, spec, items)
	}

	filename := fmt.Sprintf("daftar-arsip-%s-%s.xlsx", jenis, time.Now().Format("20060102"))
	c.Header("Content-Disposition", `attachment; filename="`+url.PathEscape(filename)+`"`)
	c.Header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	if err := f.Write(c.Writer); err != nil {
		response.InternalServerError(c, "Gagal menulis berkas Excel", err.Error())
	}
}

// renderLampiran menghasilkan daftar bergaya lampiran resmi (7 kolom + blok TTD).
func (h *ArsipHandler) renderLampiran(f *excelize.File, sheet string, spec exportSpec, items []model.Surat) {
	const lastCol = "G" // 7 kolom: A..G

	title, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 14, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
	})
	subInfo, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 11, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	border := []excelize.Border{
		{Type: "top", Style: 1, Color: "000000"}, {Type: "bottom", Style: 1, Color: "000000"},
		{Type: "left", Style: 1, Color: "000000"}, {Type: "right", Style: 1, Color: "000000"},
	}
	head, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 12, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
		Border:    border,
	})
	cellCenter, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 11, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "top", WrapText: true},
		Border:    border,
	})
	cellLeft, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 11, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "top", WrapText: true},
		Border:    border,
	})
	signLine, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 11, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})
	signName, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Underline: "single", Size: 11, Family: "Arial"},
		Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
	})

	// Lebar kolom mengikuti lampiran.
	f.SetColWidth(sheet, "A", "A", 5.6)
	f.SetColWidth(sheet, "B", "B", 67.4)
	f.SetColWidth(sheet, "C", "C", 17.9)
	f.SetColWidth(sheet, "D", "D", 10)
	f.SetColWidth(sheet, "E", "E", 6)
	f.SetColWidth(sheet, "F", "F", 8)
	f.SetColWidth(sheet, "G", "G", 16)

	// Kop daftar.
	f.MergeCell(sheet, "A1", lastCol+"2")
	f.SetCellValue(sheet, "A1", spec.Judul)
	f.SetCellStyle(sheet, "A1", lastCol+"2", title)
	f.MergeCell(sheet, "A3", lastCol+"3")
	f.SetCellValue(sheet, "A3", "DARI UNIT  :  "+unitArsip)
	f.SetCellStyle(sheet, "A3", lastCol+"3", subInfo)
	f.MergeCell(sheet, "A4", lastCol+"4")
	f.SetCellValue(sheet, "A4", "TAHUN        :  "+tahunRentang(items))
	f.SetCellStyle(sheet, "A4", lastCol+"4", subInfo)

	// Header tabel (baris 6) — JUMLAH menaungi kolom angka & satuan (E:F).
	const hr = 6
	f.SetRowHeight(sheet, hr, 34)
	f.SetCellValue(sheet, "A"+itoa(hr), "NO.")
	f.SetCellValue(sheet, "B"+itoa(hr), "JENIS/SERIES ARSIP")
	f.SetCellValue(sheet, "C"+itoa(hr), "TINGKAT PERKEMBANGAN")
	f.SetCellValue(sheet, "D"+itoa(hr), "KURUN WAKTU")
	f.MergeCell(sheet, "E"+itoa(hr), "F"+itoa(hr))
	f.SetCellValue(sheet, "E"+itoa(hr), "JUMLAH")
	f.SetCellValue(sheet, "G"+itoa(hr), "KETERANGAN NASIB AKHIR")
	f.SetCellStyle(sheet, "A"+itoa(hr), lastCol+itoa(hr), head)

	// Isi.
	row := hr + 1
	for i, s := range items {
		nasib := spec.Nasib
		if nasib == "" {
			nasib = arsip.NasibAkhirLabels[s.NasibAkhir]
		}
		f.SetCellValue(sheet, "A"+itoa(row), i+1)
		f.SetCellValue(sheet, "B"+itoa(row), seriesArsip(s))
		f.SetCellValue(sheet, "C"+itoa(row), s.TingkatPerkembangan)
		f.SetCellValue(sheet, "D"+itoa(row), tahunArsip(s))
		f.SetCellValue(sheet, "E"+itoa(row), jumlahAngka(s))
		f.SetCellValue(sheet, "F"+itoa(row), satuanArsip(s))
		f.SetCellValue(sheet, "G"+itoa(row), nasib)
		f.SetCellStyle(sheet, "A"+itoa(row), lastCol+itoa(row), cellCenter)
		f.SetCellStyle(sheet, "B"+itoa(row), "B"+itoa(row), cellLeft)
		row++
	}
	if len(items) == 0 {
		f.MergeCell(sheet, "A"+itoa(row), lastCol+itoa(row))
		f.SetCellValue(sheet, "A"+itoa(row), "(Tidak ada arsip pada kategori ini)")
		f.SetCellStyle(sheet, "A"+itoa(row), lastCol+itoa(row), cellCenter)
		row++
	}

	// Blok tanda tangan "Mengetahui" (kanan; kolom E:G, rata kiri).
	signer := resolveCamat(h.db)
	sr := row + 2
	place := "Makassar, " + tanggalIndo(time.Now())
	put := func(text string, style int) {
		cell := "E" + itoa(sr)
		f.MergeCell(sheet, cell, lastCol+itoa(sr))
		f.SetCellValue(sheet, cell, text)
		f.SetCellStyle(sheet, cell, lastCol+itoa(sr), style)
		sr++
	}
	put(place, signLine)
	put("Mengetahui,", signLine)
	put(jabatanPenandatangan, signLine)
	sr += 3 // ruang tanda tangan
	name := strings.TrimSpace(signer.Name)
	if name == "" {
		name = "……………………………………"
	}
	put(name, signName)
	if r := strings.TrimSpace(signer.Rank); r != "" {
		put("Pangkat : "+r, signLine)
	}
	nip := strings.TrimSpace(signer.NIP)
	if nip == "" {
		nip = "…………………………"
	}
	put("NIP : "+nip, signLine)
}

// renderBerkas menghasilkan daftar berkas aktif yang rinci (tabel bergaris).
func (h *ArsipHandler) renderBerkas(f *excelize.File, sheet string, spec exportSpec, items []model.Surat) {
	bold, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Size: 12}})
	subInfo, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}})
	border := []excelize.Border{
		{Type: "top", Style: 1, Color: "000000"}, {Type: "bottom", Style: 1, Color: "000000"},
		{Type: "left", Style: 1, Color: "000000"}, {Type: "right", Style: 1, Color: "000000"},
	}
	header, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
		Border:    border,
	})
	cellB, _ := f.NewStyle(&excelize.Style{
		Alignment: &excelize.Alignment{Vertical: "top", WrapText: true},
		Border:    border,
	})

	f.SetCellValue(sheet, "A1", spec.Judul)
	f.SetCellStyle(sheet, "A1", "A1", bold)
	f.SetCellValue(sheet, "A3", "DARI UNIT")
	f.SetCellValue(sheet, "B3", ": "+unitArsip)
	f.SetCellValue(sheet, "A4", "TANGGAL CETAK")
	f.SetCellValue(sheet, "B4", ": "+time.Now().Format("02-01-2006"))
	f.SetCellStyle(sheet, "A3", "A4", subInfo)

	headRow := 6
	for i, hcol := range spec.Headers {
		cell, _ := excelize.CoordinatesToCellName(i+1, headRow)
		f.SetCellValue(sheet, cell, hcol)
		f.SetCellStyle(sheet, cell, cell, header)
	}
	for idx, s := range items {
		for j, v := range spec.Row(idx+1, s) {
			cell, _ := excelize.CoordinatesToCellName(j+1, headRow+1+idx)
			f.SetCellValue(sheet, cell, v)
			f.SetCellStyle(sheet, cell, cell, cellB)
		}
	}
	f.SetColWidth(sheet, "A", "A", 10)
	for i := 1; i < len(spec.Headers); i++ {
		col, _ := excelize.ColumnNumberToName(i + 1)
		w := 18.0
		if spec.Headers[i] == "Uraian Informasi Arsip" {
			w = 55
		}
		f.SetColWidth(sheet, col, col, w)
	}

	// Blok tanda tangan "Mengetahui" di bawah daftar.
	signer := resolveCamat(h.db)
	sr := headRow + len(items) + 3
	signLine, _ := f.NewStyle(&excelize.Style{Alignment: &excelize.Alignment{Horizontal: "left"}})
	signName, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Underline: "single"}})
	putB := func(text string, style int) {
		cell, _ := excelize.CoordinatesToCellName(6, sr)
		f.SetCellValue(sheet, cell, text)
		f.SetCellStyle(sheet, cell, cell, style)
		sr++
	}
	putB("Makassar, "+tanggalIndo(time.Now()), signLine)
	putB("Mengetahui,", signLine)
	putB(jabatanPenandatangan, signLine)
	sr += 3
	name := strings.TrimSpace(signer.Name)
	if name == "" {
		name = "……………………………………"
	}
	putB(name, signName)
	if r := strings.TrimSpace(signer.Rank); r != "" {
		putB("Pangkat : "+r, signLine)
	}
	nip := strings.TrimSpace(signer.NIP)
	if nip == "" {
		nip = "…………………………"
	}
	putB("NIP : "+nip, signLine)
}

// itoa: pembungkus ringkas strconv.Itoa untuk menyusun referensi sel.
func itoa(n int) string { return strconv.Itoa(n) }

// tanggalIndo memformat "16 Juli 2026" (bulan berbahasa Indonesia).
func tanggalIndo(t time.Time) string {
	return fmt.Sprintf("%d %s %d", t.Day(), bulanID[int(t.Month())], t.Year())
}
