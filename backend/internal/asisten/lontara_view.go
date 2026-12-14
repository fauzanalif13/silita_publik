package asisten

import (
	"encoding/json"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// LontaraTiketView adalah satu tiket Lontara+ yang sedang dipantau, dalam
// bentuk aman untuk dashboard (tanpa data pribadi pelapor).
type LontaraTiketView struct {
	ID         string    `json:"id"`
	Judul      string    `json:"judul"`
	Kategori   string    `json:"kategori,omitempty"`
	Kelurahan  string    `json:"kelurahan,omitempty"`
	Kecamatan  string    `json:"kecamatan,omitempty"`
	Status     string    `json:"status,omitempty"`
	StatusLama string    `json:"status_lama,omitempty"`
	Prioritas  string    `json:"prioritas,omitempty"`
	Tanggal    string    `json:"tanggal,omitempty"`
	Tautan     string    `json:"tautan,omitempty"`
	Diperbarui time.Time `json:"diperbarui"`
}

// LontaraTiket mengembalikan tiket Lontara+ yang tercatat pada pemeriksaan
// terakhir (terbaru lebih dulu). Dipakai halaman monitoring Lontara+.
func (e *Engine) LontaraTiket(limit int) ([]LontaraTiketView, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var items []model.AsistenItem
	if err := e.db.Where("sumber = ?", model.SumberLontara).
		Order("dilihat_at DESC").Limit(limit).Find(&items).Error; err != nil {
		return nil, err
	}
	out := make([]LontaraTiketView, 0, len(items))
	for _, it := range items {
		var snap snapTiket
		_ = json.Unmarshal([]byte(it.Data), &snap)
		a := snap.Aduan
		id := a.ID
		if id == "" {
			id = it.ExternalID
		}
		out = append(out, LontaraTiketView{
			ID:         id,
			Judul:      firstNonEmpty(a.Judul, it.Judul),
			Kategori:   a.Kategori,
			Kelurahan:  a.Kelurahan,
			Kecamatan:  a.Kecamatan,
			Status:     a.Status,
			StatusLama: a.StatusLama,
			Prioritas:  a.Prioritas,
			Tanggal:    a.Tanggal,
			Tautan:     a.Tautan,
			Diperbarui: it.DilihatAt,
		})
	}
	return out, nil
}
