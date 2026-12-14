package handler

import (
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Daftar surat PUBLIK (tanpa login)
//
// Dua tautan publik disediakan agar warga/instansi dapat memeriksa register
// naskah dinas Kecamatan Tamalanrea secara terbuka:
//
//   GET /public/surat-keluar → Buku Surat Keluar (dari Buku Nomor Surat)
//   GET /public/buku-surat   → Daftar Buku Surat (surat masuk & keluar)
//
// Prinsip keterbukaan informasi (UU 14/2008): metadata register bersifat
// terbuka, TETAPI berkas & rincian surat dengan sifat "Rahasia" atau
// klasifikasi keamanan "Terbatas"/"Rahasia" DIKECUALIKAN — baris tetap muncul
// demi keutuhan nomor urut register, namun berkasnya tidak dibagikan sehingga
// tombol Detail pada tabel publik tidak membuka modal.
// ---------------------------------------------------------------------------

// publicListLimit membatasi jumlah baris per halaman pada endpoint publik agar
// tautan terbuka tidak dipakai menarik seluruh basis data sekaligus.
const (
	publicListDefaultLimit = 25
	publicListMaxLimit     = 100
)

// PublicSuratHandler menyajikan daftar surat untuk halaman publik.
type PublicSuratHandler struct{ db *gorm.DB }

// NewPublicSuratHandler membuat instance baru PublicSuratHandler.
func NewPublicSuratHandler(db *gorm.DB) *PublicSuratHandler {
	return &PublicSuratHandler{db: db}
}

// isDikecualikan menandai naskah yang berkasnya TIDAK boleh dibuka publik.
// Cocokkan longgar (case-insensitive, mengandung kata) agar variasi penulisan
// seperti "Sangat Rahasia" atau "Terbatas/Internal" tetap tertangkap.
func isDikecualikan(sifat, keamanan string) bool {
	s := strings.ToLower(strings.TrimSpace(sifat))
	k := strings.ToLower(strings.TrimSpace(keamanan))
	return strings.Contains(s, "rahasia") ||
		strings.Contains(k, "rahasia") ||
		strings.Contains(k, "terbatas")
}

// publicPaging membaca page & limit dari query dengan batas aman.
func publicPaging(c *gin.Context) (page, limit int) {
	page = atoiDefault(c.Query("page"), 1)
	limit = atoiDefault(c.Query("limit"), publicListDefaultLimit)
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > publicListMaxLimit {
		limit = publicListDefaultLimit
	}
	return page, limit
}

// ---------------------------------------------------------------------------
// Buku Surat Keluar (publik)
// ---------------------------------------------------------------------------

// PublicNomorRow adalah satu baris tabel publik Buku Surat Keluar.
type PublicNomorRow struct {
	ID          uint   `json:"id"`
	Seq         int    `json:"seq"`
	SeqSuffix   string `json:"seq_suffix,omitempty"`
	Nomor       string `json:"nomor"`
	JenisNaskah string `json:"jenis_naskah,omitempty"`
	Hal         string `json:"hal,omitempty"`
	Tujuan      string `json:"tujuan,omitempty"`
	Unit        string `json:"unit_pengolah,omitempty"`
	Sifat       string `json:"sifat,omitempty"`
	Pemohon     string `json:"pemohon,omitempty"`
	Tanggal     string `json:"tanggal,omitempty"`
	Status      string `json:"status"`
	// FileURL hanya diisi bila berkas ada DAN tidak dikecualikan. Kosong →
	// frontend menonaktifkan tombol Detail (tidak ada modal yang terbuka).
	FileURL  string `json:"file_url,omitempty"`
	FileName string `json:"file_name,omitempty"`
	// Dikecualikan menandai berkas sengaja tidak dibagikan (bukan sekadar
	// belum diunggah) sehingga UI dapat menjelaskan alasannya.
	Dikecualikan bool `json:"dikecualikan"`
}

// SuratKeluar — GET /public/surat-keluar?year=&q=&page=&limit=
// Daftar terbaru nomor surat keluar. Tanpa login.
func (h *PublicSuratHandler) SuratKeluar(c *gin.Context) {
	tx := h.db.Model(&model.LetterNumber{})
	if y := atoiDefault(c.Query("year"), 0); y > 0 {
		tx = tx.Where("year = ?", y)
	}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where(
			"nomor_lengkap ILIKE ? OR hal ILIKE ? OR tujuan ILIKE ? OR jenis_naskah ILIKE ?",
			like, like, like, like)
	}

	var total int64
	if err := tx.Count(&total).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat daftar surat keluar", err.Error())
		return
	}

	page, limit := publicPaging(c)
	var items []model.LetterNumber
	if err := tx.Preload("Surat").
		Order("year DESC, seq DESC, seq_suffix DESC").
		Limit(limit).Offset((page - 1) * limit).
		Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat daftar surat keluar", err.Error())
		return
	}

	rows := make([]PublicNomorRow, 0, len(items))
	for _, ln := range items {
		row := PublicNomorRow{
			ID: ln.ID, Seq: ln.Seq, SeqSuffix: ln.SeqSuffix,
			Nomor: ln.NomorLengkap, JenisNaskah: ln.JenisNaskah,
			Hal: ln.Hal, Tujuan: ln.Tujuan, Unit: ln.UnitPengolah,
			Sifat: ln.Sifat, Pemohon: ln.RequestedByName,
			Tanggal: ln.Tanggal, Status: ln.Status,
		}
		keamanan := ""
		if ln.Surat != nil {
			keamanan = ln.Surat.KlasifikasiKeamanan
		}
		if isDikecualikan(ln.Sifat, keamanan) {
			row.Dikecualikan = true
			row.Hal = "" // rincian hal ikut dikecualikan
			row.Tujuan = ""
		} else if ln.Surat != nil && ln.Surat.FileURL != "" {
			row.FileURL = ln.Surat.FileURL
			row.FileName = ln.Surat.FileName
		}
		rows = append(rows, row)
	}
	response.Paginated(c, "Daftar Surat Keluar Kecamatan Tamalanrea", rows, total, page, limit)
}

// ---------------------------------------------------------------------------
// Buku Surat (masuk & keluar) — publik
// ---------------------------------------------------------------------------

// PublicSuratRow adalah satu baris tabel publik Buku Surat.
type PublicSuratRow struct {
	ID              uint   `json:"id"`
	Jenis           string `json:"jenis"`
	Nomor           string `json:"nomor,omitempty"`
	Perihal         string `json:"perihal,omitempty"`
	AsalInstansi    string `json:"asal_instansi,omitempty"`
	Tujuan          string `json:"tujuan,omitempty"`
	Kategori        string `json:"kategori,omitempty"`
	Sifat           string `json:"sifat,omitempty"`
	TanggalSurat    string `json:"tanggal_surat,omitempty"`
	TanggalDiterima string `json:"tanggal_diterima,omitempty"`
	FileURL         string `json:"file_url,omitempty"`
	FileName        string `json:"file_name,omitempty"`
	Dikecualikan    bool   `json:"dikecualikan"`
}

// isoDate memformat pointer waktu menjadi "YYYY-MM-DD" (kosong bila nil).
func isoDate(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.Format("2006-01-02")
}

// BukuSurat — GET /public/buku-surat?jenis=&year=&q=&page=&limit=
// Daftar terbaru surat masuk & keluar yang teregistrasi. Tanpa login.
func (h *PublicSuratHandler) BukuSurat(c *gin.Context) {
	tx := h.db.Model(&model.Surat{}).Preload("Kategori")
	if j := c.Query("jenis"); j == model.SuratJenisMasuk || j == model.SuratJenisKeluar {
		tx = tx.Where("jenis = ?", j)
	}
	if y := atoiDefault(c.Query("year"), 0); y > 0 {
		tx = tx.Where("EXTRACT(YEAR FROM COALESCE(tanggal_surat, created_at)) = ?", y)
	}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("nomor ILIKE ? OR perihal ILIKE ? OR asal_instansi ILIKE ?", like, like, like)
	}

	var total int64
	if err := tx.Count(&total).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat buku surat", err.Error())
		return
	}

	page, limit := publicPaging(c)
	var items []model.Surat
	if err := tx.Order("COALESCE(tanggal_surat, created_at) DESC, id DESC").
		Limit(limit).Offset((page - 1) * limit).
		Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat buku surat", err.Error())
		return
	}

	rows := make([]PublicSuratRow, 0, len(items))
	for _, s := range items {
		jenis := s.Jenis
		if jenis == "" {
			jenis = model.SuratJenisMasuk
		}
		row := PublicSuratRow{
			ID: s.ID, Jenis: jenis, Nomor: s.Nomor, Perihal: s.Perihal,
			AsalInstansi: s.AsalInstansi, Tujuan: s.Tujuan, Sifat: s.Sifat,
			TanggalSurat:    isoDate(s.TanggalSurat),
			TanggalDiterima: isoDate(s.TanggalDiterima),
		}
		if s.Kategori != nil {
			row.Kategori = s.Kategori.Nama
		}
		if isDikecualikan(s.Sifat, s.KlasifikasiKeamanan) {
			row.Dikecualikan = true
			row.Perihal = ""
			row.Tujuan = ""
		} else if s.FileURL != "" {
			row.FileURL = s.FileURL
			row.FileName = s.FileName
		}
		rows = append(rows, row)
	}
	response.Paginated(c, "Daftar Buku Surat Kecamatan Tamalanrea", rows, total, page, limit)
}

// Years — GET /public/surat-years. Daftar tahun yang tersedia pada kedua
// register (gabungan), menurun; selalu memuat tahun berjalan.
func (h *PublicSuratHandler) Years(c *gin.Context) {
	var years []int
	h.db.Raw(`
		SELECT DISTINCT y FROM (
			SELECT year AS y FROM silita_letter_numbers
			UNION
			SELECT EXTRACT(YEAR FROM COALESCE(tanggal_surat, created_at))::int AS y FROM surat
		) t WHERE y IS NOT NULL ORDER BY y DESC`).Scan(&years)

	cur := nowWITA().Year()
	found := false
	for _, y := range years {
		if y == cur {
			found = true
			break
		}
	}
	if !found {
		years = append([]int{cur}, years...)
	}
	response.OK(c, "Tahun register surat", years)
}

// ---------------------------------------------------------------------------
// Surat Masuk (publik) — halaman yang dibuka dari tautan template WhatsApp.
//
// Satu tautan: /publik/surat-masuk. Halaman menampilkan surat masuk
// terverifikasi per hari beserta label kegiatan, jam, dan perihalnya. Tiap
// surat punya tautan publik sendiri (/publik/surat-masuk/:id) yang membuka
// metadata + PDF aslinya. Naskah Rahasia/Terbatas dikecualikan sepenuhnya.
// ---------------------------------------------------------------------------

// PublicSuratMasukRow adalah satu surat masuk pada halaman publik.
type PublicSuratMasukRow struct {
	ID              uint   `json:"id"`
	Nomor           string `json:"nomor,omitempty"`
	Perihal         string `json:"perihal,omitempty"`
	AsalInstansi    string `json:"asal_instansi,omitempty"`
	Acara           string `json:"acara,omitempty"`  // label kegiatan
	Lokasi          string `json:"lokasi,omitempty"` // tempat kegiatan
	JamAcara        string `json:"jam_acara,omitempty"`
	TanggalSurat    string `json:"tanggal_surat,omitempty"`
	TanggalAcara    string `json:"tanggal_acara,omitempty"`
	TanggalDiterima string `json:"tanggal_diterima,omitempty"`
	// Tanggal dipakai untuk mengelompokkan per hari: tanggal diterima, lalu
	// tanggal surat, terakhir waktu registrasi.
	Tanggal string `json:"tanggal"`
	// FileURL hanya diisi bila berkas ada (naskah sensitif sudah disaring).
	FileURL  string `json:"file_url,omitempty"`
	FileName string `json:"file_name,omitempty"`
}

// publicSuratMasukRow menyusun satu baris publik dari model surat.
func publicSuratMasukRow(s model.Surat) PublicSuratMasukRow {
	row := PublicSuratMasukRow{
		ID: s.ID, Nomor: s.Nomor, Perihal: s.Perihal, AsalInstansi: s.AsalInstansi,
		Acara: s.Acara, Lokasi: s.Lokasi, JamAcara: s.JamAcara,
		TanggalSurat: isoDate(s.TanggalSurat), TanggalAcara: isoDate(s.TanggalAcara),
		TanggalDiterima: isoDate(s.TanggalDiterima),
	}
	if s.TanggalDiterima != nil {
		row.Tanggal = s.TanggalDiterima.Format("2006-01-02")
	} else if s.TanggalSurat != nil {
		row.Tanggal = s.TanggalSurat.Format("2006-01-02")
	} else {
		row.Tanggal = s.CreatedAt.In(witaLocation()).Format("2006-01-02")
	}
	if s.FileURL != "" {
		row.FileURL = s.FileURL
		row.FileName = s.FileName
	}
	return row
}

// SuratMasuk — GET /public/surat-masuk?limit=
// Daftar surat masuk terverifikasi (tanpa login), terbaru lebih dulu.
func (h *PublicSuratHandler) SuratMasuk(c *gin.Context) {
	limit := atoiDefault(c.Query("limit"), 100)
	if limit < 1 || limit > 200 {
		limit = 100
	}
	var items []model.Surat
	if err := h.db.
		Where("jenis = ? AND status = ?", model.SuratJenisMasuk, model.SuratStatusVerified).
		Order("COALESCE(tanggal_diterima, tanggal_surat, created_at) DESC, id DESC").
		Limit(limit).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat surat masuk", err.Error())
		return
	}
	rows := make([]PublicSuratMasukRow, 0, len(items))
	for _, s := range items {
		// Naskah Rahasia/Terbatas tidak ditampilkan sama sekali di halaman ini.
		if isDikecualikan(s.Sifat, s.KlasifikasiKeamanan) {
			continue
		}
		rows = append(rows, publicSuratMasukRow(s))
	}
	response.OK(c, "Surat masuk Kecamatan Tamalanrea", rows)
}

// SuratMasukDetail — GET /public/surat-masuk/:id
// Detail satu surat masuk (metadata + tautan PDF). Naskah sensitif → 404.
func (h *PublicSuratHandler) SuratMasukDetail(c *gin.Context) {
	id := atoiDefault(c.Param("id"), 0)
	if id <= 0 {
		response.NotFound(c, "Surat tidak ditemukan")
		return
	}
	var s model.Surat
	if err := h.db.Where("id = ? AND jenis = ? AND status = ?",
		id, model.SuratJenisMasuk, model.SuratStatusVerified).First(&s).Error; err != nil {
		response.NotFound(c, "Surat tidak ditemukan")
		return
	}
	if isDikecualikan(s.Sifat, s.KlasifikasiKeamanan) {
		response.NotFound(c, "Surat tidak tersedia untuk publik")
		return
	}
	row := publicSuratMasukRow(s)
	response.OK(c, "Detail surat masuk", gin.H{
		"surat":    row,
		"ringkasan": s.Ringkasan,
	})
}
