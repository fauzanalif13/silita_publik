// Package jelita berisi mesin Asisten JELITA: basis pengetahuan layanan
// Kecamatan Tamalanrea, pencocokan pesan warga, integrasi AI opsional, dan
// penanganan percakapan WhatsApp. Logika inti (Respond) murni dan dapat diuji
// tanpa database maupun WhatsApp.
package jelita

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"strings"
	"time"
)

// ============================================================================
// Bentuk basis pengetahuan (kompatibel dengan basis pengetahuan n8n JELITA).
// ============================================================================

// KB adalah satu dokumen basis pengetahuan.
type KB struct {
	Pengaturan Pengaturan          `json:"PENGATURAN"`
	Menu       map[string]Menu     `json:"MENU"`
	Kelurahan  []Kelurahan         `json:"KELURAHAN"`
	Topik      map[string]Topik    `json:"TOPIK"`
	Kata       map[string][]string `json:"KATA"`
	Sinonim    map[string]string   `json:"SINONIM"`
	Teks       Texts               `json:"TEKS"`
}

// Pengaturan adalah nilai bawaan identitas & perilaku bot. Nilai yang diubah
// admin disimpan di JelitaSetting dan ditimpa ke sini saat memuat.
type Pengaturan struct {
	NamaBot             string              `json:"namaBot"`
	Panggilan           string              `json:"panggilan"`
	Website             string              `json:"website"`
	Portal              string              `json:"portal"`
	Email               string              `json:"email"`
	Instagram           string              `json:"instagram"`
	AlamatKantor        string              `json:"alamatKantor"`
	PetaKantor          string              `json:"petaKantor"`
	JamBuka             map[string][]string `json:"jamBuka"`
	JamLayananTeks      string              `json:"jamLayananTeks"`
	MenuBerlakuMenit    int                 `json:"menuBerlakuMenit"`
	TawaranPetugasMenit int                 `json:"tawaranPetugasMenit"`
	SapaUlangSetelahJam int                 `json:"sapaUlangSetelahJam"`
	BatasPesanPerMenit  int                 `json:"batasPesanPerMenit"`
	JedaInfoMediaMenit  int                 `json:"jedaInfoMediaMenit"`
}

// Menu adalah daftar pilihan bernomor.
type Menu struct {
	Judul     string       `json:"judul"`
	Pembuka   string       `json:"pembuka,omitempty"`
	Pilihan   []MenuChoice `json:"pilihan"`
	KataKunci []string     `json:"kataKunci,omitempty"`
	Aktif     *bool        `json:"aktif,omitempty"`
}

// IsAktif: menu tanpa penanda aktif dianggap aktif (kompatibel data lama).
func (m Menu) IsAktif() bool { return m.Aktif == nil || *m.Aktif }

// MenuChoice dapat berupa string ("id_topik") atau objek
// {"label": "...", "ke": "..."} seperti pada basis pengetahuan n8n.
type MenuChoice struct {
	Label string `json:"label,omitempty"`
	Ke    string `json:"ke"`
}

// UnmarshalJSON menerima string maupun objek.
func (c *MenuChoice) UnmarshalJSON(b []byte) error {
	b = bytes.TrimSpace(b)
	if len(b) == 0 {
		return nil
	}
	if b[0] == '"' {
		var s string
		if err := json.Unmarshal(b, &s); err != nil {
			return err
		}
		c.Ke, c.Label = s, ""
		return nil
	}
	type alias MenuChoice
	var a alias
	if err := json.Unmarshal(b, &a); err != nil {
		return err
	}
	*c = MenuChoice(a)
	return nil
}

// MarshalJSON mengembalikan string bila tidak ada label khusus.
func (c MenuChoice) MarshalJSON() ([]byte, error) {
	if c.Label == "" {
		return json.Marshal(c.Ke)
	}
	type alias MenuChoice
	return json.Marshal(alias(c))
}

// Kelurahan adalah info kantor kelurahan.
type Kelurahan struct {
	Slug      string   `json:"slug"`
	Nama      string   `json:"nama"`
	Lurah     string   `json:"lurah"`
	Alamat    string   `json:"alamat"`
	KodePos   string   `json:"kodePos,omitempty"`
	Peta      string   `json:"peta,omitempty"`
	Deskripsi string   `json:"deskripsi"`
	KataKunci []string `json:"kataKunci,omitempty"`
	Aktif     *bool    `json:"aktif,omitempty"`
}

// IsAktif: kelurahan tanpa penanda aktif dianggap aktif.
func (k Kelurahan) IsAktif() bool { return k.Aktif == nil || *k.Aktif }

// Topik adalah satu jawaban layanan.
type Topik struct {
	Judul           string   `json:"judul"`
	KataKunci       []string `json:"kataKunci"`
	Jawaban         string   `json:"jawaban"`
	Terkait         []string `json:"terkait,omitempty"`
	PerluVerifikasi bool     `json:"perluVerifikasi,omitempty"`
	Aktif           *bool    `json:"aktif,omitempty"`
}

// IsAktif: topik tanpa penanda aktif dianggap aktif.
func (t Topik) IsAktif() bool { return t.Aktif == nil || *t.Aktif }

// TextValue menerima string atau array string. Nilai array dipilih acak agar
// sapaan tidak monoton (perilaku yang sama dengan n8n).
type TextValue struct {
	Values []string
	Array  bool
}

// UnmarshalJSON menerima string maupun array string.
func (t *TextValue) UnmarshalJSON(b []byte) error {
	b = bytes.TrimSpace(b)
	if len(b) == 0 {
		return nil
	}
	if b[0] == '[' {
		var a []string
		if err := json.Unmarshal(b, &a); err != nil {
			return err
		}
		t.Values, t.Array = a, true
		return nil
	}
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	t.Values, t.Array = []string{s}, false
	return nil
}

// MarshalJSON mempertahankan bentuk asli (string atau array).
func (t TextValue) MarshalJSON() ([]byte, error) {
	if !t.Array && len(t.Values) == 1 {
		return json.Marshal(t.Values[0])
	}
	if t.Values == nil {
		return []byte(`[]`), nil
	}
	return json.Marshal(t.Values)
}

// Texts adalah kumpulan teks bawaan (kunci → string/array).
type Texts map[string]TextValue

// One mengembalikan satu teks (acak bila array). String kosong bila tidak ada.
func (t Texts) One(key string) string {
	v, ok := t[key]
	if !ok || len(v.Values) == 0 {
		return ""
	}
	if len(v.Values) == 1 {
		return v.Values[0]
	}
	return v.Values[rand.IntN(len(v.Values))]
}

// All mengembalikan seluruh varian teks.
func (t Texts) All(key string) []string {
	v, ok := t[key]
	if !ok {
		return nil
	}
	return v.Values
}

// ============================================================================
// Pesan & status percakapan
// ============================================================================

// Incoming adalah pesan WhatsApp yang diteruskan gateway ke backend.
type Incoming struct {
	ChatID     string `json:"chatId"`     // nomor tujuan (digit), mis. 62812…
	JID        string `json:"jid"`        // JID lengkap (diagnostik)
	Phone      string `json:"phone"`      // nomor pengirim (digit)
	PushName   string `json:"pushName"`   // nama profil WhatsApp
	MsgID      string `json:"msgId"`      // id pesan WhatsApp (dedupe)
	Text       string `json:"text"`       // teks pesan (caption bila media)
	HasMedia   bool   `json:"hasMedia"`   // gambar/dokumen/stiker/audio
	IsLocation bool   `json:"isLocation"` // pesan lokasi
	Timestamp  int64  `json:"timestamp"`  // unix detik
}

// State adalah konteks jangka pendek per chat (disimpan sebagai JSON).
type State struct {
	Choices       []string `json:"choices,omitempty"`
	ChoicesTitle  string   `json:"choicesTitle,omitempty"`
	ChoicesAt     int64    `json:"choicesAt,omitempty"`
	OfferAdminAt  int64    `json:"offerAdminAt,omitempty"`
	Hits          []int64  `json:"hits,omitempty"` // anti-spam: stempel waktu 1 menit terakhir
	UnknownStreak int      `json:"unknownStreak,omitempty"`
	MediaNoticeAt int64    `json:"mediaNoticeAt,omitempty"`
	LastSeenAt    int64    `json:"lastSeenAt,omitempty"`
	LastIntent    string   `json:"lastIntent,omitempty"`
}

// CandidateScore adalah kandidat topik beserta skornya (untuk AI & debug).
type CandidateScore struct {
	Ke    string  `json:"ke"`
	Judul string  `json:"judul"`
	Skor  float64 `json:"skor"`
}

// Result adalah hasil satu putaran percakapan.
type Result struct {
	Action  string   `json:"action"` // balas | teruskan_admin | aktifkan_bot | diam
	Intent  string   `json:"intent"`
	Bubbles []string `json:"bubbles"`
	Debug   Debug    `json:"debug"`
}

// Debug membantu admin mengoptimalkan kata kunci dari dashboard.
type Debug struct {
	TeksNormal    string           `json:"teks_normal"`
	TanpaSapaan   string           `json:"tanpa_sapaan"`
	ModePetugas   bool             `json:"mode_petugas"`
	KantorBuka    bool             `json:"kantor_buka"`
	KandidatTopik []CandidateScore `json:"kandidat_topik,omitempty"`
}

// Aksi balasan.
const (
	ActionBalas         = "balas"
	ActionTeruskanAdmin = "teruskan_admin"
	ActionAktifkanBot   = "aktifkan_bot"
	ActionDiam          = "diam"
)

// ZonaWITA dipakai seluruh perhitungan waktu JELITA.
var ZonaWITA = func() *time.Location {
	if loc, err := time.LoadLocation("Asia/Makassar"); err == nil {
		return loc
	}
	return time.FixedZone("WITA", 8*3600)
}()

// Ms mengubah waktu menjadi milidetik (format state, sama dengan n8n).
func Ms(t time.Time) int64 { return t.UnixMilli() }

// FromMs mengubah milidetik menjadi waktu.
func FromMs(ms int64) time.Time { return time.UnixMilli(ms) }

// Trim membatasi panjang teks agar aman untuk log/pesan.
func Trim(s string, n int) string {
	s = strings.TrimSpace(s)
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return strings.TrimSpace(string(r[:n-1])) + "…"
}

// CheckKB melakukan validasi ringan agar dokumen yang dimuat tidak membuat
// panik (mis. menu merujuk topik yang tidak ada). Kesalahan yang ditemukan
// dikembalikan sebagai daftar, bukan menggagalkan seluruh bot.
func CheckKB(kb *KB) []string {
	var errs []string
	if kb.Topik == nil {
		errs = append(errs, "TOPIK wajib ada")
	}
	if kb.Menu == nil {
		errs = append(errs, "MENU wajib ada")
	}
	if _, ok := kb.Menu["utama"]; !ok {
		errs = append(errs, "MENU.utama wajib ada")
	}
	for id, t := range kb.Topik {
		if strings.TrimSpace(t.Judul) == "" {
			errs = append(errs, fmt.Sprintf("topik %s: judul kosong", id))
		}
		if strings.TrimSpace(t.Jawaban) == "" {
			errs = append(errs, fmt.Sprintf("topik %s: jawaban kosong", id))
		}
	}
	return errs
}
