package asisten

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

// ============================================================================
// Penyusun pesan WhatsApp. Ringkasan dibuat dengan ATURAN LOKAL (tanpa AI):
// jenis naskah ditebak dari perihal, yang mendesak diletakkan paling atas, dan
// aduan direkap per kelurahan. AI (Gemini) opsional: hanya menambah 1–2
// kalimat pembuka, menerima judul/perihal saja, dan naskah Rahasia/Terbatas
// tidak pernah dikirim ke AI.
// ============================================================================

// Batas aman di bawah batas gateway (3000 karakter).
const maxPesan = 2800

var zonaWITA = func() *time.Location {
	if loc, err := time.LoadLocation("Asia/Makassar"); err == nil {
		return loc
	}
	return time.FixedZone("WITA", 8*3600)
}()

var namaHari = []string{"Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"}
var namaBulan = []string{"", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"}

// Waktu memformat waktu WITA: "Senin, 14 Des 2026 10.05 WITA".
func Waktu(t time.Time) string {
	t = t.In(zonaWITA)
	return fmt.Sprintf("%s, %d %s %d %02d.%02d WITA", namaHari[t.Weekday()], t.Day(), namaBulan[t.Month()], t.Year(), t.Hour(), t.Minute())
}

// jenisNaskah menebak jenis dari perihal — cukup untuk menandai pesan.
func jenisNaskah(n Naskah) string {
	if n.Jenis != "" {
		return n.Jenis
	}
	h := strings.ToLower(n.Hal)
	switch {
	case strings.Contains(h, "undangan") || strings.Contains(h, "rapat") || strings.Contains(h, "zoom") || strings.Contains(h, "sosialisasi"):
		return "Undangan/Rapat"
	case strings.Contains(h, "surat edaran") || strings.HasPrefix(h, "edaran") || strings.Contains(h, " se "):
		return "Surat Edaran"
	case strings.Contains(h, "permohonan") || strings.Contains(h, "permintaan"):
		return "Permohonan"
	case strings.Contains(h, "pemberitahuan") || strings.Contains(h, "informasi") || strings.Contains(h, "penyampaian"):
		return "Pemberitahuan"
	case strings.Contains(h, "keputusan") || strings.Contains(h, "sk "):
		return "Keputusan"
	case strings.Contains(h, "laporan"):
		return "Laporan"
	case strings.Contains(h, "nota dinas"):
		return "Nota Dinas"
	case strings.Contains(h, "tugas"):
		return "Surat Tugas"
	}
	return ""
}

// mendesak: urgensi/sifat menandakan perlu ditangani cepat.
func mendesak(n Naskah) bool {
	s := strings.ToLower(n.Urgensi + " " + n.Sifat + " " + n.Hal)
	for _, k := range []string{"segera", "sangat segera", "penting", "mendesak", "kilat", "urgent"} {
		if strings.Contains(s, k) {
			return true
		}
	}
	return false
}

// rahasia: naskah bersifat rahasia/terbatas — isi perihal tidak disebarkan.
func rahasia(n Naskah) bool {
	s := strings.ToLower(n.Sifat)
	return strings.Contains(s, "rahasia") || strings.Contains(s, "terbatas")
}

func potong(s string, n int) string {
	s = strings.TrimSpace(reSpaces.ReplaceAllString(s, " "))
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:n-1])) + "…"
}

func rekapKelurahan(list []Aduan) string {
	count := map[string]int{}
	for _, a := range list {
		k := a.Kelurahan
		if k == "" {
			k = "(tanpa kelurahan)"
		}
		count[k]++
	}
	keys := make([]string, 0, len(count))
	for k := range count {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if count[keys[i]] != count[keys[j]] {
			return count[keys[i]] > count[keys[j]]
		}
		return keys[i] < keys[j]
	})
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, fmt.Sprintf("%s %d", k, count[k]))
	}
	return strings.Join(parts, ", ")
}

func firstNonEmpty(xs ...string) string {
	for _, x := range xs {
		if strings.TrimSpace(x) != "" {
			return x
		}
	}
	return ""
}

// tanggalPendek: "2026-12-13", "2026-12-13T…", "13/12/2026 09:57" → "13 Des 2026".
func tanggalPendek(s string) string {
	s = strings.TrimSpace(s)
	for _, layout := range []string{time.RFC3339, "2006-01-02 15:04:05", "2006-01-02", "02/01/2006 15:04:05", "02/01/2006"} {
		n := len(layout)
		if len(s) < n && layout != time.RFC3339 {
			continue
		}
		cand := s
		if layout != time.RFC3339 && len(s) > n {
			cand = s[:n]
		}
		if t, err := time.ParseInLocation(layout, cand, zonaWITA); err == nil {
			t = t.In(zonaWITA)
			return fmt.Sprintf("%d %s %d", t.Day(), namaBulan[t.Month()], t.Year())
		}
	}
	return potong(s, 30)
}

func potongPesan(s string) string {
	if utf8.RuneCountInString(s) <= maxPesan {
		return s
	}
	r := []rune(s)
	return string(r[:maxPesan-30]) + "\n…(dipotong)"
}

// ---------------------------------------------------------------------------
// Jam tenang
// ---------------------------------------------------------------------------

func parseJam(s string) (int, bool) {
	var h, m int
	if _, err := fmt.Sscanf(strings.TrimSpace(s), "%d:%d", &h, &m); err != nil || h < 0 || h > 23 || m < 0 || m > 59 {
		return 0, false
	}
	return h*60 + m, true
}

// DalamJamTenang: true bila now (WITA) berada di rentang mulai–selesai
// (rentang boleh melewati tengah malam, mis. 21:00–06:00).
func DalamJamTenang(aktif bool, mulai, selesai string, now time.Time) bool {
	if !aktif {
		return false
	}
	a, ok1 := parseJam(mulai)
	z, ok2 := parseJam(selesai)
	if !ok1 || !ok2 || a == z {
		return false
	}
	t := now.In(zonaWITA)
	cur := t.Hour()*60 + t.Minute()
	if a < z {
		return cur >= a && cur < z
	}
	return cur >= a || cur < z
}

// ---------------------------------------------------------------------------
// AI opsional (Gemini)
// ---------------------------------------------------------------------------

// DefaultAIModel adalah model Gemini bawaan (tingkat gratis tersedia).
const DefaultAIModel = "gemini-2.5-flash"

// PembukaAI meminta 1–2 kalimat ringkasan dari daftar judul. Gagal → "" (pesan
// tetap terkirim dengan ringkasan aturan lokal).
func PembukaAI(ctx context.Context, key, model, jenis string, judul []string) (string, error) {
	if key == "" || len(judul) == 0 {
		return "", nil
	}
	if model == "" {
		model = DefaultAIModel
	}
	if len(judul) > 20 {
		judul = judul[:20]
	}
	prompt := "Anda asisten administrasi Kecamatan Tamalanrea, Makassar. Berikut daftar " + jenis +
		" yang baru masuk. Tulis SATU atau DUA kalimat ringkas dalam bahasa Indonesia baku untuk staf: " +
		"apa pokok isinya dan mana yang perlu didahulukan. Jangan mengarang detail yang tidak ada. " +
		"Tanpa salam, tanpa daftar, tanpa format markdown.\n\n- " + strings.Join(judul, "\n- ")
	body, _ := json.Marshal(map[string]any{
		"contents":         []any{map[string]any{"parts": []any{map[string]any{"text": prompt}}}},
		"generationConfig": map[string]any{"temperature": 0.2, "maxOutputTokens": 160},
	})
	c, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(c, http.MethodPost,
		"https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", key)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode >= 400 {
		return "", fmt.Errorf("AI menjawab HTTP %d", res.StatusCode)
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
	if json.Unmarshal(raw, &out) != nil || len(out.Candidates) == 0 || len(out.Candidates[0].Content.Parts) == 0 {
		return "", errors.New("jawaban AI kosong")
	}
	txt := strings.TrimSpace(out.Candidates[0].Content.Parts[0].Text)
	txt = strings.ReplaceAll(txt, "*", "")
	return "_Ringkasan AI:_ " + potong(txt, 400), nil
}
