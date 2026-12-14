package asisten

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
	"sort"
	"strconv"
	"strings"

	"golang.org/x/net/html"
)

// ============================================================================
// Lontara+: daftar "Tugas Saya" (tugas yang ditugaskan ke akun kecamatan —
// tabel yang tampil di Beranda dashboard petugas) dan detail tiket aduan
// (status, kategori, kelurahan, balasan petugas, dan foto lampiran).
//
// Kotak identitas pelapor pada tiket (nama, No. HP, email) SENGAJA tidak dibaca.
// ============================================================================

// Tugas adalah satu baris "Tugas Saya".
type Tugas struct {
	TaskID    string `json:"task_id"`
	TiketID   string `json:"tiket_id"`
	Judul     string `json:"judul"`
	Status    string `json:"status"`
	Mulai     string `json:"mulai"`
	Tag       string `json:"tag,omitempty"`
	Prioritas string `json:"prioritas,omitempty"`
}

// Lampiran adalah berkas yang dilampirkan pada tiket atau balasannya.
type Lampiran struct {
	ID   string `json:"id"`
	Nama string `json:"nama"`
	URL  string `json:"url"`
}

// Balasan adalah satu balasan petugas pada tiket.
type Balasan struct {
	ID       string     `json:"id"`
	Penulis  string     `json:"penulis"`
	Isi      string     `json:"isi"`
	Waktu    string     `json:"waktu"`
	Lampiran []Lampiran `json:"lampiran,omitempty"`
}

// TiketDetail adalah isi halaman tiket yang dipakai asisten.
type TiketDetail struct {
	ID        string     `json:"id"`
	Judul     string     `json:"judul"`
	Status    string     `json:"status"`
	Kategori  string     `json:"kategori"`
	Kecamatan string     `json:"kecamatan"`
	Kelurahan string     `json:"kelurahan"`
	Tanggal   string     `json:"tanggal"`
	Lokasi    string     `json:"lokasi"` // "lat,long" bila ada
	Isi       string     `json:"isi"`
	Lampiran  []Lampiran `json:"lampiran,omitempty"`
	Balasan   []Balasan  `json:"balasan,omitempty"`
	Tautan    string     `json:"tautan"`
}

// SemuaLampiran = lampiran laporan + lampiran semua balasan.
func (t *TiketDetail) SemuaLampiran() []Lampiran {
	out := append([]Lampiran(nil), t.Lampiran...)
	for _, b := range t.Balasan {
		out = append(out, b.Lampiran...)
	}
	return out
}

// Peta mengubah koordinat menjadi tautan Google Maps.
func (t *TiketDetail) Peta() string {
	if t.Lokasi == "" {
		return ""
	}
	return "https://maps.google.com/?q=" + t.Lokasi
}

// csrf token disimpan per klien (CodeIgniter memakai token yang sama sepanjang sesi).
func (l *Lontara) csrfToken(ctx context.Context, refresh bool) (string, error) {
	if l.csrf != "" && !refresh {
		return l.csrf, nil
	}
	res, page, err := l.req(ctx, http.MethodGet, "/admin/todo", nil, false)
	if err != nil {
		return "", err
	}
	if halamanLogin(res, page) {
		return "", errSesiLontara
	}
	l.csrf = findCSRF(page)
	return l.csrf, nil
}

// errCSRF: token CSRF kedaluwarsa (Lontara+ menjawab 419/403). Token berganti
// setiap halaman admin tertentu dimuat, jadi cukup diambil ulang lalu dicoba lagi.
var errCSRF = errors.New("token CSRF Lontara+ kedaluwarsa")

// Tugas mengambil "Tugas Saya" (my_tasks=1). Token kedaluwarsa → ambil ulang;
// sesi habis → login ulang. Masing-masing sekali.
func (l *Lontara) Tugas(ctx context.Context) ([]Tugas, error) {
	list, err := l.tugas(ctx, false)
	if errors.Is(err, errCSRF) {
		list, err = l.tugas(ctx, true)
	}
	if errors.Is(err, errSesiLontara) || errors.Is(err, errCSRF) {
		if err := l.Login(ctx); err != nil {
			return nil, err
		}
		list, err = l.tugas(ctx, true)
	}
	if errors.Is(err, errCSRF) {
		return nil, errors.New("Lontara+ menolak permintaan (token CSRF); coba lagi nanti")
	}
	return list, err
}

func (l *Lontara) tugas(ctx context.Context, refresh bool) ([]Tugas, error) {
	csrf, err := l.csrfToken(ctx, refresh)
	if err != nil {
		return nil, err
	}
	f := url.Values{}
	f.Set("draw", "1")
	f.Set("start", "0")
	f.Set("length", "100")
	for i := 0; i <= 9; i++ {
		p := fmt.Sprintf("columns[%d]", i)
		f.Set(p+"[data]", strconv.Itoa(i))
		f.Set(p+"[searchable]", "true")
		f.Set(p+"[orderable]", "true")
		f.Set(p+"[search][value]", "")
		f.Set(p+"[search][regex]", "false")
	}
	f.Set("order[0][column]", "1")
	f.Set("order[0][dir]", "desc")
	f.Set("search[value]", "")
	f.Set("search[regex]", "false")
	f.Set("my_tasks", "1")
	if csrf != "" {
		f.Set("csrf_token_name", csrf)
	}
	res, body, err := l.req(ctx, http.MethodPost, "/admin/tasks/table", f, true)
	if err != nil {
		return nil, err
	}
	if halamanLogin(res, body) {
		return nil, errSesiLontara
	}
	if res.StatusCode == 419 || res.StatusCode == http.StatusForbidden {
		l.csrf = ""
		return nil, errCSRF
	}
	if res.StatusCode >= 400 {
		return nil, fmt.Errorf("Lontara+ menjawab HTTP %d", res.StatusCode)
	}
	return parseTugas(body)
}

var (
	reTiketHref = regexp.MustCompile(`tickets/ticket/(\d+)`)
	reTaskHref  = regexp.MustCompile(`tasks/view/(\d+)`)
	reJudulTask = regexp.MustCompile(`^#\d+\s*-\s*(.+?)(?:\s+-\s+#\d+\s*-.*)?$`)
)

func parseTugas(body []byte) ([]Tugas, error) {
	var out struct {
		AaData []json.RawMessage `json:"aaData"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, errors.New("jawaban tabel tugas Lontara+ bukan JSON (sesi habis atau tampilan berubah)")
	}
	list := make([]Tugas, 0, len(out.AaData))
	for _, raw := range out.AaData {
		cells := rowCells(raw)
		joined := strings.Join(cells, " ")
		mt := reTiketHref.FindStringSubmatch(joined)
		if mt == nil {
			continue // tugas manual tanpa tiket aduan
		}
		cell := func(i int) string {
			if i < len(cells) {
				return cells[i]
			}
			return ""
		}
		t := Tugas{TiketID: mt[1], Mulai: cleanCell(cell(4)), Tag: cleanCell(cell(7)), Prioritas: cleanCell(cell(8))}
		if m := reTaskHref.FindStringSubmatch(joined); m != nil {
			t.TaskID = m[1]
		}
		name := judulCell(cell(2))
		if m := reJudulTask.FindStringSubmatch(name); m != nil {
			name = m[1]
		}
		t.Judul = strings.TrimSuffix(strings.TrimSpace(name), " Mulai Timer")
		st := cleanCell(cell(3))
		if i := strings.Index(st, " Tandai"); i > 0 {
			st = st[:i]
		}
		t.Status = st
		list = append(list, t)
	}
	return list, nil
}

// Tiket membaca halaman detail tiket. Sesi habis → login ulang sekali.
func (l *Lontara) Tiket(ctx context.Context, id string) (*TiketDetail, error) {
	if _, err := strconv.Atoi(id); err != nil {
		return nil, errors.New("nomor tiket tidak valid")
	}
	path := "/admin/tickets/ticket/" + id
	res, body, err := l.req(ctx, http.MethodGet, path, nil, false)
	if err == nil && halamanLogin(res, body) {
		if err = l.Login(ctx); err == nil {
			res, body, err = l.req(ctx, http.MethodGet, path, nil, false)
		}
	}
	if err != nil {
		return nil, err
	}
	if halamanLogin(res, body) {
		return nil, errSesiLontara
	}
	if res.StatusCode >= 400 {
		return nil, fmt.Errorf("tiket #%s: HTTP %d", id, res.StatusCode)
	}
	t, err := parseTiket(body, l.base)
	if err != nil {
		return nil, err
	}
	t.ID = id
	t.Tautan = l.base + path
	return t, nil
}

var (
	reLampiranID = regexp.MustCompile(`/download/file/ticket/(\d+)`)
	reLatLong    = regexp.MustCompile(`(?i)latitude:\s*(-?\d+(?:\.\d+)?)\s*,\s*longitude:\s*(-?\d+(?:\.\d+)?)`)
	reDikirim    = regexp.MustCompile(`(\d{2}/\d{2}/\d{4}(?: \d{2}:\d{2}(?::\d{2})?)?)`)
)

func parseTiket(body []byte, base string) (*TiketDetail, error) {
	doc, err := html.Parse(bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	t := &TiketDetail{}
	if n := findNode(doc, func(n *html.Node) bool { return isTag(n, "input") && attr(n, "name") == "subject" }); n != nil {
		t.Judul = strings.TrimSpace(attr(n, "value"))
	}
	if n := findNode(doc, func(n *html.Node) bool { return isTag(n, "select") && attr(n, "name") == "status" }); n != nil {
		t.Status = selectedOption(n)
	}
	t.Kategori = fieldByLabel(doc, "kategori")
	t.Kecamatan = fieldByLabel(doc, "kecamatan")
	t.Kelurahan = fieldByLabel(doc, "kelurahan")
	t.Tanggal = fieldByLabel(doc, "tanggal aduan")
	if m := reLatLong.FindStringSubmatch(fieldByLabel(doc, "lokasi aduan")); m != nil {
		t.Lokasi = m[1] + "," + m[2]
	}
	main := findNode(doc, func(n *html.Node) bool { return attr(n, "id") == "main-ticket-body" })
	if main == nil {
		return nil, errors.New("halaman tiket Lontara+ tidak dikenali (tampilan berubah?)")
	}
	if c := findNode(main, hasClass("tc-content")); c != nil {
		t.Isi = potongBaris(blockText(c), 600)
	}
	t.Lampiran = lampiranIn(main, base)
	// Balasan: setiap .tc-content ber-data-reply-id, beserta panel pembungkusnya.
	for _, c := range findAll(doc, func(n *html.Node) bool { return hasClass("tc-content")(n) && attr(n, "data-reply-id") != "" }) {
		b := Balasan{ID: attr(c, "data-reply-id"), Isi: potongBaris(blockText(c), 700)}
		panel := ancestor(c, hasClass("panel_s"))
		if panel != nil {
			if info := findNode(panel, hasClass("ticket-submitter-info")); info != nil {
				if a := findNode(info, func(n *html.Node) bool { return isTag(n, "a") && strings.Contains(attr(n, "href"), "/profile/") }); a != nil {
					b.Penulis = cleanCell(textOf(a))
				}
			}
			if f := findNode(panel, hasClass("panel-footer")); f != nil {
				if m := reDikirim.FindStringSubmatch(textOf(f)); m != nil {
					b.Waktu = m[1]
				}
			}
			b.Lampiran = lampiranIn(panel, base)
		}
		t.Balasan = append(t.Balasan, b)
	}
	return t, nil
}

func lampiranIn(root *html.Node, base string) []Lampiran {
	var out []Lampiran
	seen := map[string]bool{}
	for _, a := range findAll(root, func(n *html.Node) bool { return isTag(n, "a") && reLampiranID.MatchString(attr(n, "href")) }) {
		id := reLampiranID.FindStringSubmatch(attr(a, "href"))[1]
		if seen[id] {
			continue
		}
		seen[id] = true
		nama := ""
		for c := a.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.TextNode {
				nama += c.Data
			}
		}
		out = append(out, Lampiran{ID: id, Nama: strings.TrimSpace(nama), URL: base + "/download/file/ticket/" + id})
	}
	return out
}

// Unduh mengambil berkas lampiran (dengan sesi login). Batas ukuran maxBytes.
func (l *Lontara) Unduh(ctx context.Context, lp Lampiran, maxBytes int64) ([]byte, string, error) {
	if !strings.HasPrefix(lp.URL, l.base+"/download/") {
		return nil, "", errors.New("alamat lampiran di luar Lontara+")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, lp.URL, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", browserUA)
	res, err := l.http.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer res.Body.Close()
	if res.StatusCode >= 400 {
		return nil, "", fmt.Errorf("lampiran %s: HTTP %d", lp.Nama, res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, maxBytes+1))
	if err != nil {
		return nil, "", err
	}
	if int64(len(data)) > maxBytes {
		return nil, "", fmt.Errorf("lampiran %s lebih dari %d MB", lp.Nama, maxBytes>>20)
	}
	mime := http.DetectContentType(data)
	if strings.HasPrefix(mime, "text/html") {
		return nil, "", errSesiLontara
	}
	return data, mime, nil
}

// --- util HTML -------------------------------------------------------------

func isTag(n *html.Node, tag string) bool { return n.Type == html.ElementNode && n.Data == tag }

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Key == key {
			return a.Val
		}
	}
	return ""
}

func hasClass(c string) func(*html.Node) bool {
	return func(n *html.Node) bool {
		if n.Type != html.ElementNode {
			return false
		}
		for _, x := range strings.Fields(attr(n, "class")) {
			if x == c {
				return true
			}
		}
		return false
	}
}

func findNode(root *html.Node, ok func(*html.Node) bool) *html.Node {
	if ok(root) {
		return root
	}
	for c := root.FirstChild; c != nil; c = c.NextSibling {
		if n := findNode(c, ok); n != nil {
			return n
		}
	}
	return nil
}

func findAll(root *html.Node, ok func(*html.Node) bool) []*html.Node {
	var out []*html.Node
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if ok(n) {
			out = append(out, n)
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(root)
	return out
}

func ancestor(n *html.Node, ok func(*html.Node) bool) *html.Node {
	for p := n.Parent; p != nil; p = p.Parent {
		if ok(p) {
			return p
		}
	}
	return nil
}

func textOf(n *html.Node) string {
	var b strings.Builder
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.TextNode {
			b.WriteString(n.Data)
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(n)
	return b.String()
}

// blockText: teks dengan baris baru untuk <br>, <p>, <div>, <li>.
func blockText(n *html.Node) string {
	var b strings.Builder
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		switch {
		case n.Type == html.TextNode:
			b.WriteString(reSpaces.ReplaceAllString(n.Data, " "))
		case isTag(n, "br"):
			b.WriteString("\n")
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
		if n.Type == html.ElementNode && (n.Data == "p" || n.Data == "div" || n.Data == "li") {
			b.WriteString("\n")
		}
	}
	walk(n)
	lines := strings.Split(b.String(), "\n")
	out := lines[:0]
	for _, l := range lines {
		if l = strings.TrimSpace(l); l != "" {
			out = append(out, l)
		}
	}
	return html.UnescapeString(strings.Join(out, "\n"))
}

func selectedOption(sel *html.Node) string {
	if o := findNode(sel, func(n *html.Node) bool {
		if !isTag(n, "option") {
			return false
		}
		for _, a := range n.Attr {
			if a.Key == "selected" {
				return true
			}
		}
		return false
	}); o != nil {
		return cleanCell(textOf(o))
	}
	return ""
}

// fieldByLabel mencari <label> yang memuat teks lalu nilai isian di form-group yang sama.
func fieldByLabel(doc *html.Node, label string) string {
	for _, l := range findAll(doc, func(n *html.Node) bool { return isTag(n, "label") }) {
		txt := strings.ToLower(strings.Trim(cleanCell(textOf(l)), "* "))
		if !strings.HasPrefix(txt, label) {
			continue
		}
		fg := ancestor(l, hasClass("form-group"))
		if fg == nil {
			continue
		}
		if in := findNode(fg, func(n *html.Node) bool { return isTag(n, "input") || isTag(n, "select") || isTag(n, "textarea") }); in != nil {
			switch in.Data {
			case "select":
				return selectedOption(in)
			case "textarea":
				return cleanCell(textOf(in))
			default:
				return strings.TrimSpace(attr(in, "value"))
			}
		}
	}
	return ""
}

// SidikTiket meringkas keadaan tiket untuk mendeteksi pembaruan.
type SidikTiket struct {
	Status   string   `json:"status"`
	Balasan  []string `json:"balasan"`
	Lampiran []string `json:"lampiran"`
}

// Sidik membuat sidik keadaan tiket.
func (t *TiketDetail) Sidik() SidikTiket {
	s := SidikTiket{Status: t.Status}
	for _, b := range t.Balasan {
		s.Balasan = append(s.Balasan, b.ID)
	}
	for _, l := range t.SemuaLampiran() {
		s.Lampiran = append(s.Lampiran, l.ID)
	}
	sort.Strings(s.Balasan)
	sort.Strings(s.Lampiran)
	return s
}

// potongBaris memotong teks tanpa meratakan baris baru.
func potongBaris(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= n {
		return string(r)
	}
	return strings.TrimSpace(string(r[:n-1])) + "…"
}
