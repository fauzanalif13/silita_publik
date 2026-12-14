package main

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

// ============================================================================
// Pesan masuk → webhook backend SILITA.
//
// Gateway tetap menjadi satu-satunya pemegang sesi WhatsApp. Setiap pesan
// pribadi yang masuk diteruskan ke backend (JELITA) lewat HTTP. Antrean
// disimpan ke disk agar pesan tidak hilang saat backend/deploy restart.
// ============================================================================

const (
	inboundMaxQueue = 500
	inboundMaxTries = 6
	inboundDedupe   = 10 * time.Minute
	inboundRecent   = 30
)

type inboundMsg struct {
	ID         string    `json:"id"`
	ChatID     string    `json:"chatId"`
	JID        string    `json:"jid,omitempty"`
	Phone      string    `json:"phone,omitempty"`
	PushName   string    `json:"pushName,omitempty"`
	Text       string    `json:"text,omitempty"`
	HasMedia   bool      `json:"hasMedia"`
	IsLocation bool      `json:"isLocation"`
	Timestamp  int64     `json:"timestamp"`
	ReceivedAt time.Time `json:"receivedAt"`
	Tries      int       `json:"tries"`
	Next       time.Time `json:"next"`
	LastErr    string    `json:"lastErr,omitempty"`
}

type inboundResult struct {
	At     time.Time `json:"at"`
	ID     string    `json:"id"`
	ChatID string    `json:"chatId"`
	OK     bool      `json:"ok"`
	Error  string    `json:"error,omitempty"`
}

type inboundQueue struct {
	cfg  config
	file string
	http *http.Client

	mu      sync.Mutex
	jobs    []*inboundMsg
	seen    map[string]time.Time
	sent    int
	failed  int
	lastErr string
	recent  []inboundResult
	kick    chan struct{}
}

func newInbound(cfg config) *inboundQueue {
	q := &inboundQueue{
		cfg:  cfg,
		file: filepath.Join(cfg.dataDir, "inbound.json"),
		http: &http.Client{Timeout: 15 * time.Second},
		seen: map[string]time.Time{},
		kick: make(chan struct{}, 1),
	}
	if cfg.webhookURL == "" {
		log.Printf("WA_WEBHOOK_URL kosong — pesan masuk tidak diteruskan ke backend")
		return q
	}
	if b, err := os.ReadFile(q.file); err == nil {
		_ = json.Unmarshal(b, &q.jobs)
	}
	return q
}

func (q *inboundQueue) enqueue(m inboundMsg) {
	if q.cfg.webhookURL == "" {
		return
	}
	key := m.ID
	if key == "" {
		key = fmt.Sprintf("%s|%s|%d", m.ChatID, m.Text, m.Timestamp)
	}
	now := time.Now()
	q.mu.Lock()
	for k, t := range q.seen {
		if now.Sub(t) > inboundDedupe {
			delete(q.seen, k)
		}
	}
	if _, dup := q.seen[key]; dup {
		q.mu.Unlock()
		return
	}
	if len(q.jobs) >= inboundMaxQueue {
		q.lastErr = "antrean pesan masuk penuh; pesan dibuang"
		q.mu.Unlock()
		return
	}
	q.seen[key] = now
	m.ReceivedAt = now
	m.Next = now
	q.jobs = append(q.jobs, &m)
	q.saveLocked()
	q.mu.Unlock()
	select {
	case q.kick <- struct{}{}:
	default:
	}
}

func (q *inboundQueue) run(ctx context.Context) {
	if q.cfg.webhookURL == "" {
		return
	}
	for ctx.Err() == nil {
		j, wait := q.next(time.Now())
		if j == nil {
			select {
			case <-ctx.Done():
				return
			case <-q.kick:
			case <-time.After(wait):
			}
			continue
		}
		status, body, err := q.deliver(ctx, j)
		q.finish(j, status, body, err)
	}
}

func (q *inboundQueue) next(now time.Time) (*inboundMsg, time.Duration) {
	q.mu.Lock()
	defer q.mu.Unlock()
	wait := 30 * time.Second
	for _, j := range q.jobs {
		if j.Next.After(now) {
			if d := j.Next.Sub(now); d < wait {
				wait = d
			}
			continue
		}
		return j, 0
	}
	return nil, wait
}

func (q *inboundQueue) finish(j *inboundMsg, status int, body string, err error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	ok := err == nil && status >= 200 && status < 300
	if ok {
		q.removeLocked(j)
		q.sent++
		q.rememberLocked(j, true, "")
		q.saveLocked()
		return
	}
	j.Tries++
	msg := errText(err, status, body)
	j.LastErr = msg
	q.failed++
	q.lastErr = msg
	// Payload yang jelas ditolak tidak perlu diulang. 401/403 tetap dicoba
	// beberapa kali agar salah setel WA_WEBHOOK_SECRET bisa diperbaiki tanpa
	// kehilangan pesan; 408/429 juga sementara.
	permanent := status == 400 || status == 404 || status == 413 || status == 422
	if permanent || j.Tries >= inboundMaxTries {
		q.removeLocked(j)
		q.rememberLocked(j, false, msg)
		if permanent {
			log.Printf("webhook menolak pesan %s (%d): %s", j.ID, status, msg)
		}
	} else {
		backoff := time.Duration(5<<j.Tries) * time.Second
		if backoff > 5*time.Minute {
			backoff = 5 * time.Minute
		}
		j.Next = time.Now().Add(backoff + time.Duration(rand.Intn(3))*time.Second)
	}
	q.saveLocked()
}

func (q *inboundQueue) removeLocked(j *inboundMsg) {
	for i, x := range q.jobs {
		if x == j {
			q.jobs = append(q.jobs[:i], q.jobs[i+1:]...)
			return
		}
	}
}

func (q *inboundQueue) rememberLocked(j *inboundMsg, ok bool, errMsg string) {
	q.recent = append([]inboundResult{{At: time.Now().UTC(), ID: j.ID, ChatID: j.ChatID, OK: ok, Error: errMsg}}, q.recent...)
	if len(q.recent) > inboundRecent {
		q.recent = q.recent[:inboundRecent]
	}
}

func (q *inboundQueue) saveLocked() {
	b, err := json.Marshal(q.jobs)
	if err != nil {
		return
	}
	tmp := q.file + ".tmp"
	if os.WriteFile(tmp, b, 0o600) == nil {
		_ = os.Rename(tmp, q.file)
	}
}

func (q *inboundQueue) deliver(ctx context.Context, j *inboundMsg) (int, string, error) {
	b, err := json.Marshal(j)
	if err != nil {
		return 0, "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, q.cfg.webhookURL, bytes.NewReader(b))
	if err != nil {
		return 0, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if q.cfg.webhookSecret != "" {
		req.Header.Set("Authorization", "Bearer "+q.cfg.webhookSecret)
	}
	res, err := q.http.Do(req)
	if err != nil {
		return 0, "", err
	}
	defer res.Body.Close()
	body := make([]byte, 0)
	buf := make([]byte, 4096)
	for len(body) < 8192 {
		n, e := res.Body.Read(buf)
		if n > 0 {
			body = append(body, buf[:n]...)
		}
		if e != nil {
			break
		}
	}
	return res.StatusCode, strings.TrimSpace(string(body)), nil
}

func errText(err error, status int, body string) string {
	if err != nil {
		return err.Error()
	}
	s := strings.TrimSpace(body)
	if len([]rune(s)) > 200 {
		s = string([]rune(s)[:200])
	}
	return fmt.Sprintf("HTTP %d: %s", status, s)
}

func (q *inboundQueue) stats() map[string]any {
	q.mu.Lock()
	defer q.mu.Unlock()
	return map[string]any{
		"webhook": q.cfg.webhookURL != "", "pending": len(q.jobs), "sent": q.sent,
		"failed": q.failed, "lastError": q.lastErr, "recent": q.recent,
	}
}

// ---------------------------------------------------------------------------
// Ekstraksi pesan dari event whatsmeow
// ---------------------------------------------------------------------------

// inboundFromEvent mengubah event pesan menjadi payload backend. Mengembalikan
// nil untuk pesan yang tidak perlu dibalas (grup, status, pesan sendiri, lama,
// atau tanpa isi yang bisa dibaca).
func inboundFromEvent(e *events.Message) *inboundMsg {
	if e == nil || e.Info.IsFromMe || e.Info.IsGroup {
		return nil
	}
	switch e.Info.Chat.Server {
	case types.GroupServer, types.BroadcastServer, types.NewsletterServer:
		// Status, saluran, dan grup tidak dilayani JELITA.
		return nil
	}
	chat := e.Info.Chat
	if chat.Server != types.DefaultUserServer {
		// Chat LID: pakai JID alternatif pengirim yang berupa nomor telepon.
		if e.Info.Sender.Server == types.DefaultUserServer {
			chat = e.Info.Sender
		} else if e.Info.SenderAlt.Server == types.DefaultUserServer {
			chat = e.Info.SenderAlt
		} else {
			return nil
		}
	}
	if chat.User == "" {
		return nil
	}
	if !e.Info.Timestamp.IsZero() && time.Since(e.Info.Timestamp) > 2*time.Minute {
		return nil
	}
	text, hasMedia, isLocation := messageText(e.Message)
	if strings.TrimSpace(text) == "" && !hasMedia && !isLocation {
		return nil
	}
	id := string(e.Info.ID)
	if id == "" {
		id = hex.EncodeToString([]byte(fmt.Sprintf("%s|%s|%d", chat.User, text, e.Info.Timestamp.UnixNano())))[:16]
	}
	return &inboundMsg{
		ID: id, ChatID: chat.User, JID: e.Info.Chat.String(), Phone: chat.User,
		PushName: e.Info.PushName, Text: text, HasMedia: hasMedia, IsLocation: isLocation,
		Timestamp: e.Info.Timestamp.Unix(),
	}
}

// messageText mengekstrak teks/caption dan menandai media/lokasi.
func messageText(m *waE2E.Message) (text string, hasMedia, isLocation bool) {
	if m == nil {
		return "", false, false
	}
	text = m.GetConversation()
	if ext := m.GetExtendedTextMessage(); ext != nil && text == "" {
		text = ext.GetText()
	}
	if im := m.GetImageMessage(); im != nil {
		hasMedia = true
		if text == "" {
			text = im.GetCaption()
		}
	}
	if vm := m.GetVideoMessage(); vm != nil {
		hasMedia = true
		if text == "" {
			text = vm.GetCaption()
		}
	}
	if dm := m.GetDocumentMessage(); dm != nil {
		hasMedia = true
		if text == "" {
			text = dm.GetCaption()
		}
	}
	if m.GetAudioMessage() != nil || m.GetStickerMessage() != nil || m.GetPtvMessage() != nil {
		hasMedia = true
	}
	if m.GetContactMessage() != nil || m.GetContactsArrayMessage() != nil {
		hasMedia = true
	}
	if m.GetLocationMessage() != nil || m.GetLiveLocationMessage() != nil {
		isLocation = true
	}
	// Tombol/daftar balasan: ambil label yang dipilih sebagai teks.
	if br := m.GetButtonsResponseMessage(); br != nil && text == "" {
		text = br.GetSelectedDisplayText()
	}
	if lr := m.GetListResponseMessage(); lr != nil && text == "" {
		text = lr.GetTitle()
	}
	if tr := m.GetTemplateButtonReplyMessage(); tr != nil && text == "" {
		text = tr.GetSelectedDisplayText()
	}
	return strings.TrimSpace(text), hasMedia, isLocation
}
