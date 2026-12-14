package asisten

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// WA adalah klien gateway WhatsApp SILITA (layanan Go di folder wa/). Gateway
// memegang nomor WhatsApp, antrean, jeda acak antarpesan, dan batas per jam;
// backend hanya memutuskan SIAPA dikabari dan APA isinya.
type WA struct {
	url    string
	secret string
	http   *http.Client
}

// NewWA membuat klien gateway. url kosong = fitur WhatsApp belum dipasang.
func NewWA(url, secret string) *WA {
	return &WA{url: strings.TrimRight(url, "/"), secret: secret, http: &http.Client{Timeout: 120 * time.Second}}
}

// Enabled: WA_URL & WA_SECRET terisi.
func (w *WA) Enabled() bool { return w.url != "" && w.secret != "" }

// ErrWANotConfigured dikembalikan bila gateway belum dipasang di server.
var ErrWANotConfigured = errors.New("gateway WhatsApp belum dipasang di server (WA_URL dan WA_SECRET kosong)")

// Call memanggil gateway dan mengembalikan field "data" mentah.
func (w *WA) Call(ctx context.Context, method, path string, body any) (json.RawMessage, error) {
	if !w.Enabled() {
		return nil, ErrWANotConfigured
	}
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, w.url+path, rd)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+w.secret)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := w.http.Do(req)
	if err != nil {
		return nil, errors.New("gateway WhatsApp tidak bisa dihubungi")
	}
	defer res.Body.Close()
	var out struct {
		OK    bool            `json:"ok"`
		Data  json.RawMessage `json:"data"`
		Error string          `json:"error"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(&out); err != nil {
		return nil, fmt.Errorf("jawaban gateway WhatsApp tidak valid (HTTP %d)", res.StatusCode)
	}
	if !out.OK || res.StatusCode >= 400 {
		if out.Error == "" {
			out.Error = fmt.Sprintf("gateway WhatsApp HTTP %d", res.StatusCode)
		}
		return nil, errors.New(out.Error)
	}
	return out.Data, nil
}

// WAStatus adalah status sesi + antrean gateway.
type WAStatus struct {
	Session struct {
		State     string `json:"state"`
		LastError string `json:"lastError"`
		Device    string `json:"device"`
		Phone     string `json:"phone,omitempty"`
		Name      string `json:"name,omitempty"`
		Since     string `json:"since,omitempty"`
		QR        string `json:"qr,omitempty"`
		QRExpires string `json:"qrExpires,omitempty"`
	} `json:"session"`
	Queue map[string]any `json:"queue"`
}

// Status membaca status gateway.
func (w *WA) Status(ctx context.Context) (*WAStatus, error) {
	raw, err := w.Call(ctx, http.MethodGet, "/status", nil)
	if err != nil {
		return nil, err
	}
	var s WAStatus
	if err := json.Unmarshal(raw, &s); err != nil {
		return nil, err
	}
	return &s, nil
}

// Connected: WhatsApp tertaut & siap kirim.
func (w *WA) Connected(ctx context.Context) bool {
	s, err := w.Status(ctx)
	return err == nil && s.Session.State == "connected"
}

// SendResult ringkasan hasil antre.
type SendResult struct {
	Queued   int      `json:"queued"`
	Messages int      `json:"messages"`
	Skipped  int      `json:"skipped"`
	Invalid  []string `json:"invalid,omitempty"`
	Pending  int      `json:"pending"`
}

// Media adalah lampiran pesan (gambar atau dokumen).
type Media struct {
	Kind     string // image | document
	Data     []byte
	Mime     string
	FileName string
	Caption  string
}

// SendPriority mengirim SATU teks segera, melewati antrean notifikasi. Dipakai
// untuk kode OTP login agar tidak tertunda di belakang kabar massal. Tetap
// melalui jalur terautentikasi yang sama dengan Send.
func (w *WA) SendPriority(ctx context.Context, to, text, key string) error {
	if !w.Enabled() {
		return ErrWANotConfigured
	}
	body := map[string]any{"to": []string{to}, "text": text, "key": key, "priority": true}
	c, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	if _, err := w.Call(c, http.MethodPost, "/send", body); err != nil {
		return err
	}
	return nil
}

// Send mengantrekan satu teks (dan lampiran) ke banyak tujuan. key mencegah
// kiriman ganda (gateway menolak kunci+tujuan yang sama selama 10 menit).
func (w *WA) Send(ctx context.Context, to []string, text, key string, media ...Media) (*SendResult, error) {
	body := map[string]any{"to": to, "text": text, "key": key}
	if len(media) > 0 {
		list := make([]map[string]string, len(media))
		for i, m := range media {
			list[i] = map[string]string{"kind": m.Kind, "data": base64.StdEncoding.EncodeToString(m.Data),
				"mime": m.Mime, "filename": m.FileName, "caption": m.Caption}
		}
		body["media"] = list
	}
	c, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	raw, err := w.Call(c, http.MethodPost, "/send", body)
	if err != nil {
		return nil, err
	}
	var r SendResult
	_ = json.Unmarshal(raw, &r)
	return &r, nil
}
