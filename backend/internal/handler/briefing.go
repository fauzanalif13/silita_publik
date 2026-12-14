package handler

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// BriefingHandler menyusun ringkasan & pengingat kegiatan untuk fitur Briefing
// (dikirim manual ke grup WhatsApp lewat salin-tempel), menyediakan data
// terstruktur untuk kartu briefing di dashboard staf, serta tautan publik
// kalender pekanan yang sinkron real-time.
type BriefingHandler struct {
	db            *gorm.DB
	publicBaseURL string
}

// NewBriefingHandler membuat instance baru BriefingHandler.
func NewBriefingHandler(db *gorm.DB, publicBaseURL string) *BriefingHandler {
	return &BriefingHandler{db: db, publicBaseURL: publicBaseURL}
}

// ---------------------------------------------------------------------------
// Pengambilan data agenda
// ---------------------------------------------------------------------------

// briefItem adalah satu agenda yang telah dinormalisasi untuk tampilan/pesan.
type briefItem struct {
	ID          int    `json:"id"`
	Title       string `json:"title"`
	Category    string `json:"category"`
	StartDate   string `json:"start_date"`
	EndDate     string `json:"end_date,omitempty"`
	StartTime   string `json:"start_time,omitempty"`
	EndTime     string `json:"end_time,omitempty"`
	Location    string `json:"location,omitempty"`
	Petugas     string `json:"petugas,omitempty"`
	Description string `json:"description,omitempty"`
}

// dayGroup mengelompokkan agenda per hari untuk briefing mingguan.
type dayGroup struct {
	Date  string      `json:"date"`
	Label string      `json:"label"`
	Items []briefItem `json:"items"`
}

// fetchActivities mengambil agenda non-berulang dalam rentang [from,to] serta
// memproyeksikan agenda tahunan (ulang tahun, libur/peringatan) ke rentang itu,
// lalu memperkaya dengan nama petugas dari surat terkait.
func (h *BriefingHandler) fetchActivities(from, to string, includeDetail bool) []briefItem {
	var oneOff []model.Activity
	h.db.Where("(recurring = ? AND category <> ?) AND start_date >= ? AND start_date <= ?",
		false, model.ActivityUlangTahun, from, to).
		Order("start_date, start_time, id").Find(&oneOff)

	var recurring []model.Activity
	h.db.Where("recurring = ? OR category = ?", true, model.ActivityUlangTahun).Find(&recurring)
	projected := projectRecurring(recurring, from, to)

	all := append(oneOff, projected...)
	out := make([]briefItem, 0, len(all))
	for _, a := range all {
		it := briefItem{
			ID: a.ID, Title: a.Title, Category: a.Category,
			StartDate: a.StartDate, EndDate: a.EndDate,
			StartTime: a.StartTime, EndTime: a.EndTime, Location: a.Location,
			Petugas: h.petugasFor(a),
		}
		if includeDetail {
			it.Description = a.Description
		}
		out = append(out, it)
	}
	for i := 1; i < len(out); i++ {
		for j := i; j > 0; j-- {
			a, b := out[j-1], out[j]
			if a.StartDate < b.StartDate ||
				(a.StartDate == b.StartDate && a.StartTime <= b.StartTime) {
				break
			}
			out[j-1], out[j] = out[j], out[j-1]
		}
	}
	return out
}

// petugasFor mencari nama staf yang ditunjuk untuk sebuah agenda. Untuk agenda
// yang bersumber dari surat (Meta {"surat_id":N}) diambil dari disposisi surat.
func (h *BriefingHandler) petugasFor(a model.Activity) string {
	idx := strings.Index(a.Meta, `"surat_id":`)
	if idx < 0 {
		return ""
	}
	rest := a.Meta[idx+len(`"surat_id":`):]
	end := strings.IndexAny(rest, "}, ")
	if end < 0 {
		end = len(rest)
	}
	sid, err := strconv.Atoi(strings.TrimSpace(rest[:end]))
	if err != nil {
		return ""
	}
	var s model.Surat
	if err := h.db.Select("disposisi_staff", "disposisi_seksi").First(&s, sid).Error; err != nil {
		return ""
	}
	if s.DisposisiStaff != "" {
		return s.DisposisiStaff
	}
	return s.DisposisiSeksi
}

// groupByDay membagi agenda Senin–Jumat menjadi kelompok per hari.
func groupByDay(senin time.Time, items []briefItem) []dayGroup {
	groups := make([]dayGroup, 0, 5)
	byDate := map[string][]briefItem{}
	for _, it := range items {
		byDate[it.StartDate] = append(byDate[it.StartDate], it)
	}
	for i := 0; i < 5; i++ { // Senin..Jumat
		d := senin.AddDate(0, 0, i)
		iso := d.Format("2006-01-02")
		items := byDate[iso]
		if items == nil {
			items = []briefItem{} // hindari JSON null → frontend aman memanggil .map
		}
		groups = append(groups, dayGroup{
			Date:  iso,
			Label: fmt.Sprintf("%s, %d %s %d", hariID[int(d.Weekday())], d.Day(), bulanID[int(d.Month())], d.Year()),
			Items: items,
		})
	}
	return groups
}

// ---------------------------------------------------------------------------
// Tautan publik kalender pekanan (sinkron real-time)
// ---------------------------------------------------------------------------

// weekSlug menyusun token URL yang mudah dibaca dari tanggal Senin sebuah pekan,
// mis. "briefing-pekan-2-juli-2026". Unik per pekan karena tiap Senin memetakan
// ke (tahun, bulan, pekan) yang berbeda.
func weekSlug(senin time.Time) string {
	bulan := strings.ToLower(bulanID[int(senin.Month())])
	return fmt.Sprintf("briefing-pekan-%d-%s-%d", pekanKe(senin), bulan, senin.Year())
}

// getOrCreateWeekToken mengembalikan token permanen untuk pekan (Senin) tertentu,
// membuatnya bila belum ada. Token memakai slug yang mudah dibaca (weekSlug).
// Token lama berformat acak otomatis dimigrasikan ke slug saat diakses.
// Idempotent per pekan.
func (h *BriefingHandler) getOrCreateWeekToken(weekStart, user string) (model.CalendarShareToken, error) {
	slug := weekStart // fallback bila tanggal tak dapat diparse
	if senin, e := time.ParseInLocation("2006-01-02", weekStart, witaLocation()); e == nil {
		slug = weekSlug(senin)
	}

	var tok model.CalendarShareToken
	err := h.db.Where("week_start = ?", weekStart).First(&tok).Error
	if err == nil {
		// Migrasi token lama (acak) → slug mudah dibaca, sekali jalan.
		if slug != "" && tok.Token != slug {
			if uerr := h.db.Model(&tok).Update("token", slug).Error; uerr == nil {
				tok.Token = slug
			}
		}
		return tok, nil
	}
	if err != gorm.ErrRecordNotFound {
		return tok, err
	}
	tok = model.CalendarShareToken{
		Token:     slug,
		WeekStart: weekStart,
		CreatedBy: user,
	}
	if err := h.db.Create(&tok).Error; err != nil {
		if e2 := h.db.Where("week_start = ?", weekStart).First(&tok).Error; e2 == nil {
			return tok, nil
		}
		return tok, err
	}
	return tok, nil
}

// shareURL menyusun URL publik kalender dari token.
func (h *BriefingHandler) shareURL(token string) string {
	return fmt.Sprintf("%s/kal/%s", strings.TrimRight(h.publicBaseURL, "/"), token)
}

// PublicCalendar — GET /public/calendar/:token?view=week|month. Tanpa login.
// Menampilkan agenda + petugas, TANPA deskripsi lengkap (mendorong login).
func (h *BriefingHandler) PublicCalendar(c *gin.Context) {
	token := c.Param("token")
	var tok model.CalendarShareToken
	if err := h.db.Where("token = ?", token).First(&tok).Error; err != nil {
		response.NotFound(c, "Tautan kalender tidak ditemukan atau sudah kedaluwarsa")
		return
	}
	senin, err := time.ParseInLocation("2006-01-02", tok.WeekStart, witaLocation())
	if err != nil {
		response.InternalServerError(c, "Data pekan tidak valid", err.Error())
		return
	}

	view := c.DefaultQuery("view", "week")
	var from, to string
	var title string
	if view == "month" {
		first := time.Date(senin.Year(), senin.Month(), 1, 0, 0, 0, 0, witaLocation())
		last := first.AddDate(0, 1, -1)
		from, to = first.Format("2006-01-02"), last.Format("2006-01-02")
		title = fmt.Sprintf("%s %d", bulanID[int(first.Month())], first.Year())
	} else {
		view = "week"
		minggu := senin.AddDate(0, 0, 6)
		from, to = senin.Format("2006-01-02"), minggu.Format("2006-01-02")
		title = fmt.Sprintf("Pekan %d (%s)", pekanKe(senin), rentangPekan(senin, senin.AddDate(0, 0, 4)))
	}

	items := h.fetchActivities(from, to, false)

	// Surat masuk baru pada periode yang ditampilkan (berdasarkan tanggal
	// registrasi), untuk ringkasan "Surat Terbaru" di tautan publik.
	fromT, _ := time.ParseInLocation("2006-01-02", from, witaLocation())
	toT, _ := time.ParseInLocation("2006-01-02", to, witaLocation())
	newSurat := h.newSuratBetween(fromT, toT.AddDate(0, 0, 1))

	response.OK(c, "Kalender publik", gin.H{
		"view":          view,
		"title":         title,
		"week_start":    tok.WeekStart,
		"from":          from,
		"to":            to,
		"activities":    items,
		"new_surat":     newSurat,
		"announcements": h.activeAnnouncements(),
		"login_hint":    "Masuk ke SILITA untuk melihat briefing lengkap, petugas, dan detail kegiatan.",
	})
}

// ---------------------------------------------------------------------------
// Data briefing untuk kartu dashboard (semua staf yang login)
// ---------------------------------------------------------------------------

// Overview — GET /briefing/overview. Data terstruktur briefing mingguan &
// harian + tautan publik, untuk kartu di dashboard staf (tanpa perlu dikirim).
func (h *BriefingHandler) Overview(c *gin.Context) {
	now := nowWITA()
	senin := mondayOf(now)
	weekStart := senin.Format("2006-01-02")
	jumat := senin.AddDate(0, 0, 4)
	minggu := senin.AddDate(0, 0, 6)

	weekItems := h.fetchActivities(weekStart, minggu.Format("2006-01-02"), true)
	days := groupByDay(senin, weekItems)

	todayISO := now.Format("2006-01-02")
	today := filterByDate(weekItems, todayISO)
	changes := h.recentlyChanged(weekStart, minggu.Format("2006-01-02"))
	newSuratDaily := h.newSuratYesterday(now)
	newSuratWeek := h.newSuratThisWeek(now)
	birthdays := h.todaysBirthdays(now)

	tok, _ := h.getOrCreateWeekToken(weekStart, c.GetString(middleware.CtxUsername))

	response.OK(c, "Ringkasan briefing", gin.H{
		"week_start":    weekStart,
		"week_number":   pekanKe(senin),
		"week_label":    rentangPekan(senin, jumat),
		"today":         todayISO,
		"today_label":   tanggalPanjang(todayISO),
		"days":          days,
		"today_items":     today,
		"changes":         changes,
		"new_surat":       newSuratDaily, // surat baru kemarin (briefing harian)
		"new_surat_week":  newSuratWeek,  // surat baru pekan ini (briefing pekanan)
		"birthdays":       birthdays,
		"total_week":    len(weekItems),
		"share_url":     h.shareURL(tok.Token),
		"announcements": h.activeAnnouncements(),
	})
}

// filterByDate mengembalikan agenda pada satu tanggal.
func filterByDate(items []briefItem, iso string) []briefItem {
	out := make([]briefItem, 0)
	for _, it := range items {
		if it.StartDate == iso || (it.EndDate != "" && it.StartDate <= iso && iso <= it.EndDate) {
			out = append(out, it)
		}
	}
	return out
}

// recentlyChanged mengambil agenda pekan ini yang dibuat/diperbarui dalam 36 jam
// terakhir (indikasi "mungkin berubah").
func (h *BriefingHandler) recentlyChanged(from, to string) []briefItem {
	cut := nowWITA().Add(-36 * time.Hour)
	var acts []model.Activity
	h.db.Where("start_date >= ? AND start_date <= ? AND updated_at >= ?", from, to, cut).
		Order("updated_at DESC").Find(&acts)
	out := make([]briefItem, 0, len(acts))
	for _, a := range acts {
		out = append(out, briefItem{
			ID: a.ID, Title: a.Title, Category: a.Category, StartDate: a.StartDate,
			StartTime: a.StartTime, Location: a.Location, Petugas: h.petugasFor(a),
		})
	}
	return out
}

// suratRingkas adalah ringkasan surat baru untuk briefing & tautan publik.
// Field acara/lokasi/tanggal/jam dipakai menyusun kalimat ringkasan surat masuk.
type suratRingkas struct {
	ID           int    `json:"id"`
	Nomor        string `json:"nomor"`
	Perihal      string `json:"perihal"`
	AsalInstansi string `json:"asal_instansi"`
	Acara        string `json:"acara,omitempty"`
	Lokasi       string `json:"lokasi,omitempty"`
	TanggalAcara string `json:"tanggal_acara,omitempty"` // ISO YYYY-MM-DD
	JamAcara     string `json:"jam_acara,omitempty"`     // HH:MM
	FileURL      string `json:"file_url,omitempty"`      // tautan berkas surat
}

// suratRingkasFrom menyusun ringkasan surat dari model.
func suratRingkasFrom(s model.Surat) suratRingkas {
	r := suratRingkas{
		ID: int(s.ID), Nomor: s.Nomor, Perihal: s.Perihal, AsalInstansi: s.AsalInstansi,
		Acara: s.Acara, Lokasi: s.Lokasi, JamAcara: s.JamAcara, FileURL: s.FileURL,
	}
	if s.TanggalAcara != nil {
		r.TanggalAcara = s.TanggalAcara.Format("2006-01-02")
	}
	return r
}

// actualSuratDate adalah ekspresi SQL tanggal AKTUAL surat: tanggal diterima
// bila ada, jika kosong memakai tanggal surat. Sengaja TIDAK memakai created_at
// (waktu registrasi) agar surat lama yang baru diarsipkan tidak salah terbaca
// sebagai surat baru masuk.
const actualSuratDate = "COALESCE(tanggal_diterima, tanggal_surat)"

// newSuratBetween mengambil surat MASUK yang TANGGAL AKTUALNYA berada dalam
// rentang [from, to). Dipakai untuk daftar "surat baru" pada briefing harian
// (kemarin) & pekanan (pekan ini) — berbasis tanggal surat, bukan waktu input.
func (h *BriefingHandler) newSuratBetween(from, to time.Time) []suratRingkas {
	var rows []model.Surat
	h.db.
		Where("jenis = ? AND "+actualSuratDate+" >= ? AND "+actualSuratDate+" < ?",
			model.SuratJenisMasuk, from, to).
		Order(actualSuratDate + " DESC").Limit(30).Find(&rows)
	out := make([]suratRingkas, 0, len(rows))
	for _, s := range rows {
		out = append(out, suratRingkasFrom(s))
	}
	return out
}

// startOfDayWITA mengembalikan tengah malam (00:00 WITA) pada tanggal t.
func startOfDayWITA(t time.Time) time.Time {
	t = t.In(witaLocation())
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, witaLocation())
}

// newSuratYesterday mengambil surat masuk yang TANGGAL AKTUALNYA jatuh KEMARIN
// (hari kalender penuh).
func (h *BriefingHandler) newSuratYesterday(now time.Time) []suratRingkas {
	todayStart := startOfDayWITA(now)
	yesterdayStart := todayStart.AddDate(0, 0, -1)
	return h.newSuratBetween(yesterdayStart, todayStart)
}

// newSuratThisWeek mengambil surat masuk yang TANGGAL AKTUALNYA jatuh pada pekan
// berjalan (Senin 00:00 s/d akhir Minggu).
func (h *BriefingHandler) newSuratThisWeek(now time.Time) []suratRingkas {
	senin := mondayOf(now)
	nextSenin := senin.AddDate(0, 0, 7)
	return h.newSuratBetween(senin, nextSenin)
}

// birthdayPerson adalah satu ulang tahun hari ini beserta pesan siap kirim.
type birthdayPerson struct {
	Name     string `json:"name"`
	Position string `json:"position,omitempty"`
	Origin   string `json:"origin,omitempty"`
	Message  string `json:"message"`
}

// todaysBirthdays mengambil ulang tahun hari ini (MM-DD) DARI SUMBER YANG SAMA
// dengan briefing harian/pekanan — yaitu kalender kegiatan kategori ulang_tahun —
// sehingga kartu "Ucapan Ulang Tahun" selalu sinkron dengan agenda. Nama, jabatan,
// & asal diambil dari Activity.Meta; bila kosong, di-fallback dari deskripsi/judul.
func (h *BriefingHandler) todaysBirthdays(now time.Time) []birthdayPerson {
	mmdd := now.Format("01-02")
	var acts []model.Activity
	h.db.Where("category = ?", model.ActivityUlangTahun).
		Order("title").Find(&acts)

	out := make([]birthdayPerson, 0)
	for _, a := range acts {
		if len(a.StartDate) != 10 || a.StartDate[5:] != mmdd {
			continue
		}
		name, position, origin := parseBirthdayMeta(a.Meta)
		if name == "" {
			name = strings.TrimSpace(strings.TrimPrefix(
				strings.TrimPrefix(a.Description, "Ulang tahun "), "ulang tahun "))
		}
		if name == "" {
			name = strings.TrimSpace(strings.TrimPrefix(a.Title, "🎂 Ulang Tahun "))
		}
		if name == "" {
			continue
		}
		out = append(out, birthdayPerson{
			Name: name, Position: position, Origin: origin,
			Message: birthdayMessage(name),
		})
	}
	return out
}

// parseBirthdayMeta membaca info ulang tahun (nama, jabatan, asal) dari kolom
// Activity.Meta berformat JSON. Mengembalikan string kosong bila Meta tidak valid.
func parseBirthdayMeta(meta string) (name, position, origin string) {
	meta = strings.TrimSpace(meta)
	if meta == "" || !strings.HasPrefix(meta, "{") {
		return
	}
	var m struct {
		Name     string `json:"name"`
		Position string `json:"position"`
		Origin   string `json:"origin"`
	}
	if err := json.Unmarshal([]byte(meta), &m); err != nil {
		return
	}
	return strings.TrimSpace(m.Name), strings.TrimSpace(m.Position), strings.TrimSpace(m.Origin)
}

// birthdayMessage menyusun ucapan ulang tahun sesuai template yang diminta.
func birthdayMessage(nama string) string {
	return fmt.Sprintf("Selamat ulang tahun %s. Semoga tahun ini membawa banyak "+
		"kesuksesan, kesehatan, serta kebahagiaan dalam karier dan kehidupan "+
		"pribadi, Aaamiin.", strings.TrimSpace(nama))
}

// ---------------------------------------------------------------------------
// Pesan siap-salin (khusus role briefing)
// ---------------------------------------------------------------------------

// Messages — GET /briefing/messages. Mengembalikan tiga pesan WhatsApp siap
// salin: mingguan, harian, dan ucapan ulang tahun. Hanya role briefing.
func (h *BriefingHandler) Messages(c *gin.Context) {
	now := nowWITA()
	senin := mondayOf(now)
	weekStart := senin.Format("2006-01-02")
	jumat := senin.AddDate(0, 0, 4)
	minggu := senin.AddDate(0, 0, 6)

	weekItems := h.fetchActivities(weekStart, minggu.Format("2006-01-02"), true)
	days := groupByDay(senin, weekItems)
	tok, _ := h.getOrCreateWeekToken(weekStart, c.GetString(middleware.CtxUsername))
	link := h.shareURL(tok.Token)

	anns := h.activeAnnouncements()
	weekly := composeWeekly(pekanKe(senin), rentangPekan(senin, jumat), days, len(weekItems),
		h.newSuratThisWeek(now), link, anns)

	todayISO := now.Format("2006-01-02")
	daily := composeDaily(
		tanggalPanjang(todayISO),
		filterByDate(weekItems, todayISO),
		h.recentlyChanged(weekStart, minggu.Format("2006-01-02")),
		h.newSuratYesterday(now),
		link,
		anns,
	)

	people := h.todaysBirthdays(now)

	response.OK(c, "Pesan briefing", gin.H{
		"weekly":          weekly,
		"daily":           daily,
		"birthdays":       people,
		"birthday_single": composeBirthdaySingle(people),
		"share_url":       link,
		"announcements":   anns,
	})
}
