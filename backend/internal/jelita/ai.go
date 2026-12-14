package jelita

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

// ============================================================================
// Integrasi AI opsional — diadaptasi dari Dekkeng AI (server/lib/ai.js).
//
// Prinsip yang dipertahankan:
//   - penyedia & model dapat diganti dari dashboard tanpa deploy ulang;
//   - kunci API hanya disimpan terenkripsi dan tidak pernah dikirim ke browser;
//   - alamat API wajib HTTPS (kecuali localhost) untuk mencegah SSRF;
//   - bila AI gagal, JELITA tetap menjawab dari basis pengetahuan.
// ============================================================================

// Provider adalah template penyedia AI.
type Provider struct {
	ID        string   `json:"id"`
	Label     string   `json:"label"`
	Kind      string   `json:"kind"` // gemini | anthropic | openai
	Base      string   `json:"base,omitempty"`
	Model     string   `json:"model"`
	Models    []string `json:"models"`
	NeedsBase bool     `json:"needsBase,omitempty"`
	KeyURL    string   `json:"keyUrl,omitempty"`
}

// AIProviders adalah daftar penyedia yang didukung.
var AIProviders = []Provider{
	{ID: "gemini", Label: "Google Gemini", Kind: "gemini", Base: "https://generativelanguage.googleapis.com/v1beta", Model: "gemini-flash-latest", Models: []string{"gemini-flash-latest", "gemini-flash-lite-latest", "gemini-pro-latest"}, KeyURL: "https://aistudio.google.com/apikey"},
	{ID: "openai", Label: "OpenAI", Kind: "openai", Base: "https://api.openai.com/v1", Model: "gpt-5-mini", Models: []string{"gpt-5-mini", "gpt-5-nano", "gpt-4.1-mini"}, KeyURL: "https://platform.openai.com/api-keys"},
	{ID: "anthropic", Label: "Anthropic Claude", Kind: "anthropic", Base: "https://api.anthropic.com", Model: "claude-haiku-5-5", Models: []string{"claude-haiku-5-5", "claude-sonnet-5-5"}, KeyURL: "https://console.anthropic.com/settings/keys"},
	{ID: "deepseek", Label: "DeepSeek", Kind: "openai", Base: "https://api.deepseek.com/v1", Model: "deepseek-chat", Models: []string{"deepseek-chat"}, KeyURL: "https://platform.deepseek.com/api_keys"},
	{ID: "groq", Label: "Groq", Kind: "openai", Base: "https://api.groq.com/openai/v1", Model: "openai/gpt-oss-120b", Models: []string{"openai/gpt-oss-120b", "openai/gpt-oss-20b"}, KeyURL: "https://console.groq.com/keys"},
	{ID: "openrouter", Label: "OpenRouter", Kind: "openai", Base: "https://openrouter.ai/api/v1", Model: "openai/gpt-5-mini", Models: nil, KeyURL: "https://openrouter.ai/keys"},
	{ID: "custom", Label: "Kompatibel OpenAI (lainnya)", Kind: "openai", Base: "", Model: "", Models: nil, NeedsBase: true},
}

// ProviderByID mencari template penyedia.
func ProviderByID(id string) (Provider, bool) {
	for _, p := range AIProviders {
		if p.ID == id {
			return p, true
		}
	}
	return Provider{}, false
}

// AIMessage adalah satu giliran percakapan untuk AI.
type AIMessage struct {
	Role string `json:"role"` // user | assistant
	Text string `json:"text"`
}

// AIClient adalah klien satu penyedia.
type AIClient struct {
	provider    Provider
	model       string
	base        string
	key         string
	temperature float64
	http        *http.Client
}

// NewAIClient menyiapkan klien dari konfigurasi. key adalah kunci yang sudah
// didekripsi. Mengembalikan error bila penyedia/alamat tidak valid.
func NewAIClient(providerID, model, base, key string, temperature float64) (*AIClient, error) {
	if temperature < 0 || temperature > 1 {
		temperature = 0.3
	}
	p, ok := ProviderByID(providerID)
	if !ok {
		if providerID != "" {
			return nil, errors.New("penyedia AI tidak dikenal")
		}
		p, _ = ProviderByID("gemini")
	}
	if strings.TrimSpace(model) == "" {
		model = p.Model
	}
	if strings.TrimSpace(base) == "" {
		base = p.Base
	}
	base, err := validBaseURL(base)
	if err != nil {
		return nil, err
	}
	if model == "" {
		return nil, errors.New("model AI belum diisi")
	}
	return &AIClient{
		provider: p, model: model, base: base, key: strings.TrimSpace(key),
		temperature: temperature,
		http:        &http.Client{Timeout: 25 * time.Second},
	}, nil
}

// ValidateBaseURL memvalidasi alamat API AI (dipakai handler dashboard).
func ValidateBaseURL(raw string) (string, error) { return validBaseURL(raw) }

// validBaseURL memastikan alamat API aman: HTTPS, atau HTTP hanya untuk
// localhost. Alamat dengan kredensial di dalamnya ditolak.
func validBaseURL(raw string) (string, error) {
	raw = strings.TrimRight(strings.TrimSpace(raw), "/")
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return "", errors.New("alamat API AI tidak valid")
	}
	if u.User != nil {
		return "", errors.New("alamat API AI tidak boleh memuat kredensial")
	}
	host := strings.ToLower(u.Hostname())
	switch {
	case u.Scheme == "https":
	case u.Scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "::1"):
	default:
		return "", errors.New("alamat API AI harus https:// (atau http://localhost)")
	}
	return raw, nil
}

// Enabled: kunci tersedia.
func (c *AIClient) Enabled() bool { return c != nil && c.key != "" }

// ProviderID mengembalikan id penyedia.
func (c *AIClient) ProviderID() string { return c.provider.ID }

// Model mengembalikan model aktif.
func (c *AIClient) Model() string { return c.model }

// Generate meminta jawaban AI. history berisi giliran sebelumnya (tanpa prompt
// saat ini). Bila penyedia sibuk, dicoba sekali lagi lalu model cadangan Gemini.
func (c *AIClient) Generate(ctx context.Context, system string, history []AIMessage, prompt string, temperature float64) (string, error) {
	if !c.Enabled() {
		return "", errors.New("kunci API AI belum diisi")
	}
	call := func(model string) (string, error) {
		switch c.provider.Kind {
		case "gemini":
			return c.callGemini(ctx, model, system, history, prompt, temperature)
		case "anthropic":
			return c.callAnthropic(ctx, model, system, history, prompt, temperature)
		default:
			return c.callOpenAI(ctx, model, system, history, prompt, temperature)
		}
	}
	txt, err := call(c.model)
	if err == nil && strings.TrimSpace(txt) != "" {
		return strings.TrimSpace(txt), nil
	}
	if err != nil && !layakUlang(err) {
		return "", err
	}
	select {
	case <-ctx.Done():
		return "", ctx.Err()
	case <-time.After(700 * time.Millisecond):
	}
	txt, err = call(c.model)
	if err == nil && strings.TrimSpace(txt) != "" {
		return strings.TrimSpace(txt), nil
	}
	if c.provider.ID == "gemini" && c.model != "gemini-flash-lite-latest" {
		if t2, e2 := call("gemini-flash-lite-latest"); e2 == nil && strings.TrimSpace(t2) != "" {
			return strings.TrimSpace(t2), nil
		}
	}
	if err == nil {
		return "", errors.New("AI tidak mengembalikan teks")
	}
	return "", err
}

// Test menguji penyedia dengan permintaan sangat singkat.
func (c *AIClient) Test(ctx context.Context) (string, time.Duration, error) {
	t0 := time.Now()
	text, err := c.Generate(ctx, "Jawab sangat singkat dalam bahasa Indonesia.", nil, "Balas dengan satu kata: siap", 0)
	return text, time.Since(t0), err
}

// errStatus membawa status HTTP agar bisa diputuskan layak diulang.
type errStatus struct {
	status int
	msg    string
}

func (e *errStatus) Error() string { return fmt.Sprintf("AI HTTP %d: %s", e.status, e.msg) }

func layakUlang(err error) bool {
	var es *errStatus
	if errors.As(err, &es) {
		switch es.status {
		case 429, 500, 502, 503, 504:
			return true
		}
		return false
	}
	return errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) ||
		strings.Contains(strings.ToLower(err.Error()), "timeout")
}

func (c *AIClient) do(ctx context.Context, method, endpoint string, headers map[string]string, body any) ([]byte, int, error) {
	b, err := json.Marshal(body)
	if err != nil {
		return nil, 0, err
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, bytes.NewReader(b))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, err := c.http.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return raw, res.StatusCode, nil
}

func errFrom(raw []byte, status int) error {
	msg := strings.ReplaceAll(strings.TrimSpace(string(raw)), "\n", " ")
	if len([]rune(msg)) > 200 {
		msg = string([]rune(msg)[:200])
	}
	return &errStatus{status: status, msg: msg}
}

func (c *AIClient) callGemini(ctx context.Context, model, system string, history []AIMessage, prompt string, temperature float64) (string, error) {
	contents := make([]any, 0, len(history)+1)
	for _, h := range history {
		role := "user"
		if h.Role == "assistant" {
			role = "model"
		}
		contents = append(contents, map[string]any{"role": role, "parts": []any{map[string]any{"text": h.Text}}})
	}
	contents = append(contents, map[string]any{"role": "user", "parts": []any{map[string]any{"text": prompt}}})
	endpoint := c.base + "/models/" + url.PathEscape(model) + ":generateContent"
	raw, status, err := c.do(ctx, http.MethodPost, endpoint, map[string]string{"x-goog-api-key": c.key}, map[string]any{
		"systemInstruction": map[string]any{"parts": []any{map[string]any{"text": system}}},
		"contents":          contents,
		"generationConfig":  map[string]any{"temperature": temperature, "maxOutputTokens": 800},
	})
	if err != nil {
		return "", err
	}
	if status >= 400 {
		return "", errFrom(raw, status)
	}
	var out struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if json.Unmarshal(raw, &out) != nil || len(out.Candidates) == 0 {
		return "", errors.New("jawaban Gemini kosong")
	}
	var b strings.Builder
	for _, p := range out.Candidates[0].Content.Parts {
		b.WriteString(p.Text)
	}
	return strings.TrimSpace(b.String()), nil
}

func (c *AIClient) callAnthropic(ctx context.Context, model, system string, history []AIMessage, prompt string, temperature float64) (string, error) {
	msgs := make([]any, 0, len(history)+1)
	for _, h := range history {
		role := "user"
		if h.Role == "assistant" {
			role = "assistant"
		}
		msgs = append(msgs, map[string]any{"role": role, "content": h.Text})
	}
	msgs = append(msgs, map[string]any{"role": "user", "content": prompt})
	endpoint := c.base
	if strings.HasSuffix(endpoint, "/v1") {
		endpoint += "/messages"
	} else {
		endpoint += "/v1/messages"
	}
	raw, status, err := c.do(ctx, http.MethodPost, endpoint, map[string]string{
		"x-api-key": c.key, "anthropic-version": "2023-06-01",
	}, map[string]any{
		"model": model, "max_tokens": 800, "temperature": temperature,
		"system": system, "messages": msgs,
	})
	if err != nil {
		return "", err
	}
	if status >= 400 {
		return "", errFrom(raw, status)
	}
	var out struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if json.Unmarshal(raw, &out) != nil {
		return "", errors.New("jawaban Anthropic tidak valid")
	}
	var b strings.Builder
	for _, p := range out.Content {
		if p.Type == "text" {
			b.WriteString(p.Text)
		}
	}
	return strings.TrimSpace(b.String()), nil
}

var reasoningRe = regexp.MustCompile(`(?i)(^|/)(gpt-5|o\d|gpt-oss)`)
var thinkRe = regexp.MustCompile(`(?s)<think>.*?</think>`)

func (c *AIClient) callOpenAI(ctx context.Context, model, system string, history []AIMessage, prompt string, temperature float64) (string, error) {
	msgs := make([]any, 0, len(history)+2)
	msgs = append(msgs, map[string]any{"role": "system", "content": system})
	for _, h := range history {
		role := "user"
		if h.Role == "assistant" {
			role = "assistant"
		}
		msgs = append(msgs, map[string]any{"role": role, "content": h.Text})
	}
	msgs = append(msgs, map[string]any{"role": "user", "content": prompt})
	think := reasoningRe.MatchString(model)
	official := c.provider.ID == "openai"
	body := map[string]any{"model": model, "messages": msgs}
	if official {
		if think {
			body["max_completion_tokens"] = 4000
			body["reasoning_effort"] = "low"
		} else {
			body["max_completion_tokens"] = 800
			body["temperature"] = temperature
		}
	} else {
		if think {
			body["max_tokens"] = 4000
		} else {
			body["max_tokens"] = 800
			body["temperature"] = temperature
		}
	}
	headers := map[string]string{"Authorization": "Bearer " + c.key}
	if c.provider.ID == "openrouter" {
		headers["X-Title"] = "SILITA JELITA"
	}
	endpoint := c.base + "/chat/completions"
	raw, status, err := c.do(ctx, http.MethodPost, endpoint, headers, body)
	if err != nil {
		return "", err
	}
	if status >= 400 {
		return "", errFrom(raw, status)
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content json.RawMessage `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if json.Unmarshal(raw, &out) != nil || len(out.Choices) == 0 {
		return "", errors.New("jawaban AI kosong")
	}
	var text string
	content := out.Choices[0].Message.Content
	if len(content) > 0 && content[0] == '[' {
		var parts []struct {
			Text string `json:"text"`
		}
		_ = json.Unmarshal(content, &parts)
		var b strings.Builder
		for _, p := range parts {
			b.WriteString(p.Text)
		}
		text = b.String()
	} else {
		_ = json.Unmarshal(content, &text)
	}
	text = thinkRe.ReplaceAllString(text, "")
	return strings.TrimSpace(text), nil
}
