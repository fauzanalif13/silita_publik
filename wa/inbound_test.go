package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

func TestMessageText(t *testing.T) {
	if s, h, l := messageText(&waE2E.Message{Conversation: proto.String("halo")}); s != "halo" || h || l {
		t.Fatalf("conversation: %q %v %v", s, h, l)
	}
	img := &waE2E.Message{ImageMessage: &waE2E.ImageMessage{Caption: proto.String("foto kartu")}}
	if s, h, _ := messageText(img); s != "foto kartu" || !h {
		t.Fatalf("image: %q %v", s, h)
	}
	loc := &waE2E.Message{LocationMessage: &waE2E.LocationMessage{}}
	if s, h, l := messageText(loc); s != "" || h || !l {
		t.Fatalf("location: %q %v %v", s, h, l)
	}
	if s, h, l := messageText(nil); s != "" || h || l {
		t.Fatal("nil message")
	}
}

func TestInboundFromEvent(t *testing.T) {
	jid := types.NewJID("6281234567890", types.DefaultUserServer)
	e := &events.Message{
		Info: types.MessageInfo{
			MessageSource: types.MessageSource{Chat: jid, Sender: jid},
			ID:            "ABC123", Timestamp: time.Now(), PushName: "Nurul",
		},
		Message: &waE2E.Message{Conversation: proto.String("syarat ktp")},
	}
	m := inboundFromEvent(e)
	if m == nil || m.ChatID != "6281234567890" || m.Text != "syarat ktp" || m.ID != "ABC123" || m.PushName != "Nurul" {
		t.Fatalf("inbound: %+v", m)
	}

	e.Info.IsFromMe = true
	if inboundFromEvent(e) != nil {
		t.Fatal("pesan sendiri harus diabaikan")
	}
	e.Info.IsFromMe = false
	e.Info.IsGroup = true
	if inboundFromEvent(e) != nil {
		t.Fatal("pesan grup harus diabaikan")
	}
	e.Info.IsGroup = false
	e.Info.Timestamp = time.Now().Add(-10 * time.Minute)
	if inboundFromEvent(e) != nil {
		t.Fatal("pesan lama harus diabaikan")
	}
	e.Info.Timestamp = time.Now()
	e.Message = &waE2E.Message{}
	if inboundFromEvent(e) != nil {
		t.Fatal("pesan kosong harus diabaikan")
	}
}

func TestInboundFromEventLID(t *testing.T) {
	lid := types.NewJID("123456789", "lid")
	phone := types.NewJID("628111222333", types.DefaultUserServer)
	e := &events.Message{
		Info: types.MessageInfo{
			MessageSource: types.MessageSource{Chat: lid, Sender: lid, SenderAlt: phone},
			ID:            "L1", Timestamp: time.Now(),
		},
		Message: &waE2E.Message{Conversation: proto.String("halo")},
	}
	m := inboundFromEvent(e)
	if m == nil || m.ChatID != "628111222333" || m.Phone != "628111222333" {
		t.Fatalf("LID: %+v", m)
	}
}

func TestInboundQueueKirimDanDedupe(t *testing.T) {
	var count int32
	var gotAuth string
	var got inboundMsg
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		b, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(b, &got)
		atomic.AddInt32(&count, 1)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	q := newInbound(config{webhookURL: srv.URL, webhookSecret: "rahasia-webhook", dataDir: t.TempDir()})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go q.run(ctx)

	m := inboundMsg{ID: "m1", ChatID: "6281234567890", Text: "halo", Timestamp: time.Now().Unix()}
	q.enqueue(m)
	q.enqueue(m) // duplikat harus diabaikan

	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if q.stats()["sent"].(int) == 1 {
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if got := atomic.LoadInt32(&count); got != 1 {
		t.Fatalf("webhook dipanggil %d kali", got)
	}
	if gotAuth != "Bearer rahasia-webhook" {
		t.Fatalf("auth: %q", gotAuth)
	}
	if got.ChatID != m.ChatID || got.Text != "halo" {
		t.Fatalf("payload: %+v", got)
	}
	st := q.stats()
	if st["pending"].(int) != 0 || st["sent"].(int) != 1 {
		t.Fatalf("stats: %+v", st)
	}
}

func TestInboundQueueRetryDanPermanen(t *testing.T) {
	q := newInbound(config{webhookURL: "http://127.0.0.1:1", webhookSecret: "x", dataDir: t.TempDir()})
	j := &inboundMsg{ID: "m", ChatID: "6281", Next: time.Now()}
	q.jobs = []*inboundMsg{j}

	q.finish(j, 500, "server sibuk", nil)
	if len(q.jobs) != 1 || j.Tries != 1 || !j.Next.After(time.Now()) {
		t.Fatalf("5xx harus dicoba ulang: jobs=%d tries=%d next=%v", len(q.jobs), j.Tries, j.Next)
	}
	q.finish(j, 200, "ok", nil)
	if len(q.jobs) != 0 || q.sent != 1 {
		t.Fatalf("sukses: jobs=%d sent=%d", len(q.jobs), q.sent)
	}

	j2 := &inboundMsg{ID: "m2", ChatID: "6281"}
	q.jobs = []*inboundMsg{j2}
	q.finish(j2, 400, "payload salah", nil)
	if len(q.jobs) != 0 {
		t.Fatal("400 harus dibuang, bukan diulang")
	}
}

func TestInboundQueuePersist(t *testing.T) {
	dir := t.TempDir()
	cfg := config{webhookURL: "http://127.0.0.1:1", webhookSecret: "x", dataDir: dir}
	q := newInbound(cfg)
	q.enqueue(inboundMsg{ID: "p1", ChatID: "6281", Text: "halo"})
	q2 := newInbound(cfg)
	if len(q2.jobs) != 1 || q2.jobs[0].ID != "p1" {
		t.Fatalf("antrean tidak dipulihkan: %+v", q2.jobs)
	}
}
