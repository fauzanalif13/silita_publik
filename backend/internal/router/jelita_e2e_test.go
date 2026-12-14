package router_test

// Uji integrasi end-to-end Asisten JELITA.
//
// Dijalankan hanya bila JELITA_TEST_DSN diisi, mis.:
//
//	JELITA_TEST_DSN='host=127.0.0.1 port=55432 user=postgres password=postgres dbname=test sslmode=disable' \
//	  go test ./internal/router -run TestJelitaE2E -v
//
// Tes ini memakai PostgreSQL sungguhan (skema dimigrasikan), gateway WhatsApp
// palsu, dan penyedia AI palsu. Tidak ada pesan WhatsApp nyata yang dikirim.

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/tamalanreakec/silita-backend/internal/asisten"
	"github.com/tamalanreakec/silita-backend/internal/config"
	"github.com/tamalanreakec/silita-backend/internal/database"
	"github.com/tamalanreakec/silita-backend/internal/jelita"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/router"
)

type kiriman struct {
	To   []string `json:"to"`
	Text string   `json:"text"`
	Key  string   `json:"key"`
}

type gatewayPalsu struct {
	mu    sync.Mutex
	sends []kiriman
}

func (g *gatewayPalsu) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/status", func(w http.ResponseWriter, r *http.Request) {
		writeEnvelope(w, map[string]any{
			"session": map[string]any{"state": "connected", "phone": "628000000000", "name": "JELITA Uji"},
			"queue":   map[string]any{"pending": 0, "sent": 0, "failed": 0, "lastHour": 0, "perHour": 120, "recent": []any{}},
		})
	})
	mux.HandleFunc("/check", func(w http.ResponseWriter, r *http.Request) {
		writeEnvelope(w, map[string]any{"exists": true, "phone": "6281234567890"})
	})
	mux.HandleFunc("/send", func(w http.ResponseWriter, r *http.Request) {
		var k kiriman
		_ = json.NewDecoder(r.Body).Decode(&k)
		g.mu.Lock()
		g.sends = append(g.sends, k)
		g.mu.Unlock()
		writeEnvelope(w, map[string]any{"queued": len(k.To), "messages": 1, "pending": 0})
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { writeEnvelope(w, map[string]any{}) })
	return mux
}

func writeEnvelope(w http.ResponseWriter, data any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "data": data})
}

func (g *gatewayPalsu) snapshot() []kiriman {
	g.mu.Lock()
	defer g.mu.Unlock()
	return append([]kiriman(nil), g.sends...)
}

func (g *gatewayPalsu) cari(sub string) (kiriman, bool) {
	for _, s := range g.snapshot() {
		if strings.Contains(s.Text, sub) {
			return s, true
		}
	}
	return kiriman{}, false
}

func TestJelitaE2E(t *testing.T) {
	dsn := os.Getenv("JELITA_TEST_DSN")
	if dsn == "" {
		t.Skip("JELITA_TEST_DSN kosong; uji integrasi dilewati")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("koneksi DB: %v", err)
	}
	if err := database.Migrate(db); err != nil {
		t.Fatalf("migrasi: %v", err)
	}
	// Bersihkan data uji dari eksekusi sebelumnya.
	for _, tbl := range []string{
		"silita_jelita_messages", "silita_jelita_chats", "silita_jelita_log",
		"silita_jelita_kb", "silita_jelita_settings", "silita_wa_login_challenges",
		"silita_employee_profiles", "silita_users",
	} {
		db.Exec("DELETE FROM " + tbl)
	}

	gw := &gatewayPalsu{}
	gwSrv := httptest.NewServer(gw.handler())
	defer gwSrv.Close()

	aiSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Jawaban AI uji dari SILITA."}}]}`))
	}))
	defer aiSrv.Close()

	cfg := &config.Config{
		Env: "test", Port: "0", JWTSecret: "jwt-secret-uji-yang-panjang",
		AllowedOrigins: []string{"http://localhost"},
		RateLimitRPS:   100, RateLimitBurst: 200,
		UploadsDir: t.TempDir(), PublicBaseURL: "http://localhost",
		WAURL: gwSrv.URL, WASecret: "wa-secret-uji-1234567890",
	}
	box, err := asisten.NewBox("kunci-asisten-uji")
	if err != nil {
		t.Fatal(err)
	}
	wa := asisten.NewWA(cfg.WAURL, cfg.WASecret)
	aeng := asisten.NewEngine(db, box, wa, cfg.UploadsDir, cfg.PublicBaseURL)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	jeng := jelita.NewEngine(db, box, wa, cfg.JWTSecret)
	jeng.Start(ctx)
	r := router.Setup(cfg, db, aeng, jeng)

	// Akun superadmin + nomor WhatsApp terdaftar.
	hash, _ := bcrypt.GenerateFromPassword([]byte("Rahasia123#"), bcrypt.DefaultCost)
	user := model.User{
		Username: "admin", Name: "Admin Uji", Role: model.RoleSuperadmin,
		Roles: model.RoleList{model.RoleSuperadmin}, PasswordHash: string(hash), IsActive: true,
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&model.EmployeeProfile{UserID: user.ID, NIP: "198001012000011001", Mobile: "0812-3456-7890"}).Error; err != nil {
		t.Fatal(err)
	}

	// 1. Login kata sandi.
	res := do(t, r, http.MethodPost, "/api/v1/auth/login", "", map[string]any{"username": "admin", "password": "Rahasia123#"})
	if res.Code != 200 {
		t.Fatalf("login: %d %s", res.Code, res.Body.String())
	}
	token := dataToken(t, res.Body.Bytes())

	// 2. Ringkasan JELITA.
	res = do(t, r, http.MethodGet, "/api/v1/jelita", token, nil)
	if res.Code != 200 {
		t.Fatalf("overview: %d %s", res.Code, res.Body.String())
	}
	var ov struct {
		Data struct {
			Setting struct {
				Aktif bool   `json:"aktif"`
				Mode  string `json:"mode"`
			} `json:"setting"`
			KB struct {
				Topik int `json:"topik"`
			} `json:"kb"`
		} `json:"data"`
	}
	_ = json.Unmarshal(res.Body.Bytes(), &ov)
	if !ov.Data.Setting.Aktif || ov.Data.KB.Topik < 30 {
		t.Fatalf("data awal JELITA tidak lengkap: %+v", ov.Data)
	}

	// 3. Simulator.
	res = do(t, r, http.MethodPost, "/api/v1/jelita/uji", token, map[string]any{"text": "syarat ktp hilang"})
	if res.Code != 200 || !strings.Contains(res.Body.String(), "topik:ktp_hilang") {
		t.Fatalf("simulator: %d %s", res.Code, res.Body.String())
	}

	// 4. Webhook pesan masuk → gateway mengirim balasan.
	masuk := map[string]any{
		"chatId": "628111222333", "phone": "628111222333", "pushName": "Warga Uji",
		"msgId": "wa-masuk-1", "text": "syarat ktp hilang", "timestamp": time.Now().Unix(),
	}
	res = do(t, r, http.MethodPost, "/api/v1/internal/jelita/wa", cfg.WASecret, masuk)
	if res.Code != 200 {
		t.Fatalf("webhook: %d %s", res.Code, res.Body.String())
	}
	kirim, ok := tungguKiriman(t, gw, "Surat Keterangan Hilang", 5*time.Second)
	if !ok {
		t.Fatalf("balasan JELITA tidak terkirim; kiriman: %+v", gw.snapshot())
	}
	if len(kirim.To) == 0 || kirim.To[0] != "628111222333" {
		t.Fatalf("tujuan salah: %+v", kirim)
	}

	// 5. Riwayat percakapan tersimpan.
	res = do(t, r, http.MethodGet, "/api/v1/jelita/percakapan/628111222333", token, nil)
	if res.Code != 200 || !strings.Contains(res.Body.String(), "wa-masuk-1") || !strings.Contains(res.Body.String(), "Surat Keterangan Hilang") {
		t.Fatalf("riwayat: %d %s", res.Code, res.Body.String())
	}

	// 6. Webhook duplikat tidak mengirim balasan kedua.
	sebelum := len(gw.snapshot())
	res = do(t, r, http.MethodPost, "/api/v1/internal/jelita/wa", cfg.WASecret, masuk)
	if res.Code != 200 {
		t.Fatalf("webhook duplikat: %d", res.Code)
	}
	time.Sleep(700 * time.Millisecond)
	if sesudah := len(gw.snapshot()); sesudah != sebelum {
		t.Fatalf("pesan duplikat dibalas lagi: %d → %d", sebelum, sesudah)
	}

	// 7. Login WhatsApp: kode dibaca dari pesan yang dikirim gateway palsu.
	res = do(t, r, http.MethodPost, "/api/v1/auth/wa/start", "", map[string]any{"identifier": "admin"})
	if res.Code != 200 {
		t.Fatalf("wa/start: %d %s", res.Code, res.Body.String())
	}
	var mulai struct {
		Data struct {
			Challenge string `json:"challenge"`
		} `json:"data"`
	}
	_ = json.Unmarshal(res.Body.Bytes(), &mulai)
	if mulai.Data.Challenge == "" {
		t.Fatalf("challenge kosong: %s", res.Body.String())
	}
	otp, ok := tungguKiriman(t, gw, "Kode verifikasi", 5*time.Second)
	if !ok {
		t.Fatalf("kode OTP tidak dikirim: %+v", gw.snapshot())
	}
	code := regexp.MustCompile(`\b(\d{6})\b`).FindStringSubmatch(otp.Text)
	if len(code) < 2 {
		t.Fatalf("kode OTP tidak terbaca dari: %q", otp.Text)
	}
	res = do(t, r, http.MethodPost, "/api/v1/auth/wa/verify", "", map[string]any{"challenge": mulai.Data.Challenge, "code": code[1]})
	if res.Code != 200 {
		t.Fatalf("wa/verify: %d %s", res.Code, res.Body.String())
	}
	if tok := dataToken(t, res.Body.Bytes()); tok == "" {
		t.Fatal("token login WA kosong")
	}
	// Kode tidak boleh dipakai dua kali.
	res = do(t, r, http.MethodPost, "/api/v1/auth/wa/verify", "", map[string]any{"challenge": mulai.Data.Challenge, "code": code[1]})
	if res.Code != 401 {
		t.Fatalf("kode sekali pakai gagal: %d %s", res.Code, res.Body.String())
	}

	// 8. Konfigurasi AI + uji koneksi.
	res = do(t, r, http.MethodPut, "/api/v1/jelita/ai", token, map[string]any{
		"provider": "custom", "model": "model-uji", "base_url": aiSrv.URL, "key": "sk-uji", "temperature": 0.2,
	})
	if res.Code != 200 || !strings.Contains(res.Body.String(), `"ready":true`) {
		t.Fatalf("simpan AI: %d %s", res.Code, res.Body.String())
	}
	res = do(t, r, http.MethodPost, "/api/v1/jelita/ai/test", token, map[string]any{})
	if res.Code != 200 || !strings.Contains(res.Body.String(), "Jawaban AI uji") {
		t.Fatalf("uji AI: %d %s", res.Code, res.Body.String())
	}

	// 9. Mode hibrida: pertanyaan tak dikenal dijawab AI.
	res = do(t, r, http.MethodPut, "/api/v1/jelita/config", token, map[string]any{"mode": "hibrida", "aktif": true})
	if res.Code != 200 {
		t.Fatalf("set mode: %d %s", res.Code, res.Body.String())
	}
	res = do(t, r, http.MethodPost, "/api/v1/internal/jelita/wa", cfg.WASecret, map[string]any{
		"chatId": "628111222333", "phone": "628111222333", "pushName": "Warga Uji",
		"msgId": "wa-masuk-2", "text": "apakah bisa memperpanjang paspor di sini", "timestamp": time.Now().Unix(),
	})
	if res.Code != 200 {
		t.Fatalf("webhook AI: %d", res.Code)
	}
	if _, ok := tungguKiriman(t, gw, "Jawaban AI uji dari SILITA", 8*time.Second); !ok {
		t.Fatalf("balasan AI tidak terkirim: %+v", gw.snapshot())
	}
	res = do(t, r, http.MethodGet, "/api/v1/jelita/percakapan/628111222333", token, nil)
	if !strings.Contains(res.Body.String(), `"sumber":"ai"`) {
		t.Fatalf("pesan AI tidak tercatat: %s", res.Body.String())
	}

	// 10. Ambil alih petugas → bot diam.
	res = do(t, r, http.MethodPost, "/api/v1/jelita/percakapan/628111222333/mode", token, map[string]any{"mode": "petugas"})
	if res.Code != 200 {
		t.Fatalf("ambil alih: %d %s", res.Code, res.Body.String())
	}
	sebelum = len(gw.snapshot())
	res = do(t, r, http.MethodPost, "/api/v1/internal/jelita/wa", cfg.WASecret, map[string]any{
		"chatId": "628111222333", "phone": "628111222333", "pushName": "Warga Uji",
		"msgId": "wa-masuk-3", "text": "halo", "timestamp": time.Now().Unix(),
	})
	if res.Code != 200 {
		t.Fatalf("webhook mode petugas: %d", res.Code)
	}
	time.Sleep(700 * time.Millisecond)
	if sesudah := len(gw.snapshot()); sesudah != sebelum {
		t.Fatalf("bot membalas saat mode petugas: %d → %d", sebelum, sesudah)
	}
	// Balasan manual petugas.
	res = do(t, r, http.MethodPost, "/api/v1/jelita/percakapan/628111222333/kirim", token, map[string]any{"text": "Halo, ini petugas kecamatan."})
	if res.Code != 200 {
		t.Fatalf("kirim manual: %d %s", res.Code, res.Body.String())
	}
	if _, ok := tungguKiriman(t, gw, "ini petugas kecamatan", 5*time.Second); !ok {
		t.Fatalf("pesan petugas tidak terkirim: %+v", gw.snapshot())
	}
}

func do(t *testing.T, h http.Handler, method, path, bearer string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var rd *bytes.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	} else {
		rd = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, path, rd)
	req.Header.Set("Content-Type", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func dataToken(t *testing.T, body []byte) string {
	t.Helper()
	var out struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		t.Fatalf("token: %v (%s)", err, body)
	}
	return out.Data.Token
}

func tungguKiriman(t *testing.T, gw *gatewayPalsu, sub string, d time.Duration) (kiriman, bool) {
	t.Helper()
	deadline := time.Now().Add(d)
	for time.Now().Before(deadline) {
		if k, ok := gw.cari(sub); ok {
			return k, true
		}
		time.Sleep(50 * time.Millisecond)
	}
	return kiriman{}, false
}

var _ = fmt.Sprintf
