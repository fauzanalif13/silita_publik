package asisten

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

// ============================================================================
// Konektor Lontara+ — dashboard petugas aduan warga Pemkot Makassar
// (aduan-lontara.makassarkota.go.id/admin, berbasis Perfex CRM).
//
// Login memakai email + kata sandi akun petugas (tanpa captcha). Sesi (cookie)
// disimpan terenkripsi agar tidak login ulang setiap pemeriksaan. Data aduan
// diambil dari tabel "Tiket Aduan Warga" (endpoint DataTables yang sama dengan
// halaman web), lalu disaring per kecamatan.
//
// Data pribadi pelapor (nama, nomor HP, alamat) memang ada di tabel itu, tetapi
// TIDAK dibaca ke dalam ringkasan dan TIDAK pernah dikirim ke WhatsApp/AI:
// peta kolom hanya memuat kolom yang dibutuhkan.
// ============================================================================

// DefaultLontaraURL adalah alamat dashboard petugas Lontara+.
const DefaultLontaraURL = "https://aduan-lontara.makassarkota.go.id"

// ErrLoginLontara: email/kata sandi ditolak.
var ErrLoginLontara = errors.New("login Lontara+ ditolak: periksa email dan kata sandi")

// LontaraKolom memetakan nomor kolom tabel tiket (mulai 0) ke field. Bawaan
// sesuai tabel saat fitur ini dibuat (Desember 2026); dapat diubah dari
// dashboard bila susunan kolom Lontara+ berubah.
type LontaraKolom struct {
	ID        int `json:"id"`
	Judul     int `json:"judul"`
	Tag       int `json:"tag"`
	SKPD      int `json:"skpd"`
	Status    int `json:"status"`
	Prioritas int `json:"prioritas"`
	Balasan   int `json:"balasan"`
	Tanggal   int `json:"tanggal"`
	Kecamatan int `json:"kecamatan"`
	Kelurahan int `json:"kelurahan"`
}

// DefaultLontaraKolom — kolom 6 (nama), 11 (HP), 12 (alamat) sengaja tidak dipetakan.
var DefaultLontaraKolom = LontaraKolom{ID: 1, Judul: 2, Tag: 3, SKPD: 4, Status: 7, Prioritas: 8, Balasan: 9, Tanggal: 10, Kecamatan: 13, Kelurahan: 14}

// ParseLontaraKolom membaca JSON peta kolom; kosong/rusak → bawaan.
func ParseLontaraKolom(s string) LontaraKolom {
	k := DefaultLontaraKolom
	if strings.TrimSpace(s) != "" {
		_ = json.Unmarshal([]byte(s), &k)
	}
	return k
}

// Aduan adalah ringkasan satu tiket (tanpa data pribadi pelapor).
type Aduan struct {
	ID        string `json:"id"`
	Judul     string `json:"judul"`
	Tag       string `json:"tag,omitempty"`
	SKPD      string `json:"skpd,omitempty"`
	Status    string `json:"status"`
	Prioritas string `json:"prioritas,omitempty"`
	Balasan   string `json:"balasan,omitempty"`
	Tanggal   string `json:"tanggal"`
	Kecamatan string `json:"kecamatan"`
	Kelurahan string `json:"kelurahan"`
	Tautan    string `json:"tautan"`
}

// Lontara adalah klien satu akun petugas.
type Lontara struct {
	base  string
	email string
	sandi string
	kolom LontaraKolom
	csrf  string
	jar   *cookiejar.Jar
	http  *http.Client
}

// NewLontara membuat klien. cookies = hasil ExportCookies sebelumnya (boleh kosong).
func NewLontara(base, email, sandi string, kolom LontaraKolom, cookies string) *Lontara {
	base = strings.TrimRight(strings.TrimSpace(base), "/")
	if base == "" {
		base = DefaultLontaraURL
	}
	jar, _ := cookiejar.New(nil)
	l := &Lontara{base: base, email: email, sandi: sandi, kolom: kolom, jar: jar}
	l.http = &http.Client{Timeout: 30 * time.Second, Jar: jar}
	l.importCookies(cookies)
	return l
}

type savedCookie struct {
	Name    string    `json:"n"`
	Value   string    `json:"v"`
	Expires time.Time `json:"e,omitempty"`
}

func (l *Lontara) baseURL() *url.URL { u, _ := url.Parse(l.base + "/admin/"); return u }

func (l *Lontara) importCookies(s string) {
	if s == "" {
		return
	}
	var list []savedCookie
	if json.Unmarshal([]byte(s), &list) != nil {
		return
	}
	cs := make([]*http.Cookie, 0, len(list))
	for _, c := range list {
		cs = append(cs, &http.Cookie{Name: c.Name, Value: c.Value, Path: "/", Expires: c.Expires})
	}
	l.jar.SetCookies(l.baseURL(), cs)
}

// ExportCookies mengembalikan cookie sesi untuk disimpan (terenkripsi).
func (l *Lontara) ExportCookies() string {
	cs := l.jar.Cookies(l.baseURL())
	list := make([]savedCookie, 0, len(cs))
	for _, c := range cs {
		list = append(list, savedCookie{Name: c.Name, Value: c.Value})
	}
	b, _ := json.Marshal(list)
	return string(b)
}

func (l *Lontara) req(ctx context.Context, method, path string, form url.Values, ajax bool) (*http.Response, []byte, error) {
	var body io.Reader
	if form != nil {
		body = strings.NewReader(form.Encode())
	}
	req, err := http.NewRequestWithContext(ctx, method, l.base+path, body)
	if err != nil {
		return nil, nil, err
	}
	req.Header.Set("User-Agent", browserUA)
	req.Header.Set("Accept-Language", "id-ID,id;q=0.9")
	if form != nil {
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")
	}
	if ajax {
		req.Header.Set("X-Requested-With", "XMLHttpRequest")
		req.Header.Set("Accept", "application/json, text/javascript, */*; q=0.01")
	}
	res, err := l.http.Do(req)
	if err != nil {
		return nil, nil, fmt.Errorf("Lontara+ tidak bisa dihubungi: %w", err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(res.Body, 16<<20))
	if res.StatusCode == http.StatusForbidden && strings.Contains(string(b), "challenge") {
		return res, b, errors.New("Lontara+ menolak server ini (pemeriksaan keamanan Cloudflare). Hubungi pengelola Lontara+ agar IP server SILITA diizinkan")
	}
	return res, b, nil
}

var (
	reCSRFInput  = regexp.MustCompile(`name="csrf_token_name"\s+value="([^"]+)"`)
	reCSRFInput2 = regexp.MustCompile(`value="([^"]+)"\s+name="csrf_token_name"`)
	reCSRFHash   = regexp.MustCompile(`"hash"\s*:\s*"([^"]+)"`)
	reCSRFJS     = regexp.MustCompile(`csrf_token_name"\s*:\s*"([^"]+)"`)
)

func findCSRF(page []byte) string {
	// csrfData.hash (dipakai halaman admin untuk AJAX) lebih dulu, lalu input form (halaman login).
	for _, re := range []*regexp.Regexp{reCSRFHash, reCSRFJS, reCSRFInput, reCSRFInput2} {
		if m := re.FindSubmatch(page); m != nil {
			return string(m[1])
		}
	}
	return ""
}

// halamanLogin: respons adalah (atau dialihkan ke) halaman login.
func halamanLogin(res *http.Response, body []byte) bool {
	if res != nil && res.Request != nil && strings.Contains(res.Request.URL.Path, "/authentication") {
		return true
	}
	return strings.Contains(string(body), `name="password"`) && strings.Contains(string(body), "authentication")
}

// Login masuk dengan email & kata sandi (form login Perfex: email, password,
// remember, csrf_token_name).
func (l *Lontara) Login(ctx context.Context) error {
	if l.email == "" || l.sandi == "" {
		return errors.New("email dan kata sandi Lontara+ belum diisi")
	}
	_, page, err := l.req(ctx, http.MethodGet, "/admin/authentication", nil, false)
	if err != nil {
		return err
	}
	f := url.Values{}
	f.Set("email", l.email)
	f.Set("password", l.sandi)
	f.Set("remember", "on")
	if t := findCSRF(page); t != "" {
		f.Set("csrf_token_name", t)
	}
	res, body, err := l.req(ctx, http.MethodPost, "/admin/authentication", f, false)
	if err != nil {
		return err
	}
	if halamanLogin(res, body) {
		return ErrLoginLontara
	}
	return nil
}

// Aduan mengambil tiket terbaru (urut tanggal dibuat, terbaru dulu) yang
// berada di kecamatan tertentu. Bila sesi habis, login ulang sekali.
func (l *Lontara) Aduan(ctx context.Context, kecamatan string, jumlah int) ([]Aduan, error) {
	list, err := l.aduan(ctx, kecamatan, jumlah)
	if errors.Is(err, errSesiLontara) {
		if err := l.Login(ctx); err != nil {
			return nil, err
		}
		list, err = l.aduan(ctx, kecamatan, jumlah)
	}
	return list, err
}

var errSesiLontara = errors.New("sesi Lontara+ habis")

func (l *Lontara) aduan(ctx context.Context, kecamatan string, jumlah int) ([]Aduan, error) {
	if jumlah <= 0 || jumlah > 200 {
		jumlah = 100
	}
	res, page, err := l.req(ctx, http.MethodGet, "/admin/tickets", nil, false)
	if err != nil {
		return nil, err
	}
	if halamanLogin(res, page) {
		return nil, errSesiLontara
	}
	csrf := findCSRF(page)

	f := url.Values{}
	f.Set("draw", "1")
	f.Set("start", "0")
	f.Set("length", strconv.Itoa(jumlah))
	for i := 0; i <= 15; i++ {
		p := fmt.Sprintf("columns[%d]", i)
		f.Set(p+"[data]", strconv.Itoa(i))
		f.Set(p+"[searchable]", "true")
		f.Set(p+"[orderable]", "true")
		f.Set(p+"[search][value]", "")
		f.Set(p+"[search][regex]", "false")
	}
	f.Set("order[0][column]", strconv.Itoa(l.kolom.Tanggal))
	f.Set("order[0][dir]", "desc")
	f.Set("search[value]", kecamatan) // pencarian server; disaring ulang di bawah
	f.Set("search[regex]", "false")
	for i := 1; i <= 5; i++ {
		f.Set(fmt.Sprintf("ticket_status_%d", i), "")
	}
	if csrf != "" {
		f.Set("csrf_token_name", csrf)
	}
	res, body, err := l.req(ctx, http.MethodPost, "/admin/tickets?bulk_actions=true", f, true)
	if err != nil {
		return nil, err
	}
	if halamanLogin(res, body) {
		return nil, errSesiLontara
	}
	if res.StatusCode >= 400 {
		return nil, fmt.Errorf("Lontara+ menjawab HTTP %d", res.StatusCode)
	}
	return parseAduan(body, l.kolom, l.base, kecamatan)
}

func parseAduan(body []byte, k LontaraKolom, base, kecamatan string) ([]Aduan, error) {
	var out struct {
		AaData []json.RawMessage `json:"aaData"`
		Data   []json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, errors.New("jawaban tabel Lontara+ bukan JSON (sesi habis atau tampilan berubah)")
	}
	rows := out.AaData
	if rows == nil {
		rows = out.Data
	}
	want := normKec(kecamatan)
	list := make([]Aduan, 0, len(rows))
	for _, raw := range rows {
		cells := rowCells(raw)
		cell := func(i int) string {
			if i < 0 || i >= len(cells) {
				return ""
			}
			return cells[i]
		}
		a := Aduan{
			ID:        digits(cleanCell(cell(k.ID))),
			Judul:     judulCell(cell(k.Judul)),
			Tag:       cleanCell(cell(k.Tag)),
			SKPD:      cleanCell(cell(k.SKPD)),
			Status:    cleanCell(cell(k.Status)),
			Prioritas: cleanCell(cell(k.Prioritas)),
			Balasan:   cleanCell(cell(k.Balasan)),
			Tanggal:   cleanCell(cell(k.Tanggal)),
			Kecamatan: cleanCell(cell(k.Kecamatan)),
			Kelurahan: cleanCell(cell(k.Kelurahan)),
		}
		if a.ID == "" {
			continue
		}
		if want != "" && normKec(a.Kecamatan) != want {
			continue
		}
		a.Tautan = base + "/admin/tickets/ticket/" + a.ID
		list = append(list, a)
	}
	// Terbaru dulu menurut nomor tiket (nomor naik seiring waktu).
	sort.SliceStable(list, func(i, j int) bool {
		a, _ := strconv.Atoi(list[i].ID)
		b, _ := strconv.Atoi(list[j].ID)
		return a > b
	})
	return list, nil
}

// rowCells menerima baris DataTables berbentuk larik maupun objek {"0":…}.
func rowCells(raw json.RawMessage) []string {
	var arr []any
	if json.Unmarshal(raw, &arr) == nil {
		out := make([]string, len(arr))
		for i, v := range arr {
			out[i] = cellString(v)
		}
		return out
	}
	var obj map[string]any
	if json.Unmarshal(raw, &obj) == nil {
		max := -1
		for k := range obj {
			if n, err := strconv.Atoi(k); err == nil && n > max {
				max = n
			}
		}
		out := make([]string, max+1)
		for k, v := range obj {
			if n, err := strconv.Atoi(k); err == nil {
				out[n] = cellString(v)
			}
		}
		return out
	}
	return nil
}

func cellString(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	default:
		return ""
	}
}

var (
	reTag    = regexp.MustCompile(`(?s)<[^>]*>`)
	reSpaces = regexp.MustCompile(`\s+`)
	reFirstA = regexp.MustCompile(`(?s)<a[^>]*>(.*?)</a>`)
)

func cleanCell(s string) string {
	s = reTag.ReplaceAllString(s, " ")
	s = html.UnescapeString(s)
	s = strings.TrimSpace(reSpaces.ReplaceAllString(s, " "))
	if s == "null" {
		return ""
	}
	return s
}

// judulCell: sel judul memuat tautan aksi ("Lihat | Edit | …"); ambil teks tautan pertama.
func judulCell(s string) string {
	if m := reFirstA.FindStringSubmatch(s); m != nil {
		if t := cleanCell(m[1]); t != "" {
			return t
		}
	}
	t := cleanCell(s)
	if i := strings.Index(t, " Lihat |"); i > 0 {
		t = t[:i]
	}
	return t
}

func digits(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func normKec(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.TrimPrefix(s, "kecamatan ")
	s = strings.TrimPrefix(s, "kec. ")
	return strings.ReplaceAll(s, " ", "")
}
