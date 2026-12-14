package handler

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/tamalanreakec/silita-backend/internal/agenda"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/penempatan"
	"github.com/tamalanreakec/silita-backend/internal/surat"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// calendarSuratMeta menyusun Meta JSON agenda kalender yang berasal dari surat:
// menyimpan surat_id (untuk idempotensi) + assignee (nama staf yang ditugaskan,
// kosong bila belum ditugaskan) sehingga Kalender Kegiatan bisa menampilkannya.
func calendarSuratMeta(suratID uint, assignee string) string {
	b, _ := json.Marshal(map[string]interface{}{
		"surat_id": suratID,
		"assignee": strings.TrimSpace(assignee),
	})
	return string(b)
}

// calendarSuratMarkers mengembalikan dua pola LIKE untuk mencocokkan agenda
// milik sebuah surat (baik meta lama {"surat_id":N} maupun format dengan field
// tambahan {"...","surat_id":N} / {"surat_id":N,"..."}).
func calendarSuratMarkers(suratID uint) (string, string) {
	return fmt.Sprintf(`%%"surat_id":%d,%%`, suratID), fmt.Sprintf(`%%"surat_id":%d}%%`, suratID)
}

// ---------------------------------------------------------------------------
// Disposisi, sinkronisasi kalender/pengumuman, dan util role
// ---------------------------------------------------------------------------

// DisposisiOptions — GET /surat-disposisi-options. Mengembalikan pohon
// unit kerja → seksi/bagian → staf (dari data pegawai) untuk dropdown
// penunjukan/disposisi bertingkat.
func (h *SuratHandler) DisposisiOptions(c *gin.Context) {
	type staffRow struct {
		UserID   int
		Name     string
		Position string
		Origin   string
		Section  string
		WorkUnit string
		JobTitle string
	}
	var rows []staffRow
	h.db.Table("silita_users AS u").
		Select("u.id AS user_id, u.name AS name, u.position AS position, p.origin AS origin, p.section AS section, p.work_unit AS work_unit, p.job_title AS job_title").
		Joins("LEFT JOIN silita_employee_profiles AS p ON p.user_id = u.id").
		Where("u.is_active = ?", true).
		Order("p.origin, p.section, u.name").
		Scan(&rows)

	// Penempatan (Unit Kerja → Bagian/Seksi) diturunkan dari unit kerja
	// pegawai (work_unit) yang merupakan sumber kebenaran. Bila pegawai punya
	// work_unit, hasil derivasi SELALU dipakai agar pengelompokan pohon
	// disposisi konsisten — tidak bergantung pada kolom section lama yang bisa
	// tak seragam. Bila work_unit kosong, pakai nilai tersimpan; bila itu pun
	// kosong, turunkan dari jabatan sebagai jaring pengaman.
	for i := range rows {
		if strings.TrimSpace(rows[i].WorkUnit) != "" {
			rows[i].Origin, rows[i].Section = penempatan.Derive(
				rows[i].WorkUnit, rows[i].JobTitle, rows[i].Position)
			continue
		}
		if strings.TrimSpace(rows[i].Origin) == "" {
			rows[i].Origin = penempatan.DeriveOrigin(rows[i].WorkUnit, rows[i].JobTitle, rows[i].Position)
		}
		if strings.TrimSpace(rows[i].Section) == "" {
			rows[i].Section = penempatan.DeriveSection(rows[i].WorkUnit, rows[i].JobTitle, rows[i].Position)
		}
	}

	type staff struct {
		ID       int    `json:"id"`
		Name     string `json:"name"`
		Position string `json:"position"`
	}
	type seksi struct {
		Nama  string  `json:"nama"`
		Staff []staff `json:"staff"`
	}
	type uker struct {
		Nama  string  `json:"nama"`
		Seksi []seksi `json:"seksi"`
	}

	ukerIdx := map[string]int{}
	seksiIdx := map[string]int{}
	var ukers []uker
	for _, r := range rows {
		o := strings.TrimSpace(r.Origin)
		if o == "" {
			o = "Lainnya"
		}
		sec := strings.TrimSpace(r.Section)
		if sec == "" {
			sec = "Umum"
		}
		ui, ok := ukerIdx[o]
		if !ok {
			ui = len(ukers)
			ukerIdx[o] = ui
			ukers = append(ukers, uker{Nama: o})
		}
		key := o + "|" + sec
		si, ok := seksiIdx[key]
		if !ok {
			si = len(ukers[ui].Seksi)
			seksiIdx[key] = si
			ukers[ui].Seksi = append(ukers[ui].Seksi, seksi{Nama: sec})
		}
		ukers[ui].Seksi[si].Staff = append(ukers[ui].Seksi[si].Staff,
			staff{ID: r.UserID, Name: r.Name, Position: r.Position})
	}
	response.OK(c, "Opsi disposisi", gin.H{"ukers": ukers})
}

// syncPengumuman menyinkronkan surat bersifat pengumuman/edaran (tanpa tanggal
// kegiatan) ke Pengumuman briefing/dashboard. Idempotent lewat kolom surat_id:
// satu surat ↔ maksimal satu pengumuman. Bila toggle dimatikan admin,
// pengumuman turunannya dihapus.
func (h *SuratHandler) syncPengumuman(s *model.Surat) {
	if !s.IsPengumuman {
		h.db.Where("surat_id = ?", s.ID).Delete(&model.BriefingAnnouncement{})
		return
	}
	content := surat.PengumumanContent(s.Perihal, s.Nomor, s.AsalInstansi)
	var ann model.BriefingAnnouncement
	if err := h.db.Where("surat_id = ?", s.ID).First(&ann).Error; err == nil {
		ann.Content = content
		ann.Active = true
		h.db.Save(&ann)
		return
	}
	sid := s.ID
	h.db.Create(&model.BriefingAnnouncement{
		Kind:          model.AnnouncementPengumuman,
		Content:       content,
		Active:        true,
		SuratID:       &sid,
		CreatedByName: s.UploadedBy,
		CreatedByRole: "admin_surat",
	})
}

// syncCalendar membuat/menyegarkan agenda di Kalender Kegiatan untuk sebuah
// surat yang memiliki tanggal acara. Idempotent: agenda lama surat ini dihapus
// lalu dibuat ulang (ditandai lewat Meta {"surat_id":N}). Surat bersifat
// pengumuman TIDAK dipatok ke kalender (lihat syncPengumuman).
func (h *SuratHandler) syncCalendar(s *model.Surat) {
	agenda.SyncDariSurat(h.db, s)
}

// isSuperadmin mengecek apakah pengguna saat ini memegang role superadmin.
func isSuperadmin(c *gin.Context) bool {
	if v, ok := c.Get(middleware.CtxRoles); ok {
		if rs, ok := v.([]string); ok {
			for _, r := range rs {
				if r == "superadmin" {
					return true
				}
			}
		}
	}
	return c.GetString(middleware.CtxRole) == "superadmin"
}
