package asisten

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// ============================================================================
// Konektor Srikandi (srikandi.arsip.go.id).
//
// Srikandi tidak punya API publik, dan halaman loginnya memakai captcha +
// autentikator (MFA). SILITA TIDAK login sendiri dan TIDAK melewati captcha:
// admin login seperti biasa di peramban, lalu menyerahkan sesi itu ke SILITA
// lewat "kode sambung" (dibuat bookmarklet di dashboard SILITA). SILITA lalu:
//   - membaca daftar naskah masuk akun tersebut (hanya baca), dan
//   - memperpanjang token lewat endpoint refresh yang juga dipakai aplikasi
//     web Srikandi saat token kedaluwarsa.
// Bila perpanjangan ditolak (mis. re-autentikasi MFA 30 hari atau kata sandi
// diganti), status menjadi "perlu_sambung" dan admin dikabari.
// ============================================================================

const (
	srikandiOrigin = "https://srikandi.arsip.go.id"
	browserUA      = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"
)

// Alamat API Srikandi (variabel agar bisa diarahkan ke server tiruan saat uji).
var (
	srikandiUserAPI = "https://api.arsip.go.id/user/api/"
	srikandiNMAPI   = "https://api.arsip.go.id/naskah-masuk/api/"
)

// ErrSesiHabis: token ditolak dan tidak bisa diperpanjang — perlu sambung ulang.
var ErrSesiHabis = errors.New("sesi Srikandi habis, perlu disambungkan ulang")

// SrikandiParam adalah parameter akun yang dikirim aplikasi web Srikandi saat
// memuat daftar naskah masuk.
type SrikandiParam struct {
	UserID             string `json:"user_id"`
	GroupRole          string `json:"group_role"`
	OrganisasiID       string `json:"organisasi_id"`
	PublicOrganisasiID string `json:"public_organisasi_id,omitempty"`
}

// KodeSambung adalah isi kode yang dibuat bookmarklet.
type KodeSambung struct {
	V     int           `json:"v"`
	Token string        `json:"t"`
	Param SrikandiParam `json:"q"`
	Nama  string        `json:"n,omitempty"`
}

// ParseKodeSambung membaca kode sambung (base64url JSON berawalan "SLTSK1.").
func ParseKodeSambung(kode string) (*KodeSambung, error) {
	kode = strings.TrimSpace(kode)
	kode = strings.Trim(kode, "\"'` \n\r\t")
	raw, ok := strings.CutPrefix(kode, "SLTSK1.")
	if !ok {
		return nil, errors.New("kode sambung tidak dikenali. Salin ulang dari kotak yang muncul di halaman Srikandi")
	}
	b, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(raw, "="))
	if err != nil {
		return nil, errors.New("kode sambung rusak (terpotong saat disalin?)")
	}
	var k KodeSambung
	if err := json.Unmarshal(b, &k); err != nil {
		return nil, errors.New("kode sambung rusak")
	}
	k.Token = strings.TrimSpace(strings.TrimPrefix(k.Token, "Bearer "))
	if len(k.Token) < 20 {
		return nil, errors.New("kode sambung tidak memuat token sesi. Pastikan Anda sudah login dan membuka menu Naskah Masuk")
	}
	if k.Param.UserID == "" || k.Param.OrganisasiID == "" {
		return nil, errors.New("kode sambung belum memuat data akun. Buka menu Naskah Masuk dulu, lalu jalankan bookmarklet lagi")
	}
	return &k, nil
}

// Srikandi adalah klien baca-saja untuk satu sesi.
type Srikandi struct {
	Token string
	Param SrikandiParam
	// OnToken dipanggil saat token diperpanjang (untuk disimpan terenkripsi).
	OnToken func(newToken string)
	http    *http.Client
}

// NewSrikandi membuat klien.
func NewSrikandi(token string, p SrikandiParam, onToken func(string)) *Srikandi {
	return &Srikandi{Token: token, Param: p, OnToken: onToken, http: &http.Client{Timeout: 30 * time.Second}}
}

func (s *Srikandi) do(ctx context.Context, method, u string) (int, []byte, error) {
	return s.doBody(ctx, method, u, nil)
}

func (s *Srikandi) doBody(ctx context.Context, method, u string, jsonBody []byte) (int, []byte, error) {
	var rd io.Reader
	if jsonBody != nil {
		rd = bytes.NewReader(jsonBody)
	}
	req, err := http.NewRequestWithContext(ctx, method, u, rd)
	if err != nil {
		return 0, nil, err
	}
	if jsonBody != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Authorization", "Bearer "+s.Token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Origin", srikandiOrigin)
	req.Header.Set("Referer", srikandiOrigin+"/")
	req.Header.Set("User-Agent", browserUA)
	res, err := s.http.Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("Srikandi tidak bisa dihubungi: %w", err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(res.Body, maxBerkasSrikandi+1))
	return res.StatusCode, b, nil
}

// maxBerkasSrikandi batas ukuran berkas surat yang dilampirkan ke WhatsApp.
const maxBerkasSrikandi = 15 << 20

// Berkas mengunduh PDF naskah masuk (endpoint yang dipakai pratinjau PDF di
// aplikasi web Srikandi: naskah-masuk/get-content-file-v2 {id}). Dicoba dengan
// naskah_id lalu id baris, karena keduanya dipakai di halaman yang berbeda.
func (s *Srikandi) Berkas(ctx context.Context, n Naskah) ([]byte, error) {
	ids := []string{}
	for _, id := range []string{n.NaskahID, n.ID} {
		if id != "" && (len(ids) == 0 || ids[0] != id) {
			ids = append(ids, id)
		}
	}
	u := srikandiNMAPI + "naskah-dinas/naskah-masuk/get-content-file-v2"
	var lastErr error = errors.New("naskah tidak punya ID")
	refreshed := false
	for i := 0; i < len(ids); i++ {
		body, _ := json.Marshal(map[string]string{"id": ids[i]})
		code, data, err := s.doBody(ctx, http.MethodPost, u, body)
		if err != nil {
			return nil, err
		}
		if tokenDitolak(code, data) && !refreshed {
			refreshed = true
			if err := s.Refresh(ctx); err != nil {
				return nil, err
			}
			i-- // ulangi ID yang sama dengan token baru
			continue
		}
		if code < 400 && bytes.HasPrefix(data, []byte("%PDF")) {
			if len(data) > maxBerkasSrikandi {
				return nil, fmt.Errorf("berkas surat lebih dari %d MB", maxBerkasSrikandi>>20)
			}
			return data, nil
		}
		lastErr = fmt.Errorf("berkas surat tidak tersedia (HTTP %d)", code)
	}
	return nil, lastErr
}

// tokenDitolak: jawaban yang menandakan token kedaluwarsa/tidak sah.
func tokenDitolak(code int, body []byte) bool {
	if code == http.StatusUnauthorized || code == http.StatusForbidden {
		return true
	}
	low := strings.ToLower(string(body))
	return strings.Contains(low, "token kadaluarsa") || strings.Contains(low, "token expired") ||
		strings.Contains(low, "unauthenticated")
}

// Refresh memperpanjang token (POST user/api/auth/refresh), seperti yang
// dilakukan aplikasi web Srikandi saat menerima "Token kadaluarsa".
func (s *Srikandi) Refresh(ctx context.Context) error {
	code, body, err := s.do(ctx, http.MethodPost, srikandiUserAPI+"auth/refresh")
	if err != nil {
		return err
	}
	if code >= 400 {
		return ErrSesiHabis
	}
	var out struct {
		Result struct {
			Authorization struct {
				Token string `json:"token"`
			} `json:"authorization"`
		} `json:"result"`
	}
	if json.Unmarshal(body, &out) != nil || out.Result.Authorization.Token == "" {
		return ErrSesiHabis
	}
	s.Token = out.Result.Authorization.Token
	if s.OnToken != nil {
		s.OnToken(s.Token)
	}
	return nil
}

// Naskah adalah ringkasan satu naskah masuk.
type Naskah struct {
	ID        string `json:"id"`
	NaskahID  string `json:"naskah_id,omitempty"`
	Nomor     string `json:"nomor"`
	Hal       string `json:"hal"`
	Tanggal   string `json:"tanggal"`
	Pengirim  string `json:"pengirim"`
	Instansi  string `json:"instansi"`
	Sifat     string `json:"sifat,omitempty"`
	Urgensi   string `json:"urgensi,omitempty"`
	Jenis     string `json:"jenis,omitempty"`
	SudahBaca bool   `json:"sudah_baca"`
}

// listURL menyusun URL daftar naskah masuk persis seperti aplikasi web
// (serializeObjectToQueryString: filters[x][value]=…).
func (s *Srikandi) listURL(rows int) string {
	q := url.Values{}
	q.Set("cursor", "null")
	q.Set("rows", strconv.Itoa(rows))
	q.Set("sortField", "")
	q.Set("sortOrder", "null")
	q.Set("search", "")
	q.Set("user_id", s.Param.UserID)
	q.Set("group_role", s.Param.GroupRole)
	q.Set("organisasi_id", s.Param.OrganisasiID)
	if s.Param.PublicOrganisasiID != "" {
		q.Set("public_organisasi_id", s.Param.PublicOrganisasiID)
	}
	for _, f := range []string{"tanggal", "nomor", "hal", "instansi_pengirim", "urgensi_naskah_nama",
		"is_urgensi", "status_send.status", "status_berkas", "status_tindak", "status_baca"} {
		q.Set("filters["+f+"][value]", "")
	}
	return srikandiNMAPI + "naskah-dinas/naskah-masuk?" + q.Encode()
}

// NaskahMasuk mengambil naskah masuk terbaru. Token diperpanjang otomatis
// sekali bila ditolak.
func (s *Srikandi) NaskahMasuk(ctx context.Context, rows int) ([]Naskah, error) {
	if rows <= 0 || rows > 50 {
		rows = 20
	}
	u := s.listURL(rows)
	code, body, err := s.do(ctx, http.MethodGet, u)
	if err != nil {
		return nil, err
	}
	if tokenDitolak(code, body) {
		if err := s.Refresh(ctx); err != nil {
			return nil, err
		}
		if code, body, err = s.do(ctx, http.MethodGet, u); err != nil {
			return nil, err
		}
		if tokenDitolak(code, body) {
			return nil, ErrSesiHabis
		}
	}
	if code >= 400 {
		return nil, fmt.Errorf("Srikandi menjawab HTTP %d", code)
	}
	return parseNaskahList(body)
}

// parseNaskahList membaca {result:{data:[…]}} dengan nama kolom yang toleran
// terhadap perubahan kecil di API Srikandi.
func parseNaskahList(body []byte) ([]Naskah, error) {
	var out struct {
		Result json.RawMessage `json:"result"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, errors.New("jawaban Srikandi bukan JSON")
	}
	var wrap struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(out.Result, &wrap); err != nil || wrap.Data == nil {
		// Sebagian endpoint mengembalikan larik langsung.
		var arr []map[string]any
		if err2 := json.Unmarshal(out.Result, &arr); err2 != nil {
			return nil, errors.New("format daftar naskah Srikandi tidak dikenal")
		}
		wrap.Data = arr
	}
	list := make([]Naskah, 0, len(wrap.Data))
	for _, m := range wrap.Data {
		n := Naskah{
			ID:       pick(m, "id", "naskah_id", "tujuan_naskah_id"),
			NaskahID: pick(m, "naskah_id", "naskah_dinas_id"),
			Nomor:    pick(m, "nomor", "nomor_naskah"),
			Hal:      pick(m, "hal", "perihal"),
			Tanggal:  pick(m, "tanggal", "tanggal_naskah", "created_at"),
			Pengirim: pick(m, "nama_pengirim", "pengirim"),
			Instansi: pick(m, "instansi_pengirim", "asal_naskah", "organisasi_pengirim"),
			Sifat:    pick(m, "sifat_naskah", "sifat_naskah_nama", "sifat"),
			Urgensi:  pick(m, "urgensi_naskah_nama", "urgensi", "urgensi_naskah"),
			Jenis:    pick(m, "jenis_naskah_nama", "jenis_naskah"),
		}
		sb := strings.ToLower(pick(m, "status_baca", "is_read"))
		n.SudahBaca = sb == "1" || sb == "true" || strings.Contains(sb, "sudah") || sb == "dibaca"
		if n.ID == "" {
			continue
		}
		list = append(list, n)
	}
	return list, nil
}

// pick mengambil nilai pertama yang terisi dari beberapa kemungkinan kunci.
// Nilai bersarang ({nama:…} / {name:…}) ikut dibaca.
func pick(m map[string]any, keys ...string) string {
	for _, k := range keys {
		if v, ok := m[k]; ok {
			if s := asText(v); s != "" {
				return s
			}
		}
	}
	return ""
}

func asText(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return strings.TrimSpace(x)
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	case bool:
		if x {
			return "true"
		}
		return "false"
	case map[string]any:
		return pick(x, "nama", "name", "label", "value", "status")
	default:
		return ""
	}
}
