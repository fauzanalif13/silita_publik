// Gateway WhatsApp SILITA (asisten notifikasi): layanan Go kecil yang memegang satu nomor
// WhatsApp (ditautkan lewat QR atau kode pairing dari dashboard SILITA) dan mengirim
// notifikasi ke nomor pribadi maupun grup WhatsApp.
//
// Diturunkan dari gateway Dekkeng AI (folder wa/ di repo dekkeng-ai) dengan tambahan:
// kirim ke grup (JID @g.us) dan daftar grup yang diikuti nomor ini (GET /groups).
//
// Mesinnya whatsmeow, pustaka Go yang juga menjadi inti engine GOWS di WAHA
// (github.com/devlikeapro/waha). Dipakai langsung agar tidak perlu kontainer WAHA
// (image ~4 GB, ratusan MB RAM): gateway ini cukup ~20–40 MB.
//
// Hanya backend SILITA yang memanggil layanan ini, di jaringan Docker internal,
// dengan header Authorization: Bearer WA_SECRET. Jangan buka port-nya ke publik.
package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	_ "golang.org/x/crypto/x509roots/fallback" // sertifikat CA bawaan: image FROM scratch
)

type config struct {
	addr      string
	secret    string
	dataDir   string
	device    string
	gapMin    time.Duration
	gapMax    time.Duration
	perHour   int
	perTarget int
	maxAge    time.Duration

	// Webhook pesan masuk (JELITA → backend SILITA). Kosong = tidak diteruskan.
	webhookURL    string
	webhookSecret string
}

func env(k, def string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return def
}

func envInt(k string, def int) int {
	if n, err := strconv.Atoi(os.Getenv(k)); err == nil && n > 0 {
		return n
	}
	return def
}

func loadConfig() config {
	return config{
		addr:    env("WA_ADDR", ":8080"),
		secret:  os.Getenv("WA_SECRET"),
		dataDir: env("WA_DATA", "./data"),
		device:  env("WA_DEVICE_NAME", "SILITA Tamalanrea"),
		// Jeda acak antarpesan dan batas per jam: menjaga pola kirim tetap wajar
		// agar nomor tidak ditandai spam oleh WhatsApp.
		gapMin:    time.Duration(envInt("WA_GAP_MIN_MS", 3500)) * time.Millisecond,
		gapMax:    time.Duration(envInt("WA_GAP_MAX_MS", 8000)) * time.Millisecond,
		perHour:   envInt("WA_PER_HOUR", 60),
		perTarget: envInt("WA_PER_TARGET_HOUR", 15),
		maxAge:    time.Duration(envInt("WA_MAX_AGE_MIN", 360)) * time.Minute,

		webhookURL:    env("WA_WEBHOOK_URL", ""),
		webhookSecret: env("WA_WEBHOOK_SECRET", os.Getenv("WA_SECRET")),
	}
}

func main() {
	log.SetFlags(log.LstdFlags | log.Lmsgprefix)
	log.SetPrefix("[silita-wa] ")
	cfg := loadConfig()
	// "silita-wa health": pemeriksaan kesehatan Docker (image tanpa shell/curl).
	if len(os.Args) > 1 && os.Args[1] == "health" {
		port := cfg.addr[strings.LastIndex(cfg.addr, ":"):]
		res, err := (&http.Client{Timeout: 3 * time.Second}).Get("http://127.0.0.1" + port + "/healthz")
		if err != nil || res.StatusCode != 200 {
			os.Exit(1)
		}
		os.Exit(0)
	}
	if len(cfg.secret) < 16 {
		log.Fatal("WA_SECRET wajib diisi (minimal 16 karakter).")
	}
	if err := os.MkdirAll(cfg.dataDir, 0o700); err != nil {
		log.Fatal(err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	inq := newInbound(cfg)
	gw, err := newGateway(ctx, cfg, inq)
	if err != nil {
		log.Fatal(err)
	}
	q := newQueue(cfg, gw)
	q.cleanOrphans()
	go q.run(ctx)
	go inq.run(ctx)

	srv := &http.Server{Addr: cfg.addr, Handler: routes(cfg, gw, q, inq), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 60 * time.Second, WriteTimeout: 60 * time.Second}
	go func() {
		<-ctx.Done()
		sh, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(sh)
	}()
	log.Printf("siap di %s", cfg.addr)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
	q.save()
	gw.close()
}

/* ---------- HTTP ---------- */

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("content-type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]any{"ok": false, "error": msg})
}

func readJSON(r *http.Request, v any) error { return readJSONLimit(r, v, 64<<10) }

func readJSONLimit(r *http.Request, v any, limit int64) error {
	r.Body = http.MaxBytesReader(nil, r.Body, limit)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		return errors.New("JSON tidak valid")
	}
	return nil
}

func authed(secret string, next http.HandlerFunc) http.HandlerFunc {
	want := []byte("Bearer " + secret)
	return func(w http.ResponseWriter, r *http.Request) {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), want) != 1 {
			fail(w, http.StatusUnauthorized, "tidak diizinkan")
			return
		}
		next(w, r)
	}
}

func routes(cfg config, gw *gateway, q *queue, inq *inboundQueue) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) })

	mux.HandleFunc("GET /status", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		session := map[string]any{"state": "off"}
		if gw != nil {
			session = gw.status()
		}
		var inbound map[string]any
		if inq != nil {
			inbound = inq.stats()
		}
		writeJSON(w, 200, map[string]any{"ok": true, "data": map[string]any{
			"session": session, "queue": q.stats(), "inbound": inbound,
			"features": []string{"groups", "media", "inbound"},
		}})
	}))

	mux.HandleFunc("POST /connect", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		if err := gw.connect(); err != nil {
			fail(w, 409, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "data": gw.status()})
	}))

	mux.HandleFunc("POST /pair", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		var b struct {
			Phone string `json:"phone"`
		}
		if err := readJSON(r, &b); err != nil {
			fail(w, 400, err.Error())
			return
		}
		phone, ok := normalizePhone(b.Phone)
		if !ok {
			fail(w, 400, "Nomor WhatsApp tidak valid.")
			return
		}
		code, err := gw.pair(r.Context(), phone)
		if err != nil {
			fail(w, 409, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "data": map[string]any{"code": code}})
	}))

	mux.HandleFunc("POST /logout", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		gw.logout(r.Context())
		writeJSON(w, 200, map[string]any{"ok": true, "data": gw.status()})
	}))

	mux.HandleFunc("POST /check", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		var b struct {
			Phone string `json:"phone"`
		}
		if err := readJSON(r, &b); err != nil {
			fail(w, 400, err.Error())
			return
		}
		phone, ok := normalizePhone(b.Phone)
		if !ok {
			fail(w, 400, "Nomor WhatsApp tidak valid.")
			return
		}
		_, exists, err := gw.resolve(r.Context(), phone)
		if err != nil {
			fail(w, 409, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "data": map[string]any{"phone": phone, "exists": exists}})
	}))

	mux.HandleFunc("GET /groups", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		groups, err := gw.groups(r.Context(), r.URL.Query().Get("refresh") == "1")
		if err != nil {
			fail(w, 409, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "data": groups})
	}))

	mux.HandleFunc("POST /send", authed(cfg.secret, func(w http.ResponseWriter, r *http.Request) {
		var b struct {
			To       []string  `json:"to"`
			Text     string    `json:"text"`
			Key      string    `json:"key"`
			Media    []mediaIn `json:"media"`
			Priority bool      `json:"priority"`
		}
		if err := readJSONLimit(r, &b, maxSendBody); err != nil {
			fail(w, 400, "JSON tidak valid atau lampiran terlalu besar")
			return
		}
		// Prioritas (kode OTP login): kirim langsung tanpa menunggu antrean
		// notifikasi. Hanya untuk satu tujuan teks dan pemanggil terautentikasi.
		if b.Priority && len(b.Media) == 0 && len(b.To) == 1 && gw != nil {
			phone, _, ok := normalizeTarget(b.To[0])
			if !ok {
				fail(w, 400, "Nomor WhatsApp tidak valid.")
				return
			}
			if !gw.ready() {
				fail(w, 409, "WhatsApp belum tersambung.")
				return
			}
			if strings.TrimSpace(b.Text) == "" {
				fail(w, 400, "Pesan kosong.")
				return
			}
			if _, err := gw.deliver(r.Context(), phone, outMsg{Text: b.Text}); err != nil {
				fail(w, 502, err.Error())
				return
			}
			writeJSON(w, 200, map[string]any{"ok": true, "data": map[string]any{"queued": 1, "messages": 1, "pending": 0, "priority": true}})
			return
		}
		res, err := q.enqueue(b.To, b.Text, b.Key, b.Media...)
		if err != nil {
			fail(w, 400, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "data": res})
	}))
	return mux
}
