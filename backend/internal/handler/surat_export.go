package handler

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Export Excel — Buku Surat Keluar & Daftar Buku Surat
//
// Berkas mengikuti FILTER AKTIF di layar (bukan hanya halaman yang tampak),
// dengan tata letak yang dipoles: kop dua baris, ringkasan filter, header
// berwarna, garis tabel, baris zebra, freeze pane, autofilter, lebar kolom
// proporsional, dan blok tanda tangan resmi.
// ---------------------------------------------------------------------------

// exportMaxRows membatasi jumlah baris satu berkas Excel agar permintaan
// export tidak menahan memori server terlalu lama.
const exportMaxRows = 20000

// xlsxPalette memuat gaya siap pakai untuk satu berkas Excel.
type xlsxPalette struct {
	Title     int
	Subtitle  int
	Meta      int
	Head      int
	Cell      int
	CellAlt   int
	Center    int
	CenterAlt int
	Link      int
	LinkAlt   int
	SignLine  int
	SignName  int
}

// tableBorder: garis tipis pada keempat sisi sel tabel.
func tableBorder() []excelize.Border {
	return []excelize.Border{
		{Type: "top", Style: 1, Color: "B7C0D8"},
		{Type: "bottom", Style: 1, Color: "B7C0D8"},
		{Type: "left", Style: 1, Color: "B7C0D8"},
		{Type: "right", Style: 1, Color: "B7C0D8"},
	}
}

// newPalette menyiapkan seluruh gaya sel; warna mengikuti identitas SILITA
// (navy #1E2A8C untuk header, zebra biru sangat muda).
func newPalette(f *excelize.File) xlsxPalette {
	mk := func(s *excelize.Style) int { id, _ := f.NewStyle(s); return id }

	body := func(horiz, fill string, link bool) *excelize.Style {
		st := &excelize.Style{
			Font:      &excelize.Font{Size: 10, Family: "Calibri"},
			Alignment: &excelize.Alignment{Horizontal: horiz, Vertical: "top", WrapText: true},
			Border:    tableBorder(),
		}
		if link {
			st.Font = &excelize.Font{Size: 10, Family: "Calibri", Color: "1E2A8C", Underline: "single"}
		}
		if fill != "" {
			st.Fill = excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{fill}}
		}
		return st
	}
	const zebra = "F2F5FC"

	return xlsxPalette{
		Title: mk(&excelize.Style{
			Font:      &excelize.Font{Bold: true, Size: 14, Family: "Calibri", Color: "1E2A8C"},
			Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center"},
		}),
		Subtitle: mk(&excelize.Style{
			Font:      &excelize.Font{Bold: true, Size: 11, Family: "Calibri", Color: "334155"},
			Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center"},
		}),
		Meta: mk(&excelize.Style{
			Font:      &excelize.Font{Size: 9, Family: "Calibri", Color: "64748B", Italic: true},
			Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
		}),
		Head: mk(&excelize.Style{
			Font:      &excelize.Font{Bold: true, Size: 10, Family: "Calibri", Color: "FFFFFF"},
			Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
			Fill:      excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"1E2A8C"}},
			Border:    tableBorder(),
		}),
		Cell:      mk(body("left", "", false)),
		CellAlt:   mk(body("left", zebra, false)),
		Center:    mk(body("center", "", false)),
		CenterAlt: mk(body("center", zebra, false)),
		Link:      mk(body("center", "", true)),
		LinkAlt:   mk(body("center", zebra, true)),
		SignLine: mk(&excelize.Style{
			Font:      &excelize.Font{Size: 10, Family: "Calibri"},
			Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
		}),
		SignName: mk(&excelize.Style{
			Font:      &excelize.Font{Bold: true, Size: 10, Family: "Calibri", Underline: "single"},
			Alignment: &excelize.Alignment{Horizontal: "left", Vertical: "center"},
		}),
	}
}

// exportColumn mendefinisikan satu kolom tabel Excel.
type exportColumn struct {
	Title  string
	Width  float64
	Center bool
	// Link=true → nilai sel ditulis sebagai hyperlink bila berisi URL.
	Link bool
}

// xlsxTable adalah spesifikasi satu berkas Excel siap render.
type xlsxTable struct {
	Judul    string
	Subjudul string
	Filter   string // ringkasan filter aktif ("" bila tanpa filter)
	Columns  []exportColumn
	Rows     [][]any
}

// renderTable menuliskan tabel ke sheet dengan tata letak yang dipoles.
func renderTable(f *excelize.File, sheet string, t xlsxTable, signer signerInfo) {
	p := newPalette(f)
	lastCol, _ := excelize.ColumnNumberToName(len(t.Columns))

	// --- Kop ---
	f.MergeCell(sheet, "A1", lastCol+"1")
	f.SetCellValue(sheet, "A1", t.Judul)
	f.SetCellStyle(sheet, "A1", lastCol+"1", p.Title)
	f.SetRowHeight(sheet, 1, 24)

	f.MergeCell(sheet, "A2", lastCol+"2")
	f.SetCellValue(sheet, "A2", t.Subjudul)
	f.SetCellStyle(sheet, "A2", lastCol+"2", p.Subtitle)

	meta := fmt.Sprintf("Dicetak: %s  ·  Jumlah baris: %d", tanggalIndo(nowWITA()), len(t.Rows))
	if t.Filter != "" {
		meta = "Filter: " + t.Filter + "  ·  " + meta
	}
	f.MergeCell(sheet, "A3", lastCol+"3")
	f.SetCellValue(sheet, "A3", meta)
	f.SetCellStyle(sheet, "A3", lastCol+"3", p.Meta)

	// --- Header tabel (baris 5) ---
	const headRow = 5
	f.SetRowHeight(sheet, headRow, 30)
	for i, col := range t.Columns {
		cell, _ := excelize.CoordinatesToCellName(i+1, headRow)
		f.SetCellValue(sheet, cell, col.Title)
		colName, _ := excelize.ColumnNumberToName(i + 1)
		f.SetColWidth(sheet, colName, colName, col.Width)
	}
	f.SetCellStyle(sheet, "A"+itoa(headRow), lastCol+itoa(headRow), p.Head)

	// --- Isi ---
	for r, row := range t.Rows {
		excelRow := headRow + 1 + r
		alt := r%2 == 1
		for cIdx, col := range t.Columns {
			cell, _ := excelize.CoordinatesToCellName(cIdx+1, excelRow)
			val := row[cIdx]
			style := p.Cell
			switch {
			case col.Link:
				style = p.Link
				if alt {
					style = p.LinkAlt
				}
			case col.Center:
				style = p.Center
				if alt {
					style = p.CenterAlt
				}
			case alt:
				style = p.CellAlt
			}
			if col.Link {
				if link, _ := val.(string); strings.HasPrefix(link, "http") {
					f.SetCellValue(sheet, cell, "Buka berkas")
					display, tip := "Buka berkas", "Klik untuk membuka berkas surat"
					_ = f.SetCellHyperLink(sheet, cell, link, "External",
						excelize.HyperlinkOpts{Display: &display, Tooltip: &tip})
				} else {
					f.SetCellValue(sheet, cell, val)
				}
			} else {
				f.SetCellValue(sheet, cell, val)
			}
			f.SetCellStyle(sheet, cell, cell, style)
		}
	}

	lastRow := headRow + len(t.Rows)
	if len(t.Rows) == 0 {
		lastRow = headRow + 1
		f.MergeCell(sheet, "A"+itoa(lastRow), lastCol+itoa(lastRow))
		f.SetCellValue(sheet, "A"+itoa(lastRow), "(Tidak ada data yang cocok dengan filter)")
		f.SetCellStyle(sheet, "A"+itoa(lastRow), lastCol+itoa(lastRow), p.Center)
	}

	// Freeze pane di bawah header + autofilter agar mudah disortir.
	_ = f.SetPanes(sheet, &excelize.Panes{
		Freeze: true, Split: false, XSplit: 0, YSplit: headRow,
		TopLeftCell: "A" + itoa(headRow+1), ActivePane: "bottomLeft",
	})
	_ = f.AutoFilter(sheet, "A"+itoa(headRow)+":"+lastCol+itoa(lastRow), nil)

	// Cetak rapi: ulang baris header di tiap halaman, muat 1 halaman lebar.
	// Nama sheet mengandung spasi → wajib dikutip pada referensi Print_Titles.
	_ = f.SetDefinedName(&excelize.DefinedName{
		Name:     "_xlnm.Print_Titles",
		RefersTo: fmt.Sprintf("'%s'!$%d:$%d", sheet, headRow, headRow),
		Scope:    sheet,
	})
	_ = f.SetPageLayout(sheet, &excelize.PageLayoutOptions{
		Orientation: ptrStr("landscape"), FitToWidth: ptrInt(1), FitToHeight: ptrInt(0),
	})

	// --- Blok tanda tangan ---
	sr := lastRow + 3
	signCol := len(t.Columns) - 2
	if signCol < 1 {
		signCol = 1
	}
	signColName, _ := excelize.ColumnNumberToName(signCol)
	put := func(text string, style int) {
		f.MergeCell(sheet, signColName+itoa(sr), lastCol+itoa(sr))
		f.SetCellValue(sheet, signColName+itoa(sr), text)
		f.SetCellStyle(sheet, signColName+itoa(sr), lastCol+itoa(sr), style)
		sr++
	}
	put("Makassar, "+tanggalIndo(nowWITA()), p.SignLine)
	put("Mengetahui,", p.SignLine)
	put(jabatanPenandatangan, p.SignLine)
	sr += 3
	name := strings.TrimSpace(signer.Name)
	if name == "" {
		name = "……………………………………"
	}
	put(name, p.SignName)
	if r := strings.TrimSpace(signer.Rank); r != "" {
		put("Pangkat : "+r, p.SignLine)
	}
	nip := strings.TrimSpace(signer.NIP)
	if nip == "" {
		nip = "…………………………"
	}
	put("NIP : "+nip, p.SignLine)
}

func ptrStr(s string) *string { return &s }
func ptrInt(n int) *int       { return &n }

// writeXlsx mengirim berkas Excel sebagai unduhan.
func writeXlsx(c *gin.Context, f *excelize.File, filename string) {
	c.Header("Content-Disposition", `attachment; filename="`+url.PathEscape(filename)+`"`)
	c.Header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	c.Header("Cache-Control", "no-store")
	if err := f.Write(c.Writer); err != nil {
		response.InternalServerError(c, "Gagal menulis berkas Excel", err.Error())
	}
}

// ---------------------------------------------------------------------------
// Buku Surat Keluar → Excel
// ---------------------------------------------------------------------------

var nomorStatusLabel = map[string]string{
	model.NomorStatusReserved: "Diambil",
	model.NomorStatusUsed:     "Terpakai",
	model.NomorStatusVoid:     "Batal",
}

// Export — GET /nomor-surat-export?year=&q=&status=&source=&mine=
// Mengekspor Buku Surat Keluar sesuai filter aktif.
func (h *NomorSuratHandler) Export(c *gin.Context) {
	tx := h.db.Model(&model.LetterNumber{}).Preload("Surat")
	var filters []string

	if y := atoiDefault(c.Query("year"), 0); y > 0 {
		tx = tx.Where("year = ?", y)
		filters = append(filters, "Tahun "+strconv.Itoa(y))
	}
	if s := strings.TrimSpace(c.Query("status")); s != "" {
		tx = tx.Where("status = ?", s)
		label := nomorStatusLabel[s]
		if label == "" {
			label = s
		}
		filters = append(filters, "Status "+label)
	}
	if s := strings.TrimSpace(c.Query("source")); s != "" {
		tx = tx.Where("source = ?", s)
		filters = append(filters, "Sumber "+s)
	}
	if c.Query("mine") == "1" {
		tx = tx.Where("requested_by_id = ?", c.GetInt(middleware.CtxUserID))
		filters = append(filters, "Punya saya")
	}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where(
			"nomor_lengkap ILIKE ? OR hal ILIKE ? OR tujuan ILIKE ? OR requested_by_name ILIKE ? OR jenis_naskah ILIKE ?",
			like, like, like, like, like)
		filters = append(filters, `Kata kunci "`+q+`"`)
	}

	var items []model.LetterNumber
	if err := tx.Order("year DESC, seq DESC, seq_suffix DESC").
		Limit(exportMaxRows).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat Buku Surat Keluar", err.Error())
		return
	}

	rows := make([][]any, 0, len(items))
	for i, ln := range items {
		nomorUrut := strconv.Itoa(ln.Seq) + ln.SeqSuffix
		fileLink := ""
		if ln.Surat != nil {
			fileLink = ln.Surat.FileURL
		}
		rows = append(rows, []any{
			i + 1, nomorUrut, ln.NomorLengkap, tanggalTabel(ln.Tanggal),
			ln.JenisNaskah, ln.Hal, ln.Tujuan, ln.Sifat,
			ln.KlasifikasiKode, ln.UnitPengolah, ln.RequestedByName,
			nomorStatusLabel[ln.Status], ln.Keterangan, fileLink,
		})
	}

	f := excelize.NewFile()
	defer f.Close()
	sheet := "Buku Surat Keluar"
	f.SetSheetName("Sheet1", sheet)
	renderTable(f, sheet, xlsxTable{
		Judul:    "BUKU SURAT KELUAR",
		Subjudul: unitArsip,
		Filter:   strings.Join(filters, " · "),
		Columns: []exportColumn{
			{Title: "No.", Width: 5.5, Center: true},
			{Title: "No. Urut", Width: 9, Center: true},
			{Title: "Nomor Surat", Width: 30},
			{Title: "Tanggal", Width: 13, Center: true},
			{Title: "Jenis Naskah", Width: 18},
			{Title: "Hal / Perihal", Width: 40},
			{Title: "Tujuan", Width: 26},
			{Title: "Sifat", Width: 12, Center: true},
			{Title: "Kode Klasifikasi", Width: 14, Center: true},
			{Title: "Unit Pengolah", Width: 22},
			{Title: "Pemohon", Width: 22},
			{Title: "Status", Width: 11, Center: true},
			{Title: "Keterangan", Width: 24},
			{Title: "Berkas", Width: 13, Center: true, Link: true},
		},
		Rows: rows,
	}, resolveCamat(h.db))

	writeXlsx(c, f, fmt.Sprintf("buku-surat-keluar-%s.xlsx", nowWITA().Format("20060102")))
}

// ---------------------------------------------------------------------------
// Daftar Buku Surat (masuk & keluar) → Excel
// ---------------------------------------------------------------------------

// Export — GET /surat-export?q=&kategori=&jenis=&date_from=&date_to=
// Mengekspor Daftar Buku Surat sesuai filter aktif.
func (h *SuratHandler) Export(c *gin.Context) {
	tx := h.db.Model(&model.Surat{}).Preload("Kategori")
	var filters []string

	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("nomor ILIKE ? OR perihal ILIKE ? OR asal_instansi ILIKE ? OR pengirim ILIKE ?",
			like, like, like, like)
		filters = append(filters, `Kata kunci "`+q+`"`)
	}
	if k := c.Query("kategori"); k != "" {
		if id, err := strconv.Atoi(k); err == nil {
			tx = tx.Where("kategori_id = ?", id)
			var kat model.SuratKategori
			if h.db.Select("nama").First(&kat, id).Error == nil {
				filters = append(filters, "Kategori "+kat.Nama)
			}
		}
	}
	if j := c.Query("jenis"); j == model.SuratJenisMasuk || j == model.SuratJenisKeluar {
		tx = tx.Where("jenis = ?", j)
		filters = append(filters, "Surat "+j)
	}
	if from := parseISODate(ptr(c.Query("date_from"))); from != nil {
		tx = tx.Where("COALESCE(tanggal_surat, created_at) >= ?", *from)
		filters = append(filters, "Sejak "+from.Format("02-01-2006"))
	}
	if to := parseISODate(ptr(c.Query("date_to"))); to != nil {
		tx = tx.Where("COALESCE(tanggal_surat, created_at) < ?", to.AddDate(0, 0, 1))
		filters = append(filters, "s.d. "+to.Format("02-01-2006"))
	}

	var items []model.Surat
	if err := tx.Order("COALESCE(tanggal_surat, created_at) DESC, id DESC").
		Limit(exportMaxRows).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat daftar surat", err.Error())
		return
	}

	jenisLabel := map[string]string{model.SuratJenisMasuk: "Masuk", model.SuratJenisKeluar: "Keluar"}
	rows := make([][]any, 0, len(items))
	for i, s := range items {
		jenis := s.Jenis
		if jenis == "" {
			jenis = model.SuratJenisMasuk
		}
		kategori := ""
		if s.Kategori != nil {
			kategori = s.Kategori.Nama
		}
		statusArsip := s.StatusArsip
		if statusArsip == "" {
			statusArsip = string(arsip.StatusAktif)
		}
		rows = append(rows, []any{
			i + 1, jenisLabel[jenis], s.Nomor,
			tanggalPtrTabel(s.TanggalSurat), tanggalPtrTabel(s.TanggalDiterima),
			s.Perihal, s.AsalInstansi, s.Tujuan, kategori, s.Sifat,
			s.KlasifikasiKode, s.KlasifikasiKeamanan,
			arsip.StatusLabels[arsip.Status(statusArsip)], s.FileURL,
		})
	}

	f := excelize.NewFile()
	defer f.Close()
	sheet := "Buku Surat"
	f.SetSheetName("Sheet1", sheet)
	renderTable(f, sheet, xlsxTable{
		Judul:    "DAFTAR BUKU SURAT (MASUK & KELUAR)",
		Subjudul: unitArsip,
		Filter:   strings.Join(filters, " · "),
		Columns: []exportColumn{
			{Title: "No.", Width: 5.5, Center: true},
			{Title: "Jenis", Width: 9, Center: true},
			{Title: "Nomor Surat", Width: 28},
			{Title: "Tgl Surat", Width: 13, Center: true},
			{Title: "Tgl Diterima", Width: 13, Center: true},
			{Title: "Perihal", Width: 40},
			{Title: "Asal Instansi", Width: 26},
			{Title: "Tujuan", Width: 24},
			{Title: "Kategori", Width: 18},
			{Title: "Sifat", Width: 12, Center: true},
			{Title: "Kode Klasifikasi", Width: 14, Center: true},
			{Title: "Klasifikasi Keamanan", Width: 16, Center: true},
			{Title: "Status Arsip", Width: 14, Center: true},
			{Title: "Berkas", Width: 13, Center: true, Link: true},
		},
		Rows: rows,
	}, resolveCamat(h.db))

	writeXlsx(c, f, fmt.Sprintf("daftar-buku-surat-%s.xlsx", nowWITA().Format("20060102")))
}

// ---------------------------------------------------------------------------
// Util tanggal untuk tabel Excel
// ---------------------------------------------------------------------------

// tanggalTabel memformat tanggal ISO "YYYY-MM-DD" → "02-01-2006".
func tanggalTabel(iso string) string {
	t, err := time.Parse("2006-01-02", strings.TrimSpace(iso))
	if err != nil {
		return iso
	}
	return t.Format("02-01-2006")
}

// tanggalPtrTabel memformat *time.Time → "02-01-2006" (kosong bila nil).
func tanggalPtrTabel(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.Format("02-01-2006")
}
