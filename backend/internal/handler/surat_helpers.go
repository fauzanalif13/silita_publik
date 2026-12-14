package handler

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/surat"
)

// ---------------------------------------------------------------------------
// Helper internal (klasifikasi, learning, dan util nilai)
// ---------------------------------------------------------------------------

// loadKategoriKeywords memuat seluruh kategori + kata kunci untuk klasifikasi.
// Hasilnya di-cache in-memory (ringan & efisien) — di-invalidate saat ada
// perubahan kategori/kata kunci.
func (h *SuratHandler) loadKategoriKeywords() []surat.KategoriKeywords {
	h.kwMu.RLock()
	if h.kwCache != nil {
		defer h.kwMu.RUnlock()
		return h.kwCache
	}
	h.kwMu.RUnlock()

	var cats []model.SuratKategori
	h.db.Preload("Keywords").Where("is_approved = ?", true).Find(&cats)
	out := make([]surat.KategoriKeywords, 0, len(cats))
	for _, cat := range cats {
		kws := make([]surat.WeightedKeyword, 0, len(cat.Keywords))
		for _, k := range cat.Keywords {
			kws = append(kws, surat.WeightedKeyword{Word: k.Keyword, Weight: k.Weight})
		}
		out = append(out, surat.KategoriKeywords{ID: cat.ID, Keywords: kws})
	}

	h.kwMu.Lock()
	h.kwCache = out
	h.kwMu.Unlock()
	return out
}

// invalidateKeywordCache mengosongkan cache klasifikasi; dipanggil setiap ada
// mutasi kategori/kata kunci.
func (h *SuratHandler) invalidateKeywordCache() {
	h.kwMu.Lock()
	h.kwCache = nil
	h.kwMu.Unlock()
}

// filterExtra memuat skema field dinamis kategori lalu menyaring nilai form:
// hanya key yang terdefinisi yang disimpan (nil bila kategori tanpa skema).
func (h *SuratHandler) filterExtra(kategoriID *uint, values map[string]string) model.JSONValue {
	if kategoriID == nil || len(values) == 0 {
		return nil
	}
	var cat model.SuratKategori
	if err := h.db.Select("fields").First(&cat, *kategoriID).Error; err != nil {
		return nil
	}
	out, err := surat.FilterExtra(json.RawMessage(cat.Fields), values)
	if err != nil {
		return nil
	}
	return model.JSONValue(out)
}

// learnFor menambahkan kata kunci baru (source=learned) ke sebuah kategori
// berdasarkan isi surat. Untuk menjaga kualitas: dibatasi jumlahnya per
// kategori, dan kata kunci yang sudah dipakai kategori lain dilewati agar
// tiap kategori tetap khas.
func (h *SuratHandler) learnFor(kategoriID uint, perihal, text string) {
	var learned int64
	h.db.Model(&model.SuratKategoriKeyword{}).
		Where("kategori_id = ? AND source = ?", kategoriID, "learned").Count(&learned)
	if learned >= maxLearnedKeywords {
		return
	}
	for _, w := range surat.LearnKeywords(perihal, text, learnPerSave) {
		kw := surat.NormalizeKeyword(w)
		if kw == "" {
			continue
		}
		var exists int64
		h.db.Model(&model.SuratKategoriKeyword{}).Where("keyword = ?", kw).Count(&exists)
		if exists > 0 {
			continue
		}
		h.db.Create(&model.SuratKategoriKeyword{
			KategoriID: kategoriID, Keyword: kw, Weight: 1, Source: "learned",
		})
	}
	h.invalidateKeywordCache()
}

func (h *SuratHandler) fileURL(filename string) string {
	return urlBerkasNaskah(h.publicBaseURL, filename)
}

// parseISODate mengurai tanggal "YYYY-MM-DD"; mengembalikan nil bila kosong.
func parseISODate(s *string) *time.Time {
	if s == nil || strings.TrimSpace(*s) == "" {
		return nil
	}
	t, err := time.Parse("2006-01-02", strings.TrimSpace(*s))
	if err != nil {
		return nil
	}
	return &t
}

// confidenceJSON menyimpan peta confidence rekognisi sebagai JSONB.
func confidenceJSON(m map[string]bool) model.JSONValue {
	if len(m) == 0 {
		return nil
	}
	b, err := json.Marshal(map[string]any{"confidence": m})
	if err != nil {
		return nil
	}
	return model.JSONValue(b)
}

// ---------------------------------------------------------------------------
// Cache kode klasifikasi arsip (untuk rekognisi pengarsipan otomatis)
// ---------------------------------------------------------------------------

var (
	klasCacheMu sync.RWMutex
	klasCache   []arsip.KodeKlasifikasi
)

// loadKlasifikasiCache memuat seluruh kode klasifikasi (sekali, lalu cache)
// untuk saran kode otomatis saat rekognisi surat.
func loadKlasifikasiCache(db *gorm.DB) []arsip.KodeKlasifikasi {
	klasCacheMu.RLock()
	if klasCache != nil {
		defer klasCacheMu.RUnlock()
		return klasCache
	}
	klasCacheMu.RUnlock()

	var rows []model.ArsipKlasifikasi
	db.Select("kode, label").Order("kode ASC").Find(&rows)
	out := make([]arsip.KodeKlasifikasi, 0, len(rows))
	for _, r := range rows {
		out = append(out, arsip.KodeKlasifikasi{Kode: r.Kode, Label: r.Label})
	}
	klasCacheMu.Lock()
	klasCache = out
	klasCacheMu.Unlock()
	return out
}

// invalidateKlasifikasiCache mengosongkan cache kode (saat kode kustom
// ditambah/dihapus).
func invalidateKlasifikasiCache() {
	klasCacheMu.Lock()
	klasCache = nil
	klasCacheMu.Unlock()
}

// ptr mengubah string menjadi *string (utilitas untuk parseISODate).
func ptr(s string) *string { return &s }

// normalizeJam memvalidasi jam "HH:MM"; string kosong bila tidak valid.
func normalizeJam(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	if _, err := time.Parse("15:04", s); err != nil {
		return ""
	}
	return s
}

func atoiDefault(s string, def int) int {
	if v, err := strconv.Atoi(s); err == nil {
		return v
	}
	return def
}

// maxInt mengembalikan nilai terbesar (guard angka negatif dari input).
func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

// firstNonEmpty mengembalikan argumen pertama yang tidak kosong (setelah trim);
// bila semua kosong, mengembalikan argumen terakhir (atau "").
func firstNonEmpty(vals ...string) string {
	last := ""
	for _, v := range vals {
		last = v
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return last
}

// hapusBerkasSurat menghapus berkas fisik sebuah surat dari folder unggahan
// (best-effort). Nama berkas selalu diambil dengan filepath.Base sehingga URL
// yang mengandung "../" tidak dapat keluar dari folder `uploads/surat`.
//
// Dipanggil setelah baris surat benar-benar terhapus dari basis data; tanpa
// ini setiap penghapusan menyisakan berkas yatim yang terus memakan volume.
func hapusBerkasSurat(uploadsDir, fileURL string) {
	if uploadsDir == "" || strings.TrimSpace(fileURL) == "" {
		return
	}
	const marker = "/uploads/surat/"
	i := strings.LastIndex(fileURL, marker)
	if i < 0 {
		return
	}
	name := filepath.Base(fileURL[i+len(marker):])
	if name == "." || name == "/" || name == "" {
		return
	}
	_ = os.Remove(filepath.Join(uploadsDir, "surat", name))
}
