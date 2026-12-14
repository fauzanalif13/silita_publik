package asisten

import (
	"encoding/json"
	"regexp"
	"sort"
	"strings"
)

// ============================================================================
// Template pesan WhatsApp yang bisa diubah dari dashboard.
//
// Isian ditulis {nama}. Aturan sederhana agar template tetap rapi:
//   - Baris yang SEMUA isiannya kosong dihapus (mis. "Sifat: {sifat}" hilang
//     bila surat tidak punya sifat). Baris tanpa isian selalu dipertahankan.
//   - Lebih dari satu baris kosong berturut-turut diringkas menjadi satu.
//   - Isian yang tidak dikenal dibiarkan apa adanya, agar salah ketik terlihat
//     di pratinjau.
// ============================================================================

// Kunci template.
const (
	TplSrikandiSatuan    = "srikandi_satuan"
	TplSrikandiGabungan  = "srikandi_gabungan"
	TplSrikandiBaris     = "srikandi_baris"
	TplLontaraBaru       = "lontara_baru"
	TplLontaraUpdate     = "lontara_update"
	TplLontaraGabungan   = "lontara_gabungan"
	TplLontaraBarisBaru  = "lontara_baris_baru"
	TplLontaraBarisUpdat = "lontara_baris_update"
)

// DefaultTemplates adalah template bawaan.
var DefaultTemplates = map[string]string{
	TplSrikandiSatuan: `*Surat Masuk Baru · Srikandi*
_{kop} · {waktu}_

{tanda}*{hal}*
Dari: {asal}
No. {nomor} · {tanggal}
Jenis: {jenis}
Sifat: {sifat}
Urgensi: {urgensi}

Buka Surat Masuk SILITA: {tautan}
_Pesan otomatis Asisten SILITA_`,

	TplSrikandiGabungan: `*Surat Masuk Baru · Srikandi*
_{kop} · {waktu}_

{ringkasan_ai}
Ada *{jumlah} naskah masuk* baru{keterangan_mendesak}:

{daftar}
{sisa}

Buka Surat Masuk SILITA: {tautan}
_Pesan otomatis Asisten SILITA_`,

	TplSrikandiBaris: `{no}. {tanda}*{hal}*
   Dari: {asal}
   No. {nomor} · {tanggal}`,

	TplLontaraBaru: `*Aduan Warga Baru · Lontara+*
_{kop} · {waktu}_

*#{id} {judul}*
Kategori: {kategori}
Kel. {kelurahan} · {status}
Tanggal aduan: {tanggal}
Lokasi: {peta}
{jumlah_foto}

Tindak lanjuti: {tautan}
_Data pelapor tidak ditampilkan_`,

	TplLontaraUpdate: `*Update Aduan · Lontara+*
_{kop} · {waktu}_

*#{id} {judul}*
Kel. {kelurahan}
Status: {status_berubah}
{balasan}
{jumlah_foto}

{tautan}`,

	TplLontaraGabungan: `*Aduan Warga · Lontara+*
_{kop} · {waktu}_

{ringkasan_ai}
Ada *{jumlah} kabar* ({rincian}):

{daftar}
{sisa}

Rekap kelurahan: {rekap_kelurahan}
_Data pelapor tidak ditampilkan_`,

	TplLontaraBarisBaru: `{no}. *[BARU] #{id} {judul}*
   Kel. {kelurahan} · {kategori}
   {tautan}`,

	TplLontaraBarisUpdat: `{no}. *[UPDATE] #{id} {judul}*
   Status: {status_berubah}
   {balasan}
   {tautan}`,
}

// TemplateKeys mengembalikan kunci template terurut (untuk dashboard).
func TemplateKeys() []string {
	keys := make([]string, 0, len(DefaultTemplates))
	for k := range DefaultTemplates {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// Placeholder yang tersedia per template (untuk tombol isian di dashboard).
var TemplateIsian = map[string][]string{
	TplSrikandiSatuan:    {"kop", "waktu", "tanda", "hal", "asal", "pengirim", "nomor", "tanggal", "jenis", "sifat", "urgensi", "tautan"},
	TplSrikandiGabungan:  {"kop", "waktu", "ringkasan_ai", "jumlah", "jumlah_mendesak", "keterangan_mendesak", "daftar", "sisa", "tautan"},
	TplSrikandiBaris:     {"no", "tanda", "hal", "asal", "pengirim", "nomor", "tanggal", "jenis", "sifat", "urgensi"},
	TplLontaraBaru:       {"kop", "waktu", "id", "judul", "kategori", "status", "kelurahan", "kecamatan", "tanggal", "prioritas", "tag", "peta", "isi", "jumlah_foto", "tautan"},
	TplLontaraUpdate:     {"kop", "waktu", "id", "judul", "kategori", "kelurahan", "status", "status_lama", "status_berubah", "balasan", "pembalas", "isi_balasan", "jumlah_foto", "tautan"},
	TplLontaraGabungan:   {"kop", "waktu", "ringkasan_ai", "jumlah", "jumlah_baru", "jumlah_update", "rincian", "daftar", "sisa", "rekap_kelurahan"},
	TplLontaraBarisBaru:  {"no", "id", "judul", "kategori", "status", "kelurahan", "tanggal", "peta", "jumlah_foto", "tautan"},
	TplLontaraBarisUpdat: {"no", "id", "judul", "kelurahan", "status", "status_lama", "status_berubah", "balasan", "pembalas", "isi_balasan", "jumlah_foto", "tautan"},
}

// ParseTemplates membaca JSON template tersimpan dan melengkapinya dengan bawaan.
func ParseTemplates(raw string) map[string]string {
	out := make(map[string]string, len(DefaultTemplates))
	for k, v := range DefaultTemplates {
		out[k] = v
	}
	if strings.TrimSpace(raw) == "" {
		return out
	}
	var saved map[string]string
	if json.Unmarshal([]byte(raw), &saved) != nil {
		return out
	}
	for k, v := range saved {
		if _, ok := DefaultTemplates[k]; ok && strings.TrimSpace(v) != "" {
			out[k] = v
		}
	}
	return out
}

var reIsian = regexp.MustCompile(`\{([a-z_]+)\}`)
var reBarisKosong = regexp.MustCompile(`\n{3,}`)

// Render mengisi template. Isian yang tidak ada di vars dibiarkan apa adanya.
func Render(tpl string, vars map[string]string) string {
	tpl = strings.ReplaceAll(tpl, "\r\n", "\n")
	lines := strings.Split(tpl, "\n")
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		ms := reIsian.FindAllStringSubmatch(line, -1)
		known, filled := 0, 0
		for _, m := range ms {
			if v, ok := vars[m[1]]; ok {
				known++
				if strings.TrimSpace(v) != "" {
					filled++
				}
			}
		}
		if known > 0 && filled == 0 && known == len(ms) {
			continue // seluruh isian di baris ini kosong
		}
		line = reIsian.ReplaceAllStringFunc(line, func(s string) string {
			if v, ok := vars[s[1:len(s)-1]]; ok {
				return v
			}
			return s
		})
		out = append(out, strings.TrimRight(line, " \t"))
	}
	s := strings.Join(out, "\n")
	s = reBarisKosong.ReplaceAllString(s, "\n\n")
	return strings.TrimSpace(s)
}

// ValidasiTemplate memeriksa satu template dari dashboard.
func ValidasiTemplate(key, tpl string) (unknown []string, ok bool) {
	allowed := map[string]bool{}
	for _, k := range TemplateIsian[key] {
		allowed[k] = true
	}
	if _, exists := DefaultTemplates[key]; !exists {
		return nil, false
	}
	seen := map[string]bool{}
	for _, m := range reIsian.FindAllStringSubmatch(tpl, -1) {
		if !allowed[m[1]] && !seen[m[1]] {
			unknown = append(unknown, m[1])
			seen[m[1]] = true
		}
	}
	return unknown, true
}
