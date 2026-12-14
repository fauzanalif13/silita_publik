package jelita

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// Simulate menjalankan mesin jawaban tanpa mengirim WhatsApp. State dapat
// dibawa dari komponen uji coba agar percakapan bertingkat (angka/menu) bisa
// diuji persis seperti di WhatsApp.
func (e *Engine) Simulate(text, pushName, chatMode string, st *State) (Result, State, error) {
	m, err := e.Matcher()
	if err != nil {
		return Result{}, State{}, err
	}
	if st == nil {
		st = &State{}
	}
	if chatMode == "" {
		chatMode = model.JelitaChatBot
	}
	in := Incoming{ChatID: "simulasi", Phone: "simulasi", PushName: pushName, MsgID: "simulasi", Text: text}
	res := m.Respond(st, in, chatMode, e.now())
	return res, *st, nil
}

// SetChatMode mengubah mode percakapan (bot/petugas).
func (e *Engine) SetChatMode(chatID, mode string) error {
	chatID = onlyDigits(chatID)
	if chatID == "" {
		return errors.New("chat tidak valid")
	}
	if mode != model.JelitaChatBot && mode != model.JelitaChatPetugas {
		return errors.New("mode tidak valid")
	}
	now := e.now()
	return e.db.Transaction(func(tx *gorm.DB) error {
		var chat model.JelitaChat
		err := tx.Where("chat_id = ?", chatID).First(&chat).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			chat = model.JelitaChat{ChatID: chatID, Phone: chatID, Mode: mode, State: "{}", LastMessageAt: now}
			return tx.Create(&chat).Error
		}
		if err != nil {
			return err
		}
		return tx.Model(&chat).Update("mode", mode).Error
	})
}

// SendManual mengirim pesan dari petugas melalui dashboard. Percakapan otomatis
// beralih ke mode petugas agar bot tidak menyela.
func (e *Engine) SendManual(ctx context.Context, chatID, text string) error {
	chatID = onlyDigits(chatID)
	text = strings.TrimSpace(text)
	if chatID == "" {
		return errors.New("chat tidak valid")
	}
	if text == "" {
		return errors.New("pesan kosong")
	}
	if len([]rune(text)) > 3000 {
		return errors.New("pesan terlalu panjang (maks. 3.000 karakter)")
	}
	if !e.WA.Enabled() {
		return errors.New("gateway WhatsApp belum dikonfigurasi")
	}
	key := fmt.Sprintf("manual:%s:%d", chatID, e.now().UnixMilli())
	sctx, cancel := context.WithTimeout(ctx, 90*time.Second)
	_, err := e.WA.Send(sctx, []string{chatID}, text, key)
	cancel()
	rec := model.JelitaMessage{
		ChatID: chatID, WAID: "out:" + key, Direction: model.JelitaArahKeluar,
		Text: Trim(text, 4000), Intent: "petugas", Action: ActionBalas,
		Sumber: model.JelitaSumberPetugas, CreatedAt: e.now(),
	}
	if err != nil {
		rec.Error = Trim(err.Error(), 300)
	}
	_ = e.db.Clauses(clause.OnConflict{DoNothing: true}).Create(&rec).Error
	_ = e.db.Model(&model.JelitaChat{}).Where("chat_id = ?", chatID).Updates(map[string]any{
		"mode":            model.JelitaChatPetugas,
		"last_message":    Trim(text, 300),
		"last_message_at": e.now(),
	})
	if err != nil {
		e.Log("balas", "gagal", "Pesan petugas gagal dikirim: "+err.Error())
		return err
	}
	e.Log("balas", "ok", "Pesan petugas dikirim ke "+maskChat(chatID))
	return nil
}

// Conversation mengembalikan satu chat beserta riwayat pesannya.
func (e *Engine) Conversation(chatID string, limit int) (*model.JelitaChat, []model.JelitaMessage, error) {
	chatID = onlyDigits(chatID)
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	var chat model.JelitaChat
	if err := e.db.Where("chat_id = ?", chatID).First(&chat).Error; err != nil {
		return nil, nil, err
	}
	var msgs []model.JelitaMessage
	if err := e.db.Where("chat_id = ?", chatID).Order("id ASC").Limit(limit).Find(&msgs).Error; err != nil {
		return nil, nil, err
	}
	return &chat, msgs, nil
}

// ChatSummary adalah ringkasan daftar percakapan.
type ChatSummary struct {
	ChatID        string    `json:"chat_id"`
	Phone         string    `json:"phone"`
	PushName      string    `json:"push_name"`
	Mode          string    `json:"mode"`
	LastIntent    string    `json:"last_intent"`
	LastMessage   string    `json:"last_message"`
	LastMessageAt time.Time `json:"last_message_at"`
	Masuk         int64     `json:"masuk"`
	Keluar        int64     `json:"keluar"`
	ButuhPetugas  bool      `json:"butuh_petugas"`
}

// Chats mengambil daftar percakapan terbaru.
func (e *Engine) Chats(limit int) ([]ChatSummary, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var chats []model.JelitaChat
	if err := e.db.Order("last_message_at DESC").Limit(limit).Find(&chats).Error; err != nil {
		return nil, err
	}
	out := make([]ChatSummary, len(chats))
	for i, c := range chats {
		out[i] = ChatSummary{
			ChatID: c.ChatID, Phone: c.Phone, PushName: c.PushName, Mode: c.Mode,
			LastIntent: c.LastIntent, LastMessage: c.LastMessage, LastMessageAt: c.LastMessageAt,
			ButuhPetugas: c.Mode == model.JelitaChatPetugas,
		}
		var counts []struct {
			Direction string
			N         int64
		}
		e.db.Model(&model.JelitaMessage{}).Select("direction, count(*) AS n").
			Where("chat_id = ?", c.ChatID).Group("direction").Scan(&counts)
		for _, x := range counts {
			if x.Direction == model.JelitaArahMasuk {
				out[i].Masuk = x.N
			} else {
				out[i].Keluar = x.N
			}
		}
	}
	return out, nil
}

// Statistik ringkas untuk dashboard.
type Stats struct {
	Masuk        int64 `json:"masuk"`
	Keluar       int64 `json:"keluar"`
	Otomatis     int64 `json:"otomatis"`
	AI           int64 `json:"ai"`
	Petugas      int64 `json:"petugas"`
	ChatHariIni  int64 `json:"chat_hari_ini"`
	ButuhPetugas int64 `json:"butuh_petugas"`
	TotalChat    int64 `json:"total_chat"`
}

// Stats menghitung aktivitas hari ini (WITA).
func (e *Engine) Stats() (Stats, error) {
	now := e.now().In(ZonaWITA)
	start := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, ZonaWITA)
	var s Stats
	q := e.db.Model(&model.JelitaMessage{}).Where("created_at >= ?", start)
	q.Where("direction = ?", model.JelitaArahMasuk).Count(&s.Masuk)
	e.db.Model(&model.JelitaMessage{}).Where("created_at >= ? AND direction = ?", start, model.JelitaArahKeluar).Count(&s.Keluar)
	e.db.Model(&model.JelitaMessage{}).Where("created_at >= ? AND direction = ? AND sumber = ?", start, model.JelitaArahKeluar, model.JelitaSumberKB).Count(&s.Otomatis)
	e.db.Model(&model.JelitaMessage{}).Where("created_at >= ? AND direction = ? AND sumber = ?", start, model.JelitaArahKeluar, model.JelitaSumberAI).Count(&s.AI)
	e.db.Model(&model.JelitaMessage{}).Where("created_at >= ? AND direction = ? AND sumber = ?", start, model.JelitaArahKeluar, model.JelitaSumberPetugas).Count(&s.Petugas)
	e.db.Model(&model.JelitaChat{}).Where("last_message_at >= ?", start).Count(&s.ChatHariIni)
	e.db.Model(&model.JelitaChat{}).Where("mode = ?", model.JelitaChatPetugas).Count(&s.ButuhPetugas)
	e.db.Model(&model.JelitaChat{}).Count(&s.TotalChat)
	return s, nil
}
