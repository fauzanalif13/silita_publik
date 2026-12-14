package asisten

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// Uji menyeluruh Engine dengan PostgreSQL sungguhan + server tiruan Srikandi,
// Lontara+, dan gateway WhatsApp. Dijalankan hanya bila SILITA_TEST_DSN diisi:
//   SILITA_TEST_DSN="host=/tmp/pg port=55432 user=postgres dbname=silita_test sslmode=disable" go test ./internal/asisten/

type waMedia struct {
	Kind     string `json:"kind"`
	Data     string `json:"data"`
	Mime     string `json:"mime"`
	FileName string `json:"filename"`
	Caption  string `json:"caption"`
}

type waSend struct {
	To    []string  `json:"to"`
	Text  string    `json:"text"`
	Key   string    `json:"key"`
	Media []waMedia `json:"media"`
}

type fakeWA struct {
	mu    sync.Mutex
	sent  []waSend
	state string
}

func (f *fakeWA) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /status", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer rahasia-gateway-1234" {
			w.WriteHeader(401)
			return
		}
		f.mu.Lock()
		defer f.mu.Unlock()
		fmt.Fprintf(w, `{"ok":true,"data":{"session":{"state":%q},"queue":{"pending":0}}}`, f.state)
	})
	mux.HandleFunc("POST /send", func(w http.ResponseWriter, r *http.Request) {
		var b waSend
		_ = json.NewDecoder(r.Body).Decode(&b)
		f.mu.Lock()
		f.sent = append(f.sent, b)
		f.mu.Unlock()
		fmt.Fprintf(w, `{"ok":true,"data":{"queued":%d,"messages":%d}}`, len(b.To), len(b.To)*(1+len(b.Media)))
	})
	return mux
}

func (f *fakeWA) count() int { f.mu.Lock(); defer f.mu.Unlock(); return len(f.sent) }
func (f *fakeWA) last() waSend {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.sent[len(f.sent)-1]
}

type fakeSrikandi struct {
	mu        sync.Mutex
	token     string
	refreshOK bool
	items     []map[string]any
	refreshes int
	pdfFor    string // naskah_id yang berkasnya tersedia
}

func (f *fakeSrikandi) handler() http.Handler {
	mux := http.NewServeMux()
	authed := func(w http.ResponseWriter, r *http.Request) bool {
		if r.Header.Get("Authorization") != "Bearer "+f.token {
			w.WriteHeader(401)
			fmt.Fprint(w, `{"success":false,"message":"Token kadaluarsa !"}`)
			return false
		}
		return true
	}
	mux.HandleFunc("GET /naskah-masuk/api/naskah-dinas/naskah-masuk", func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		if !authed(w, r) {
			return
		}
		if r.URL.Query().Get("organisasi_id") != "166840" {
			w.WriteHeader(400)
			return
		}
		b, _ := json.Marshal(map[string]any{"success": true, "result": map[string]any{"data": f.items}})
		w.Write(b)
	})
	mux.HandleFunc("POST /naskah-masuk/api/naskah-dinas/naskah-masuk/get-content-file-v2", func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		if !authed(w, r) {
			return
		}
		var b struct{ ID string }
		_ = json.NewDecoder(r.Body).Decode(&b)
		if b.ID != f.pdfFor {
			w.WriteHeader(404)
			fmt.Fprint(w, `{"message":"not found"}`)
			return
		}
		w.Header().Set("Content-Type", "application/pdf")
		fmt.Fprint(w, "%PDF-1.7 surat "+b.ID)
	})
	mux.HandleFunc("POST /user/api/auth/refresh", func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		f.refreshes++
		if !f.refreshOK {
			w.WriteHeader(401)
			return
		}
		f.token = fmt.Sprintf("token-baru-%02d-xxxxxxxxxxxxxxxxxxxx", f.refreshes)
		fmt.Fprintf(w, `{"result":{"authorization":{"token":%q}}}`, f.token)
	})
	return mux
}

// --- Lontara+ tiruan -------------------------------------------------------

type tiketTiruan struct {
	kec, kel, status string
	balasan          []string // id balasan
	foto             []string // id lampiran (laporan)
	fotoBalasan      map[string][]string
}

type fakeLontara struct {
	csrfN   int
	mu      sync.Mutex
	logins  int
	details int
	tasks   []string // id tiket di "Tugas Saya"
	tiket   map[string]*tiketTiruan
}

var pngKecil = func() []byte {
	b, _ := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
	return b
}()

func (f *fakeLontara) handler() http.Handler {
	mux := http.NewServeMux()
	authed := func(r *http.Request) bool { c, err := r.Cookie("sp_session"); return err == nil && c.Value == "ok" }
	toLogin := func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/admin/authentication", http.StatusFound)
	}
	mux.HandleFunc("GET /admin/authentication", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `<form action="/admin/authentication" method="post"><input type="hidden" name="csrf_token_name" value="csrfLOGIN" /><input name="email"><input name="password" type="password"></form>`)
	})
	mux.HandleFunc("POST /admin/authentication", func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		if r.Form.Get("csrf_token_name") != "csrfLOGIN" || r.Form.Get("email") != "petugas@kec.go.id" || r.Form.Get("password") != "s4ndi" {
			fmt.Fprint(w, `<html>authentication <input name="password"></html>`)
			return
		}
		f.mu.Lock()
		f.logins++
		f.mu.Unlock()
		http.SetCookie(w, &http.Cookie{Name: "sp_session", Value: "ok", Path: "/"})
		http.Redirect(w, r, "/admin/", http.StatusFound)
	})
	mux.HandleFunc("GET /admin/", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "beranda") })
	mux.HandleFunc("GET /admin/todo", func(w http.ResponseWriter, r *http.Request) {
		if !authed(r) {
			toLogin(w, r)
			return
		}
		f.mu.Lock()
		f.csrfN++ // seperti Lontara+ asli: token berganti saat halaman dimuat
		tok := fmt.Sprintf("csrf%d", f.csrfN)
		f.mu.Unlock()
		fmt.Fprintf(w, `<input type="hidden" name="csrf_token_name" value="lama-%s" /><script>var csrfData = {"formatted":{"csrf_token_name":"%s"},"token_name":"csrf_token_name","hash":"%s"};</script>`, tok, tok, tok)
	})
	mux.HandleFunc("POST /admin/tasks/table", func(w http.ResponseWriter, r *http.Request) {
		if !authed(r) {
			toLogin(w, r)
			return
		}
		_ = r.ParseForm()
		f.mu.Lock()
		defer f.mu.Unlock()
		if r.Form.Get("csrf_token_name") != fmt.Sprintf("csrf%d", f.csrfN) || r.Form.Get("my_tasks") != "1" {
			w.WriteHeader(419)
			return
		}
		rows := []any{}
		for i, id := range f.tasks {
			task := fmt.Sprint(37000 + i)
			rows = append(rows, []any{"", `<a href="/admin/tasks/view/` + task + `">` + task + `</a>`,
				`<a href="/admin/tasks/view/` + task + `">#` + id + ` - Judul ` + id + `</a> <a href="/admin/tickets/ticket/` + id + `">t</a>`,
				"Sedang Berlangsung Tandai sebagai Selesai", "07/12/2026", "", "Staf", "Tolong menjadi atensi", "Sedang"})
		}
		b, _ := json.Marshal(map[string]any{"iTotalRecords": len(rows), "aaData": rows})
		w.Write(b)
	})
	mux.HandleFunc("GET /admin/tickets/ticket/{id}", func(w http.ResponseWriter, r *http.Request) {
		if !authed(r) {
			toLogin(w, r)
			return
		}
		f.mu.Lock()
		defer f.mu.Unlock()
		f.details++
		t := f.tiket[r.PathValue("id")]
		if t == nil {
			w.WriteHeader(404)
			return
		}
		var b strings.Builder
		fmt.Fprintf(&b, `<html><form><input name="subject" value="Judul %s"><select name="status"><option selected>%s</option></select>
<div class="form-group"><label>* Kategori Aduan</label><select><option selected>Persampahan</option></select></div>
<div class="form-group"><label>* Kecamatan</label><select><option selected>%s</option></select></div>
<div class="form-group"><label>* Kelurahan</label><select><option selected>%s</option></select></div></form>
<div id="main-ticket-card" class="panel_s"><div id="main-ticket-body" class="panel-body"><div class="col-md-3 ticket-submitter-info"><p>Warga Rahasia<br>No. HP: 081200000000</p></div>
<div class="tc-content">Isi laporan</div><div class="preview_image">`, r.PathValue("id"), t.status, t.kec, t.kel)
		for _, id := range t.foto {
			fmt.Fprintf(&b, `<a href="%s/download/file/ticket/%s">foto%s.png</a>`, "http://"+r.Host, id, id)
		}
		b.WriteString(`</div></div></div>`)
		for _, rid := range t.balasan {
			fmt.Fprintf(&b, `<div class="panel_s"><div class="panel-body"><div class="ticket-submitter-info"><a href="/admin/profile/9">DLH - Budi</a></div><div data-reply-id="%s" class="tc-content">Balasan %s</div><div class="preview_image">`, rid, rid)
			for _, id := range t.fotoBalasan[rid] {
				fmt.Fprintf(&b, `<a href="%s/download/file/ticket/%s">hasil%s.png</a>`, "http://"+r.Host, id, id)
			}
			b.WriteString(`</div></div><div class="panel-footer"><span>Dikirim: 14/12/2026 10:00:00</span></div></div>`)
		}
		w.Write([]byte(b.String()))
	})
	mux.HandleFunc("GET /download/file/ticket/{id}", func(w http.ResponseWriter, r *http.Request) {
		if !authed(r) {
			toLogin(w, r)
			return
		}
		w.Write(pngKecil)
	})
	return mux
}

func TestEngineIntegration(t *testing.T) {
	dsn := os.Getenv("SILITA_TEST_DSN")
	if dsn == "" {
		t.Skip("SILITA_TEST_DSN kosong — uji integrasi dilewati")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	for _, tb := range []string{"silita_asisten_settings", "silita_asisten_penerima", "silita_asisten_items", "silita_asisten_log", "silita_asisten_kabar", "silita_notifications"} {
		db.Exec("DROP TABLE IF EXISTS " + tb)
	}
	if err := db.AutoMigrate(&model.AsistenSetting{}, &model.AsistenPenerima{}, &model.AsistenItem{}, &model.AsistenLog{}, &model.AsistenKabar{}, &model.Notification{}); err != nil {
		t.Fatal(err)
	}

	wa := &fakeWA{state: "connected"}
	waSrv := httptest.NewServer(wa.handler())
	defer waSrv.Close()
	sk := &fakeSrikandi{token: "token-awal-xxxxxxxxxxxxxxxxxxxxxx", refreshOK: true, pdfFor: "N-3", items: []map[string]any{
		{"id": 1, "hal": "Surat lama satu", "instansi_pengirim": "DINAS A"},
		{"id": 2, "hal": "Surat lama dua", "instansi_pengirim": "DINAS B"},
	}}
	skSrv := httptest.NewServer(sk.handler())
	defer skSrv.Close()
	srikandiUserAPI, srikandiNMAPI = skSrv.URL+"/user/api/", skSrv.URL+"/naskah-masuk/api/"

	box, _ := NewBox("kunci-uji")
	e := NewEngine(db, box, NewWA(waSrv.URL, "rahasia-gateway-1234"), t.TempDir(), "https://silita.test")
	ctx := context.Background()

	// Jalur pembaruan: baris lama tanpa kolom baru → bawaan diisi DAN disimpan.
	db.Exec(`INSERT INTO silita_asisten_settings (id, aktif) VALUES (1, false)`)
	if s0, _ := e.Setting(); !s0.LontaraLampiran || s0.LontaraMode != ModeLangsung {
		t.Fatalf("normalisasi: %+v", s0)
	}
	must(t, e.Update(map[string]any{"lontara_mode": ModeBerkala}))
	if s1, _ := e.Setting(); !s1.LontaraLampiran || !s1.LontaraUpdate || s1.LontaraMaksFoto != 3 {
		t.Fatalf("bawaan hilang setelah disimpan: %+v", s1)
	}
	must(t, e.Update(map[string]any{"lontara_mode": ModeLangsung}))
	s, err := e.Setting()
	if err != nil || s.SrikandiMode != ModeLangsung || !s.SrikandiLampiran || s.LontaraSumber != "tugas" || s.LontaraMaksFoto != 3 {
		t.Fatalf("setting bawaan: %+v %v", s, err)
	}
	tok, _ := box.Seal(sk.token)
	par, _ := box.Seal(`{"user_id":"777","group_role":"4","organisasi_id":"166840"}`)
	must(t, e.Update(map[string]any{"aktif": true, "srikandi_aktif": true, "srikandi_token_enc": tok, "srikandi_param_enc": par,
		"srikandi_tersambung_at": time.Now(), "jam_tenang_aktif": false, "notif_internal": true}))
	db.Create(&model.AsistenPenerima{Nama: "Grup Staf", Jenis: "grup", Tujuan: "120363012345678901@g.us", Sumber: []string{"srikandi", "lontara"}, Aktif: true})
	db.Create(&model.AsistenPenerima{Nama: "Admin", Jenis: "pribadi", Tujuan: "6281234567890", Sumber: []string{"sistem"}, Aktif: true})

	// ===== Srikandi =====
	// 1) Garis awal: tidak ada kabar.
	if h := e.PeriksaSrikandi(ctx); h.Galat != "" || !h.Baseline || h.Total != 2 {
		t.Fatalf("baseline: %+v", h)
	}
	if n, _ := e.Kirim(ctx, false); n != 0 || wa.count() != 0 {
		t.Fatal("baseline tidak boleh mengirim")
	}
	// 2) Mode langsung: satu naskah baru → satu pesan + PDF terlampir.
	sk.mu.Lock()
	sk.items = append([]map[string]any{{"id": 3, "naskah_id": "N-3", "nomor": "005/1/XII/2026", "hal": "Undangan Rapat Koordinasi", "instansi_pengirim": "BAPPEDA", "urgensi_naskah_nama": "Segera"}}, sk.items...)
	sk.mu.Unlock()
	if h := e.PeriksaSrikandi(ctx); h.Baru != 1 {
		t.Fatalf("baru: %+v", h)
	}
	if n, err := e.Kirim(ctx, false); err != nil || n != 1 || wa.count() != 1 {
		t.Fatalf("kirim langsung: %d %v", n, err)
	}
	m := wa.last()
	if !strings.Contains(m.Text, "❗ *Undangan Rapat Koordinasi*") || len(m.Media) != 1 || m.Media[0].Kind != "document" ||
		m.Media[0].FileName != "Naskah Masuk 005 1 XII 2026.pdf" || !strings.HasPrefix(m.Media[0].Mime, "application/pdf") {
		t.Fatalf("pesan srikandi: %+v", m)
	}
	if pdf, _ := base64.StdEncoding.DecodeString(m.Media[0].Data); !strings.HasPrefix(string(pdf), "%PDF") {
		t.Fatal("isi PDF salah")
	}
	// 3) Mode berkala 30 menit: dua naskah baru digabung dalam satu pesan, tidak segera.
	must(t, e.Update(map[string]any{"srikandi_mode": ModeBerkala, "srikandi_kirim_tiap": 30, "srikandi_lampiran": false}))
	sk.mu.Lock()
	sk.items = append([]map[string]any{{"id": 4, "hal": "Permohonan Data"}, {"id": 5, "hal": "Surat Rahasia", "sifat_naskah": "Rahasia"}}, sk.items...)
	sk.mu.Unlock()
	e.PeriksaSrikandi(ctx)
	before := wa.count()
	if n, _ := e.Kirim(ctx, false); n != 0 || wa.count() != before {
		t.Fatal("berkala: baru saja mengirim, harus menunggu 30 menit")
	}
	past := time.Now().Add(-31 * time.Minute)
	must(t, e.Update(map[string]any{"srikandi_kirim_at": past}))
	if n, _ := e.Kirim(ctx, false); n != 2 || wa.count() != before+1 {
		t.Fatalf("berkala setelah 30 menit: %d", n)
	}
	m = wa.last()
	if !strings.Contains(m.Text, "Ada *2 naskah masuk*") || strings.Contains(m.Text, "Surat Rahasia") || len(m.Media) != 0 {
		t.Fatalf("gabungan: %+v", m)
	}
	// 4) Template ubahan dipakai.
	tplJSON, _ := json.Marshal(map[string]string{TplSrikandiSatuan: "SURAT {hal} | {asal}"})
	must(t, e.Update(map[string]any{"srikandi_mode": ModeLangsung, "template": string(tplJSON)}))
	sk.mu.Lock()
	sk.items = append([]map[string]any{{"id": 6, "hal": "Edaran", "instansi_pengirim": "SETDA"}}, sk.items...)
	sk.mu.Unlock()
	e.PeriksaSrikandi(ctx)
	e.Kirim(ctx, false)
	if wa.last().Text != "SURAT Edaran | Setda" {
		t.Fatalf("template: %q", wa.last().Text)
	}
	// 5) Token kedaluwarsa → diperpanjang otomatis; refresh ditolak → perlu sambung → pengingat.
	sk.mu.Lock()
	sk.token = "token-server-berganti-xxxxxxxxxxxx"
	sk.mu.Unlock()
	if h := e.PeriksaSrikandi(ctx); h.Galat != "" {
		t.Fatalf("refresh otomatis: %+v", h)
	}
	sk.mu.Lock()
	sk.token, sk.refreshOK = "token-lain-xxxxxxxxxxxxxxxxxxxx", false
	sk.mu.Unlock()
	e.PeriksaSrikandi(ctx)
	s, _ = e.Setting()
	if s.SrikandiStatus != model.KoneksiPerluSambung {
		t.Fatalf("status: %s", s.SrikandiStatus)
	}
	before = wa.count()
	e.Pengingat(ctx)
	if wa.count() != before+1 || wa.last().To[0] != "6281234567890" || !strings.Contains(wa.last().Text, "Sesi Srikandi terputus") {
		t.Fatalf("pengingat: %+v", wa.last())
	}

	// ===== Lontara+ (Tugas Saya) =====
	lt := &fakeLontara{tasks: []string{"100", "101"}, tiket: map[string]*tiketTiruan{
		"100": {kec: "Tamalanrea", kel: "Kapasa", status: "Dalam Proses", balasan: []string{"r1"}, foto: []string{"900"}},
		"101": {kec: "Tamalanrea", kel: "Bira", status: "Dalam Proses"},
		"102": {kec: "Tamalanrea", kel: "Tamalanrea Indah", status: "Terbuka", foto: []string{"901", "902", "903", "904"}},
		"103": {kec: "Biringkanaya", kel: "Berua", status: "Terbuka"},
	}}
	ltSrv := httptest.NewServer(lt.handler())
	defer ltSrv.Close()
	sandi, _ := box.Seal("s4ndi")
	must(t, e.Update(map[string]any{"lontara_aktif": true, "lontara_url": ltSrv.URL, "lontara_email": "petugas@kec.go.id", "lontara_sandi_enc": sandi}))
	// Garis awal: tanpa membaca detail.
	if h := e.PeriksaLontara(ctx); h.Galat != "" || !h.Baseline || h.Total != 2 || lt.details != 0 {
		t.Fatalf("lontara baseline: %+v details=%d", h, lt.details)
	}
	// Token CSRF berganti di luar SILITA (mis. petugas membuka Lontara+): SILITA harus pulih sendiri.
	lt.mu.Lock()
	lt.csrfN += 5
	lt.mu.Unlock()
	// Pemeriksaan berikutnya: keadaan awal dibaca tanpa kabar; tugas baru (102) & tugas luar kecamatan (103).
	lt.mu.Lock()
	lt.tasks = append([]string{"102", "103"}, lt.tasks...)
	lt.mu.Unlock()
	h := e.PeriksaLontara(ctx)
	if h.Baru != 1 || h.Update != 0 || h.Diluar != 1 {
		t.Fatalf("lontara periksa: %+v", h)
	}
	if lt.logins != 1 {
		t.Fatalf("login=%d", lt.logins)
	}
	before = wa.count()
	if n, err := e.Kirim(ctx, false); err != nil || n != 1 {
		t.Fatalf("kirim aduan: %d %v", n, err)
	}
	m = wa.last()
	if !strings.Contains(m.Text, "*#102 Judul 102*") || !strings.Contains(m.Text, "Kel. Tamalanrea Indah") || !strings.Contains(m.Text, "3 foto terlampir.") ||
		len(m.Media) != 3 || m.Media[0].Kind != "image" || !strings.Contains(m.Media[0].Caption, "#102") {
		t.Fatalf("aduan baru: text=%q media=%d", m.Text, len(m.Media))
	}
	for _, bocor := range []string{"Warga Rahasia", "081200000000", "Biringkanaya"} {
		if strings.Contains(m.Text, bocor) {
			t.Fatalf("bocor %q", bocor)
		}
	}
	// Update: balasan baru + foto hasil + status berubah pada tiket 100.
	lt.mu.Lock()
	lt.tiket["100"].status = "Selesai"
	lt.tiket["100"].balasan = append(lt.tiket["100"].balasan, "r2")
	lt.tiket["100"].fotoBalasan = map[string][]string{"r2": {"950"}}
	lt.mu.Unlock()
	if h := e.PeriksaLontara(ctx); h.Update != 0 {
		t.Fatalf("detail baru dibaca ulang setelah %d menit, bukan tiap pemeriksaan: %+v", 10, h)
	}
	db.Exec(`UPDATE silita_asisten_items SET data = jsonb_set(data::jsonb, '{cek_at}', '"2026-01-01T00:00:00Z"')::text WHERE sumber = 'lontara'`)
	if h := e.PeriksaLontara(ctx); h.Update != 1 {
		t.Fatalf("update: %+v", h)
	}
	e.Kirim(ctx, false)
	m = wa.last()
	for _, want := range []string{"Update Aduan", "*#100 Judul 100*", "Dalam Proses → Selesai", "Balasan DLH - Budi:", "\"Balasan r2\"", "1 foto baru terlampir."} {
		if !strings.Contains(m.Text, want) {
			t.Fatalf("update kurang %q:\n%s", want, m.Text)
		}
	}
	if len(m.Media) != 1 {
		t.Fatalf("foto update: %d", len(m.Media))
	}
	// Mode jadwal: kabar ditahan sampai jam jadwal.
	nowW := time.Now().In(zonaWITA)
	next := nowW.Add(2 * time.Hour).Format("15:04")
	must(t, e.Update(map[string]any{"lontara_mode": ModeJadwal, "lontara_jadwal": next, "lontara_kirim_at": time.Now()}))
	lt.mu.Lock()
	lt.tiket["101"].status = "Ditutup"
	lt.mu.Unlock()
	db.Exec(`UPDATE silita_asisten_items SET data = jsonb_set(data::jsonb, '{cek_at}', '"2026-01-01T00:00:00Z"')::text WHERE sumber = 'lontara'`)
	e.PeriksaLontara(ctx)
	before = wa.count()
	if n, _ := e.Kirim(ctx, false); n != 0 || wa.count() != before {
		t.Fatal("jadwal: belum waktunya")
	}
	if n, _ := e.Kirim(ctx, true); n != 1 {
		t.Fatal("kirim sekarang mengabaikan jadwal")
	}

	// Notifikasi internal tercatat.
	var notif int64
	db.Model(&model.Notification{}).Where("title LIKE ?", "%pembaruan aduan%").Count(&notif)
	if notif == 0 {
		t.Fatal("notifikasi internal pembaruan tidak tercatat")
	}

	// WhatsApp putus → kabar ditahan, tidak hilang.
	wa.mu.Lock()
	wa.state = "connecting"
	wa.mu.Unlock()
	e.tambahKabar(model.SumberLontara, "baru", "999", "uji tahan", AduanKabar{ID: "999", Judul: "uji tahan"})
	if _, err := e.Kirim(ctx, true); err == nil || !strings.Contains(err.Error(), "belum tersambung") {
		t.Fatalf("seharusnya ditahan: %v", err)
	}
	var tertahan int64
	db.Model(&model.AsistenKabar{}).Where("terkirim = ?", false).Count(&tertahan)
	if tertahan != 1 {
		t.Fatalf("tertahan = %d", tertahan)
	}

	var logs []model.AsistenLog
	db.Order("id").Find(&logs)
	for _, l := range logs {
		t.Logf("log %-8s %-7s %-5s %s", l.Sumber, l.Jenis, l.Status, l.Ringkasan)
	}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
