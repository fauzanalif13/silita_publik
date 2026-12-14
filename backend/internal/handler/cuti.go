package handler

import (
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// CutiHandler menangani modul Cuti: pengajuan mandiri oleh setiap pegawai serta
// review (setuju/tolak) oleh Admin Kepegawaian. Mengikuti kerangka cuti ASN
// (SIASN/e-Cuti) yang dipakai Pemerintah Kota Makassar.
type CutiHandler struct {
	db *gorm.DB
}

// NewCutiHandler membuat instance baru CutiHandler.
func NewCutiHandler(db *gorm.DB) *CutiHandler {
	return &CutiHandler{db: db}
}

var validJenisCuti = map[string]bool{
	model.CutiTahunan: true, model.CutiBesar: true, model.CutiSakit: true,
	model.CutiMelahirkan: true, model.CutiAlasanPenting: true, model.CutiCLTN: true,
}

// workingDays menghitung jumlah hari kerja (di luar Sabtu & Minggu) pada rentang
// tanggal [from,to] inklusif.
func workingDays(from, to string) int {
	s, err1 := time.Parse("2006-01-02", from)
	e, err2 := time.Parse("2006-01-02", to)
	if err1 != nil || err2 != nil || e.Before(s) {
		return 0
	}
	n := 0
	for d := s; !d.After(e); d = d.AddDate(0, 0, 1) {
		if wd := d.Weekday(); wd != time.Saturday && wd != time.Sunday {
			n++
		}
	}
	return n
}

// hasAnyRole mengecek apakah pengguna memegang salah satu role tertentu.
func hasAnyRole(c *gin.Context, roles ...string) bool {
	if v, ok := c.Get(middleware.CtxRoles); ok {
		if rs, ok := v.([]string); ok {
			for _, r := range rs {
				for _, want := range roles {
					if r == want {
						return true
					}
				}
			}
		}
	}
	cur := c.GetString(middleware.CtxRole)
	for _, want := range roles {
		if cur == want {
			return true
		}
	}
	return false
}

// isKepegAdmin: Superadmin atau Admin Kepegawaian (boleh mereview cuti).
func isKepegAdmin(c *gin.Context) bool {
	return hasAnyRole(c, string(model.RoleSuperadmin), string(model.RoleAdminKepegawaian))
}

// ---------------------------------------------------------------------------
// Metadata jenis cuti
// ---------------------------------------------------------------------------

// Types — GET /cuti/types. Daftar jenis cuti + aturan ringkas untuk form.
func (h *CutiHandler) Types(c *gin.Context) {
	type jenis struct {
		Kode          string `json:"kode"`
		Label         string `json:"label"`
		Deskripsi     string `json:"deskripsi"`
		DeductsAnnual bool   `json:"deducts_annual"`
		RequiresFile  bool   `json:"requires_file"`
		MaxDays       int    `json:"max_days"`
	}
	response.OK(c, "Jenis cuti", []jenis{
		{model.CutiTahunan, "Cuti Tahunan", "Jatah 12 hari kerja per tahun (syarat masa kerja ≥ 1 tahun). Memotong saldo cuti tahunan.", true, false, 12},
		{model.CutiBesar, "Cuti Besar", "± 3 bulan bagi yang telah bekerja ≥ 5 tahun terus-menerus.", false, false, 90},
		{model.CutiSakit, "Cuti Sakit", "Wajib melampirkan surat keterangan dokter untuk sakit lebih dari 2 hari.", false, true, 365},
		{model.CutiMelahirkan, "Cuti Melahirkan", "± 3 bulan untuk persalinan (umumnya 1 bulan sebelum & 2 bulan sesudah).", false, false, 90},
		{model.CutiAlasanPenting, "Cuti Alasan Penting", "Maks 1 bulan (keluarga sakit keras/wafat, menikah, musibah, dll.).", false, false, 30},
		{model.CutiCLTN, "Cuti di Luar Tanggungan Negara", "Tanpa gaji, syarat masa kerja ≥ 5 tahun; disetujui pejabat berwenang.", false, true, 1095},
	})
}

// ---------------------------------------------------------------------------
// Pengajuan cuti (setiap pegawai)
// ---------------------------------------------------------------------------

type cutiInput struct {
	JenisCuti          string `json:"jenis_cuti"`
	StartDate          string `json:"start_date"`
	EndDate            string `json:"end_date"`
	Reason             string `json:"reason"`
	AddressDuringLeave string `json:"address_during_leave"`
	Phone              string `json:"phone"`
	SupportingFileURL  string `json:"supporting_file_url"`
	SupportingFileName string `json:"supporting_file_name"`
}

// getOrInitBalance mengambil (atau menginisialisasi) saldo cuti tahunan pegawai.
func (h *CutiHandler) getOrInitBalance(userID, year int) model.LeaveBalance {
	var bal model.LeaveBalance
	if err := h.db.Where("user_id = ? AND year = ?", userID, year).First(&bal).Error; err != nil {
		bal = model.LeaveBalance{UserID: userID, Year: year, Quota: 12}
	}
	return bal
}

// pendingTahunanDays menjumlahkan hari cuti tahunan yang masih berstatus
// menunggu (belum disetujui) pada tahun tertentu — dipakai agar pengajuan
// beruntun tidak melebihi saldo yang tersedia.
func (h *CutiHandler) pendingTahunanDays(userID, year int) int {
	var rows []model.LeaveRequest
	h.db.Where("user_id = ? AND year = ? AND jenis_cuti = ? AND status = ?",
		userID, year, model.CutiTahunan, model.CutiStatusPending).Find(&rows)
	total := 0
	for _, r := range rows {
		total += r.Days
	}
	return total
}

// Create — POST /cuti. Pegawai mengajukan cuti; status awal "pending".
func (h *CutiHandler) Create(c *gin.Context) {
	var in cutiInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data pengajuan cuti tidak valid", err.Error())
		return
	}
	in.JenisCuti = strings.TrimSpace(in.JenisCuti)
	if !validJenisCuti[in.JenisCuti] {
		response.BadRequest(c, "Jenis cuti tidak dikenal", "jenis_cuti invalid")
		return
	}
	if !isValidDate(in.StartDate) || !isValidDate(in.EndDate) {
		response.BadRequest(c, "Tanggal cuti tidak valid (format YYYY-MM-DD)", "tanggal invalid")
		return
	}
	if in.EndDate < in.StartDate {
		response.BadRequest(c, "Tanggal selesai tidak boleh sebelum tanggal mulai", "rentang invalid")
		return
	}
	days := workingDays(in.StartDate, in.EndDate)
	if days < 1 {
		response.BadRequest(c, "Rentang cuti tidak mencakup hari kerja", "0 hari kerja")
		return
	}
	if in.JenisCuti == model.CutiSakit && strings.TrimSpace(in.SupportingFileURL) == "" && days > 2 {
		response.BadRequest(c, "Cuti sakit lebih dari 2 hari wajib melampirkan surat dokter", "lampiran wajib")
		return
	}

	uid := c.GetInt(middleware.CtxUserID)
	year := 0
	if t, err := time.Parse("2006-01-02", in.StartDate); err == nil {
		year = t.Year()
	}

	// Ambil identitas pegawai.
	var u model.User
	h.db.Preload("Profile").First(&u, uid)
	nip, jabatan, unit := "", u.Position, ""
	if u.Profile != nil {
		nip = u.Profile.NIP
		if jabatan == "" {
			jabatan = u.Profile.JobTitle
		}
		unit = firstNonEmpty(u.Profile.WorkUnit, u.Profile.Origin)
	}

	// Validasi saldo untuk cuti tahunan.
	if in.JenisCuti == model.CutiTahunan {
		bal := h.getOrInitBalance(uid, year)
		avail := bal.Remaining() - h.pendingTahunanDays(uid, year)
		if days > avail {
			response.BadRequest(c,
				"Saldo cuti tahunan tidak mencukupi",
				"sisa tersedia "+strconv.Itoa(avail)+" hari (termasuk pengajuan menunggu), diminta "+strconv.Itoa(days)+" hari")
			return
		}
	}

	req := model.LeaveRequest{
		UserID: uid, UserName: firstNonEmpty(u.Name, c.GetString(middleware.CtxName)),
		NIP: nip, Jabatan: jabatan, UnitKerja: unit,
		JenisCuti: in.JenisCuti, StartDate: in.StartDate, EndDate: in.EndDate,
		Days: days, Year: year,
		Reason:             strings.TrimSpace(in.Reason),
		AddressDuringLeave: strings.TrimSpace(in.AddressDuringLeave),
		Phone:              strings.TrimSpace(in.Phone),
		SupportingFileURL:  strings.TrimSpace(in.SupportingFileURL),
		SupportingFileName: strings.TrimSpace(in.SupportingFileName),
		Status:             model.CutiStatusPending,
	}
	if err := h.db.Create(&req).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan pengajuan cuti", err.Error())
		return
	}
	response.Created(c, "Pengajuan cuti terkirim — menunggu persetujuan Admin Kepegawaian", req)
}

// MyRequests — GET /cuti/me?year=. Riwayat pengajuan cuti milik sendiri.
func (h *CutiHandler) MyRequests(c *gin.Context) {
	uid := c.GetInt(middleware.CtxUserID)
	tx := h.db.Where("user_id = ?", uid)
	if y := atoiDefault(c.Query("year"), 0); y > 0 {
		tx = tx.Where("year = ?", y)
	}
	var items []model.LeaveRequest
	tx.Order("created_at DESC").Find(&items)
	response.OK(c, "Riwayat cuti saya", items)
}

// MyBalance — GET /cuti/balance?year=. Saldo cuti tahunan milik sendiri.
func (h *CutiHandler) MyBalance(c *gin.Context) {
	uid := c.GetInt(middleware.CtxUserID)
	year := atoiDefault(c.Query("year"), nowWITA().Year())
	bal := h.getOrInitBalance(uid, year)
	pending := h.pendingTahunanDays(uid, year)
	response.OK(c, "Saldo cuti", gin.H{
		"user_id": uid, "year": year,
		"quota": bal.Quota, "carry_over": bal.CarryOver, "used": bal.Used,
		"remaining": bal.Remaining(), "pending": pending,
	})
}

// Get — GET /cuti/:id. Pemilik atau Admin Kepegawaian.
func (h *CutiHandler) Get(c *gin.Context) {
	var req model.LeaveRequest
	if err := h.db.First(&req, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengajuan cuti tidak ditemukan")
		return
	}
	if req.UserID != c.GetInt(middleware.CtxUserID) && !isKepegAdmin(c) {
		response.Forbidden(c, "Anda tidak berhak melihat pengajuan ini")
		return
	}
	response.OK(c, "Detail pengajuan cuti", req)
}

// Cancel — POST /cuti/:id/cancel. Pemilik membatalkan pengajuan yang masih pending.
func (h *CutiHandler) Cancel(c *gin.Context) {
	var req model.LeaveRequest
	if err := h.db.First(&req, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengajuan cuti tidak ditemukan")
		return
	}
	if req.UserID != c.GetInt(middleware.CtxUserID) {
		response.Forbidden(c, "Hanya pemohon yang dapat membatalkan")
		return
	}
	if req.Status != model.CutiStatusPending {
		response.BadRequest(c, "Hanya pengajuan berstatus menunggu yang bisa dibatalkan", "status tidak pending")
		return
	}
	h.db.Model(&req).Update("status", model.CutiStatusCanceled)
	response.OK(c, "Pengajuan cuti dibatalkan", nil)
}

// ---------------------------------------------------------------------------
// Review & saldo (Admin Kepegawaian & Superadmin)
// ---------------------------------------------------------------------------

// ListAll — GET /cuti?status=&year=&jenis=&q=&page=&limit=
func (h *CutiHandler) ListAll(c *gin.Context) {
	tx := h.db.Model(&model.LeaveRequest{})
	if s := strings.TrimSpace(c.Query("status")); s != "" {
		tx = tx.Where("status = ?", s)
	}
	if y := atoiDefault(c.Query("year"), 0); y > 0 {
		tx = tx.Where("year = ?", y)
	}
	if j := strings.TrimSpace(c.Query("jenis")); j != "" {
		tx = tx.Where("jenis_cuti = ?", j)
	}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("user_name ILIKE ? OR nip ILIKE ? OR unit_kerja ILIKE ?", like, like, like)
	}
	var total int64
	tx.Count(&total)
	page := atoiDefault(c.Query("page"), 1)
	limit := atoiDefault(c.Query("limit"), 25)
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 200 {
		limit = 25
	}
	var items []model.LeaveRequest
	tx.Order("CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC").
		Limit(limit).Offset((page - 1) * limit).Find(&items)
	response.Paginated(c, "Daftar pengajuan cuti", items, total, page, limit)
}

type reviewInput struct {
	Action string `json:"action"` // "approve" | "reject"
	Note   string `json:"note"`
}

// Review — POST /cuti/:id/review. Menyetujui/menolak; saat disetujui & jenis
// tahunan, saldo cuti tahunan pemohon dipotong sejumlah hari.
func (h *CutiHandler) Review(c *gin.Context) {
	var req model.LeaveRequest
	if err := h.db.First(&req, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Pengajuan cuti tidak ditemukan")
		return
	}
	if req.Status != model.CutiStatusPending {
		response.BadRequest(c, "Pengajuan sudah diproses sebelumnya", "status bukan pending")
		return
	}
	var in reviewInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data review tidak valid", err.Error())
		return
	}
	now := time.Now()
	reviewer := firstNonEmpty(c.GetString(middleware.CtxName), c.GetString(middleware.CtxUsername))
	switch strings.ToLower(strings.TrimSpace(in.Action)) {
	case "approve":
		err := h.db.Transaction(func(tx *gorm.DB) error {
			if req.JenisCuti == model.CutiTahunan {
				bal := model.LeaveBalance{UserID: req.UserID, Year: req.Year, Quota: 12}
				tx.Where("user_id = ? AND year = ?", req.UserID, req.Year).FirstOrCreate(&bal,
					model.LeaveBalance{UserID: req.UserID, Year: req.Year, Quota: 12})
				bal.Used += req.Days
				if err := tx.Save(&bal).Error; err != nil {
					return err
				}
			}
			req.Status = model.CutiStatusApproved
			req.ReviewedByID = c.GetInt(middleware.CtxUserID)
			req.ReviewedByName = reviewer
			req.ReviewNote = strings.TrimSpace(in.Note)
			req.ReviewedAt = &now
			return tx.Save(&req).Error
		})
		if err != nil {
			response.InternalServerError(c, "Gagal menyetujui cuti", err.Error())
			return
		}
		response.OK(c, "Pengajuan cuti disetujui", req)
	case "reject":
		req.Status = model.CutiStatusRejected
		req.ReviewedByID = c.GetInt(middleware.CtxUserID)
		req.ReviewedByName = reviewer
		req.ReviewNote = strings.TrimSpace(in.Note)
		req.ReviewedAt = &now
		h.db.Save(&req)
		response.OK(c, "Pengajuan cuti ditolak", req)
	default:
		response.BadRequest(c, "Aksi harus 'approve' atau 'reject'", "action invalid")
	}
}

type setBalanceInput struct {
	UserID    int  `json:"user_id"`
	Year      int  `json:"year"`
	Quota     *int `json:"quota"`
	CarryOver *int `json:"carry_over"`
}

// SetBalance — PUT /cuti-balance. Admin Kepegawaian menyetel jatah & saldo bawaan
// cuti tahunan seorang pegawai (mis. carry-over dari tahun sebelumnya).
func (h *CutiHandler) SetBalance(c *gin.Context) {
	var in setBalanceInput
	if err := c.ShouldBindJSON(&in); err != nil || in.UserID <= 0 {
		response.BadRequest(c, "Data saldo tidak valid", "user_id wajib")
		return
	}
	year := in.Year
	if year < 2000 {
		year = nowWITA().Year()
	}
	bal := h.getOrInitBalance(in.UserID, year)
	if in.Quota != nil {
		bal.Quota = *in.Quota
	}
	if in.CarryOver != nil {
		bal.CarryOver = *in.CarryOver
	}
	if err := h.db.Save(&bal).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan saldo cuti", err.Error())
		return
	}
	response.OK(c, "Saldo cuti diperbarui", bal)
}
