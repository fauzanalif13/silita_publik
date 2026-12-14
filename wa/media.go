package main

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"google.golang.org/protobuf/proto"
)

// Lampiran pesan: gambar (foto aduan) atau dokumen (PDF surat). Isi berkas disimpan
// sekali di data/media/<sha256> (dipakai bersama oleh semua penerima) dan dihapus
// setelah tidak ada lagi pesan antrean yang merujuknya. Antrean JSON hanya memuat
// rujukan berkas, bukan isinya.
const (
	maxMediaBytes  = 16 << 20 // batas per berkas (WhatsApp: gambar ±16 MB)
	maxMediaPerReq = 10
	maxSendBody    = 48 << 20 // batas JSON /send (base64 ≈ 1,34× ukuran berkas)
)

type mediaIn struct {
	Kind     string `json:"kind"` // image | document
	Data     string `json:"data"` // base64
	Mime     string `json:"mime"`
	FileName string `json:"filename"`
	Caption  string `json:"caption"`
}

type jobMedia struct {
	Kind     string `json:"kind"`
	Path     string `json:"path"`
	Mime     string `json:"mime"`
	FileName string `json:"filename,omitempty"`
	Caption  string `json:"caption,omitempty"`
}

// outMsg adalah satu pesan yang dikirim: teks saja, atau lampiran (+keterangan).
type outMsg struct {
	Text  string
	Media *jobMedia
}

func (q *queue) mediaDir() string { return filepath.Join(q.cfg.dataDir, "media") }

// storeMedia memeriksa & menyimpan lampiran, mengembalikan rujukannya.
func (q *queue) storeMedia(in []mediaIn) ([]*jobMedia, error) {
	if len(in) > maxMediaPerReq {
		return nil, fmt.Errorf("Lampiran terlalu banyak (maks. %d).", maxMediaPerReq)
	}
	out := make([]*jobMedia, 0, len(in))
	for i, m := range in {
		if m.Kind != "image" && m.Kind != "document" {
			return nil, fmt.Errorf("Lampiran %d: jenis harus image atau document.", i+1)
		}
		data, err := base64.StdEncoding.DecodeString(m.Data)
		if err != nil || len(data) == 0 {
			return nil, fmt.Errorf("Lampiran %d: data base64 tidak valid.", i+1)
		}
		if len(data) > maxMediaBytes {
			return nil, fmt.Errorf("Lampiran %d terlalu besar (maks. 16 MB).", i+1)
		}
		mime := strings.TrimSpace(m.Mime)
		if mime == "" || mime == "application/octet-stream" {
			mime = http.DetectContentType(data)
		}
		if m.Kind == "image" && !strings.HasPrefix(mime, "image/") {
			return nil, fmt.Errorf("Lampiran %d bukan gambar (%s).", i+1, mime)
		}
		if utf8.RuneCountInString(m.Caption) > 1000 {
			m.Caption = string([]rune(m.Caption)[:1000])
		}
		name := filepath.Base(strings.TrimSpace(m.FileName))
		if name == "." || name == "/" {
			name = ""
		}
		sum := sha256.Sum256(data)
		path := filepath.Join(q.mediaDir(), hex.EncodeToString(sum[:]))
		if err := os.MkdirAll(q.mediaDir(), 0o700); err != nil {
			return nil, err
		}
		if _, err := os.Stat(path); err != nil {
			tmp := path + ".tmp"
			if err := os.WriteFile(tmp, data, 0o600); err != nil {
				return nil, err
			}
			if err := os.Rename(tmp, path); err != nil {
				return nil, err
			}
		}
		out = append(out, &jobMedia{Kind: m.Kind, Path: path, Mime: mime, FileName: name, Caption: strings.TrimSpace(m.Caption)})
	}
	return out, nil
}

// releaseMediaLocked menghapus berkas yang tidak lagi dirujuk antrean. q.mu terkunci.
func (q *queue) releaseMediaLocked(j *job) {
	if j.Media == nil {
		return
	}
	for _, x := range q.jobs {
		if x != j && x.Media != nil && x.Media.Path == j.Media.Path {
			return
		}
	}
	_ = os.Remove(j.Media.Path)
}

// cleanOrphans menghapus berkas media yang tidak dirujuk antrean (mis. sisa mati listrik).
func (q *queue) cleanOrphans() {
	q.mu.Lock()
	defer q.mu.Unlock()
	used := map[string]bool{}
	for _, j := range q.jobs {
		if j.Media != nil {
			used[j.Media.Path] = true
		}
	}
	entries, _ := os.ReadDir(q.mediaDir())
	for _, e := range entries {
		p := filepath.Join(q.mediaDir(), e.Name())
		if !used[p] {
			_ = os.Remove(p)
		}
	}
}

// buildMedia mengunggah berkas ke server WhatsApp lalu menyusun pesannya.
func (gw *gateway) buildMedia(ctx context.Context, m *jobMedia) (*waE2E.Message, error) {
	data, err := os.ReadFile(m.Path)
	if err != nil {
		return nil, errors.New("berkas lampiran hilang dari antrean")
	}
	cli := gw.client()
	if cli == nil {
		return nil, errors.New("WhatsApp belum tersambung")
	}
	kind := whatsmeow.MediaDocument
	if m.Kind == "image" {
		kind = whatsmeow.MediaImage
	}
	up, err := cli.Upload(ctx, data, kind)
	if err != nil {
		return nil, fmt.Errorf("unggah lampiran gagal: %w", err)
	}
	if m.Kind == "image" {
		return &waE2E.Message{ImageMessage: &waE2E.ImageMessage{
			Caption: proto.String(m.Caption), Mimetype: proto.String(m.Mime),
			URL: proto.String(up.URL), DirectPath: proto.String(up.DirectPath), MediaKey: up.MediaKey,
			FileEncSHA256: up.FileEncSHA256, FileSHA256: up.FileSHA256, FileLength: proto.Uint64(up.FileLength),
		}}, nil
	}
	name := m.FileName
	if name == "" {
		name = "lampiran"
	}
	return &waE2E.Message{DocumentMessage: &waE2E.DocumentMessage{
		Caption: proto.String(m.Caption), Mimetype: proto.String(m.Mime), FileName: proto.String(name), Title: proto.String(name),
		URL: proto.String(up.URL), DirectPath: proto.String(up.DirectPath), MediaKey: up.MediaKey,
		FileEncSHA256: up.FileEncSHA256, FileSHA256: up.FileSHA256, FileLength: proto.Uint64(up.FileLength),
	}}, nil
}
