package handler

import (
	"fmt"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// AssignmentHandler menangani penugasan yang lahir dari surat masuk berisi
// kegiatan: Superadmin, Admin Kepegawaian, & Atasan menetapkan petugas; setelah
// ditetapkan, disposisi surat diperbarui agar kalender & briefing sinkron.
type AssignmentHandler struct {
	db *gorm.DB
}

// NewAssignmentHandler membuat instance baru AssignmentHandler.
func NewAssignmentHandler(db *gorm.DB) *AssignmentHandler {
	return &AssignmentHandler{db: db}
}

// ---------------------------------------------------------------------------
// Helper lintas-fitur: resolusi penerima & pembuatan notifikasi sistem
// ---------------------------------------------------------------------------

// usersWithAnyRole mengembalikan ID pengguna aktif yang memegang salah satu role.
func usersWithAnyRole(db *gorm.DB, roles ...model.Role) []int {
	var users []model.User
	db.Where("is_active = ?", true).Find(&users)
	ids := make([]int, 0)
	for _, u := range users {
		if u.Roles.HasAny(roles...) {
			ids = append(ids, u.ID)
		}
	}
	return ids
}

// createSuratNotification membuat notifikasi internal dari "Sistem" untuk
// sekumpulan pengguna, tertaut ke surat sumbernya (suratID, boleh nil) agar
// atribut turunan (mis. nomor) bisa disinkronkan/dibersihkan saat surat
// disunting atau dihapus. Aman: no-op bila daftar penerima kosong.
func createSuratNotification(db *gorm.DB, suratID *int, title, body, category string, userIDs []int) {
	if len(userIDs) == 0 {
		return
	}
	n := model.Notification{
		Title:         title,
		Body:          body,
		Category:      category,
		TargetType:    model.NotifTargetUsers,
		TargetUserIDs: userIDs,
		SuratID:       suratID,
		CreatedBy:     0,
		CreatedByName: "Sistem",
	}
	db.Create(&n)
}

// assignmentTitle menurunkan judul penugasan dari atribut surat (acara →
// perihal → nomor), dengan cadangan generik.
func assignmentTitle(s *model.Surat) string {
	title := firstNonEmpty(s.Acara, firstNonEmpty(s.Perihal, s.Nomor))
	if strings.TrimSpace(title) == "" {
		title = "Kegiatan dari surat"
	}
	return title
}

// assignmentNotifText menyusun judul & isi notifikasi "penugasan diperlukan"
// dari atribut surat termutakhir — satu sumber kebenaran agar teks notifikasi
// selalu selaras dengan surat (nomor, perihal, tanggal acara).
func assignmentNotifText(s *model.Surat, eventDate string) (title, body string) {
	title = "Penugasan diperlukan: " + assignmentTitle(s)
	body = fmt.Sprintf("Surat %s — %s (acara %s) memerlukan penetapan petugas. Buka menu Penugasan untuk menentukan pelaksananya.",
		firstNonEmpty(s.Nomor, "-"), firstNonEmpty(s.Perihal, "(tanpa perihal)"), eventDate)
	return title, body
}

// assignedNotifText menyusun judul & isi notifikasi "tugas baru" untuk staf yang
// ditugaskan, dari atribut penugasan termutakhir (agar nomor surat tetap sinkron
// bila surat disunting setelah petugas ditetapkan).
func assignedNotifText(a *model.TaskAssignment) (title, body string) {
	title = "Tugas baru untuk Anda"
	notePart := ""
	if strings.TrimSpace(a.Note) != "" {
		notePart = " Catatan: " + a.Note + "."
	}
	body = fmt.Sprintf("Anda ditugaskan pada kegiatan \"%s\" pada %s.%s Sumber: Surat %s.",
		a.Title, a.EventDate, notePart, firstNonEmpty(a.Nomor, "-"))
	return title, body
}

// SyncAssignmentForSurat menyelaraskan penugasan turunan surat dengan kondisi
// surat terkini. Idempotent & dua arah:
//   - Penugasan yang SUDAH ADA → atribut deskriptif (nomor, judul, perihal,
//     asal, tanggal, lokasi) SELALU diperbarui agar sinkron dengan surat — baik
//     yang masih pending maupun yang sudah ditetapkan (memperbaiki bug: nomor
//     surat lama tertinggal di penugasan & notifikasi). Teks notifikasi pending
//     ikut disegarkan.
//   - Bila surat tak lagi memerlukan penetapan otomatis (tanpa tanggal acara
//     atau sudah didisposisi ke staf) → penugasan PENDING + notifikasinya
//     dibersihkan; penugasan yang sudah ditetapkan dipertahankan (riwayat).
//   - Belum ada penugasan & surat butuh petugas → dibuat baru + notifikasi ke
//     Superadmin/Admin Kepegawaian/Atasan.
func SyncAssignmentForSurat(db *gorm.DB, s *model.Surat) {
	needsPending := s.TanggalAcara != nil && s.DisposisiStaffID == nil

	var a model.TaskAssignment
	if err := db.Where("surat_id = ?", s.ID).First(&a).Error; err == nil {
		// Selalu selaraskan atribut deskriptif (nomor, dsb.) dengan surat.
		a.Nomor = s.Nomor
		a.Title = assignmentTitle(s)
		a.Perihal = s.Perihal
		a.AsalInstansi = s.AsalInstansi
		if s.TanggalAcara != nil {
			a.EventDate = s.TanggalAcara.Format("2006-01-02")
		}
		a.Lokasi = s.Lokasi

		if a.Status == model.AssignmentPending && !needsPending {
			// Tak lagi butuh permintaan penetapan → bersihkan pending + notif.
			db.Delete(&a)
			db.Where("surat_id = ?", s.ID).Delete(&model.Notification{})
			return
		}
		db.Save(&a)
		// Segarkan teks notifikasi tertaut surat agar selalu sinkron dengan
		// atribut terbaru — baik notif "penugasan diperlukan" (pending) maupun
		// "tugas baru" ke staf (assigned).
		var nt, nb string
		if a.Status == model.AssignmentPending {
			nt, nb = assignmentNotifText(s, a.EventDate)
		} else {
			nt, nb = assignedNotifText(&a)
		}
		db.Model(&model.Notification{}).Where("surat_id = ?", s.ID).
			Updates(map[string]any{"title": nt, "body": nb})
		return
	}

	// Belum ada penugasan.
	if !needsPending {
		return
	}
	eventDate := s.TanggalAcara.Format("2006-01-02")

	// Buat baru + notifikasi tertaut surat.
	a = model.TaskAssignment{
		SuratID:      s.ID,
		Nomor:        s.Nomor,
		Title:        assignmentTitle(s),
		Perihal:      s.Perihal,
		AsalInstansi: s.AsalInstansi,
		EventDate:    eventDate,
		Lokasi:       s.Lokasi,
		Status:       model.AssignmentPending,
	}
	if err := db.Create(&a).Error; err != nil {
		return
	}
	ids := usersWithAnyRole(db, model.RoleSuperadmin, model.RoleAdminKepegawaian, model.RoleAtasan)
	nt, nb := assignmentNotifText(s, eventDate)
	sid := int(s.ID)
	createSuratNotification(db, &sid, nt, nb, model.NotifCategoryAgenda, ids)
}

// ---------------------------------------------------------------------------
// Endpoint
// ---------------------------------------------------------------------------

// List — GET /assignments?status=pending|assigned. Default menampilkan semua,
// dengan yang pending di atas.
func (h *AssignmentHandler) List(c *gin.Context) {
	tx := h.db.Model(&model.TaskAssignment{})
	if s := strings.TrimSpace(c.Query("status")); s != "" {
		tx = tx.Where("status = ?", s)
	}
	var items []model.TaskAssignment
	tx.Order("CASE WHEN status = 'pending' THEN 0 ELSE 1 END, event_date ASC, created_at DESC").
		Find(&items)
	response.OK(c, "Daftar penugasan", items)
}

// Staff — GET /assignments/staff. Daftar ringkas pegawai aktif untuk dropdown
// penetapan petugas.
func (h *AssignmentHandler) Staff(c *gin.Context) {
	type staff struct {
		ID       int    `json:"id"`
		Name     string `json:"name"`
		Position string `json:"position"`
	}
	var rows []staff
	h.db.Table("silita_users").Select("id, name, position").
		Where("is_active = ?", true).Order("name").Scan(&rows)
	response.OK(c, "Daftar pegawai", rows)
}

type assignInput struct {
	UserID int    `json:"user_id"`
	Note   string `json:"note"`
}

// Assign — POST /assignments/:id/assign. Menetapkan petugas, memperbarui
// disposisi surat (agar kalender & briefing menampilkan petugas), lalu memberi
// tahu staf yang ditugaskan.
func (h *AssignmentHandler) Assign(c *gin.Context) {
	var a model.TaskAssignment
	if err := h.db.First(&a, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Penugasan tidak ditemukan")
		return
	}
	if a.Status != model.AssignmentPending {
		response.BadRequest(c, "Penugasan sudah ditetapkan sebelumnya", "status bukan pending")
		return
	}
	var in assignInput
	if err := c.ShouldBindJSON(&in); err != nil || in.UserID <= 0 {
		response.BadRequest(c, "Pilih pegawai yang ditugaskan", "user_id wajib")
		return
	}
	var u model.User
	if err := h.db.Preload("Profile").First(&u, in.UserID).Error; err != nil {
		response.NotFound(c, "Pegawai tidak ditemukan")
		return
	}

	now := time.Now()
	seksi := ""
	if u.Profile != nil {
		seksi = firstNonEmpty(u.Profile.Section, u.Profile.Origin)
	}

	err := h.db.Transaction(func(tx *gorm.DB) error {
		a.AssignedUserID = &u.ID
		a.AssignedUserName = u.Name
		a.Note = strings.TrimSpace(in.Note)
		a.Status = model.AssignmentAssigned
		a.AssignedByID = c.GetInt(middleware.CtxUserID)
		a.AssignedByName = firstNonEmpty(c.GetString(middleware.CtxName), c.GetString(middleware.CtxUsername))
		a.AssignedAt = &now
		if err := tx.Save(&a).Error; err != nil {
			return err
		}
		// Perbarui disposisi surat → kalender & briefing menampilkan petugas.
		return tx.Model(&model.Surat{}).Where("id = ?", a.SuratID).Updates(map[string]any{
			"disposisi_staff":    u.Name,
			"disposisi_staff_id": u.ID,
			"disposisi_seksi":    seksi,
		}).Error
	})
	if err != nil {
		response.InternalServerError(c, "Gagal menetapkan petugas", err.Error())
		return
	}

	// Segarkan agenda Kalender milik surat ini agar menampilkan nama petugas.
	m1, m2 := calendarSuratMarkers(a.SuratID)
	h.db.Model(&model.Activity{}).
		Where("meta LIKE ? OR meta LIKE ?", m1, m2).
		Update("meta", calendarSuratMeta(a.SuratID, u.Name))

	// Notifikasi "penugasan diperlukan" (ke para penentu) sudah selesai tujuannya
	// → hapus agar tidak menyisakan permintaan usang. Diganti notifikasi "tugas
	// baru" ke staf yang ditugaskan, tetap tertaut surat agar ikut tersinkron
	// saat surat disunting/dihapus.
	h.db.Where("surat_id = ?", a.SuratID).Delete(&model.Notification{})
	sid := int(a.SuratID)
	nt, nb := assignedNotifText(&a)
	createSuratNotification(h.db, &sid, nt, nb, model.NotifCategoryAgenda, []int{u.ID})

	response.OK(c, "Petugas berhasil ditetapkan", a)
}
