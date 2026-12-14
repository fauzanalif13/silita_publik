package handler

import (
	"strconv"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/surat"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

const (
	maxSuratSize = 25 << 20 // 25 MB (surat scan multi-halaman bisa besar)
	// multipartOverhead memberi ruang untuk boundary & header multipart di
	// luar isi berkas itu sendiri.
	multipartOverhead  = 1 << 20 // 1 MB
	maxLearnedKeywords = 60      // batas kata kunci "learned" per kategori
	learnPerSave       = 6       // kandidat kata kunci baru tiap penyimpanan
)

// SuratHandler menangani modul Persuratan (role: superadmin & admin_surat):
// unggah surat, rekognisi isi (tanpa AI), form yang bisa diedit, serta
// kategori yang belajar sendiri lewat kamus kata kunci.
type SuratHandler struct {
	db            *gorm.DB
	uploadsDir    string
	publicBaseURL string

	// Cache kamus kata kunci klasifikasi (in-memory). Diisi saat pertama
	// dipakai dan di-invalidate setiap ada perubahan kategori/kata kunci —
	// menghindari query kategori+keyword pada tiap unggahan surat.
	kwMu    sync.RWMutex
	kwCache []surat.KategoriKeywords
}

// NewSuratHandler membuat instance baru SuratHandler.
func NewSuratHandler(db *gorm.DB, uploadsDir, publicBaseURL string) *SuratHandler {
	return &SuratHandler{db: db, uploadsDir: uploadsDir, publicBaseURL: publicBaseURL}
}

// ---------------------------------------------------------------------------
// Rekognisi (upload → baca isi, tanpa menyimpan ke DB)
// ---------------------------------------------------------------------------

// saveSuratFile menyimpan berkas unggahan surat ke folder unggahan handler.
// Implementasinya berada pada simpanBerkasNaskah() agar modul lain — mis.
// unggah bukti dukung Audit Kearsipan — memakai pipeline validasi & penamaan
// yang SAMA PERSIS tanpa perlu instance SuratHandler.
func (h *SuratHandler) saveSuratFile(c *gin.Context) (dest, filename, origName string, ok bool) {
	return simpanBerkasNaskah(c, h.uploadsDir)
}

// ParseUpload — POST /surat-parse (multipart "file"). Menyimpan berkas PDF,
// mengekstrak teks (digital → OCR bila hasil scan), merekognisi field, dan
// menyarankan kategori. Hasilnya dikembalikan sebagai draft untuk diedit
// admin; belum ditulis ke database.
//
// Tahan-gagal: kegagalan ekstraksi/rekognisi TIDAK membuat request error —
// berkas tetap tersimpan dan respons 200 dikirim dengan field kosong +
// read_ok=false, sehingga admin dapat melanjutkan pengisian manual.
func (h *SuratHandler) ParseUpload(c *gin.Context) {
	dest, filename, origName, ok := h.saveSuratFile(c)
	if !ok {
		return
	}

	var (
		text   string
		method string
		parsed surat.ParsedSurat
	)
	func() {
		// Jaring pengaman: bug tak terduga pada pipeline ekstraksi/parsing
		// tidak boleh menggagalkan unggahan.
		defer func() { _ = recover() }()
		// PDF maupun foto/scan (foto melewati layer enhance ala CamScanner).
		text, method, _ = surat.ExtractAny(dest)
		parsed = surat.ParseFields(text)
	}()
	if parsed.Confidence == nil {
		parsed.Confidence = map[string]bool{}
	}
	kategoriID, score := surat.Classify(text, h.loadKategoriKeywords())

	// Rekognisi pengarsipan otomatis: sarankan kode klasifikasi arsip dari
	// perihal + isi ringkas surat (pencocokan label kode SE 2026, tanpa AI).
	suggestText := parsed.Perihal + "\n" + surat.HeadOf(text)
	klasKode, klasScore := arsip.SuggestKlasifikasi(suggestText, loadKlasifikasiCache(h.db))

	readOK := strings.TrimSpace(text) != ""
	msg := "Surat berhasil dibaca"
	if !readOK {
		msg = "Berkas tersimpan, namun isinya tidak terbaca otomatis — silakan isi form secara manual"
	}
	response.OK(c, msg, gin.H{
		"fields":                parsed,
		"read_ok":               readOK,
		"suggested_kategori_id": kategoriID,
		"suggested_score":       score,
		// Saran: surat pengumuman/edaran tanpa tanggal kegiatan → informasinya
		// dijadikan Pengumuman, bukan agenda bertanggal. Admin tetap bisa
		// mengubah lewat toggle di form.
		"suggested_pengumuman": surat.DetectPengumuman(parsed.Perihal, text, parsed.TanggalAcara != nil),
		// Saran kode klasifikasi arsip (rekognisi pengarsipan otomatis).
		"suggested_klasifikasi_kode":  klasKode,
		"suggested_klasifikasi_score": klasScore,
		// Default metadata kearsipan otomatis (pola JRA) dari kode tersarankan
		// — frontend hanya mengisi field yang masih kosong.
		"suggested_defaults": func() gin.H {
			d := arsip.DefaultsFor(klasKode, "", "")
			return gin.H{
				"retensi_aktif":        d.RetensiAktif,
				"retensi_inaktif":      d.RetensiInaktif,
				"nasib_akhir":          d.NasibAkhir,
				"klasifikasi_keamanan": d.Keamanan,
				"tingkat_perkembangan": d.TingkatPerkembangan,
				"satuan_arsip":         d.Satuan,
			}
		}(),
		"file_url":       h.fileURL(filename),
		"file_name":      origName,
		"extract_method": method,
		"extracted_text": text,
	})
}

// UploadOnly — POST /surat-upload (multipart "file"). Menyimpan lampiran PDF
// TANPA membaca isinya (tanpa OCR) — dipakai form registrasi manual agar
// cepat dan tidak pernah gagal karena pipeline rekognisi.
func (h *SuratHandler) UploadOnly(c *gin.Context) {
	_, filename, origName, ok := h.saveSuratFile(c)
	if !ok {
		return
	}
	response.OK(c, "Berkas surat tersimpan", gin.H{
		"file_url":  h.fileURL(filename),
		"file_name": origName,
	})
}

// ---------------------------------------------------------------------------
// CRUD Surat
// ---------------------------------------------------------------------------

// suratInput adalah payload form (hasil rekognisi yang sudah diperiksa admin).
type suratInput struct {
	Nomor            string          `json:"nomor"`
	Perihal          string          `json:"perihal"`
	AsalInstansi     string          `json:"asal_instansi"`
	Pengirim         string          `json:"pengirim"`
	Tujuan           string          `json:"tujuan"`
	Lampiran         string          `json:"lampiran"`
	Acara            string          `json:"acara"`
	Lokasi           string          `json:"lokasi"`
	TanggalSurat     *string         `json:"tanggal_surat"` // "YYYY-MM-DD" atau null
	TanggalAcara     *string         `json:"tanggal_acara"`
	JamAcara         string          `json:"jam_acara"`        // "HH:MM" (opsional)
	TanggalDiterima  *string         `json:"tanggal_diterima"` // tgl diterima (buku agenda)
	Sifat            string          `json:"sifat"`            // Biasa/Segera/Sangat Segera/Rahasia
	Media            string          `json:"media"`            // fisik/email/whatsapp/fax/aplikasi
	Ringkasan        string          `json:"ringkasan"`        // ringkasan isi
	Catatan          string          `json:"catatan"`          // catatan internal
	KategoriID       *uint           `json:"kategori_id"`
	KategoriBaru     string          `json:"kategori_baru"` // usulan saat pilih "Lainnya"
	DisposisiUker    string          `json:"disposisi_uker"`
	DisposisiSeksi   string          `json:"disposisi_seksi"`
	DisposisiStaff   string          `json:"disposisi_staff"`
	DisposisiStaffID *int            `json:"disposisi_staff_id"`
	FileURL          string          `json:"file_url"`
	FileName         string          `json:"file_name"`
	ExtractedText    string          `json:"extracted_text"`
	ExtractMethod    string          `json:"extract_method"`
	Confidence       map[string]bool `json:"confidence"`
	// IsPengumuman: surat pengumuman/edaran → tampil sebagai Pengumuman,
	// bukan agenda kalender bertanggal.
	IsPengumuman bool `json:"is_pengumuman"`
	// Extra: nilai form field dinamis {key: value} sesuai skema kategori.
	Extra map[string]string `json:"extra"`

	// Metadata KEARSIPAN (Permendagri 20/2024, 83/2022 + SE 2026). Status
	// daur hidup TIDAK diatur lewat form ini — gunakan endpoint /arsip.
	KlasifikasiKode     string `json:"klasifikasi_kode"`
	IndeksArsip         string `json:"indeks_arsip"`
	TingkatPerkembangan string `json:"tingkat_perkembangan"`
	JumlahArsip         int    `json:"jumlah_arsip"`
	SatuanArsip         string `json:"satuan_arsip"`
	KlasifikasiKeamanan string `json:"klasifikasi_keamanan"`
	RetensiAktif        int    `json:"retensi_aktif"`
	RetensiInaktif      int    `json:"retensi_inaktif"`
	NasibAkhir          string `json:"nasib_akhir"`
	UnitPengolah        string `json:"unit_pengolah"`
	LokasiSimpan        string `json:"lokasi_simpan"`
}

func (in suratInput) toModel() model.Surat {
	return model.Surat{
		Nomor:            strings.TrimSpace(in.Nomor),
		Perihal:          strings.TrimSpace(in.Perihal),
		AsalInstansi:     strings.TrimSpace(in.AsalInstansi),
		Pengirim:         strings.TrimSpace(in.Pengirim),
		Tujuan:           strings.TrimSpace(in.Tujuan),
		Lampiran:         strings.TrimSpace(in.Lampiran),
		Acara:            strings.TrimSpace(in.Acara),
		Lokasi:           strings.TrimSpace(in.Lokasi),
		DisposisiUker:    strings.TrimSpace(in.DisposisiUker),
		DisposisiSeksi:   strings.TrimSpace(in.DisposisiSeksi),
		DisposisiStaff:   strings.TrimSpace(in.DisposisiStaff),
		DisposisiStaffID: in.DisposisiStaffID,
		TanggalSurat:     parseISODate(in.TanggalSurat),
		TanggalAcara:     parseISODate(in.TanggalAcara),
		JamAcara:         normalizeJam(in.JamAcara),
		TanggalDiterima:  parseISODate(in.TanggalDiterima),
		Sifat:            strings.TrimSpace(in.Sifat),
		Media:            strings.TrimSpace(in.Media),
		Ringkasan:        strings.TrimSpace(in.Ringkasan),
		Catatan:          strings.TrimSpace(in.Catatan),
		KategoriID:       in.KategoriID,
		IsPengumuman:     in.IsPengumuman,
		FileURL:          in.FileURL,
		FileName:         in.FileName,
		ExtractedText:    in.ExtractedText,
		ExtractMethod:    in.ExtractMethod,
		ExtractMeta:      confidenceJSON(in.Confidence),
		Status:           model.SuratStatusVerified,

		KlasifikasiKode:     strings.TrimSpace(in.KlasifikasiKode),
		IndeksArsip:         strings.TrimSpace(in.IndeksArsip),
		TingkatPerkembangan: strings.TrimSpace(in.TingkatPerkembangan),
		JumlahArsip:         maxInt(in.JumlahArsip, 0),
		SatuanArsip:         strings.TrimSpace(in.SatuanArsip),
		KlasifikasiKeamanan: strings.TrimSpace(in.KlasifikasiKeamanan),
		RetensiAktif:        maxInt(in.RetensiAktif, 0),
		RetensiInaktif:      maxInt(in.RetensiInaktif, 0),
		NasibAkhir:          strings.TrimSpace(in.NasibAkhir),
		UnitPengolah:        strings.TrimSpace(in.UnitPengolah),
		LokasiSimpan:        strings.TrimSpace(in.LokasiSimpan),
	}
}

// applyArsipDefaults mengisi metadata kearsipan yang masih KOSONG dengan
// default otomatis berbasis JRA (Permendagri 20/2024): kelompok kode
// klasifikasi + jenis naskah (nama kategori) + sifat naskah. Isian admin
// tidak pernah ditimpa — tetap bisa diedit manual kapan pun.
func (h *SuratHandler) applyArsipDefaults(s *model.Surat) {
	jenis := ""
	if s.KategoriID != nil {
		var k model.SuratKategori
		if h.db.Select("nama").First(&k, *s.KategoriID).Error == nil {
			jenis = k.Nama
		}
	}
	d := arsip.DefaultsFor(s.KlasifikasiKode, jenis, s.Sifat)
	d.ApplyDefaults(&s.RetensiAktif, &s.RetensiInaktif, &s.NasibAkhir,
		&s.KlasifikasiKeamanan, &s.TingkatPerkembangan, &s.SatuanArsip)
	if s.JumlahArsip == 0 {
		s.JumlahArsip = 1
	}
	if s.IndeksArsip == "" && jenis != "" {
		s.IndeksArsip = strings.TrimPrefix(jenis, "Surat ")
	}
}

// validateArsipMeta memvalidasi enumerasi metadata kearsipan pada input.
func validateArsipMeta(in suratInput) string {
	if !arsip.ValidKeamanan(in.KlasifikasiKeamanan) {
		return "klasifikasi keamanan tidak dikenal (Biasa/Terbuka, Terbatas, Rahasia)"
	}
	if !arsip.ValidNasibAkhir(in.NasibAkhir) {
		return "nasib akhir tidak dikenal (musnah/permanen/dinilai_kembali)"
	}
	if k := strings.TrimSpace(in.KlasifikasiKode); k != "" && !arsip.ValidKode(k) {
		return "format kode klasifikasi tidak valid (contoh benar: 000.5.1)"
	}
	return ""
}

// Create — POST /surat. Menyimpan surat terverifikasi, lalu memicu sistem
// belajar kata kunci untuk kategori yang dipilih.
func (h *SuratHandler) Create(c *gin.Context) {
	var in suratInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data surat tidak valid", err.Error())
		return
	}
	if in.Perihal == "" && in.Nomor == "" {
		response.BadRequest(c, "Minimal nomor atau perihal surat harus diisi", "field kosong")
		return
	}
	if msg := validateArsipMeta(in); msg != "" {
		response.BadRequest(c, msg, "metadata arsip tidak valid")
		return
	}
	s := in.toModel()
	s.UploadedBy = c.GetString(middleware.CtxUsername)
	if strings.TrimSpace(in.KategoriBaru) != "" {
		s.KategoriID = h.proposeKategori(in.KategoriBaru, s.UploadedBy, isSuperadmin(c))
	}
	s.Extra = h.filterExtra(s.KategoriID, in.Extra)
	h.applyArsipDefaults(&s) // metadata kearsipan kosong → default JRA otomatis
	if err := h.db.Create(&s).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan surat", err.Error())
		return
	}
	if s.KategoriID != nil {
		h.learnFor(*s.KategoriID, s.Perihal, s.ExtractedText)
	}
	h.syncCalendar(&s)               // agenda bertanggal otomatis masuk Kalender Kegiatan
	h.syncPengumuman(&s)             // surat pengumuman/edaran otomatis masuk Pengumuman
	SyncAssignmentForSurat(h.db, &s) // penugasan turunan surat (buat/segarkan/bersihkan)
	h.db.Preload("Kategori").First(&s, s.ID)
	response.Created(c, "Surat berhasil disimpan", s)
}

// List — GET /surat?q=&kategori=&date_from=&date_to=&page=&limit=
// date_from/date_to (YYYY-MM-DD) memfilter tanggal surat; surat tanpa tanggal
// surat difilter berdasarkan tanggal unggahnya (konsisten dengan urutan tabel).
func (h *SuratHandler) List(c *gin.Context) {
	tx := h.db.Model(&model.Surat{}).Preload("Kategori")
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where(
			"nomor ILIKE ? OR perihal ILIKE ? OR asal_instansi ILIKE ? OR pengirim ILIKE ?",
			like, like, like, like,
		)
	}
	if k := c.Query("kategori"); k != "" {
		if id, err := strconv.Atoi(k); err == nil {
			tx = tx.Where("kategori_id = ?", id)
		}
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
	var items []model.Surat
	if err := tx.Order("COALESCE(tanggal_surat, created_at) DESC").
		Limit(limit).Offset((page - 1) * limit).Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal memuat daftar surat", err.Error())
		return
	}
	response.Paginated(c, "Daftar surat", items, total, page, limit)
}

// Get — GET /surat/:id
func (h *SuratHandler) Get(c *gin.Context) {
	var s model.Surat
	if err := h.db.Preload("Kategori").First(&s, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Surat tidak ditemukan")
		return
	}
	response.OK(c, "Detail surat", s)
}

// Update — PUT /surat/:id. Menyimpan perubahan; bila kategori berubah, sistem
// belajar kata kunci untuk kategori baru.
func (h *SuratHandler) Update(c *gin.Context) {
	var s model.Surat
	if err := h.db.First(&s, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Surat tidak ditemukan")
		return
	}
	var in suratInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data surat tidak valid", err.Error())
		return
	}
	if msg := validateArsipMeta(in); msg != "" {
		response.BadRequest(c, msg, "metadata arsip tidak valid")
		return
	}
	prevKategori := s.KategoriID
	upd := in.toModel()
	upd.ID = s.ID
	if strings.TrimSpace(in.KategoriBaru) != "" {
		upd.KategoriID = h.proposeKategori(in.KategoriBaru, s.UploadedBy, isSuperadmin(c))
	}
	upd.FileURL = firstNonEmpty(in.FileURL, s.FileURL)
	upd.FileName = firstNonEmpty(in.FileName, s.FileName)
	upd.ExtractedText = firstNonEmpty(in.ExtractedText, s.ExtractedText)
	upd.ExtractMethod = firstNonEmpty(in.ExtractMethod, s.ExtractMethod)
	upd.UploadedBy = s.UploadedBy
	upd.CreatedAt = s.CreatedAt
	upd.Extra = h.filterExtra(upd.KategoriID, in.Extra)
	// Field daur hidup arsip TIDAK diubah lewat form surat — dipertahankan
	// dari data tersimpan (transisi hanya lewat endpoint /arsip).
	upd.StatusArsip = s.StatusArsip
	upd.NomorBoks = s.NomorBoks
	upd.TanggalInaktif = s.TanggalInaktif
	upd.TanggalPenyusutan = s.TanggalPenyusutan
	upd.NomorBeritaAcara = s.NomorBeritaAcara
	if upd.LokasiSimpan == "" {
		upd.LokasiSimpan = s.LokasiSimpan
	}
	h.applyArsipDefaults(&upd) // metadata kearsipan kosong → default JRA otomatis
	if err := h.db.Save(&upd).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui surat", err.Error())
		return
	}
	if upd.KategoriID != nil && (prevKategori == nil || *prevKategori != *upd.KategoriID) {
		h.learnFor(*upd.KategoriID, upd.Perihal, upd.ExtractedText)
	}
	h.syncCalendar(&upd)
	h.syncPengumuman(&upd)
	SyncAssignmentForSurat(h.db, &upd) // sinkronkan penugasan turunan (nomor, dsb.)
	h.db.Preload("Kategori").First(&upd, upd.ID)
	response.OK(c, "Surat berhasil diperbarui", upd)
}

// Delete — DELETE /surat/:id
func (h *SuratHandler) Delete(c *gin.Context) {
	// Pastikan surat memang ada SEBELUM membersihkan data turunannya —
	// sebelumnya ID yang tidak ada tetap dijawab "berhasil dihapus", dan
	// ID non-numerik menghasilkan galat SQL.
	id, err := strconv.Atoi(strings.TrimSpace(c.Param("id")))
	if err != nil || id <= 0 {
		response.BadRequest(c, "ID surat tidak valid", "id harus berupa angka")
		return
	}
	var s model.Surat
	if err := h.db.First(&s, id).Error; err != nil {
		response.NotFound(c, "Surat tidak ditemukan")
		return
	}

	// Seluruh pembersihan turunan dijalankan dalam SATU transaksi agar tidak
	// meninggalkan penugasan/notifikasi yatim bila penghapusan surat gagal.
	idStr := strconv.Itoa(id)
	if err := h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("meta LIKE ?", "%\"surat_id\":"+idStr+"}%").Delete(&model.Activity{}).Error; err != nil {
			return err
		}
		for _, m := range []any{
			&model.BriefingAnnouncement{}, &model.ArsipLog{},
			&model.TaskAssignment{}, &model.Notification{},
		} {
			if err := tx.Where("surat_id = ?", id).Delete(m).Error; err != nil {
				return err
			}
		}
		// Lepaskan tautan dari Buku Nomor Surat (nomornya tetap tercatat).
		if err := tx.Model(&model.LetterNumber{}).Where("surat_id = ?", id).
			Update("surat_id", nil).Error; err != nil {
			return err
		}
		return tx.Delete(&model.Surat{}, id).Error
	}); err != nil {
		response.InternalServerError(c, "Gagal menghapus surat", err.Error())
		return
	}

	// Berkas fisik dibersihkan setelah transaksi sukses (best-effort).
	hapusBerkasSurat(h.uploadsDir, s.FileURL)
	response.OK(c, "Surat berhasil dihapus", nil)
}
