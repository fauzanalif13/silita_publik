package main

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestNormalizePhone(t *testing.T) {
	cases := map[string]string{
		"0812-3456-7890":    "6281234567890",
		"+62 812 3456 789":  "62812345678" + "9",
		"81234567890":       "6281234567890",
		"6281234567890":     "6281234567890",
		"0062812345678":     "62812345678",
		"+1 (415) 555-0100": "14155550100",
	}
	for in, want := range cases {
		if got, ok := normalizePhone(in); !ok || got != want {
			t.Errorf("normalizePhone(%q) = %q,%v want %q", in, got, ok, want)
		}
	}
	for _, bad := range []string{"", "123", "abc", "0", "1234567890123456"} {
		if _, ok := normalizePhone(bad); ok {
			t.Errorf("normalizePhone(%q) should fail", bad)
		}
	}
	if got := maskPhone("081234567890"); got != "6281******890" {
		t.Errorf("maskPhone = %q", got)
	}
}

type fakeSender struct {
	mu   sync.Mutex
	sent []string
	fail map[string]error
	perm map[string]bool
	wake chan struct{}
	isOn bool
}

func (f *fakeSender) ready() bool             { return f.isOn }
func (f *fakeSender) wakeup() <-chan struct{} { return f.wake }
func (f *fakeSender) deliver(_ context.Context, to string, msg outMsg) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if err := f.fail[to]; err != nil {
		return f.perm[to], err
	}
	text := msg.Text
	if msg.Media != nil {
		text = "[" + msg.Media.Kind + ":" + msg.Media.FileName + "]" + msg.Media.Caption
	}
	f.sent = append(f.sent, to+":"+text)
	return false, nil
}

func testQueue(t *testing.T, s sender) *queue {
	cfg := config{dataDir: t.TempDir(), perHour: 3, perTarget: 2, maxAge: time.Hour, gapMin: time.Millisecond, gapMax: 2 * time.Millisecond}
	return newQueue(cfg, s)
}

func TestQueueDedupeAndValidation(t *testing.T) {
	q := testQueue(t, &fakeSender{wake: make(chan struct{})})
	r, err := q.enqueue([]string{"0812345678901", "0812345678901", "bad"}, "Halo", "conv:1")
	if err != nil || r.Queued != 1 || len(r.Invalid) != 1 {
		t.Fatalf("enqueue = %+v %v", r, err)
	}
	r, _ = q.enqueue([]string{"0812345678901"}, "Halo lagi", "conv:1")
	if r.Queued != 0 || r.Skipped != 1 {
		t.Fatalf("dedupe failed: %+v", r)
	}
	if _, err := q.enqueue([]string{"0812345678901"}, "  ", ""); err == nil {
		t.Fatal("empty text accepted")
	}
	// tanpa kunci: tidak didedupe
	r, _ = q.enqueue([]string{"0812345678901"}, "tes", "")
	if r.Queued != 1 || r.Pending != 2 {
		t.Fatalf("no-key enqueue: %+v", r)
	}
	// antrean tersimpan dan terbaca lagi
	q2 := newQueue(q.cfg, q.gw)
	if len(q2.jobs) != 2 {
		t.Fatalf("persisted jobs = %d", len(q2.jobs))
	}
}

func TestQueueRateLimitsAndRetry(t *testing.T) {
	f := &fakeSender{wake: make(chan struct{}), isOn: true, fail: map[string]error{"6281111111111": errors.New("x")}, perm: map[string]bool{"6281111111111": true}}
	q := testQueue(t, f)
	q.enqueue([]string{"6282222222222"}, "a", "")
	q.enqueue([]string{"6282222222222"}, "b", "")
	q.enqueue([]string{"6282222222222"}, "c", "") // batas per nomor = 2/jam
	q.enqueue([]string{"6281111111111"}, "d", "") // gagal permanen
	q.enqueue([]string{"6283333333333"}, "e", "")
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	for i := 0; i < 10; i++ {
		j, _ := q.next(time.Now())
		if j == nil {
			break
		}
		perm, err := f.deliver(ctx, j.To, outMsg{Text: j.Text, Media: j.Media})
		q.finish(j, err, perm)
	}
	st := q.stats()
	if st["sent"] != 3 || st["failed"] != 1 || st["pending"] != 1 {
		t.Fatalf("stats = %+v, sent=%v", st, f.sent)
	}
	// batas global 3/jam tercapai
	q.enqueue([]string{"6284444444444"}, "f", "")
	if j, wait := q.next(time.Now()); j != nil || wait < 50*time.Minute {
		t.Fatalf("per-hour cap not applied: %v %v", j, wait)
	}
	if !strings.Contains(q.recent[0].To, "*") {
		t.Fatal("recent phone not masked")
	}
}

func TestAuth(t *testing.T) {
	cfg := config{secret: "s3cret-s3cret-s3cret", dataDir: t.TempDir(), perHour: 10, perTarget: 5, maxAge: time.Hour}
	q := newQueue(cfg, &fakeSender{wake: make(chan struct{})})
	h := routes(cfg, nil, q, nil)
	for _, tc := range []struct {
		auth string
		code int
	}{{"", 401}, {"Bearer salah", 401}, {"Bearer " + cfg.secret, 200}} {
		req := httptest.NewRequest(http.MethodPost, "/send", strings.NewReader(`{"to":["081234567890"],"text":"hai","key":"k"}`))
		if tc.auth != "" {
			req.Header.Set("Authorization", tc.auth)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != tc.code {
			t.Errorf("auth %q → %d want %d (%s)", tc.auth, rec.Code, tc.code, rec.Body)
		}
	}
}

func TestNormalizeTargetGroup(t *testing.T) {
	ok := map[string]string{
		"120363012345678901@g.us":       "120363012345678901@g.us",
		" 120363012345678901@G.US ":     "120363012345678901@g.us",
		"6281234567890-1612345678@g.us": "6281234567890-1612345678@g.us",
	}
	for in, want := range ok {
		got, isGroup, valid := normalizeTarget(in)
		if !valid || !isGroup || got != want {
			t.Errorf("normalizeTarget(%q) = %q,%v,%v want %q group", in, got, isGroup, valid, want)
		}
	}
	for _, bad := range []string{"abc@g.us", "123@g.us", "6281234567890@s.whatsapp.net", "1203630123456789x1@g.us"} {
		if _, _, valid := normalizeTarget(bad); valid {
			t.Errorf("normalizeTarget(%q) should fail", bad)
		}
	}
	if got, isGroup, valid := normalizeTarget("0812-3456-7890"); !valid || isGroup || got != "6281234567890" {
		t.Errorf("phone via normalizeTarget = %q,%v,%v", got, isGroup, valid)
	}
	if got := maskPhone("120363012345678901@g.us"); got != "grup…8901" {
		t.Errorf("maskPhone(group) = %q", got)
	}
}

func TestEnqueueMixesGroupsAndPhones(t *testing.T) {
	f := &fakeSender{wake: make(chan struct{}, 1), isOn: true}
	q := testQueue(t, f)
	r, err := q.enqueue([]string{"120363012345678901@g.us", "0812-3456-7890", "bukan@g.us"}, "Surat masuk baru", "srikandi:1")
	if err != nil {
		t.Fatal(err)
	}
	if r.Queued != 2 || len(r.Invalid) != 1 {
		t.Fatalf("queued=%d invalid=%v", r.Queued, r.Invalid)
	}
	// Kunci sama → tidak dikirim dua kali.
	r, _ = q.enqueue([]string{"120363012345678901@g.us"}, "Surat masuk baru", "srikandi:1")
	if r.Skipped != 1 || r.Queued != 0 {
		t.Fatalf("dedupe gagal: %+v", r)
	}
}

func TestEnqueueMediaSharedAndCleaned(t *testing.T) {
	f := &fakeSender{wake: make(chan struct{}, 1), isOn: true}
	q := testQueue(t, f)
	q.cfg.perHour, q.cfg.perTarget = 100, 100
	pdf := base64.StdEncoding.EncodeToString([]byte("%PDF-1.4 surat uji"))
	png := base64.StdEncoding.EncodeToString([]byte("\x89PNG\r\n\x1a\n0000IHDR"))
	r, err := q.enqueue([]string{"120363012345678901@g.us", "081234567890"}, "Surat baru", "srikandi:9",
		mediaIn{Kind: "document", Data: pdf, Mime: "application/pdf", FileName: "../../etc/Surat Undangan.pdf", Caption: "Lampiran surat"},
		mediaIn{Kind: "image", Data: png, Caption: "Foto"})
	if err != nil || r.Queued != 2 || r.Messages != 6 {
		t.Fatalf("enqueue: %+v %v", r, err)
	}
	files, _ := os.ReadDir(q.mediaDir())
	if len(files) != 2 {
		t.Fatalf("berkas media harus dipakai bersama: %d", len(files))
	}
	if q.jobs[1].Media.FileName != "Surat Undangan.pdf" || q.jobs[2].Media.Mime != "image/png" {
		t.Fatalf("nama/mime: %+v %+v", q.jobs[1].Media, q.jobs[2].Media)
	}
	// Antrean tersimpan hanya memuat rujukan berkas, bukan isinya.
	b, _ := os.ReadFile(q.file)
	if strings.Contains(string(b), "PDF-1.4") {
		t.Fatal("isi berkas tidak boleh masuk queue.json")
	}
	ctx := context.Background()
	for i := 0; i < 10; i++ {
		j, _ := q.next(time.Now())
		if j == nil {
			break
		}
		perm, err := f.deliver(ctx, j.To, outMsg{Text: j.Text, Media: j.Media})
		q.finish(j, err, perm)
	}
	if len(f.sent) != 6 || !strings.HasSuffix(f.sent[0], ":Surat baru") || !strings.Contains(f.sent[1], "[document:Surat Undangan.pdf]Lampiran surat") {
		t.Fatalf("urutan kirim: %v", f.sent)
	}
	files, _ = os.ReadDir(q.mediaDir())
	if len(files) != 0 {
		t.Fatalf("berkas media harus dihapus setelah terkirim: %d", len(files))
	}
	// Lampiran saja (tanpa teks) boleh; jenis salah ditolak; gambar palsu ditolak.
	if _, err := q.enqueue([]string{"081234567890"}, "", "x", mediaIn{Kind: "image", Data: png}); err != nil {
		t.Fatal(err)
	}
	if _, err := q.enqueue([]string{"081234567890"}, "a", "y", mediaIn{Kind: "video", Data: png}); err == nil {
		t.Fatal("jenis video harus ditolak")
	}
	if _, err := q.enqueue([]string{"081234567890"}, "a", "z", mediaIn{Kind: "image", Data: pdf}); err == nil {
		t.Fatal("PDF sebagai gambar harus ditolak")
	}
}
