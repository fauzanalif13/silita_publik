package handler

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ArsipHandler menangani modul Kearsipan (role: superadmin & admin_surat):
// kode klasifikasi arsip, daur hidup arsip (aktif → inaktif → penyusutan),
// jatuh tempo retensi, riwayat status, dan ekspor daftar arsip baku.
type ArsipHandler struct {
	db         *gorm.DB
	uploadsDir string
}

// NewArsipHandler membuat instance baru ArsipHandler.
func NewArsipHandler(db *gorm.DB, uploadsDir string) *ArsipHandler {
	return &ArsipHandler{db: db, uploadsDir: uploadsDir}
}

// ---------------------------------------------------------------------------
// Kode klasifikasi arsip (SE 2026 / Permendagri 83/2022)
// ---------------------------------------------------------------------------

// ListKlasifikasi — GET /arsip-klasifikasi?q=&parent=&level=&limit=
// Pencarian kode/label (2.967 kode seed — selalu dibatasi limit).
func (h *ArsipHandler) ListKlasifikasi(c *gin.Context) {
	tx := h.db.Model(&model.ArsipKlasifikasi{})
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("kode ILIKE ? OR label ILIKE ?", like, like)
	}
	if p := strings.TrimSpace(c.Query("parent")); p != "" {
		tx = tx.Where("parent_kode = ?", p)
	}
	if l := c.Query("level"); l != "" {
		if lv, err := strconv.Atoi(l); err == nil {
			tx = tx.Where("level = ?", lv)
		}
	}
	limit := atoiDefault(c.Query("limit"), 50)
	if limit < 1 || limit > 300 {
		limit = 50
	}
	var items []model.ArsipKlasifikasi
	if err := tx.Order("kode ASC").Limit(limit).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat kode klasifikasi", err.Error())
		return
	}
	response.OK(c, "Kode klasifikasi arsip", items)
}

type klasifikasiInput struct {
	Kode  string `json:"kode"`
	Label string `json:"label"`
}

// CreateKlasifikasi — POST /arsip-klasifikasi. Menambah kode kustom
// (mis. saat SE diperbarui) — kode seed tetap utuh.
func (h *ArsipHandler) CreateKlasifikasi(c *gin.Context) {
	var in klasifikasiInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	in.Kode = strings.TrimSpace(in.Kode)
	in.Label = strings.TrimSpace(in.Label)
	if !arsip.ValidKode(in.Kode) {
		response.BadRequest(c, "Format kode tidak valid (contoh benar: 000.5.1)", "kode invalid")
		return
	}
	if in.Label == "" {
		response.BadRequest(c, "Label kode wajib diisi", "label kosong")
		return
	}
	row := model.ArsipKlasifikasi{
		Kode:       in.Kode,
		Label:      in.Label,
		ParentKode: arsip.ParentKode(in.Kode),
		Level:      arsip.LevelKode(in.Kode),
		IsSeed:     false,
	}
	if err := h.db.Create(&row).Error; err != nil {
		response.Conflict(c, "Kode sudah ada atau gagal dibuat", err.Error())
		return
	}
	invalidateKlasifikasiCache()
	response.Created(c, "Kode klasifikasi ditambahkan", row)
}

// DeleteKlasifikasi — DELETE /arsip-klasifikasi/:id (hanya kode kustom).
func (h *ArsipHandler) DeleteKlasifikasi(c *gin.Context) {
	var row model.ArsipKlasifikasi
	if err := h.db.First(&row, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Kode tidak ditemukan")
		return
	}
	if row.IsSeed {
		response.Forbidden(c, "Kode bawaan SE 2026 tidak dapat dihapus")
		return
	}
	if err := h.db.Delete(&row).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus kode", err.Error())
		return
	}
	invalidateKlasifikasiCache()
	response.OK(c, "Kode klasifikasi dihapus", nil)
}

// ---------------------------------------------------------------------------
// Daftar arsip & daur hidup (penyusutan)
// ---------------------------------------------------------------------------

// List — GET /arsip?status=&q=&kode=&page=&limit=
// Daftar arsip (surat + metadata kearsipan) difilter status daur hidup.
func (h *ArsipHandler) List(c *gin.Context) {
	tx := h.db.Model(&model.Surat{}).Preload("Kategori")
	if s := c.Query("status"); s != "" && arsip.ValidStatus(s) {
		tx = tx.Where("status_arsip = ?", s)
	}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where(
			"nomor ILIKE ? OR perihal ILIKE ? OR asal_instansi ILIKE ? OR klasifikasi_kode ILIKE ? OR indeks_arsip ILIKE ?",
			like, like, like, like, like,
		)
	}
	if k := strings.TrimSpace(c.Query("kode")); k != "" {
		tx = tx.Where("klasifikasi_kode = ? OR klasifikasi_kode LIKE ?", k, k+".%")
	}
	if j := c.Query("jenis"); j == model.SuratJenisMasuk || j == model.SuratJenisKeluar {
		tx = tx.Where("jenis = ?", j)
	}
	if from := parseISODate(ptr(c.Query("date_from"))); from != nil {
		tx = tx.Where("COALESCE(tanggal_surat, created_at) >= ?", *from)
	}
	if to := parseISODate(ptr(c.Query("date_to"))); to != nil {
		tx = tx.Where("COALESCE(tanggal_surat, created_at) < ?", to.AddDate(0, 0, 1))
	}
	var total int64
	tx.Count(&total)

	page := atoiDefault(c.Query("page"), 1)
	limit := atoiDefault(c.Query("limit"), 20)
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	order := "COALESCE(tanggal_surat, created_at) DESC"
	if c.Query("sort") == "asc" { // lama → baru (untuk penelusuran folder klasifikasi)
		order = "COALESCE(tanggal_surat, created_at) ASC"
	}
	var items []model.Surat
	if err := tx.Order(order).
		Limit(limit).Offset((page - 1) * limit).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat daftar arsip", err.Error())
		return
	}
	response.Paginated(c, "Daftar arsip", items, total, page, limit)
}

// RemoveFile — DELETE /arsip/:id/file. Menghapus BERKAS surat yang telah
// DIMUSNAHKAN (fisik file dihapus dari server) — informasi/metadata surat
// tetap tersimpan permanen sebagai bukti (daftar pemusnahan tetap utuh).
func (h *ArsipHandler) RemoveFile(c *gin.Context) {
	var s model.Surat
	if err := h.db.First(&s, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Arsip tidak ditemukan")
		return
	}
	if s.StatusArsip != string(arsip.StatusDimusnahkan) {
		response.Forbidden(c, "Berkas hanya dapat dihapus untuk arsip berstatus Dimusnahkan")
		return
	}
	if s.FileURL == "" {
		response.BadRequest(c, "Arsip ini tidak memiliki berkas", "file kosong")
		return
	}
	// Hapus file fisik dari folder unggahan (best-effort).
	if i := strings.LastIndex(s.FileURL, "/uploads/surat/"); i >= 0 {
		name := filepath.Base(s.FileURL[i+len("/uploads/surat/"):])
		_ = os.Remove(filepath.Join(h.uploadsDir, "surat", name))
	}
	upd := map[string]any{"file_url": "", "file_name": "", "extracted_text": ""}
	if err := h.db.Model(&model.Surat{}).Where("id = ?", s.ID).Updates(upd).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus berkas", err.Error())
		return
	}
	h.db.Create(&model.ArsipLog{
		SuratID:    s.ID,
		DariStatus: s.StatusArsip,
		KeStatus:   s.StatusArsip,
		Catatan:    "Berkas surat dihapus permanen (pasca pemusnahan) — metadata tetap tersimpan",
		Oleh:       c.GetString(middleware.CtxUsername),
	})
	response.OK(c, "Berkas surat dihapus — informasi arsip tetap tersimpan", nil)
}

// Summary — GET /arsip-summary. Jumlah arsip per status + jatuh tempo retensi.
func (h *ArsipHandler) Summary(c *gin.Context) {
	type row struct {
		StatusArsip string
		N           int64
	}
	var rows []row
	h.db.Model(&model.Surat{}).Select("status_arsip, COUNT(*) AS n").
		Group("status_arsip").Scan(&rows)
	counts := map[string]int64{}
	for _, r := range rows {
		counts[r.StatusArsip] = r.N
	}

	dueAktif, dueInaktif := h.countDue()
	response.OK(c, "Ringkasan arsip", gin.H{
		"counts":      counts,
		"due_aktif":   dueAktif,   // retensi aktif habis → saatnya pindah inaktif
		"due_inaktif": dueInaktif, // retensi inaktif habis → saatnya usul musnah/serah
	})
}

// dueConds: retensi dihitung sejak tanggal surat (fallback tanggal dibuat).
const (
	dueAktifCond   = "status_arsip = 'aktif' AND retensi_aktif > 0 AND COALESCE(tanggal_surat, created_at) + (retensi_aktif || ' years')::interval <= NOW()"
	dueInaktifCond = "status_arsip = 'inaktif' AND retensi_inaktif > 0 AND COALESCE(tanggal_inaktif, tanggal_surat, created_at) + (retensi_inaktif || ' years')::interval <= NOW()"
)

func (h *ArsipHandler) countDue() (aktif, inaktif int64) {
	h.db.Model(&model.Surat{}).Where(dueAktifCond).Count(&aktif)
	h.db.Model(&model.Surat{}).Where(dueInaktifCond).Count(&inaktif)
	return
}

// ListDue — GET /arsip-due?jenis=aktif|inaktif. Arsip yang retensinya jatuh
// tempo, sebagai dasar usulan pemindahan/penyusutan (JRA Permendagri 20/2024).
func (h *ArsipHandler) ListDue(c *gin.Context) {
	cond := dueAktifCond
	if c.Query("jenis") == "inaktif" {
		cond = dueInaktifCond
	}
	var items []model.Surat
	if err := h.db.Model(&model.Surat{}).Preload("Kategori").Where(cond).
		Order("COALESCE(tanggal_surat, created_at) ASC").Limit(200).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat arsip jatuh tempo", err.Error())
		return
	}
	response.OK(c, "Arsip jatuh tempo retensi", items)
}

// statusInput adalah payload transisi status daur hidup arsip.
type statusInput struct {
	Ke               string `json:"ke"`      // status tujuan
	Catatan          string `json:"catatan"` // alasan / rujukan
	NomorBoks        string `json:"nomor_boks"`
	LokasiSimpan     string `json:"lokasi_simpan"`
	NomorBeritaAcara string `json:"nomor_berita_acara"` // wajib saat musnah/serah
	IDs              []uint `json:"ids"`                // untuk batch
}

// SetStatus — POST /arsip/:id/status. Transisi status satu arsip.
func (h *ArsipHandler) SetStatus(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		response.BadRequest(c, "ID tidak valid", err.Error())
		return
	}
	var in statusInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	ok, fail := h.applyStatus([]uint{uint(id)}, in, c.GetString(middleware.CtxUsername))
	if ok == 0 {
		msg := "Gagal mengubah status arsip"
		if len(fail) > 0 {
			msg = fail[0]
		}
		response.BadRequest(c, msg, strings.Join(fail, "; "))
		return
	}
	var s model.Surat
	h.db.Preload("Kategori").First(&s, id)
	response.OK(c, "Status arsip diperbarui", s)
}

// SetStatusBatch — POST /arsip-status-batch. Transisi status banyak arsip
// sekaligus (mis. seluruh daftar usul musnah → dimusnahkan usai Berita Acara).
func (h *ArsipHandler) SetStatusBatch(c *gin.Context) {
	var in statusInput
	if err := c.ShouldBindJSON(&in); err != nil || len(in.IDs) == 0 {
		response.BadRequest(c, "Daftar arsip (ids) wajib diisi", "ids kosong")
		return
	}
	ok, fail := h.applyStatus(in.IDs, in, c.GetString(middleware.CtxUsername))
	response.OK(c, "Transisi status selesai", gin.H{"berhasil": ok, "gagal": fail})
}

// applyStatus menjalankan transisi status dengan validasi state machine,
// mencatat riwayat (ArsipLog), dan mengisi stempel waktu terkait.
func (h *ArsipHandler) applyStatus(ids []uint, in statusInput, actor string) (okCount int, failures []string) {
	to := arsip.Status(strings.TrimSpace(in.Ke))
	if !arsip.ValidStatus(string(to)) {
		return 0, []string{"status tujuan tidak dikenal: " + in.Ke}
	}
	// Berita Acara wajib untuk pemusnahan/penyerahan (PP 28/2012).
	if (to == arsip.StatusDimusnahkan || to == arsip.StatusDiserahkan) &&
		strings.TrimSpace(in.NomorBeritaAcara) == "" {
		return 0, []string{"nomor Berita Acara wajib diisi untuk pemusnahan/penyerahan"}
	}

	now := time.Now()
	for _, id := range ids {
		var s model.Surat
		if err := h.db.First(&s, id).Error; err != nil {
			failures = append(failures, "arsip #"+strconv.Itoa(int(id))+" tidak ditemukan")
			continue
		}
		from := arsip.Status(s.StatusArsip)
		if from == "" {
			from = arsip.StatusAktif
		}
		if err := arsip.CanTransition(from, to); err != nil {
			failures = append(failures, "arsip #"+strconv.Itoa(int(id))+": "+err.Error())
			continue
		}

		upd := map[string]any{"status_arsip": string(to)}
		switch to {
		case arsip.StatusInaktif:
			upd["tanggal_inaktif"] = now
			if v := strings.TrimSpace(in.NomorBoks); v != "" {
				upd["nomor_boks"] = v
			}
			if v := strings.TrimSpace(in.LokasiSimpan); v != "" {
				upd["lokasi_simpan"] = v
			}
		case arsip.StatusDimusnahkan, arsip.StatusDiserahkan:
			upd["tanggal_penyusutan"] = now
			upd["nomor_berita_acara"] = strings.TrimSpace(in.NomorBeritaAcara)
		case arsip.StatusAktif:
			upd["tanggal_inaktif"] = nil
		}
		if err := h.db.Model(&model.Surat{}).Where("id = ?", id).Updates(upd).Error; err != nil {
			failures = append(failures, "arsip #"+strconv.Itoa(int(id))+": "+err.Error())
			continue
		}
		h.db.Create(&model.ArsipLog{
			SuratID:    id,
			DariStatus: string(from),
			KeStatus:   string(to),
			Catatan:    strings.TrimSpace(firstNonEmpty(in.Catatan, in.NomorBeritaAcara)),
			Oleh:       actor,
		})
		okCount++
	}
	return okCount, failures
}

// Log — GET /arsip/:id/log. Riwayat perubahan status sebuah arsip.
func (h *ArsipHandler) Log(c *gin.Context) {
	var logs []model.ArsipLog
	if err := h.db.Where("surat_id = ?", c.Param("id")).
		Order("created_at DESC").Find(&logs).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat riwayat arsip", err.Error())
		return
	}
	response.OK(c, "Riwayat status arsip", logs)
}

// Options — GET /arsip-options. Enumerasi untuk dropdown form kearsipan.
func (h *ArsipHandler) Options(c *gin.Context) {
	statuses := make([]gin.H, 0, len(arsip.StatusLabels))
	for _, s := range []arsip.Status{
		arsip.StatusAktif, arsip.StatusInaktif, arsip.StatusUsulMusnah,
		arsip.StatusUsulSerah, arsip.StatusDimusnahkan, arsip.StatusDiserahkan,
	} {
		statuses = append(statuses, gin.H{"value": string(s), "label": arsip.StatusLabels[s]})
	}
	response.OK(c, "Opsi kearsipan", gin.H{
		"status":               statuses,
		"keamanan":             arsip.KeamananOptions,
		"tingkat_perkembangan": arsip.TingkatPerkembanganOptions,
		"satuan":               arsip.SatuanArsipOptions,
		"nasib_akhir": []gin.H{
			{"value": arsip.NasibMusnah, "label": arsip.NasibAkhirLabels[arsip.NasibMusnah]},
			{"value": arsip.NasibPermanen, "label": arsip.NasibAkhirLabels[arsip.NasibPermanen]},
			{"value": arsip.NasibDinilaiKembali, "label": arsip.NasibAkhirLabels[arsip.NasibDinilaiKembali]},
		},
		"singkatan_kecamatan": arsip.SingkatanKecamatan,
	})
}
