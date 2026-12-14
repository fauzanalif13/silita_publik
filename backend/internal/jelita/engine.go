package jelita

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"hash/fnv"
	"log"
	"math/big"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/tamalanreakec/silita-backend/internal/asisten"
	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ============================================================================
// Engine JELITA — menghubungkan mesin pencocokan murni dengan database,
// gateway WhatsApp, dan AI. Pemrosesan pesan berjalan di latar agar webhook
// gateway cepat dijawab dan tidak menahan antrean WhatsApp.
// ============================================================================

const (
	inboundBuffer = 256
	maxBubbles    = 6
	logSimpan     = 500
)

// ErrBusy dikembalikan bila antrean pemrosesan penuh.
var ErrBusy = errors.New("antrean JELITA penuh, coba lagi")

// ErrLoginDisabled: login WhatsApp belum diaktifkan/dikonfigurasi.
var ErrLoginDisabled = errors.New("login dengan WhatsApp belum diaktifkan")

// ErrTooMany: terlalu sering meminta kode.
var ErrTooMany = errors.New("terlalu banyak permintaan kode, coba lagi nanti")

// ErrInvalidCode: kode salah/kedaluwarsa (sengaja generik).
var ErrInvalidCode = errors.New("kode tidak valid atau sudah kedaluwarsa")

// Engine adalah mesin JELITA.
type Engine struct {
	db  *gorm.DB
	box *asisten.Box
	WA  *asisten.WA

	loginSecret []byte
	inbound     chan Incoming
	matcher     atomic.Pointer[Matcher]

	kbMu    sync.Mutex // serialisasi suntingan basis pengetahuan
	logMu   sync.Mutex
	now     func() time.Time
	started atomic.Bool
}

// Box mengembalikan pengenkripsi (dipakai handler untuk menyimpan kunci API).
func (e *Engine) Box() *asisten.Box { return e.box }

// NewEngine membuat engine. loginSecret dipakai untuk HMAC kode OTP login.
func NewEngine(db *gorm.DB, box *asisten.Box, wa *asisten.WA, loginSecret string) *Engine {
	if loginSecret == "" {
		loginSecret = "silita-jelita-login"
	}
	return &Engine{
		db:          db,
		box:         box,
		WA:          wa,
		loginSecret: []byte(loginSecret),
		inbound:     make(chan Incoming, inboundBuffer),
		now:         time.Now,
	}
}

// SetClock mengganti sumber waktu (untuk pengujian).
func (e *Engine) SetClock(fn func() time.Time) {
	if fn != nil {
		e.now = fn
	}
}

// Start menyiapkan data awal dan menjalankan pekerja pemrosesan pesan.
func (e *Engine) Start(ctx context.Context) {
	if e.started.Swap(true) {
		return
	}
	if err := e.Ensure(); err != nil {
		log.Printf("[SILITA][jelita] gagal menyiapkan data awal: %v", err)
	}
	go e.bersihkan(ctx)
	// Dua pekerja: cukup untuk volume kecamatan; pesan per chat tetap
	// diserialisasi oleh kunci shard di process().
	for i := 0; i < 2; i++ {
		go func() {
			for {
				select {
				case <-ctx.Done():
					return
				case in := <-e.inbound:
					e.process(ctx, in)
				}
			}
		}()
	}
}

// bersihkan memangkas data lama agar tabel percakapan tidak tumbuh selamanya.
// Riwayat pesan disimpan 180 hari; chat tanpa aktivitas 1 tahun dihapus; kode
// login kedaluwarsa lebih dari 7 hari dibuang.
func (e *Engine) bersihkan(ctx context.Context) {
	purge := func() {
		now := e.now()
		if err := e.db.Where("created_at < ?", now.AddDate(0, 0, -180)).Delete(&model.JelitaMessage{}).Error; err != nil {
			log.Printf("[SILITA][jelita] bersihkan pesan: %v", err)
		}
		if err := e.db.Where("last_message_at < ?", now.AddDate(-1, 0, 0)).Delete(&model.JelitaChat{}).Error; err != nil {
			log.Printf("[SILITA][jelita] bersihkan chat: %v", err)
		}
		if err := e.db.Where("expires_at < ?", now.AddDate(0, 0, -7)).Delete(&model.WALoginChallenge{}).Error; err != nil {
			log.Printf("[SILITA][jelita] bersihkan kode login: %v", err)
		}
	}
	purge()
	t := time.NewTicker(24 * time.Hour)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			purge()
		}
	}
}

// Enqueue menaruh pesan masuk ke antrean pemrosesan tanpa menunggu balasan.
func (e *Engine) Enqueue(in Incoming) error {
	if onlyDigits(in.ChatID) == "" && onlyDigits(in.Phone) == "" {
		return errors.New("chatId kosong")
	}
	select {
	case e.inbound <- in:
		return nil
	default:
		return ErrBusy
	}
}

// Ensure membuat baris konfigurasi & basis pengetahuan bawaan bila belum ada.
func (e *Engine) Ensure() error {
	kb, err := DefaultKB()
	if err != nil {
		return err
	}
	var row model.JelitaKB
	if err := e.db.First(&row, 1).Error; errors.Is(err, gorm.ErrRecordNotFound) {
		b, _ := json.Marshal(kb)
		row = model.JelitaKB{ID: 1, Data: model.JSONValue(b)}
		if err := e.db.Create(&row).Error; err != nil {
			return err
		}
	} else if err != nil {
		return err
	}

	d := DefaultSetting(kb)
	var s model.JelitaSetting
	if err := e.db.First(&s, 1).Error; errors.Is(err, gorm.ErrRecordNotFound) {
		if err := e.db.Create(&d).Error; err != nil {
			return err
		}
	} else if err != nil {
		return err
	} else if f := NormalisasiSetting(&s, d); len(f) > 0 {
		if err := e.db.Model(&model.JelitaSetting{}).Where("id = ?", 1).Updates(f).Error; err != nil {
			return err
		}
	}
	e.matcher.Store(nil)
	return nil
}

// Setting membaca konfigurasi tunggal (membuat bila belum ada).
func (e *Engine) Setting() (*model.JelitaSetting, error) {
	var s model.JelitaSetting
	if err := e.db.First(&s, 1).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			if err := e.Ensure(); err != nil {
				return nil, err
			}
			if err := e.db.First(&s, 1).Error; err != nil {
				return nil, err
			}
		} else {
			return nil, err
		}
	}
	return &s, nil
}

// KB membaca basis pengetahuan.
func (e *Engine) KB() (*KB, error) {
	var row model.JelitaKB
	if err := e.db.First(&row, 1).Error; err != nil {
		return nil, err
	}
	var kb KB
	if err := json.Unmarshal(row.Data, &kb); err != nil {
		return nil, fmt.Errorf("basis pengetahuan rusak: %w", err)
	}
	return &kb, nil
}

// Matcher mengembalikan matcher yang sudah memakai konfigurasi terbaru.
func (e *Engine) Matcher() (*Matcher, error) {
	if m := e.matcher.Load(); m != nil {
		return m, nil
	}
	kb, err := e.KB()
	if err != nil {
		return nil, err
	}
	s, err := e.Setting()
	if err != nil {
		return nil, err
	}
	TerapkanSetting(kb, s)
	m := NewMatcher(kb)
	e.matcher.Store(m)
	return m, nil
}

func (e *Engine) invalidate() { e.matcher.Store(nil) }

// SaveKB memvalidasi lalu menyimpan seluruh basis pengetahuan.
func (e *Engine) SaveKB(kb *KB) error {
	if errs := CheckKB(kb); len(errs) > 0 {
		return errors.New(strings.Join(errs, "; "))
	}
	b, err := json.Marshal(kb)
	if err != nil {
		return err
	}
	if err := e.db.Model(&model.JelitaKB{}).Where("id = ?", 1).
		Updates(map[string]any{"data": model.JSONValue(b), "updated_at": e.now()}).Error; err != nil {
		return err
	}
	e.invalidate()
	return nil
}

// MutateKB menjalankan perubahan atomik pada basis pengetahuan.
func (e *Engine) MutateKB(fn func(*KB) error) error {
	e.kbMu.Lock()
	defer e.kbMu.Unlock()
	kb, err := e.KB()
	if err != nil {
		return err
	}
	if kb.Topik == nil {
		kb.Topik = map[string]Topik{}
	}
	if kb.Menu == nil {
		kb.Menu = map[string]Menu{}
	}
	if err := fn(kb); err != nil {
		return err
	}
	return e.SaveKB(kb)
}

// UpdateSetting menyimpan sebagian kolom konfigurasi.
func (e *Engine) UpdateSetting(fields map[string]any) error {
	if len(fields) == 0 {
		return errors.New("tidak ada perubahan")
	}
	if _, err := e.Setting(); err != nil {
		return err
	}
	if err := e.db.Model(&model.JelitaSetting{}).Where("id = ?", 1).Updates(fields).Error; err != nil {
		return err
	}
	e.invalidate()
	return nil
}

// Log mencatat aktivitas JELITA dan memangkas baris lama.
func (e *Engine) Log(jenis, status, ringkasan string) {
	ringkasan = Trim(ringkasan, 390)
	e.logMu.Lock()
	defer e.logMu.Unlock()
	if err := e.db.Create(&model.JelitaLog{Waktu: e.now(), Jenis: jenis, Status: status, Ringkasan: ringkasan}).Error; err != nil {
		log.Printf("[SILITA][jelita] gagal menulis log: %v", err)
		return
	}
	e.db.Exec(`DELETE FROM silita_jelita_log WHERE id IN (
		SELECT id FROM silita_jelita_log ORDER BY id DESC OFFSET ?)`, logSimpan)
}

// RecentLogs mengambil log terbaru.
func (e *Engine) RecentLogs(limit int) ([]model.JelitaLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var out []model.JelitaLog
	err := e.db.Order("id DESC").Limit(limit).Find(&out).Error
	return out, err
}

/* ---------------------------------------------------------------------------
 * Pemrosesan pesan
 * ------------------------------------------------------------------------- */

var chatLockShards [64]sync.Mutex

func chatLock(chatID string) *sync.Mutex {
	h := fnv.New32a()
	_, _ = h.Write([]byte(chatID))
	return &chatLockShards[h.Sum32()%uint32(len(chatLockShards))]
}

func (e *Engine) process(ctx context.Context, in Incoming) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("[SILITA][jelita] panik dipulihkan: %v", r)
		}
	}()
	in.ChatID = onlyDigits(in.ChatID)
	if in.ChatID == "" {
		in.ChatID = onlyDigits(in.Phone)
	}
	if in.ChatID == "" {
		return
	}
	if in.Phone == "" {
		in.Phone = in.ChatID
	}
	now := e.now()

	s, err := e.Setting()
	if err != nil {
		log.Printf("[SILITA][jelita] setting: %v", err)
		return
	}
	chat, err := e.chatFor(in, now)
	if err != nil {
		log.Printf("[SILITA][jelita] chat: %v", err)
		return
	}

	mu := chatLock(in.ChatID)
	mu.Lock()
	defer mu.Unlock()
	// Muat ulang di dalam kunci: pekerja lain mungkin baru mengubah mode/state.
	if err := e.db.First(chat, chat.ID).Error; err != nil {
		return
	}

	// Catat pesan masuk lebih dulu; indeks unik wa_id mencegah balasan ganda
	// saat gateway mengirim ulang webhook.
	waid := strings.TrimSpace(in.MsgID)
	if waid == "" {
		sum := sha256.Sum256([]byte(fmt.Sprintf("%s|%s|%d", in.ChatID, in.Text, in.Timestamp)))
		waid = "gen:" + hex.EncodeToString(sum[:12])
	}
	if len(waid) > 120 {
		waid = waid[:120]
	}
	msg := model.JelitaMessage{
		ChatID: in.ChatID, WAID: waid, Direction: model.JelitaArahMasuk,
		Text: Trim(in.Text, 4000), CreatedAt: now,
	}
	res := e.db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "wa_id"}}, DoNothing: true}).Create(&msg)
	if res.Error != nil {
		log.Printf("[SILITA][jelita] simpan pesan masuk: %v", res.Error)
		return
	}
	if res.RowsAffected == 0 {
		return // duplikat
	}

	// Chat terakhir tetap diperbarui walau bot nonaktif/petugas.
	baseUpdates := map[string]any{
		"last_message":    Trim(in.Text, 300),
		"last_message_at": now,
		"push_name":       Trim(in.PushName, 120),
	}
	if in.PushName != "" {
		baseUpdates["push_name"] = Trim(in.PushName, 120)
	}
	if !s.Aktif {
		e.db.Model(chat).Updates(baseUpdates)
		_ = e.db.Model(&msg).Updates(map[string]any{"intent": "bot_nonaktif", "action": ActionDiam, "sumber": model.JelitaSumberSistem}).Error
		return
	}

	m, err := e.Matcher()
	if err != nil {
		log.Printf("[SILITA][jelita] matcher: %v", err)
		e.db.Model(chat).Updates(baseUpdates)
		e.Log("galat", "gagal", "Basis pengetahuan tidak bisa dimuat: "+err.Error())
		return
	}
	var st State
	if chat.State != "" {
		_ = json.Unmarshal([]byte(chat.State), &st)
	}
	result := m.Respond(&st, in, chat.Mode, now)

	sumber := model.JelitaSumberKB
	modelAI := ""
	if e.pakaiAI(s, in, result) {
		if answer, provider, err := e.answerAI(ctx, s, m, in, chat.ChatID, waid, now); err != nil {
			e.Log("ai", "gagal", "AI gagal: "+err.Error())
		} else if strings.TrimSpace(answer) != "" {
			result = Result{
				Action: ActionBalas, Intent: "ai", Bubbles: []string{answer},
				Debug: result.Debug,
			}
			sumber, modelAI = model.JelitaSumberAI, provider
		}
	}

	switch result.Action {
	case ActionTeruskanAdmin:
		chat.Mode = model.JelitaChatPetugas
		baseUpdates["mode"] = model.JelitaChatPetugas
		e.Log("masuk", "info", "Percakapan diteruskan ke petugas: "+maskChat(in.ChatID))
	case ActionAktifkanBot:
		chat.Mode = model.JelitaChatBot
		baseUpdates["mode"] = model.JelitaChatBot
	}

	// Kirim balasan (maksimal 6 gelembung agar tidak membanjiri chat).
	terkirim := 0
	var lastErr string
	if len(result.Bubbles) > 0 {
		if !e.WA.Enabled() {
			lastErr = "Gateway WhatsApp belum dikonfigurasi"
			e.Log("balas", "gagal", lastErr)
		} else if chat.Mode == model.JelitaChatPetugas && result.Intent != "petugas" && result.Intent != "aktifkan_bot" {
			// Mode petugas: bot diam. Respond sudah menangani ini; pengaman ganda.
		} else {
			for i, bubble := range result.Bubbles {
				if i >= maxBubbles {
					break
				}
				if strings.TrimSpace(bubble) == "" {
					continue
				}
				key := fmt.Sprintf("jelita:%s:%d", waid, i)
				sctx, cancel := context.WithTimeout(ctx, 90*time.Second)
				_, err := e.WA.Send(sctx, []string{in.ChatID}, bubble, key)
				cancel()
				rec := model.JelitaMessage{
					ChatID: in.ChatID, WAID: "out:" + key, Direction: model.JelitaArahKeluar,
					Text: Trim(bubble, 4000), Intent: result.Intent, Action: result.Action,
					Sumber: sumber, Model: modelAI, CreatedAt: e.now(),
				}
				if err != nil {
					lastErr = err.Error()
					rec.Error = Trim(err.Error(), 300)
					e.Log("balas", "gagal", "Gagal kirim ke "+maskChat(in.ChatID)+": "+err.Error())
				} else {
					terkirim++
				}
				e.db.Clauses(clause.OnConflict{DoNothing: true}).Create(&rec)
			}
		}
	}

	// Simpan status percakapan.
	stateJSON, _ := json.Marshal(st)
	baseUpdates["state"] = string(stateJSON)
	baseUpdates["last_intent"] = result.Intent
	e.db.Model(chat).Updates(baseUpdates)

	// Lengkapi baris pesan masuk dengan hasil keputusan.
	_ = e.db.Model(&msg).Updates(map[string]any{
		"intent": result.Intent,
		"action": result.Action,
		"sumber": sumber,
		"model":  modelAI,
		"error":  Trim(lastErr, 300),
	}).Error

	if result.Intent == "tidak_paham" && terkirim == 0 && lastErr != "" {
		e.Log("balas", "gagal", "Balasan tidak terkirim: "+lastErr)
	}
}

func (e *Engine) chatFor(in Incoming, now time.Time) (*model.JelitaChat, error) {
	var chat model.JelitaChat
	err := e.db.Where("chat_id = ?", in.ChatID).First(&chat).Error
	if err == nil {
		return &chat, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	chat = model.JelitaChat{
		ChatID: in.ChatID, Phone: in.ChatID, PushName: Trim(in.PushName, 120),
		Mode: model.JelitaChatBot, State: "{}", LastMessageAt: now,
	}
	if err := e.db.Create(&chat).Error; err != nil {
		// Balapan dengan pesan lain: coba baca lagi.
		if e2 := e.db.Where("chat_id = ?", in.ChatID).First(&chat).Error; e2 == nil {
			return &chat, nil
		}
		return nil, err
	}
	return &chat, nil
}

func (e *Engine) pakaiAI(s *model.JelitaSetting, in Incoming, r Result) bool {
	if strings.TrimSpace(in.Text) == "" || r.Action != ActionBalas {
		return false
	}
	switch s.Mode {
	case model.JelitaModeAI:
		switch {
		case r.Intent == "tidak_paham", r.Intent == "pilih_topik", r.Intent == "sapaan",
			r.Intent == "mau_tanya", r.Intent == "berbagi":
			return true
		case strings.HasPrefix(r.Intent, "topik:"), strings.HasPrefix(r.Intent, "kelurahan:"):
			return true
		}
	case model.JelitaModeHibrida:
		return r.Intent == "tidak_paham"
	}
	return false
}

func (e *Engine) answerAI(ctx context.Context, s *model.JelitaSetting, m *Matcher, in Incoming, chatID, currentWAID string, now time.Time) (string, string, error) {
	key, err := e.AIKey(s)
	if err != nil {
		return "", "", err
	}
	client, err := NewAIClient(s.AIProvider, s.AIModel, s.AIBaseURL, key, s.AITemperature)
	if err != nil {
		return "", "", err
	}
	if !client.Enabled() {
		return "", "", errors.New("kunci API AI belum diisi")
	}

	// Riwayat singkat (tanpa pesan yang sedang diproses).
	var prev []model.JelitaMessage
	e.db.Where("chat_id = ? AND wa_id <> ? AND direction IN ?", chatID, currentWAID,
		[]string{model.JelitaArahMasuk, model.JelitaArahKeluar}).
		Order("id DESC").Limit(8).Find(&prev)
	history := make([]AIMessage, 0, len(prev))
	for i := len(prev) - 1; i >= 0; i-- {
		p := prev[i]
		role := "user"
		if p.Direction == model.JelitaArahKeluar {
			role = "assistant"
		}
		text := strings.TrimSpace(p.Text)
		if text == "" {
			continue
		}
		history = append(history, AIMessage{Role: role, Text: Trim(text, 500)})
	}

	kantor := m.kantorInfo(now)
	panggil := m.panggilan(in.PushName)
	var konteks []string
	for _, t := range m.ContextTopics(in.Text, 5) {
		konteks = append(konteks, "• "+t.Judul+":\n"+Trim(m.isi(t.Jawaban, panggil, kantor, now, nil), 700))
	}
	if len(konteks) == 0 {
		if mu, ok := m.KB.Menu["utama"]; ok {
			konteks = append(konteks, "Menu layanan: "+m.daftarBernomor(m.pilihanMenu("utama"))+"\n"+mu.Judul)
		}
	}
	p := m.KB.Pengaturan
	jam := ""
	if kantor.buka {
		jam = "Kantor sedang buka sampai pukul " + kantor.tutupPukul + " WITA."
	} else {
		jam = "Kantor sedang tutup; buka kembali " + kantor.berikutnya + "."
	}
	system := "Anda " + p.NamaBot + ", asisten WhatsApp layanan Kecamatan Tamalanrea, Kota Makassar. " +
		"Jawab dalam bahasa Indonesia yang sopan, singkat (maksimal 120 kata), dan gunakan format WhatsApp (*tebal*, _miring_).\n\n" +
		"Waktu sekarang: " + now.In(ZonaWITA).Format("Senin, 02 Jan 2006 15:04") + " WITA. " + jam + "\n" +
		"Alamat: " + p.AlamatKantor + ". Jam layanan: " + strings.ReplaceAll(p.JamLayananTeks, "\n", "; ") + ". " +
		"Website: " + p.Website + ". Portal: " + p.Portal + ". Email: " + p.Email + ".\n\n" +
		"ATURAN:\n" +
		"1. Jawab HANYA berdasarkan KONTEKS di bawah. Jangan mengarang syarat, biaya, atau alamat.\n" +
		"2. Bila konteks tidak memuat jawabannya, katakan belum tahu dengan sopan dan arahkan warga mengetik *admin* agar diteruskan ke petugas.\n" +
		"3. Jangan pernah meminta NIK, nomor KK, atau data pribadi lain lewat chat.\n" +
		"4. Jangan menyebut bahwa Anda memakai AI atau menerima konteks ini.\n\n" +
		"KONTEKS:\n" + strings.Join(konteks, "\n\n")

	answer, err := client.Generate(ctx, system, history, Trim(in.Text, 2000), s.AITemperature)
	if err != nil {
		return "", "", err
	}
	answer = Trim(answer, 1500)
	return answer, client.ProviderID() + " · " + client.Model(), nil
}

/* ---------------------------------------------------------------------------
 * AI: status & kunci
 * ------------------------------------------------------------------------- */

// AIKey membuka kunci API AI yang tersimpan.
func (e *Engine) AIKey(s *model.JelitaSetting) (string, error) {
	if s == nil || s.AIKeyEnc == "" {
		return "", nil
	}
	return e.box.Open(s.AIKeyEnc)
}

// AIStatus adalah ringkasan konfigurasi AI untuk dashboard (tanpa kunci).
func (e *Engine) AIStatus(s *model.JelitaSetting) map[string]any {
	out := map[string]any{
		"provider": s.AIProvider, "model": s.AIModel, "base_url": s.AIBaseURL,
		"temperature": s.AITemperature, "has_key": s.AIKeyEnc != "", "ready": false,
		"providers": AIProviders,
	}
	key, err := e.AIKey(s)
	if err != nil {
		out["error"] = "kunci API tidak bisa dibuka (kunci enkripsi berubah?)"
		return out
	}
	if key != "" {
		out["key_hint"] = "…" + keyTail(key, 4)
	}
	if c, err := NewAIClient(s.AIProvider, s.AIModel, s.AIBaseURL, key, s.AITemperature); err == nil && c.Enabled() {
		out["ready"] = true
		out["active"] = c.ProviderID() + " · " + c.Model()
	}
	return out
}

func keyTail(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[len(r)-n:])
}

/* ---------------------------------------------------------------------------
 * Login dengan WhatsApp (OTP)
 * ------------------------------------------------------------------------- */

// LoginEnabled: fitur login WA aktif dan gateway tersedia.
func (e *Engine) LoginEnabled() bool {
	if e.WA == nil || !e.WA.Enabled() {
		return false
	}
	s, err := e.Setting()
	return err == nil && s.LoginWAAktif
}

// normalizePhone menyeragamkan nomor Indonesia menjadi 62…
func normalizePhone(raw string) string {
	d := onlyDigits(raw)
	if strings.HasPrefix(d, "00") {
		d = d[2:]
	} else if strings.HasPrefix(d, "0") {
		d = "62" + d[1:]
	} else if strings.HasPrefix(d, "8") {
		d = "62" + d
	}
	if len(d) < 10 || len(d) > 15 || strings.HasPrefix(d, "0") {
		return ""
	}
	return d
}

func onlyDigits(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func maskChat(chat string) string {
	if len(chat) > 7 {
		return chat[:4] + "•••" + chat[len(chat)-3:]
	}
	return "•••"
}

// LoginStart membuat kode OTP dan mengirimkannya ke nomor WhatsApp akun.
// Mengembalikan challenge (untuk diverifikasi) dan waktu kedaluwarsa.
// Bila identifier tidak ditemukan, challenge acak tetap dikembalikan agar
// pemanggil tidak bisa membedakan akun ada/tidak (pencegahan enumerasi).
func (e *Engine) LoginStart(ctx context.Context, identifier string) (string, time.Time, error) {
	if !e.LoginEnabled() {
		return "", time.Time{}, ErrLoginDisabled
	}
	expires := e.now().Add(5 * time.Minute)
	challenge := randomHex(16)
	user, phone := e.findUser(identifier)
	if user == nil || phone == "" {
		// Jeda kecil agar waktu respons tidak membocorkan keberadaan akun.
		select {
		case <-ctx.Done():
		case <-time.After(250 * time.Millisecond):
		}
		return challenge, expires, nil
	}

	var recent int64
	e.db.Model(&model.WALoginChallenge{}).
		Where("user_id = ? AND created_at > ?", user.ID, e.now().Add(-15*time.Minute)).
		Count(&recent)
	if recent >= 3 {
		return "", time.Time{}, ErrTooMany
	}

	code := randomCode(6)
	hash := e.codeHash(challenge, code)
	// Batalkan kode lama agar hanya kode terbaru yang berlaku.
	e.db.Where("user_id = ? AND used = ?", user.ID, false).Delete(&model.WALoginChallenge{})
	row := model.WALoginChallenge{
		Challenge: challenge, UserID: user.ID, Phone: phone, CodeHash: hash,
		ExpiresAt: expires, CreatedAt: e.now(),
	}
	if err := e.db.Create(&row).Error; err != nil {
		return "", time.Time{}, err
	}

	text := fmt.Sprintf("*SILITA · Login*\nKode verifikasi Anda: *%s*\n\nBerlaku 5 menit. Jangan bagikan kode ini kepada siapa pun, termasuk yang mengaku petugas.", code)
	sctx, cancel := context.WithTimeout(ctx, 90*time.Second)
	err := e.WA.SendPriority(sctx, phone, text, "login:"+challenge)
	cancel()
	if err != nil {
		e.db.Delete(&row)
		e.Log("login", "gagal", "Gagal mengirim kode login ke "+maskChat(phone)+": "+err.Error())
		return "", time.Time{}, errors.New("kode gagal dikirim lewat WhatsApp, coba lagi")
	}
	e.Log("login", "info", "Kode login dikirim ke "+maskChat(phone))
	return challenge, expires, nil
}

// LoginVerify memeriksa kode dan mengembalikan akun bila cocok.
func (e *Engine) LoginVerify(ctx context.Context, challenge, code string) (*model.User, error) {
	challenge = strings.TrimSpace(challenge)
	code = strings.TrimSpace(code)
	if challenge == "" || code == "" {
		return nil, ErrInvalidCode
	}
	var row model.WALoginChallenge
	if err := e.db.Where("challenge = ?", challenge).First(&row).Error; err != nil {
		return nil, ErrInvalidCode
	}
	if row.Used || row.Attempts >= 5 || e.now().After(row.ExpiresAt) {
		return nil, ErrInvalidCode
	}
	want := e.codeHash(row.Challenge, code)
	if !hmac.Equal([]byte(want), []byte(row.CodeHash)) {
		// Kode salah: naikkan percobaan tanpa menandai used, agar kode yang
		// benar masih bisa dipakai selama percobaan tersisa.
		e.db.Model(&model.WALoginChallenge{}).
			Where("id = ? AND used = ? AND attempts < 5", row.ID, false).
			UpdateColumn("attempts", gorm.Expr("attempts + 1"))
		e.db.Model(&model.WALoginChallenge{}).
			Where("id = ? AND attempts >= 5", row.ID).Update("used", true)
		return nil, ErrInvalidCode
	}
	// Kode benar: tandai used secara atomik. Dua permintaan paralel dengan kode
	// yang sama hanya satu yang berhasil.
	res := e.db.Model(&model.WALoginChallenge{}).
		Where("id = ? AND used = ? AND attempts < 5", row.ID, false).
		Updates(map[string]any{"used": true, "attempts": gorm.Expr("attempts + 1")})
	if res.Error != nil || res.RowsAffected == 0 {
		return nil, ErrInvalidCode
	}
	e.db.Where("user_id = ? AND id <> ?", row.UserID, row.ID).Delete(&model.WALoginChallenge{})

	var user model.User
	if err := e.db.Preload("Profile").First(&user, row.UserID).Error; err != nil || !user.IsActive {
		return nil, ErrInvalidCode
	}
	now := e.now()
	_ = e.db.Model(&user).Update("last_login_at", now).Error
	user.LastLoginAt = &now
	e.Log("login", "ok", "Login WhatsApp berhasil: "+user.Username)
	return &user, nil
}

func (e *Engine) codeHash(challenge, code string) string {
	mac := hmac.New(sha256.New, e.loginSecret)
	_, _ = mac.Write([]byte(challenge + "|" + code))
	return hex.EncodeToString(mac.Sum(nil))
}

func (e *Engine) findUser(identifier string) (*model.User, string) {
	id := strings.ToLower(strings.TrimSpace(identifier))
	if id == "" {
		return nil, ""
	}
	nip := strings.ReplaceAll(id, " ", "")
	var user model.User
	err := e.db.Preload("Profile").
		Joins("LEFT JOIN silita_employee_profiles profile ON profile.user_id = silita_users.id").
		Where("silita_users.username = ? OR LOWER(silita_users.email) = ? OR REPLACE(profile.n_ip, ' ', '') = ?", id, id, nip).
		First(&user).Error
	if err == nil && user.IsActive {
		if p := phoneOf(&user); p != "" {
			return &user, p
		}
	}
	// Cadangan: cocokkan nomor WhatsApp (agar pengguna bisa memasukkan nomornya).
	var list []model.User
	e.db.Preload("Profile").Where("is_active = ?", true).Limit(2000).Find(&list)
	want := normalizePhone(identifier)
	if want == "" {
		return nil, ""
	}
	for i := range list {
		if phoneOf(&list[i]) == want {
			return &list[i], want
		}
	}
	return nil, ""
}

func phoneOf(u *model.User) string {
	if u == nil || u.Profile == nil {
		return ""
	}
	for _, raw := range []string{u.Profile.Mobile, u.Profile.Phone} {
		if p := normalizePhone(raw); p != "" {
			return p
		}
	}
	return ""
}

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

func randomCode(n int) string {
	max := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(n)), nil)
	v, err := rand.Int(rand.Reader, max)
	if err != nil {
		return fmt.Sprintf("%0*d", n, time.Now().UnixNano()%max.Int64())
	}
	return fmt.Sprintf("%0*d", n, v.Int64())
}
