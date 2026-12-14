package handler

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/jelita"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ============================================================================
// JelitaHandler — dashboard Superadmin "Asisten JELITA" dan webhook pesan
// masuk dari gateway WhatsApp. Rahasia (kunci AI) tidak pernah dikirim balik
// ke peramban; hanya status "tersimpan" & 4 karakter terakhir.
// ============================================================================

// JelitaHandler menangani endpoint /jelita/* dan webhook internal.
type JelitaHandler struct {
	db            *gorm.DB
	eng           *jelita.Engine
	inboundSecret string
}

// NewJelitaHandler membuat handler. inboundSecret = WA_SECRET gateway.
func NewJelitaHandler(db *gorm.DB, eng *jelita.Engine, inboundSecret string) *JelitaHandler {
	return &JelitaHandler{db: db, eng: eng, inboundSecret: inboundSecret}
}

func (h *JelitaHandler) ctx(c *gin.Context, d time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(c.Request.Context(), d)
}

func (h *JelitaHandler) audit(c *gin.Context, ringkasan string) {
	who := c.GetString(middleware.CtxName)
	if who == "" {
		who = c.GetString(middleware.CtxUsername)
	}
	h.eng.Log("atur", "info", ringkasan+" (oleh "+who+")")
}

// ---------------------------------------------------------------------------
// Ringkasan
// ---------------------------------------------------------------------------

// Overview — GET /jelita.
func (h *JelitaHandler) Overview(c *gin.Context) {
	s, err := h.eng.Setting()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat konfigurasi JELITA", err.Error())
		return
	}
	m, err := h.eng.Matcher()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat basis pengetahuan", err.Error())
		return
	}
	stats, _ := h.eng.Stats()
	chats, _ := h.eng.Chats(10)
	logs, _ := h.eng.RecentLogs(12)

	wa := gin.H{"enabled": h.eng.WA.Enabled()}
	if h.eng.WA.Enabled() {
		ctx, cancel := h.ctx(c, 5*time.Second)
		if st, err := h.eng.WA.Status(ctx); err == nil {
			wa["status"] = st
		} else {
			wa["error"] = err.Error()
		}
		cancel()
	}
	response.OK(c, "OK", gin.H{
		"setting":    s,
		"pengaturan": m.KB.Pengaturan,
		"stats":      stats,
		"chats":      chats,
		"log":        logs,
		"wa":         wa,
		"ai":         h.eng.AIStatus(s),
		"login_wa": gin.H{
			"enabled": h.eng.LoginEnabled(),
			"catatan": "Nomor WhatsApp diambil dari Profil › Telepon/HP setiap pengguna.",
		},
		"kb": gin.H{
			"topik":     len(m.KB.Topik),
			"menu":      len(m.KB.Menu),
			"kelurahan": len(m.KB.Kelurahan),
			"versi":     kbVersion(h),
		},
	})
}

func kbVersion(h *JelitaHandler) string {
	var row model.JelitaKB
	if err := h.db.First(&row, 1).Error; err != nil {
		return ""
	}
	return row.UpdatedAt.UTC().Format(time.RFC3339)
}

// ---------------------------------------------------------------------------
// Konfigurasi bot
// ---------------------------------------------------------------------------

type jelitaConfigReq struct {
	Aktif               *bool           `json:"aktif"`
	Mode                *string         `json:"mode"`
	NamaBot             *string         `json:"nama_bot"`
	Panggilan           *string         `json:"panggilan"`
	Website             *string         `json:"website"`
	Portal              *string         `json:"portal"`
	Email               *string         `json:"email"`
	Instagram           *string         `json:"instagram"`
	AlamatKantor        *string         `json:"alamat_kantor"`
	PetaKantor          *string         `json:"peta_kantor"`
	JamLayananTeks      *string         `json:"jam_layanan_teks"`
	JamBuka             json.RawMessage `json:"jam_buka"`
	MenuBerlakuMenit    *int            `json:"menu_berlaku_menit"`
	TawaranPetugasMenit *int            `json:"tawaran_petugas_menit"`
	SapaUlangSetelahJam *int            `json:"sapa_ulang_setelah_jam"`
	BatasPesanPerMenit  *int            `json:"batas_pesan_per_menit"`
	JedaInfoMediaMenit  *int            `json:"jeda_info_media_menit"`
	LoginWAAktif        *bool           `json:"login_wa_aktif"`
}

func clamp(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func validJamBuka(raw json.RawMessage) (string, bool) {
	if len(raw) == 0 || string(raw) == "null" {
		return "", false
	}
	var s string
	if raw[0] == '"' {
		if json.Unmarshal(raw, &s) != nil {
			return "", false
		}
		raw = []byte(s)
	}
	var jam map[string][]string
	if json.Unmarshal(raw, &jam) != nil {
		return "", false
	}
	for k, v := range jam {
		if k < "1" || k > "7" || len(v) != 2 {
			return "", false
		}
		open, ok1 := jamMenit(v[0])
		close, ok2 := jamMenit(v[1])
		if !ok1 || !ok2 || open >= close {
			return "", false
		}
	}
	b, _ := json.Marshal(jam)
	return string(b), true
}

func jamMenit(s string) (int, bool) {
	s = strings.TrimSpace(strings.ReplaceAll(s, ":", "."))
	parts := strings.Split(s, ".")
	if len(parts) != 2 {
		return 0, false
	}
	hh, e1 := strconv.Atoi(parts[0])
	mm, e2 := strconv.Atoi(parts[1])
	if e1 != nil || e2 != nil || hh < 0 || hh > 23 || mm < 0 || mm > 59 {
		return 0, false
	}
	return hh*60 + mm, true
}

// UpdateConfig — PUT /jelita/config.
func (h *JelitaHandler) UpdateConfig(c *gin.Context) {
	var r jelitaConfigReq
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	f := map[string]any{}
	setB := func(k string, v *bool) {
		if v != nil {
			f[k] = *v
		}
	}
	setS := func(k string, v *string, max int, wajib bool) bool {
		if v == nil {
			return true
		}
		s := strings.TrimSpace(*v)
		if wajib && s == "" {
			response.BadRequest(c, "Isian wajib tidak boleh kosong", k)
			return false
		}
		if len([]rune(s)) > max {
			response.BadRequest(c, "Isian terlalu panjang", k)
			return false
		}
		f[k] = s
		return true
	}
	setB("aktif", r.Aktif)
	setB("login_wa_aktif", r.LoginWAAktif)
	if r.Mode != nil {
		m := strings.TrimSpace(*r.Mode)
		if m != model.JelitaModeKB && m != model.JelitaModeHibrida && m != model.JelitaModeAI {
			response.BadRequest(c, "Mode jawaban tidak dikenal", "pilih kb, hibrida, atau ai")
			return
		}
		f["mode"] = m
	}
	if !setS("nama_bot", r.NamaBot, 40, true) ||
		!setS("panggilan", r.Panggilan, 20, true) ||
		!setS("website", r.Website, 150, false) ||
		!setS("portal", r.Portal, 150, false) ||
		!setS("email", r.Email, 150, false) ||
		!setS("instagram", r.Instagram, 80, false) ||
		!setS("alamat_kantor", r.AlamatKantor, 250, false) ||
		!setS("peta_kantor", r.PetaKantor, 400, false) ||
		!setS("jam_layanan_teks", r.JamLayananTeks, 1000, false) {
		return
	}
	if len(r.JamBuka) > 0 {
		jam, ok := validJamBuka(r.JamBuka)
		if !ok {
			response.BadRequest(c, "Jam buka tidak valid", `format {"1":["08.00","16.00"], …} untuk hari 1–7`)
			return
		}
		f["jam_buka"] = jam
	}
	bounds := []struct {
		key string
		v   *int
		lo  int
		hi  int
	}{
		{"menu_berlaku_menit", r.MenuBerlakuMenit, 5, 1440},
		{"tawaran_petugas_menit", r.TawaranPetugasMenit, 1, 120},
		{"sapa_ulang_setelah_jam", r.SapaUlangSetelahJam, 1, 168},
		{"batas_pesan_per_menit", r.BatasPesanPerMenit, 1, 30},
		{"jeda_info_media_menit", r.JedaInfoMediaMenit, 1, 120},
	}
	for _, b := range bounds {
		if b.v != nil {
			f[b.key] = clamp(*b.v, b.lo, b.hi)
		}
	}
	if len(f) == 0 {
		response.BadRequest(c, "Tidak ada perubahan", "")
		return
	}
	if err := h.eng.UpdateSetting(f); err != nil {
		response.InternalServerError(c, "Gagal menyimpan konfigurasi", err.Error())
		return
	}
	h.audit(c, "Konfigurasi Asisten JELITA diubah")
	response.OK(c, "Konfigurasi tersimpan", nil)
}

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------

type jelitaAIReq struct {
	Provider    *string  `json:"provider"`
	Model       *string  `json:"model"`
	BaseURL     *string  `json:"base_url"`
	Key         *string  `json:"key"`
	Temperature *float64 `json:"temperature"`
}

var modelRe = regexp.MustCompile(`^[A-Za-z0-9._:/@+-]{1,120}$`)

// SaveAI — PUT /jelita/ai.
func (h *JelitaHandler) SaveAI(c *gin.Context) {
	var r jelitaAIReq
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	s, err := h.eng.Setting()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat konfigurasi AI", err.Error())
		return
	}
	f := map[string]any{}
	provider := s.AIProvider
	if r.Provider != nil {
		provider = strings.TrimSpace(*r.Provider)
		p, ok := jelita.ProviderByID(provider)
		if !ok {
			response.BadRequest(c, "Penyedia AI tidak dikenal", provider)
			return
		}
		f["ai_provider"] = provider
		if provider != s.AIProvider && r.Model == nil {
			// Jangan biarkan model penyedia lama tersangkut di penyedia baru.
			m := p.Model
			r.Model = &m
		}
		if provider != s.AIProvider && r.BaseURL == nil {
			// Base URL mengikuti template penyedia baru (custom = wajib diisi).
			b := p.Base
			r.BaseURL = &b
		}
	}
	model := s.AIModel
	if r.Model != nil {
		model = strings.TrimSpace(*r.Model)
		if model == "" {
			if p, ok := jelita.ProviderByID(provider); ok {
				model = p.Model
			}
		}
		if !modelRe.MatchString(model) {
			response.BadRequest(c, "Nama model AI tidak valid", model)
			return
		}
		f["ai_model"] = model
	}
	base := s.AIBaseURL
	if r.BaseURL != nil {
		base = strings.TrimSpace(*r.BaseURL)
		if base != "" {
			u, err := jelita.ValidateBaseURL(base)
			if err != nil {
				response.BadRequest(c, "Alamat API AI tidak valid", err.Error())
				return
			}
			base = u
		}
		f["ai_base_url"] = base
	}
	if p, ok := jelita.ProviderByID(provider); ok && p.NeedsBase && base == "" {
		response.BadRequest(c, "Alamat API wajib diisi untuk penyedia ini", "")
		return
	}
	if r.Temperature != nil {
		t := *r.Temperature
		if t < 0 || t > 1 {
			response.BadRequest(c, "Temperature harus antara 0 dan 1", "")
			return
		}
		f["ai_temperature"] = t
	}
	if r.Key != nil {
		key := strings.TrimSpace(*r.Key)
		if len(key) > 400 {
			response.BadRequest(c, "Kunci API terlalu panjang", "")
			return
		}
		enc, err := h.eng.Box().Seal(key)
		if err != nil {
			response.InternalServerError(c, "Gagal menyimpan kunci API", err.Error())
			return
		}
		f["ai_key_enc"] = enc
	}
	if len(f) == 0 {
		response.BadRequest(c, "Tidak ada perubahan", "")
		return
	}
	if err := h.eng.UpdateSetting(f); err != nil {
		response.InternalServerError(c, "Gagal menyimpan konfigurasi AI", err.Error())
		return
	}
	h.audit(c, "Konfigurasi AI Asisten JELITA diubah")
	ns, _ := h.eng.Setting()
	response.OK(c, "Konfigurasi AI tersimpan", h.eng.AIStatus(ns))
}

// TestAI — POST /jelita/ai/test.
func (h *JelitaHandler) TestAI(c *gin.Context) {
	var r struct {
		Provider *string `json:"provider"`
		Model    *string `json:"model"`
		BaseURL  *string `json:"base_url"`
		Key      *string `json:"key"`
	}
	_ = c.ShouldBindJSON(&r)
	s, err := h.eng.Setting()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat konfigurasi AI", err.Error())
		return
	}
	provider, model, base := s.AIProvider, s.AIModel, s.AIBaseURL
	if r.Provider != nil && strings.TrimSpace(*r.Provider) != "" {
		provider = strings.TrimSpace(*r.Provider)
	}
	if r.Model != nil && strings.TrimSpace(*r.Model) != "" {
		model = strings.TrimSpace(*r.Model)
	}
	if r.BaseURL != nil {
		base = strings.TrimSpace(*r.BaseURL)
	}
	key, err := h.eng.AIKey(s)
	if err != nil {
		response.InternalServerError(c, "Kunci API tersimpan tidak bisa dibuka", err.Error())
		return
	}
	if r.Key != nil && strings.TrimSpace(*r.Key) != "" {
		key = strings.TrimSpace(*r.Key)
	}
	if key == "" {
		response.BadRequest(c, "Kunci API belum diisi", "simpan atau uji dengan kunci yang diisi lebih dulu")
		return
	}
	client, err := jelita.NewAIClient(provider, model, base, key, s.AITemperature)
	if err != nil {
		response.BadRequest(c, "Konfigurasi AI tidak valid", err.Error())
		return
	}
	ctx, cancel := h.ctx(c, 30*time.Second)
	defer cancel()
	text, dur, err := client.Test(ctx)
	if err != nil {
		response.Error(c, http.StatusBadGateway, "Penyedia AI menolak permintaan", err.Error())
		return
	}
	response.OK(c, "AI siap", gin.H{
		"provider": client.ProviderID(), "model": client.Model(),
		"ms": dur.Milliseconds(), "reply": jelita.Trim(text, 120),
	})
}

// ---------------------------------------------------------------------------
// Basis pengetahuan: baca & sunting
// ---------------------------------------------------------------------------

// GetKB — GET /jelita/kb.
func (h *JelitaHandler) GetKB(c *gin.Context) {
	kb, err := h.eng.KB()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat basis pengetahuan", err.Error())
		return
	}
	response.OK(c, "OK", gin.H{
		"kb":      kb,
		"sumber":  "JELITA - Smart Menu v2 (n8n), diimpor ke SILITA",
		"catatan": "Perubahan langsung berlaku untuk pesan berikutnya. Kunci AI tidak ada di dokumen ini.",
	})
}

type topikReq struct {
	Slug      string   `json:"slug"`
	Judul     string   `json:"judul"`
	KataKunci []string `json:"kata_kunci"`
	Jawaban   string   `json:"jawaban"`
	Terkait   []string `json:"terkait"`
	Aktif     *bool    `json:"aktif"`
}

var slugRe = regexp.MustCompile(`^[a-z0-9_]{2,40}$`)

func bersihList(in []string, max int, maxLen int) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, s := range in {
		s = strings.TrimSpace(s)
		if s == "" || seen[s] || len([]rune(s)) > maxLen {
			continue
		}
		seen[s] = true
		out = append(out, s)
		if max > 0 && len(out) >= max {
			break
		}
	}
	return out
}

func validTerkait(kb *jelita.KB, ids []string) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		if _, ok := kb.Topik[id]; ok {
			out = append(out, id)
		}
	}
	return out
}

func (h *JelitaHandler) bindTopik(c *gin.Context, needSlug bool) (*topikReq, bool) {
	var r topikReq
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data topik tidak valid", err.Error())
		return nil, false
	}
	r.Slug = strings.ToLower(strings.TrimSpace(r.Slug))
	r.Judul = strings.TrimSpace(r.Judul)
	r.Jawaban = strings.TrimSpace(r.Jawaban)
	if needSlug {
		if !slugRe.MatchString(r.Slug) {
			response.BadRequest(c, "Kode topik tidak valid", "gunakan huruf kecil, angka, atau garis bawah (2–40)")
			return nil, false
		}
	}
	if r.Judul == "" || len([]rune(r.Judul)) > 120 {
		response.BadRequest(c, "Judul wajib diisi (maks. 120 karakter)", "")
		return nil, false
	}
	if r.Jawaban == "" || len([]rune(r.Jawaban)) > 4000 {
		response.BadRequest(c, "Jawaban wajib diisi (maks. 4.000 karakter)", "")
		return nil, false
	}
	r.KataKunci = bersihList(r.KataKunci, 40, 80)
	r.Terkait = bersihList(r.Terkait, 20, 60)
	return &r, true
}

// CreateTopik — POST /jelita/topik.
func (h *JelitaHandler) CreateTopik(c *gin.Context) {
	r, ok := h.bindTopik(c, true)
	if !ok {
		return
	}
	err := h.eng.MutateKB(func(kb *jelita.KB) error {
		if _, exists := kb.Topik[r.Slug]; exists {
			return errors.New("kode topik sudah dipakai")
		}
		kb.Topik[r.Slug] = jelita.Topik{
			Judul: r.Judul, KataKunci: r.KataKunci, Jawaban: r.Jawaban,
			Terkait: validTerkait(kb, r.Terkait), Aktif: r.Aktif,
		}
		return nil
	})
	if err != nil {
		response.Conflict(c, "Gagal menambah topik", err.Error())
		return
	}
	h.audit(c, "Topik JELITA ditambah: "+r.Slug)
	response.Created(c, "Topik ditambahkan", gin.H{"slug": r.Slug})
}

// UpdateTopik — PUT /jelita/topik/:slug.
func (h *JelitaHandler) UpdateTopik(c *gin.Context) {
	slug := strings.ToLower(strings.TrimSpace(c.Param("slug")))
	if !slugRe.MatchString(slug) {
		response.BadRequest(c, "Kode topik tidak valid", "")
		return
	}
	r, ok := h.bindTopik(c, false)
	if !ok {
		return
	}
	err := h.eng.MutateKB(func(kb *jelita.KB) error {
		if _, exists := kb.Topik[slug]; !exists {
			return gorm.ErrRecordNotFound
		}
		kb.Topik[slug] = jelita.Topik{
			Judul: r.Judul, KataKunci: r.KataKunci, Jawaban: r.Jawaban,
			Terkait: validTerkait(kb, r.Terkait), Aktif: r.Aktif,
		}
		return nil
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		response.NotFound(c, "Topik tidak ditemukan")
		return
	}
	if err != nil {
		response.InternalServerError(c, "Gagal menyimpan topik", err.Error())
		return
	}
	h.audit(c, "Topik JELITA diubah: "+slug)
	response.OK(c, "Topik tersimpan", gin.H{"slug": slug})
}

// DeleteTopik — DELETE /jelita/topik/:slug.
func (h *JelitaHandler) DeleteTopik(c *gin.Context) {
	slug := strings.ToLower(strings.TrimSpace(c.Param("slug")))
	if !slugRe.MatchString(slug) {
		response.BadRequest(c, "Kode topik tidak valid", "")
		return
	}
	err := h.eng.MutateKB(func(kb *jelita.KB) error {
		if _, exists := kb.Topik[slug]; !exists {
			return gorm.ErrRecordNotFound
		}
		delete(kb.Topik, slug)
		for id, t := range kb.Topik {
			t.Terkait = filterRef(t.Terkait, slug)
			kb.Topik[id] = t
		}
		for id, mu := range kb.Menu {
			choices := make([]jelita.MenuChoice, 0, len(mu.Pilihan))
			for _, ch := range mu.Pilihan {
				if ch.Ke != slug {
					choices = append(choices, ch)
				}
			}
			mu.Pilihan = choices
			kb.Menu[id] = mu
		}
		return nil
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		response.NotFound(c, "Topik tidak ditemukan")
		return
	}
	if err != nil {
		response.InternalServerError(c, "Gagal menghapus topik", err.Error())
		return
	}
	h.audit(c, "Topik JELITA dihapus: "+slug)
	response.OK(c, "Topik dihapus", nil)
}

func filterRef(list []string, drop string) []string {
	out := make([]string, 0, len(list))
	for _, s := range list {
		if s != drop {
			out = append(out, s)
		}
	}
	return out
}

type menuReq struct {
	Slug      string              `json:"slug"`
	Judul     string              `json:"judul"`
	Pembuka   string              `json:"pembuka"`
	Pilihan   []jelita.MenuChoice `json:"pilihan"`
	KataKunci []string            `json:"kata_kunci"`
	Aktif     *bool               `json:"aktif"`
}

func validChoice(kb *jelita.KB, ke string) bool {
	switch {
	case ke == "aksi:petugas":
		return true
	case strings.HasPrefix(ke, "menu:"):
		_, ok := kb.Menu[strings.TrimPrefix(ke, "menu:")]
		return ok
	case strings.HasPrefix(ke, "kelurahan:"):
		slug := strings.TrimPrefix(ke, "kelurahan:")
		for _, k := range kb.Kelurahan {
			if k.Slug == slug {
				return true
			}
		}
		return false
	default:
		_, ok := kb.Topik[ke]
		return ok
	}
}

// CreateMenu — POST /jelita/menu.
func (h *JelitaHandler) CreateMenu(c *gin.Context) {
	h.saveMenu(c, true)
}

// UpdateMenu — PUT /jelita/menu/:slug.
func (h *JelitaHandler) UpdateMenu(c *gin.Context) {
	h.saveMenu(c, false)
}

func (h *JelitaHandler) saveMenu(c *gin.Context, create bool) {
	var r menuReq
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data menu tidak valid", err.Error())
		return
	}
	slug := strings.ToLower(strings.TrimSpace(c.Param("slug")))
	if create {
		slug = strings.ToLower(strings.TrimSpace(r.Slug))
	}
	if !slugRe.MatchString(slug) {
		response.BadRequest(c, "Kode menu tidak valid", "gunakan huruf kecil, angka, atau garis bawah (2–40)")
		return
	}
	r.Judul = strings.TrimSpace(r.Judul)
	r.Pembuka = strings.TrimSpace(r.Pembuka)
	if r.Judul == "" || len([]rune(r.Judul)) > 120 {
		response.BadRequest(c, "Judul menu wajib diisi (maks. 120 karakter)", "")
		return
	}
	if len(r.Pilihan) == 0 || len(r.Pilihan) > 20 {
		response.BadRequest(c, "Menu harus berisi 1–20 pilihan", "")
		return
	}
	for i := range r.Pilihan {
		r.Pilihan[i].Ke = strings.TrimSpace(r.Pilihan[i].Ke)
		r.Pilihan[i].Label = strings.TrimSpace(r.Pilihan[i].Label)
		if len([]rune(r.Pilihan[i].Label)) > 120 {
			response.BadRequest(c, "Label pilihan terlalu panjang", r.Pilihan[i].Ke)
			return
		}
	}
	r.KataKunci = bersihList(r.KataKunci, 30, 80)
	err := h.eng.MutateKB(func(kb *jelita.KB) error {
		if _, exists := kb.Menu[slug]; create && exists {
			return errors.New("kode menu sudah dipakai")
		}
		if _, exists := kb.Menu[slug]; !create && !exists {
			return gorm.ErrRecordNotFound
		}
		for _, ch := range r.Pilihan {
			if ch.Ke == "menu:"+slug {
				return errors.New("menu tidak boleh merujuk dirinya sendiri")
			}
			if !validChoice(kb, ch.Ke) {
				return errors.New("pilihan tidak dikenal: " + ch.Ke)
			}
		}
		kb.Menu[slug] = jelita.Menu{
			Judul: r.Judul, Pembuka: r.Pembuka, Pilihan: r.Pilihan,
			KataKunci: r.KataKunci, Aktif: r.Aktif,
		}
		return nil
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		response.NotFound(c, "Menu tidak ditemukan")
		return
	}
	if err != nil {
		response.Conflict(c, "Gagal menyimpan menu", err.Error())
		return
	}
	h.audit(c, "Menu JELITA disimpan: "+slug)
	response.OK(c, "Menu tersimpan", gin.H{"slug": slug})
}

// ---------------------------------------------------------------------------
// Percakapan
// ---------------------------------------------------------------------------

// Chats — GET /jelita/percakapan.
func (h *JelitaHandler) Chats(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
	list, err := h.eng.Chats(limit)
	if err != nil {
		response.InternalServerError(c, "Gagal memuat percakapan", err.Error())
		return
	}
	response.OK(c, "OK", gin.H{"chats": list})
}

// Conversation — GET /jelita/percakapan/:chatID.
func (h *JelitaHandler) Conversation(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "200"))
	chat, msgs, err := h.eng.Conversation(c.Param("chatID"), limit)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		response.NotFound(c, "Percakapan tidak ditemukan")
		return
	}
	if err != nil {
		response.InternalServerError(c, "Gagal memuat percakapan", err.Error())
		return
	}
	response.OK(c, "OK", gin.H{"chat": chat, "messages": msgs})
}

// ChatMode — POST /jelita/percakapan/:chatID/mode.
func (h *JelitaHandler) ChatMode(c *gin.Context) {
	var r struct {
		Mode string `json:"mode"`
	}
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	if err := h.eng.SetChatMode(c.Param("chatID"), r.Mode); err != nil {
		response.BadRequest(c, "Gagal mengubah mode percakapan", err.Error())
		return
	}
	h.audit(c, "Mode percakapan "+c.Param("chatID")+" diubah menjadi "+r.Mode)
	response.OK(c, "Mode percakapan tersimpan", nil)
}

// SendManual — POST /jelita/percakapan/:chatID/kirim.
func (h *JelitaHandler) SendManual(c *gin.Context) {
	var r struct {
		Text string `json:"text"`
	}
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	ctx, cancel := h.ctx(c, 100*time.Second)
	defer cancel()
	if err := h.eng.SendManual(ctx, c.Param("chatID"), r.Text); err != nil {
		response.BadRequest(c, "Pesan gagal dikirim", err.Error())
		return
	}
	response.OK(c, "Pesan dikirim", nil)
}

// ---------------------------------------------------------------------------
// Uji coba
// ---------------------------------------------------------------------------

// Simulate — POST /jelita/uji.
func (h *JelitaHandler) Simulate(c *gin.Context) {
	var r struct {
		Text     string        `json:"text" binding:"required"`
		PushName string        `json:"push_name"`
		Mode     string        `json:"mode"`
		State    *jelita.State `json:"state"`
	}
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Tulis pesan yang ingin diuji", err.Error())
		return
	}
	if len([]rune(r.Text)) > 4000 {
		response.BadRequest(c, "Pesan terlalu panjang", "")
		return
	}
	res, st, err := h.eng.Simulate(r.Text, r.PushName, r.Mode, r.State)
	if err != nil {
		response.InternalServerError(c, "Gagal menguji pesan", err.Error())
		return
	}
	response.OK(c, "OK", gin.H{"hasil": res, "state": st})
}

// ---------------------------------------------------------------------------
// WhatsApp (diteruskan ke gateway)
// ---------------------------------------------------------------------------

func (h *JelitaHandler) waProxy(c *gin.Context, method, path string, body any, timeout time.Duration) {
	if !h.eng.WA.Enabled() {
		response.Error(c, http.StatusServiceUnavailable, "Gateway WhatsApp belum dipasang",
			"WA_URL/WA_SECRET kosong di infra/.env")
		return
	}
	ctx, cancel := h.ctx(c, timeout)
	defer cancel()
	raw, err := h.eng.WA.Call(ctx, method, path, body)
	if err != nil {
		response.Error(c, http.StatusBadGateway, "Gateway WhatsApp", err.Error())
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "OK", "data": raw})
}

// WAStatus — GET /jelita/wa/status.
func (h *JelitaHandler) WAStatus(c *gin.Context) {
	if !h.eng.WA.Enabled() {
		response.OK(c, "Gateway WhatsApp belum dipasang", gin.H{"enabled": false})
		return
	}
	ctx, cancel := h.ctx(c, 8*time.Second)
	defer cancel()
	st, err := h.eng.WA.Status(ctx)
	if err != nil {
		response.Error(c, http.StatusBadGateway, "Gateway WhatsApp", err.Error())
		return
	}
	response.OK(c, "OK", gin.H{"enabled": true, "status": st})
}

// WAConnect — POST /jelita/wa/connect.
func (h *JelitaHandler) WAConnect(c *gin.Context) {
	h.waProxy(c, http.MethodPost, "/connect", nil, 30*time.Second)
}

// WAPair — POST /jelita/wa/pair.
func (h *JelitaHandler) WAPair(c *gin.Context) {
	var r struct {
		Phone string `json:"phone"`
	}
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Nomor WhatsApp tidak valid", err.Error())
		return
	}
	h.waProxy(c, http.MethodPost, "/pair", r, 45*time.Second)
}

// WALogout — POST /jelita/wa/logout.
func (h *JelitaHandler) WALogout(c *gin.Context) {
	h.waProxy(c, http.MethodPost, "/logout", nil, 20*time.Second)
}

// ---------------------------------------------------------------------------
// Webhook pesan masuk dari gateway (internal, Bearer WA_SECRET)
// ---------------------------------------------------------------------------

// Inbound — POST /internal/jelita/wa.
func (h *JelitaHandler) Inbound(c *gin.Context) {
	if len(h.inboundSecret) < 16 {
		response.Error(c, http.StatusServiceUnavailable, "Webhook JELITA belum dikonfigurasi", "WA_SECRET kosong/terlalu pendek")
		return
	}
	want := []byte("Bearer " + h.inboundSecret)
	if subtle.ConstantTimeCompare([]byte(c.GetHeader("Authorization")), want) != 1 {
		response.Unauthorized(c, "Tidak diizinkan")
		return
	}
	var in jelita.Incoming
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 64<<10)
	if err := json.NewDecoder(c.Request.Body).Decode(&in); err != nil {
		response.BadRequest(c, "Payload tidak valid", err.Error())
		return
	}
	if len([]rune(in.Text)) > 4000 {
		in.Text = string([]rune(in.Text)[:4000])
	}
	if strings.TrimSpace(in.Text) == "" && !in.HasMedia && !in.IsLocation {
		response.OK(c, "Diabaikan", nil)
		return
	}
	if err := h.eng.Enqueue(in); err != nil {
		c.Header("Retry-After", "30")
		response.Error(c, http.StatusTooManyRequests, "Antrean penuh", err.Error())
		return
	}
	response.OK(c, "Diterima", gin.H{"queued": true})
}
