package jelita

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestAIProviderOpenAICompatible(t *testing.T) {
	var gotAuth, gotModel, gotSystem string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/chat/completions" {
			t.Errorf("path: %s", r.URL.Path)
		}
		gotAuth = r.Header.Get("Authorization")
		var body struct {
			Model    string `json:"model"`
			Messages []struct {
				Role    string `json:"role"`
				Content string `json:"content"`
			} `json:"messages"`
		}
		b, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(b, &body)
		gotModel = body.Model
		if len(body.Messages) > 0 {
			gotSystem = body.Messages[0].Content
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Siap membantu."}}]}`))
	}))
	defer srv.Close()

	c, err := NewAIClient("openai", "gpt-4.1-mini", srv.URL, "sk-rahasia", 0.2)
	if err != nil {
		t.Fatal(err)
	}
	text, err := c.Generate(context.Background(), "Anda asisten.", []AIMessage{{Role: "user", Text: "halo"}}, "syarat ktp", 0.3)
	if err != nil {
		t.Fatal(err)
	}
	if text != "Siap membantu." {
		t.Fatalf("teks: %q", text)
	}
	if gotAuth != "Bearer sk-rahasia" || gotModel != "gpt-4.1-mini" || gotSystem != "Anda asisten." {
		t.Fatalf("request: auth=%q model=%q system=%q", gotAuth, gotModel, gotSystem)
	}
}

func TestAIProviderGemini(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.URL.Path, "/models/gemini-flash-latest:generateContent") {
			t.Errorf("path: %s", r.URL.Path)
		}
		if r.Header.Get("x-goog-api-key") != "g-key" {
			t.Errorf("api key tidak dikirim")
		}
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"Jawaban Gemini"}]}}]}`))
	}))
	defer srv.Close()
	c, err := NewAIClient("gemini", "", srv.URL, "g-key", 0.3)
	if err != nil {
		t.Fatal(err)
	}
	text, err := c.Generate(context.Background(), "sys", nil, "hai", 0.3)
	if err != nil || text != "Jawaban Gemini" {
		t.Fatalf("text=%q err=%v", text, err)
	}
}

func TestAIProviderAnthropic(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/messages" {
			t.Errorf("path: %s", r.URL.Path)
		}
		if r.Header.Get("x-api-key") != "a-key" || r.Header.Get("anthropic-version") == "" {
			t.Errorf("header Anthropic tidak lengkap")
		}
		_, _ = w.Write([]byte(`{"content":[{"type":"text","text":"Jawaban Claude"}]}`))
	}))
	defer srv.Close()
	c, err := NewAIClient("anthropic", "", srv.URL, "a-key", 0.3)
	if err != nil {
		t.Fatal(err)
	}
	text, err := c.Generate(context.Background(), "sys", nil, "hai", 0.3)
	if err != nil || text != "Jawaban Claude" {
		t.Fatalf("text=%q err=%v", text, err)
	}
}

func TestAIRetrySaatSibuk(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if calls.Add(1) == 1 {
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"error":"rate limit"}`))
			return
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"akhirnya"}}]}`))
	}))
	defer srv.Close()
	c, _ := NewAIClient("deepseek", "deepseek-chat", srv.URL, "k", 0.3)
	start := time.Now()
	text, err := c.Generate(context.Background(), "sys", nil, "hai", 0.3)
	if err != nil || text != "akhirnya" {
		t.Fatalf("text=%q err=%v", text, err)
	}
	if calls.Load() != 2 {
		t.Fatalf("panggilan: %d", calls.Load())
	}
	if time.Since(start) < 600*time.Millisecond {
		t.Fatalf("tidak menunggu sebelum mengulang")
	}
}

func TestAIBaseURLValidation(t *testing.T) {
	bad := []string{"http://example.com/v1", "ftp://x", "https://user:pass@example.com", ""}
	for _, b := range bad {
		if b == "" {
			continue // kosong berarti memakai bawaan penyedia
		}
		if _, err := NewAIClient("custom", "m", b, "k", 0.3); err == nil {
			t.Errorf("seharusnya ditolak: %q", b)
		}
	}
	for _, b := range []string{"http://localhost:11434/v1", "http://127.0.0.1:8080", "https://api.example.com/v1"} {
		if _, err := NewAIClient("custom", "m", b, "k", 0.3); err != nil {
			t.Errorf("seharusnya diterima: %q (%v)", b, err)
		}
	}
	if _, err := NewAIClient("custom", "m", "", "k", 0.3); err == nil {
		t.Fatal("custom tanpa base harus ditolak")
	}
}

func TestAIThinkDibuang(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"<think>proses</think>Jawaban bersih"}}]}`))
	}))
	defer srv.Close()
	c, _ := NewAIClient("groq", "openai/gpt-oss-120b", srv.URL, "k", 0.3)
	text, err := c.Generate(context.Background(), "sys", nil, "hai", 0.3)
	if err != nil || text != "Jawaban bersih" {
		t.Fatalf("text=%q err=%v", text, err)
	}
}

func TestLoginHelpers(t *testing.T) {
	cases := map[string]string{
		"0812-3456-7890":    "6281234567890",
		"+62 812 3456 7890": "6281234567890",
		"6281234567890":     "6281234567890",
		"123":               "",
	}
	for in, want := range cases {
		if got := normalizePhone(in); got != want {
			t.Errorf("normalizePhone(%q)=%q want %q", in, got, want)
		}
	}
	e := &Engine{loginSecret: []byte("rahasia")}
	h1 := e.codeHash("chal", "123456")
	h2 := e.codeHash("chal", "123456")
	h3 := e.codeHash("chal", "654321")
	if h1 != h2 || h1 == h3 || len(h1) != 64 {
		t.Fatalf("hash tidak konsisten: %s %s %s", h1, h2, h3)
	}
	for _, n := range []int{4, 6} {
		code := randomCode(n)
		if len(code) != n {
			t.Errorf("randomCode(%d)=%q", n, code)
		}
	}
}
