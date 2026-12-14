package handler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/asisten"
	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ============================================================================
// AsistenHandler — dashboard Asisten Notifikasi (khusus Superadmin):
// tautkan WhatsApp, kelola penerima (grup & pribadi), sambungkan Srikandi &
// Lontara+, atur pesan/jam tenang/AI, lihat riwayat. Rahasia tidak pernah
// dikembalikan ke peramban — hanya status "tersimpan".
// ============================================================================

// AsistenHandler menangani endpoint /asisten/*.
type AsistenHandler struct {
	db  *gorm.DB
	eng *asisten.Engine
}

// NewAsistenHandler membuat handler.
func NewAsistenHandler(db *gorm.DB, eng *asisten.Engine) *AsistenHandler {
	return &AsistenHandler{db: db, eng: eng}
}

func (h *AsistenHandler) ctx(c *gin.Context, d time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(c.Request.Context(), d)
}

func (h *AsistenHandler) audit(c *gin.Context, sumber, ringkasan string) {
	who := c.GetString(middleware.CtxName)
	if who == "" {
		who = c.GetString(middleware.CtxUsername)
	}
	h.eng.Log(sumber, "atur", "info", ringkasan+" (oleh "+who+")")
}

// ---------------------------------------------------------------------------
// Ringkasan
// ---------------------------------------------------------------------------

type penerimaView struct {
	model.AsistenPenerima
	TujuanSamar string `json:"tujuan_samar"`
}

func samarkan(jenis, tujuan string) string {
	if jenis == "grup" {
		id := strings.TrimSuffix(tujuan, "@g.us")
		if len(id) > 4 {
			return "grup …" + id[len(id)-4:]
		}
		return "grup"
	}
	if len(tujuan) > 7 {
		return tujuan[:4] + strings.Repeat("•", len(tujuan)-7) + tujuan[len(tujuan)-3:]
	}
	return "•••"
}

func (h *AsistenHandler) penerimaList() []penerimaView {
	var list []model.AsistenPenerima
	h.db.Order("jenis DESC, nama").Find(&list)
	out := make([]penerimaView, len(list))
	for i, p := range list {
		if p.Sumber == nil {
			p.Sumber = []string{}
		}
		out[i] = penerimaView{AsistenPenerima: p, TujuanSamar: samarkan(p.Jenis, p.Tujuan)}
	}
	return out
}

// Overview — GET /asisten. Satu panggilan untuk seluruh halaman.
// kabarTertundaView adalah ringkasan singkat satu kabar yang belum dikirim.
type kabarTertundaView struct {
	ID       uint      `json:"id"`
	Sumber   string    `json:"sumber"`
	Jenis    string    `json:"jenis"`
	Judul    string    `json:"judul"`
	DibuatAt time.Time `json:"dibuat_at"`
	Tautan   string    `json:"tautan,omitempty"`
}

// kabarTertunda menyiapkan pratinjau kabar yang menunggu dikirim, termasuk
// tautan untuk membuka surat/aduan-nya.
func (h *AsistenHandler) kabarTertunda(limit int) []kabarTertundaView {
	if limit <= 0 {
		limit = 5
	}
	var list []model.AsistenKabar
	h.db.Where("terkirim = ?", false).Order("dibuat_at DESC, id DESC").Limit(limit).Find(&list)
	out := make([]kabarTertundaView, 0, len(list))
	for _, k := range list {
		v := kabarTertundaView{ID: k.ID, Sumber: k.Sumber, Jenis: k.Jenis, Judul: k.Judul, DibuatAt: k.DibuatAt}
		switch k.Sumber {
		case model.SumberSrikandi:
			if id, ok := h.eng.SuratUntukKabar(k.RefID, k.Data); ok {
				v.Tautan = h.eng.TautanSuratMasukDetail(id)
			} else {
				v.Tautan = h.eng.TautanSuratMasuk()
			}
		case model.SumberLontara:
			var a struct {
				Tautan string `json:"tautan"`
			}
			if json.Unmarshal([]byte(k.Data), &a) == nil && a.Tautan != "" {
				v.Tautan = a.Tautan
			}
		}
		out = append(out, v)
	}
	return out
}

func (h *AsistenHandler) Overview(c *gin.Context) {
	s, err := h.eng.Setting()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat konfigurasi asisten", err.Error())
		return
	}
	now := time.Now()
	mfa, sandi := asisten.JatuhTempo(s)
	var tertunda []struct {
		Sumber string
		N      int
	}
	h.db.Model(&model.AsistenKabar{}).Select("sumber, count(*) AS n").
		Where("terkirim = ?", false).Group("sumber").Scan(&tertunda)
	pending := map[string]int{}
	for _, t := range tertunda {
		pending[t.Sumber] = t.N
	}

	wa := gin.H{"enabled": h.eng.WA.Enabled()}
	if h.eng.WA.Enabled() {
		ctx, cancel := h.ctx(c, 5*time.Second)
		defer cancel()
		if st, err := h.eng.WA.Status(ctx); err == nil {
			wa["status"] = st
		} else {
			wa["error"] = err.Error()
		}
	}
	response.OK(c, "OK", gin.H{
		"setting":                 s,
		"srikandi_tersambung":     s.SrikandiTokenEnc != "",
		"lontara_sandi_tersimpan": s.LontaraSandiEnc != "",
		"ai_key_tersimpan":        s.AIKeyEnc != "",
		"lontara_kolom_bawaan":    asisten.DefaultLontaraKolom,
		"jatuh_tempo":             gin.H{"mfa": mfa, "sandi": sandi},
		"pengingat":               asisten.DaftarPengingat(s, now),
		"jam_tenang_sekarang":     asisten.DalamJamTenang(s.JamTenangAktif, s.JamTenangMulai, s.JamTenangSelesai, now),
		"tertunda":                pending,
		"tertunda_items":          h.kabarTertunda(5),
		"penerima":                h.penerimaList(),
		"wa":                      wa,
		"template":                h.eng.Template(s),
		"template_bawaan":         asisten.DefaultTemplates,
		"template_isian":          asisten.TemplateIsian,
		"kirim_berikutnya": gin.H{
			"srikandi": asisten.JadwalBerikutnya(s.SrikandiMode, s.SrikandiKirimTiap, s.SrikandiJadwal, s.SrikandiKirimAt, now),
			"lontara":  asisten.JadwalBerikutnya(s.LontaraMode, s.LontaraKirimTiap, s.LontaraJadwal, s.LontaraKirimAt, now),
		},
	})
}

// ---------------------------------------------------------------------------
// Pengaturan umum
// ---------------------------------------------------------------------------

type asistenConfigReq struct {
	Aktif                *bool   `json:"aktif"`
	Dijeda               *bool   `json:"dijeda"`
	SrikandiAktif        *bool   `json:"srikandi_aktif"`
	SrikandiAutoDaftar   *bool   `json:"srikandi_auto_daftar"`
	SrikandiInterval     *int    `json:"srikandi_interval"`
	SrikandiAkun         *string `json:"srikandi_akun"`
	SrikandiPasswordAt   *string `json:"srikandi_password_at"` // YYYY-MM-DD, "" = hapus
	SrikandiPasswordHari *int    `json:"srikandi_password_hari"`
	SrikandiMFAHari      *int    `json:"srikandi_mfa_hari"`
	LontaraAktif         *bool   `json:"lontara_aktif"`
	LontaraInterval      *int    `json:"lontara_interval"`
	KopPesan             *string `json:"kop_pesan"`
	MaksItem             *int    `json:"maks_item"`
	JamTenangAktif       *bool   `json:"jam_tenang_aktif"`
	JamTenangMulai       *string `json:"jam_tenang_mulai"`
	JamTenangSelesai     *string `json:"jam_tenang_selesai"`
	NotifInternal        *bool   `json:"notif_internal"`
	AIAktif              *bool   `json:"ai_aktif"`
	AIKey                *string `json:"ai_key"` // "" = hapus, nil = tetap
	AIModel              *string `json:"ai_model"`

	SrikandiMode      *string `json:"srikandi_mode"`
	SrikandiKirimTiap *int    `json:"srikandi_kirim_tiap"`
	SrikandiJadwal    *string `json:"srikandi_jadwal"`
	SrikandiLampiran  *bool   `json:"srikandi_lampiran"`
	LontaraSumber     *string `json:"lontara_sumber"`
	LontaraMode       *string `json:"lontara_mode"`
	LontaraKirimTiap  *int    `json:"lontara_kirim_tiap"`
	LontaraJadwal     *string `json:"lontara_jadwal"`
	LontaraLampiran   *bool   `json:"lontara_lampiran"`
	LontaraMaksFoto   *int    `json:"lontara_maks_foto"`
	LontaraUpdate     *bool   `json:"lontara_update"`
	LontaraUpdateTiap *int    `json:"lontara_update_tiap"`
	// Template: kunci → teks. Teks kosong = kembali ke bawaan.
	Template map[string]string `json:"template"`
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func validJam(s string) bool {
	if len(s) != 5 || s[2] != ':' {
		return false
	}
	h, e1 := strconv.Atoi(s[:2])
	m, e2 := strconv.Atoi(s[3:])
	return e1 == nil && e2 == nil && h >= 0 && h < 24 && m >= 0 && m < 60
}

// UpdateConfig — PUT /asisten/config.
func (h *AsistenHandler) UpdateConfig(c *gin.Context) {
	var r asistenConfigReq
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
	setB("aktif", r.Aktif)
	setB("dijeda", r.Dijeda)
	setB("srikandi_aktif", r.SrikandiAktif)
	setB("srikandi_auto_daftar", r.SrikandiAutoDaftar)
	setB("lontara_aktif", r.LontaraAktif)
	setB("jam_tenang_aktif", r.JamTenangAktif)
	setB("notif_internal", r.NotifInternal)
	setB("ai_aktif", r.AIAktif)
	if r.SrikandiInterval != nil {
		f["srikandi_interval"] = clampInt(*r.SrikandiInterval, 1, 120)
	}
	if r.LontaraInterval != nil {
		f["lontara_interval"] = clampInt(*r.LontaraInterval, 1, 120)
	}
	setB("srikandi_lampiran", r.SrikandiLampiran)
	setB("lontara_lampiran", r.LontaraLampiran)
	setB("lontara_update", r.LontaraUpdate)
	for k, v := range map[string]*string{"srikandi_mode": r.SrikandiMode, "lontara_mode": r.LontaraMode} {
		if v != nil {
			if *v != asisten.ModeLangsung && *v != asisten.ModeBerkala && *v != asisten.ModeJadwal {
				response.BadRequest(c, "Cara kirim tidak dikenal", "pilih langsung, berkala, atau jadwal")
				return
			}
			f[k] = *v
		}
	}
	for k, v := range map[string]*string{"srikandi_jadwal": r.SrikandiJadwal, "lontara_jadwal": r.LontaraJadwal} {
		if v != nil {
			slots, ok := asisten.ParseJadwal(*v)
			if !ok || len(slots) > 12 {
				response.BadRequest(c, "Jam kirim tidak valid", "tulis seperti 07:30, 12:00, 15:30 (maks. 12 jam)")
				return
			}
			parts := make([]string, len(slots))
			for i, m := range slots {
				parts[i] = fmt.Sprintf("%02d:%02d", m/60, m%60)
			}
			f[k] = strings.Join(parts, ",")
		}
	}
	if r.SrikandiKirimTiap != nil {
		f["srikandi_kirim_tiap"] = clampInt(*r.SrikandiKirimTiap, 5, 720)
	}
	if r.LontaraKirimTiap != nil {
		f["lontara_kirim_tiap"] = clampInt(*r.LontaraKirimTiap, 5, 720)
	}
	if r.LontaraMaksFoto != nil {
		f["lontara_maks_foto"] = clampInt(*r.LontaraMaksFoto, 1, 5)
	}
	if r.LontaraUpdateTiap != nil {
		f["lontara_update_tiap"] = clampInt(*r.LontaraUpdateTiap, 2, 240)
	}
	if r.LontaraSumber != nil {
		if *r.LontaraSumber != "tugas" && *r.LontaraSumber != "tiket" {
			response.BadRequest(c, "Sumber Lontara+ tidak dikenal", "pilih tugas atau tiket")
			return
		}
		f["lontara_sumber"] = *r.LontaraSumber
		f["lontara_baseline"] = false // daftar berbeda: catat garis awal baru
	}
	if r.Template != nil {
		cur, _ := h.eng.Setting()
		saved := map[string]string{}
		if cur != nil && cur.Template != "" {
			_ = json.Unmarshal([]byte(cur.Template), &saved)
		}
		for k, v := range r.Template {
			unk, ok := asisten.ValidasiTemplate(k, v)
			if !ok {
				response.BadRequest(c, "Template tidak dikenal: "+k, "")
				return
			}
			if len([]rune(v)) > 2500 {
				response.BadRequest(c, "Template terlalu panjang (maks. 2.500 karakter)", k)
				return
			}
			if len(unk) > 0 {
				response.BadRequest(c, "Isian tidak dikenal: {"+strings.Join(unk, "}, {")+"}", k)
				return
			}
			if strings.TrimSpace(v) == "" || v == asisten.DefaultTemplates[k] {
				delete(saved, k)
			} else {
				saved[k] = v
			}
		}
		b, _ := json.Marshal(saved)
		f["template"] = string(b)
	}
	if r.SrikandiPasswordHari != nil {
		f["srikandi_password_hari"] = clampInt(*r.SrikandiPasswordHari, 1, 365)
	}
	if r.SrikandiMFAHari != nil {
		f["srikandi_mfa_hari"] = clampInt(*r.SrikandiMFAHari, 1, 365)
	}
	if r.MaksItem != nil {
		f["maks_item"] = clampInt(*r.MaksItem, 1, 20)
	}
	if r.SrikandiAkun != nil {
		f["srikandi_akun"] = strings.TrimSpace(*r.SrikandiAkun)
	}
	if r.KopPesan != nil {
		f["kop_pesan"] = strings.TrimSpace(*r.KopPesan)
	}
	if r.SrikandiPasswordAt != nil {
		v := strings.TrimSpace(*r.SrikandiPasswordAt)
		if v == "" {
			f["srikandi_password_at"] = nil
		} else {
			t, err := time.ParseInLocation("2006-01-02", v, time.Local)
			if err != nil || t.After(time.Now().Add(24*time.Hour)) {
				response.BadRequest(c, "Tanggal ganti kata sandi tidak valid", "format YYYY-MM-DD, tidak boleh di masa depan")
				return
			}
			f["srikandi_password_at"] = t
		}
	}
	for k, v := range map[string]*string{"jam_tenang_mulai": r.JamTenangMulai, "jam_tenang_selesai": r.JamTenangSelesai} {
		if v != nil {
			if !validJam(*v) {
				response.BadRequest(c, "Jam tenang tidak valid", "format JJ:MM, mis. 21:00")
				return
			}
			f[k] = *v
		}
	}
	if r.AIModel != nil {
		m := strings.TrimSpace(*r.AIModel)
		if m == "" {
			m = asisten.DefaultAIModel
		}
		for _, ch := range m {
			if !(ch == '-' || ch == '.' || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) {
				response.BadRequest(c, "Nama model AI tidak valid", m)
				return
			}
		}
		f["ai_model"] = m
	}
	if r.AIKey != nil {
		enc, err := h.eng.Box().Seal(strings.TrimSpace(*r.AIKey))
		if err != nil {
			response.InternalServerError(c, "Gagal menyimpan kunci AI", err.Error())
			return
		}
		f["ai_key_enc"] = enc
	}
	if len(f) == 0 {
		response.BadRequest(c, "Tidak ada perubahan", "")
		return
	}
	if err := h.eng.Update(f); err != nil {
		response.InternalServerError(c, "Gagal menyimpan pengaturan", err.Error())
		return
	}
	h.audit(c, model.SumberSistem, "Pengaturan asisten diubah")
	response.OK(c, "Pengaturan tersimpan", nil)
}

// ---------------------------------------------------------------------------
// WhatsApp (diteruskan ke gateway)
// ---------------------------------------------------------------------------

func (h *AsistenHandler) waProxy(c *gin.Context, method, path string, body any, timeout time.Duration) {
	ctx, cancel := h.ctx(c, timeout)
	defer cancel()
	raw, err := h.eng.WA.Call(ctx, method, path, body)
	if err != nil {
		status := http.StatusBadGateway
		if errors.Is(err, asisten.ErrWANotConfigured) {
			status = http.StatusServiceUnavailable
		}
		response.Error(c, status, err.Error(), err.Error())
		return
	}
	response.OK(c, "OK", json.RawMessage(raw))
}

// WAStatus — GET /asisten/wa/status.
func (h *AsistenHandler) WAStatus(c *gin.Context) {
	h.waProxy(c, http.MethodGet, "/status", nil, 8*time.Second)
}

// WAConnect — POST /asisten/wa/connect (mulai penautan QR).
func (h *AsistenHandler) WAConnect(c *gin.Context) {
	h.audit(c, model.SumberSistem, "Penautan WhatsApp dimulai")
	h.waProxy(c, http.MethodPost, "/connect", map[string]any{}, 15*time.Second)
}

// WAPair — POST /asisten/wa/pair {phone} (kode pairing 8 karakter).
func (h *AsistenHandler) WAPair(c *gin.Context) {
	var b struct {
		Phone string `json:"phone"`
	}
	if err := c.ShouldBindJSON(&b); err != nil || strings.TrimSpace(b.Phone) == "" {
		response.BadRequest(c, "Nomor WhatsApp wajib diisi", "")
		return
	}
	h.audit(c, model.SumberSistem, "Kode pairing WhatsApp diminta")
	h.waProxy(c, http.MethodPost, "/pair", b, 40*time.Second)
}

// WALogout — POST /asisten/wa/logout.
func (h *AsistenHandler) WALogout(c *gin.Context) {
	h.audit(c, model.SumberSistem, "WhatsApp diputus")
	h.waProxy(c, http.MethodPost, "/logout", map[string]any{}, 20*time.Second)
}

// WAGroups — GET /asisten/wa/groups?refresh=1.
func (h *AsistenHandler) WAGroups(c *gin.Context) {
	path := "/groups"
	if c.Query("refresh") == "1" {
		path += "?refresh=1"
	}
	h.waProxy(c, http.MethodGet, path, nil, 30*time.Second)
}

// ---------------------------------------------------------------------------
// Penerima
// ---------------------------------------------------------------------------

type penerimaReq struct {
	Nama   string   `json:"nama"`
	Jenis  string   `json:"jenis"`
	Tujuan string   `json:"tujuan"` // kosong saat ubah = tetap
	Sumber []string `json:"sumber"`
	Aktif  *bool    `json:"aktif"`
}

func normalisasiNomor(raw string) (string, bool) {
	var b strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	d := b.String()
	switch {
	case strings.HasPrefix(d, "00"):
		d = d[2:]
	case strings.HasPrefix(d, "0"):
		d = "62" + d[1:]
	case strings.HasPrefix(d, "8"):
		d = "62" + d
	}
	return d, len(d) >= 10 && len(d) <= 15 && d[0] != '0'
}

func normalisasiGrup(raw string) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(raw))
	id, ok := strings.CutSuffix(s, "@g.us")
	if !ok || len(id) < 10 || len(id) > 40 {
		return "", false
	}
	for _, r := range id {
		if (r < '0' || r > '9') && r != '-' {
			return "", false
		}
	}
	return s, true
}

func (r *penerimaReq) validasi(baru bool) (string, error) {
	r.Nama = strings.TrimSpace(r.Nama)
	if r.Nama == "" || len([]rune(r.Nama)) > 120 {
		return "", errors.New("nama penerima wajib diisi (maks. 120 karakter)")
	}
	if r.Jenis != "pribadi" && r.Jenis != "grup" {
		return "", errors.New("jenis penerima harus 'pribadi' atau 'grup'")
	}
	valid := map[string]bool{model.SumberSrikandi: true, model.SumberLontara: true, model.SumberSistem: true}
	sumber := []string{}
	seen := map[string]bool{}
	for _, s := range r.Sumber {
		if valid[s] && !seen[s] {
			sumber = append(sumber, s)
			seen[s] = true
		}
	}
	if len(sumber) == 0 {
		return "", errors.New("pilih minimal satu jenis kabar")
	}
	r.Sumber = sumber
	tujuan := strings.TrimSpace(r.Tujuan)
	if tujuan == "" {
		if baru {
			return "", errors.New("nomor atau grup tujuan wajib diisi")
		}
		return "", nil
	}
	if r.Jenis == "grup" {
		g, ok := normalisasiGrup(tujuan)
		if !ok {
			return "", errors.New("ID grup tidak valid. Pilih grup dari daftar")
		}
		return g, nil
	}
	p, ok := normalisasiNomor(tujuan)
	if !ok {
		return "", errors.New("nomor WhatsApp tidak valid. Contoh: 0812 3456 7890")
	}
	return p, nil
}

// CreatePenerima — POST /asisten/penerima.
func (h *AsistenHandler) CreatePenerima(c *gin.Context) {
	var r penerimaReq
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	tujuan, err := r.validasi(true)
	if err != nil {
		response.BadRequest(c, err.Error(), "")
		return
	}
	var n int64
	h.db.Model(&model.AsistenPenerima{}).Where("tujuan = ?", tujuan).Count(&n)
	if n > 0 {
		response.Conflict(c, "Tujuan ini sudah terdaftar sebagai penerima", "")
		return
	}
	p := model.AsistenPenerima{Nama: r.Nama, Jenis: r.Jenis, Tujuan: tujuan, Sumber: r.Sumber, Aktif: r.Aktif == nil || *r.Aktif}
	if err := h.db.Create(&p).Error; err != nil {
		response.InternalServerError(c, "Gagal menambah penerima", err.Error())
		return
	}
	h.audit(c, model.SumberSistem, "Penerima ditambahkan: "+p.Nama)
	response.Created(c, "Penerima ditambahkan", penerimaView{AsistenPenerima: p, TujuanSamar: samarkan(p.Jenis, p.Tujuan)})
}

// UpdatePenerima — PUT /asisten/penerima/:id.
func (h *AsistenHandler) UpdatePenerima(c *gin.Context) {
	var p model.AsistenPenerima
	if err := h.db.First(&p, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Penerima tidak ditemukan")
		return
	}
	var r penerimaReq
	if err := c.ShouldBindJSON(&r); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	if r.Jenis == "" {
		r.Jenis = p.Jenis
	}
	if r.Jenis != p.Jenis && strings.TrimSpace(r.Tujuan) == "" {
		response.BadRequest(c, "Isi tujuan baru saat mengganti jenis penerima", "")
		return
	}
	tujuan, err := r.validasi(false)
	if err != nil {
		response.BadRequest(c, err.Error(), "")
		return
	}
	// Updates dengan map melewati serializer JSON GORM — sumber ditulis sebagai JSON.
	b, _ := json.Marshal(r.Sumber)
	f := map[string]any{"nama": r.Nama, "jenis": r.Jenis, "sumber": string(b)}
	if tujuan != "" {
		var n int64
		h.db.Model(&model.AsistenPenerima{}).Where("tujuan = ? AND id <> ?", tujuan, p.ID).Count(&n)
		if n > 0 {
			response.Conflict(c, "Tujuan ini sudah terdaftar sebagai penerima lain", "")
			return
		}
		f["tujuan"] = tujuan
	}
	if r.Aktif != nil {
		f["aktif"] = *r.Aktif
	}
	if err := h.db.Model(&p).Updates(f).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan penerima", err.Error())
		return
	}
	response.OK(c, "Penerima tersimpan", nil)
}

// DeletePenerima — DELETE /asisten/penerima/:id.
func (h *AsistenHandler) DeletePenerima(c *gin.Context) {
	var p model.AsistenPenerima
	if err := h.db.First(&p, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Penerima tidak ditemukan")
		return
	}
	h.db.Delete(&p)
	h.audit(c, model.SumberSistem, "Penerima dihapus: "+p.Nama)
	response.OK(c, "Penerima dihapus", nil)
}

// TestPenerima — POST /asisten/penerima/:id/uji: kirim pesan uji.
func (h *AsistenHandler) TestPenerima(c *gin.Context) {
	var p model.AsistenPenerima
	if err := h.db.First(&p, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Penerima tidak ditemukan")
		return
	}
	ctx, cancel := h.ctx(c, 15*time.Second)
	defer cancel()
	if !h.eng.WA.Connected(ctx) {
		response.BadRequest(c, "WhatsApp asisten belum tersambung. Tautkan dulu di tab WhatsApp.", "")
		return
	}
	text := "*Uji Asisten SILITA*\n_" + asisten.Waktu(time.Now()) + "_\n\nPesan ini menandakan " + p.Nama +
		" sudah terhubung dengan Asisten Notifikasi SILITA. Kabar surat masuk Srikandi dan aduan Lontara+ akan dikirim ke sini."
	r, err := h.eng.WA.Send(ctx, []string{p.Tujuan}, text, "uji:"+strconv.FormatInt(time.Now().Unix()/60, 10))
	if err != nil {
		response.Error(c, http.StatusBadGateway, err.Error(), err.Error())
		return
	}
	h.eng.Log(model.SumberSistem, "uji", "ok", "Pesan uji diantrekan ke "+p.Nama)
	response.OK(c, "Pesan uji diantrekan (terkirim dalam beberapa detik)", r)
}

// ---------------------------------------------------------------------------
// Srikandi
// ---------------------------------------------------------------------------

// SrikandiSambung — POST /asisten/srikandi/sambung {kode, akun}.
func (h *AsistenHandler) SrikandiSambung(c *gin.Context) {
	var b struct {
		Kode string `json:"kode"`
		Akun string `json:"akun"`
	}
	if err := c.ShouldBindJSON(&b); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	k, err := asisten.ParseKodeSambung(b.Kode)
	if err != nil {
		response.BadRequest(c, err.Error(), "")
		return
	}
	box := h.eng.Box()
	tok, err1 := box.Seal(k.Token)
	pj, _ := json.Marshal(k.Param)
	par, err2 := box.Seal(string(pj))
	if err1 != nil || err2 != nil {
		response.InternalServerError(c, "Gagal menyimpan sesi", "enkripsi gagal")
		return
	}
	akun := strings.TrimSpace(b.Akun)
	if akun == "" {
		akun = k.Nama
	}
	now := time.Now()
	f := map[string]any{
		"srikandi_token_enc": tok, "srikandi_param_enc": par, "srikandi_tersambung_at": now,
		"srikandi_status": model.KoneksiOK, "srikandi_pesan": "Baru disambungkan", "srikandi_cek_at": nil,
	}
	if akun != "" {
		f["srikandi_akun"] = akun
	}
	if err := h.eng.Update(f); err != nil {
		response.InternalServerError(c, "Gagal menyimpan sesi", err.Error())
		return
	}
	h.audit(c, model.SumberSrikandi, "Sesi Srikandi disambungkan")
	ctx, cancel := h.ctx(c, 70*time.Second)
	defer cancel()
	hasil := h.eng.PeriksaSrikandi(ctx)
	if hasil.Galat != "" {
		response.BadRequest(c, "Sesi tersimpan, tetapi Srikandi menolak: "+hasil.Galat, hasil.Galat)
		return
	}
	response.OK(c, "Srikandi tersambung", hasil)
}

// SrikandiPutus — POST /asisten/srikandi/putus.
func (h *AsistenHandler) SrikandiPutus(c *gin.Context) {
	if err := h.eng.Update(map[string]any{
		"srikandi_token_enc": "", "srikandi_param_enc": "", "srikandi_tersambung_at": nil,
		"srikandi_status": model.KoneksiMati, "srikandi_pesan": "Diputus oleh admin",
	}); err != nil {
		response.InternalServerError(c, "Gagal memutus", err.Error())
		return
	}
	h.audit(c, model.SumberSrikandi, "Sesi Srikandi diputus")
	response.OK(c, "Sesi Srikandi dihapus dari SILITA", nil)
}

// SrikandiPeriksa — POST /asisten/srikandi/periksa.
func (h *AsistenHandler) SrikandiPeriksa(c *gin.Context) {
	ctx, cancel := h.ctx(c, 70*time.Second)
	defer cancel()
	hasil := h.eng.PeriksaSrikandi(ctx)
	if hasil.Galat != "" {
		response.BadRequest(c, hasil.Galat, hasil.Galat)
		return
	}
	response.OK(c, "Pemeriksaan selesai", hasil)
}

// ---------------------------------------------------------------------------
// Lontara+
// ---------------------------------------------------------------------------

// LontaraAkun — PUT /asisten/lontara {url, email, sandi, kecamatan, kolom}.
func (h *AsistenHandler) LontaraAkun(c *gin.Context) {
	var b struct {
		URL       string          `json:"url"`
		Email     string          `json:"email"`
		Sandi     string          `json:"sandi"` // kosong = tetap
		Kecamatan string          `json:"kecamatan"`
		Kolom     json.RawMessage `json:"kolom"` // null = tetap; {} = bawaan
	}
	if err := c.ShouldBindJSON(&b); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	u := strings.TrimRight(strings.TrimSpace(b.URL), "/")
	if u == "" {
		u = asisten.DefaultLontaraURL
	}
	if !strings.HasPrefix(u, "https://") {
		response.BadRequest(c, "Alamat Lontara+ harus diawali https://", "")
		return
	}
	email := strings.TrimSpace(b.Email)
	if email == "" || !strings.Contains(email, "@") {
		response.BadRequest(c, "Email akun Lontara+ wajib diisi", "")
		return
	}
	kec := strings.TrimSpace(b.Kecamatan)
	if kec == "" {
		kec = "Tamalanrea"
	}
	s, _ := h.eng.Setting()
	f := map[string]any{"lontara_url": u, "lontara_email": email, "lontara_kecamatan": kec,
		"lontara_status": model.KoneksiOK, "lontara_pesan": "Akun disimpan", "lontara_cek_at": nil}
	if s != nil && (s.LontaraEmail != email || s.LontaraURL != u) {
		f["lontara_cookie_enc"] = ""  // akun lain → sesi lama tidak berlaku
		f["lontara_baseline"] = false // daftar tugas akun lain: catat garis awal baru
	}
	if strings.TrimSpace(b.Sandi) != "" {
		enc, err := h.eng.Box().Seal(b.Sandi)
		if err != nil {
			response.InternalServerError(c, "Gagal menyimpan kata sandi", err.Error())
			return
		}
		f["lontara_sandi_enc"] = enc
		f["lontara_cookie_enc"] = ""
	} else if s == nil || s.LontaraSandiEnc == "" {
		response.BadRequest(c, "Kata sandi Lontara+ wajib diisi", "")
		return
	}
	if len(b.Kolom) > 0 && string(b.Kolom) != "null" {
		var k asisten.LontaraKolom
		if string(b.Kolom) == "{}" {
			f["lontara_kolom"] = ""
		} else if err := json.Unmarshal(b.Kolom, &k); err != nil {
			response.BadRequest(c, "Peta kolom tidak valid", err.Error())
			return
		} else {
			kb, _ := json.Marshal(k)
			f["lontara_kolom"] = string(kb)
		}
	}
	if err := h.eng.Update(f); err != nil {
		response.InternalServerError(c, "Gagal menyimpan akun", err.Error())
		return
	}
	h.audit(c, model.SumberLontara, "Akun Lontara+ disimpan")
	ctx, cancel := h.ctx(c, 100*time.Second)
	defer cancel()
	hasil := h.eng.PeriksaLontara(ctx)
	if hasil.Galat != "" {
		response.BadRequest(c, "Akun tersimpan, tetapi pemeriksaan gagal: "+hasil.Galat, hasil.Galat)
		return
	}
	response.OK(c, "Lontara+ tersambung", hasil)
}

// LontaraPeriksa — POST /asisten/lontara/periksa.
func (h *AsistenHandler) LontaraPeriksa(c *gin.Context) {
	ctx, cancel := h.ctx(c, 100*time.Second)
	defer cancel()
	hasil := h.eng.PeriksaLontara(ctx)
	if hasil.Galat != "" {
		response.BadRequest(c, hasil.Galat, hasil.Galat)
		return
	}
	response.OK(c, "Pemeriksaan selesai", hasil)
}

// LontaraTiket — GET /asisten/lontara/tiket?limit=: tiket yang sedang dipantau.
func (h *AsistenHandler) LontaraTiket(c *gin.Context) {
	list, err := h.eng.LontaraTiket(atoiDefault(c.Query("limit"), 50))
	if err != nil {
		response.InternalServerError(c, "Gagal memuat tiket Lontara+", err.Error())
		return
	}
	response.OK(c, "Tiket Lontara+ terpantau", list)
}

// LontaraPutus — POST /asisten/lontara/putus.
func (h *AsistenHandler) LontaraPutus(c *gin.Context) {
	if err := h.eng.Update(map[string]any{"lontara_sandi_enc": "", "lontara_cookie_enc": "",
		"lontara_status": model.KoneksiMati, "lontara_pesan": "Akun dihapus oleh admin", "lontara_aktif": false}); err != nil {
		response.InternalServerError(c, "Gagal menghapus akun", err.Error())
		return
	}
	h.audit(c, model.SumberLontara, "Akun Lontara+ dihapus")
	response.OK(c, "Kata sandi & sesi Lontara+ dihapus dari SILITA", nil)
}

// ---------------------------------------------------------------------------
// Kirim, pratinjau, riwayat
// ---------------------------------------------------------------------------

// KirimSekarang — POST /asisten/kirim (abaikan jam tenang).
func (h *AsistenHandler) KirimSekarang(c *gin.Context) {
	ctx, cancel := h.ctx(c, 60*time.Second)
	defer cancel()
	n, err := h.eng.Kirim(ctx, true)
	if err != nil {
		response.BadRequest(c, err.Error(), err.Error())
		return
	}
	if n == 0 {
		response.OK(c, "Tidak ada kabar tertunda", gin.H{"terkirim": 0})
		return
	}
	response.OK(c, "Kabar tertunda dikirim", gin.H{"terkirim": n})
}

// Pratinjau — POST /asisten/pratinjau {sumber, bentuk, template}: susunan
// pesan dari kabar terakhir (atau contoh), memakai template draf bila dikirim.
// Tidak mengirim apa pun.
func (h *AsistenHandler) Pratinjau(c *gin.Context) {
	var b struct {
		Sumber   string            `json:"sumber"`
		Bentuk   string            `json:"bentuk"` // satuan | gabungan | update
		Template map[string]string `json:"template"`
	}
	if err := c.ShouldBindJSON(&b); err != nil {
		response.BadRequest(c, "Data tidak valid", err.Error())
		return
	}
	if b.Sumber != model.SumberSrikandi && b.Sumber != model.SumberLontara {
		response.BadRequest(c, "Sumber harus srikandi atau lontara", "")
		return
	}
	s, err := h.eng.Setting()
	if err != nil {
		response.InternalServerError(c, "Gagal memuat pengaturan", err.Error())
		return
	}
	tpl := h.eng.Template(s)
	for k, v := range b.Template {
		if _, ok := asisten.DefaultTemplates[k]; ok && strings.TrimSpace(v) != "" {
			tpl[k] = v
		}
	}
	var kabar []model.AsistenKabar
	h.db.Where("sumber = ?", b.Sumber).Order("id DESC").Limit(4).Find(&kabar)
	now := time.Now()
	contoh := len(kabar) == 0
	lampiran := ""
	var text string
	if b.Sumber == model.SumberSrikandi {
		var list []asisten.Naskah
		for _, k := range kabar {
			var n asisten.Naskah
			if json.Unmarshal([]byte(k.Data), &n) == nil {
				list = append(list, n)
			}
		}
		if contoh {
			list = []asisten.Naskah{
				{ID: "c1", Hal: "Undangan Rapat Koordinasi Persiapan Natal dan Tahun Baru", Instansi: "BAGIAN PEMERINTAHAN SETDA KOTA MAKASSAR", Nomor: "005/123/Pem/XII/2026", Tanggal: now.Format("2006-01-02"), Urgensi: "Segera"},
				{ID: "c2", Hal: "Permohonan Data Penduduk Rentan", Instansi: "DINAS SOSIAL KOTA MAKASSAR", Nomor: "400/88/Dinsos/XII/2026", Tanggal: now.Format("2006-01-02")},
			}
		}
		tautan := h.eng.TautanSuratMasuk()
		if b.Bentuk == "gabungan" {
			text = asisten.PesanSrikandiGabungan(tpl, s.KopPesan, list, s.MaksItem, "", tautan, now)
		} else {
			text = asisten.PesanSrikandiSatuan(tpl, s.KopPesan, list[0], tautan, now)
		}
		if s.SrikandiLampiran {
			lampiran = "Berkas PDF surat ikut dilampirkan (kecuali naskah Rahasia/Terbatas)."
		}
	} else {
		var list []asisten.AduanKabar
		for _, k := range kabar {
			var a asisten.AduanKabar
			if json.Unmarshal([]byte(k.Data), &a) == nil {
				if a.Jenis == "" {
					a.Jenis = k.Jenis
				}
				list = append(list, a)
			}
		}
		if contoh {
			list = []asisten.AduanKabar{
				{Jenis: "baru", ID: "35800", Judul: "Sampah belum diangkut tiga hari", Kategori: "Persampahan", Kelurahan: "Tamalanrea Indah", Status: "Terbuka", Tanggal: now.Format("02/01/2006 15:04:05"), Lokasi: "-5.1379,119.4750", Tautan: asisten.DefaultLontaraURL + "/admin/tickets/ticket/35800", Lampiran: []asisten.Lampiran{{ID: "1"}, {ID: "2"}}},
				{Jenis: "update", ID: "35460", Judul: "Perbaikan jalanan", Kelurahan: "Kapasa", StatusLama: "Dalam Proses", Status: "Terjawab", Balasan: &asisten.Balasan{Penulis: "Disperkim - Petugas", Isi: "Sudah ditinjau ke lokasi, perbaikan dijadwalkan pekan depan."}, Tautan: asisten.DefaultLontaraURL + "/admin/tickets/ticket/35460", Lampiran: []asisten.Lampiran{{ID: "3"}}},
			}
		}
		pick := list[0]
		for _, a := range list {
			if (b.Bentuk == "update") == (a.Jenis == "update") {
				pick = a
				break
			}
		}
		if b.Bentuk == "update" && pick.Jenis != "update" {
			pick.Jenis, pick.StatusLama, pick.Status = "update", pick.Status, "Terjawab"
			pick.Balasan = &asisten.Balasan{Penulis: "Petugas", Isi: "(contoh balasan petugas)"}
		}
		foto := min(len(pick.Lampiran), s.LontaraMaksFoto)
		if !s.LontaraLampiran {
			foto = 0
		}
		if b.Bentuk == "gabungan" {
			text = asisten.PesanLontaraGabungan(tpl, s.KopPesan, list, s.MaksItem, "", now)
		} else {
			text = asisten.PesanLontaraSatuan(tpl, s.KopPesan, pick, foto, now)
		}
		if s.LontaraLampiran {
			lampiran = fmt.Sprintf("Foto aduan ikut dikirim (maks. %d per kabar) sesudah pesan ini.", s.LontaraMaksFoto)
		}
	}
	response.OK(c, "OK", gin.H{"teks": text, "contoh": contoh, "lampiran": lampiran})
}

// Riwayat — GET /asisten/log?sumber=&limit=.
func (h *AsistenHandler) Riwayat(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "60"))
	limit = clampInt(limit, 1, 300)
	q := h.db.Order("id DESC").Limit(limit)
	if s := c.Query("sumber"); s != "" {
		q = q.Where("sumber = ?", s)
	}
	var list []model.AsistenLog
	q.Find(&list)
	response.OK(c, "OK", list)
}

// Kabar — GET /asisten/kabar?sumber=: kabar terakhir (baru & pembaruan).
func (h *AsistenHandler) Kabar(c *gin.Context) {
	q := h.db.Order("id DESC").Limit(50)
	if s := c.Query("sumber"); s != "" {
		q = q.Where("sumber = ?", s)
	}
	var list []model.AsistenKabar
	q.Find(&list)
	response.OK(c, "OK", list)
}
