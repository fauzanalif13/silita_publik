// Package agenda menyinkronkan surat yang memiliki tanggal kegiatan ke
// Kalender Kegiatan. Dipakai oleh handler surat (registrasi manual) DAN oleh
// Asisten Notifikasi saat mendaftarkan surat Srikandi secara otomatis, supaya
// aturan idempotensi & bentuk agenda tidak berbeda di dua jalur.
package agenda

import (
	"encoding/json"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// SuratMeta menyusun Meta JSON agenda kalender yang berasal dari surat:
// menyimpan surat_id (untuk idempotensi) + assignee (nama staf yang
// ditugaskan, kosong bila belum ditugaskan).
func SuratMeta(suratID uint, assignee string) string {
	b, _ := json.Marshal(map[string]interface{}{
		"surat_id": suratID,
		"assignee": strings.TrimSpace(assignee),
	})
	return string(b)
}

// suratMarkers mengembalikan dua pola LIKE untuk mencocokkan agenda milik
// sebuah surat (meta lama {"surat_id":N} maupun format dengan field tambahan).
func suratMarkers(suratID uint) (string, string) {
	return fmt.Sprintf(`%%"surat_id":%d,%%`, suratID), fmt.Sprintf(`%%"surat_id":%d}%%`, suratID)
}

// SyncDariSurat membuat/menyegarkan agenda untuk surat yang memiliki tanggal
// acara. Idempotent: agenda lama surat ini dihapus lalu dibuat ulang (ditandai
// lewat Meta {"surat_id":N}). Surat pengumuman tidak dipatok ke kalender.
func SyncDariSurat(db *gorm.DB, s *model.Surat) {
	m1, m2 := suratMarkers(s.ID)
	db.Where("meta LIKE ? OR meta LIKE ?", m1, m2).Delete(&model.Activity{})
	if s.TanggalAcara == nil || s.IsPengumuman {
		return
	}
	title := firstNonEmpty(s.Acara, firstNonEmpty(s.Perihal, s.Nomor))
	if strings.TrimSpace(title) == "" {
		title = "Agenda surat"
	}
	var katNama string
	if s.KategoriID != nil {
		var k model.SuratKategori
		if db.First(&k, *s.KategoriID).Error == nil {
			katNama = k.Nama
		}
	}
	desc := "Agenda dari surat"
	if s.Nomor != "" {
		desc += " No. " + s.Nomor
	}
	if s.AsalInstansi != "" {
		desc += " — " + s.AsalInstansi
	}
	act := model.Activity{
		Title:       title,
		Description: desc,
		Category:    mapCategory(katNama + " " + s.Perihal),
		StartDate:   s.TanggalAcara.Format("2006-01-02"),
		AllDay:      s.JamAcara == "",
		StartTime:   s.JamAcara,
		Location:    s.Lokasi,
		Meta:        SuratMeta(s.ID, s.DisposisiStaff),
		CreatedBy:   s.UploadedBy,
	}
	db.Create(&act)
}

// mapCategory menebak kategori Kalender dari teks kategori/perihal surat.
func mapCategory(text string) string {
	low := strings.ToLower(text)
	switch {
	case strings.Contains(low, "undangan"), strings.Contains(low, "rapat"),
		strings.Contains(low, "koordinasi"), strings.Contains(low, "mediasi"):
		return model.ActivityRapat
	case strings.Contains(low, "kunjungan"):
		return model.ActivityKunjungan
	default:
		return model.ActivityKegiatan
	}
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if strings.TrimSpace(s) != "" {
			return s
		}
	}
	return ""
}
