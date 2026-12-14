// Package penempatan menurunkan (infer) unit kerja (Origin) dan Bagian/Seksi
// (Section) seorang pegawai dari teks unit kerja & jabatan pada database
// kepegawaian. Dipakai untuk memperbaiki data pegawai yang belum ter-assign
// dan sebagai fallback pohon Disposisi (Unit Kerja → Seksi → Staf).
//
// Sumber KEBENARAN utama Bagian/Seksi adalah kolom unit kerja (work_unit)
// pegawai. Formatnya "<Unit>, <Induk>" — mis. "Sub Bagian Umum Dan
// Kepegawaian, Sekretariat Kecamatan" atau "Seksi Pengelolaan Kebersihan Dan
// Pertamanan, Kelurahan Bira". Segmen DEPAN (sebelum penanda induk) itulah
// nama Bagian/Seksi yang dipakai — persis seperti yang tampil pada data diri
// pegawai. Bila work_unit tidak memuat nama unit (mis. hanya "Kecamatan
// Tamalanrea" atau kosong), Section diturunkan dari kata kunci jabatan.
//
// Struktur mengikuti SOTK kecamatan/kelurahan Kota Makassar (Perda 8/2016):
// Kecamatan: Camat, Sekretariat (Subbag Umum & Kepegawaian, Subbag Perencanaan
// & Keuangan), lima Seksi; Kelurahan: Lurah, Sekretaris, dan Seksi-seksi.
package penempatan

import (
	"regexp"
	"strings"
)

// DefaultOrigin adalah unit kerja induk bila tidak terdeteksi kelurahan.
const DefaultOrigin = "Kecamatan Tamalanrea"

// SectionFallback dipakai bila Bagian/Seksi tidak dapat ditentukan.
const SectionFallback = "Staf / Umum"

// kelurahanList: 8 kelurahan di Kecamatan Tamalanrea (SE Setda 2026 Lamp. B).
var kelurahanList = []string{
	"Tamalanrea Indah", "Tamalanrea Jaya", "Tamalanrea", "Kapasa Raya",
	"Kapasa", "Parangloe", "Bira", "Buntusu",
}

// sectionRule memetakan kata kunci jabatan/unit → nama Bagian/Seksi baku.
// Dipakai sebagai CADANGAN saat work_unit tidak memuat nama unit. Nama hasil
// dibuat konsisten dengan penamaan resmi work_unit (mis. "Sub Bagian …").
// Urutan PENTING: aturan lebih spesifik diletakkan lebih dulu.
type sectionRule struct {
	keywords []string
	section  string
}

var sectionRules = []sectionRule{
	// Pimpinan
	{[]string{"camat"}, "Pimpinan"},
	{[]string{"lurah"}, "Pimpinan"},
	// Sekretariat & subbag
	{[]string{"umum", "kepegawaian"}, "Sub Bagian Umum dan Kepegawaian"},
	{[]string{"perencanaan"}, "Sub Bagian Perencanaan dan Keuangan"},
	{[]string{"keuangan"}, "Sub Bagian Perencanaan dan Keuangan"},
	{[]string{"sekretaris"}, "Sekretariat"},
	{[]string{"sekretariat"}, "Sekretariat"},
	// Seksi-seksi kecamatan/kelurahan
	{[]string{"pemerintahan"}, "Seksi Pemerintahan"},
	{[]string{"ketentraman"}, "Seksi Ketentraman dan Ketertiban Umum"},
	{[]string{"ketertiban"}, "Seksi Ketentraman dan Ketertiban Umum"},
	{[]string{"trantib"}, "Seksi Ketentraman dan Ketertiban Umum"},
	{[]string{"pemberdayaan"}, "Seksi Pemberdayaan Masyarakat dan Kesejahteraan Sosial"},
	{[]string{"perekonomian"}, "Seksi Perekonomian dan Pembangunan"},
	{[]string{"pembangunan"}, "Seksi Perekonomian dan Pembangunan"},
	{[]string{"kebersihan"}, "Seksi Pengelolaan Kebersihan dan Pertamanan"},
	{[]string{"pertamanan"}, "Seksi Pengelolaan Kebersihan dan Pertamanan"},
	{[]string{"kesejahteraan"}, "Seksi Kesejahteraan Sosial"},
	{[]string{"kesra"}, "Seksi Kesejahteraan Sosial"},
	{[]string{"pelayanan"}, "Seksi Pelayanan Umum"},
}

// wordRe memecah teks menjadi kata (huruf saja) untuk pencocokan berbatas
// kata — mencegah "camat" cocok di dalam "kecamatan" atau "lurah" di dalam
// "kelurahan".
var wordRe = regexp.MustCompile(`[a-z]+`)

func wordSet(texts ...string) map[string]bool {
	set := map[string]bool{}
	joined := strings.ToLower(strings.Join(texts, " "))
	for _, w := range wordRe.FindAllString(joined, -1) {
		set[w] = true
	}
	return set
}

// DeriveOrigin menebak unit kerja: bila teks memuat konteks "kelurahan"
// (atau singkatan "kel") diikuti nama salah satu kelurahan → "Kelurahan X";
// selain itu kecamatan.
func DeriveOrigin(texts ...string) string {
	joined := strings.ToLower(strings.Join(texts, " "))
	words := wordSet(texts...)
	if !words["kelurahan"] && !words["kel"] {
		return DefaultOrigin
	}
	for _, kel := range kelurahanList {
		if strings.Contains(joined, strings.ToLower(kel)) {
			return "Kelurahan " + kel
		}
	}
	return DefaultOrigin
}

// isParentSegment menandai segmen work_unit yang merupakan penanda INDUK
// (kecamatan/kelurahan) — bukan nama Bagian/Seksi. Dipakai untuk membuang
// ekor "…, Sekretariat Kecamatan" / "…, Kelurahan X" dari work_unit.
func isParentSegment(seg string) bool {
	s := strings.ToLower(strings.TrimSpace(seg))
	if s == "" {
		return true
	}
	if s == "sekretariat kecamatan" {
		return true
	}
	return strings.HasPrefix(s, "kelurahan ") || strings.HasPrefix(s, "kecamatan ") ||
		s == "kelurahan" || s == "kecamatan"
}

// isOriginOnly menandai segmen yang HANYA berupa asal penempatan (tidak
// menyebut Bagian/Seksi apa pun), mis. "Kelurahan Bira" / "Kecamatan
// Tamalanrea". Untuk kasus ini Section perlu diturunkan dari jabatan.
func isOriginOnly(seg string) bool {
	s := strings.ToLower(strings.TrimSpace(seg))
	return strings.HasPrefix(s, "kelurahan ") || strings.HasPrefix(s, "kecamatan ") ||
		s == "kelurahan" || s == "kecamatan"
}

// connectorRe menormalkan kata sambung agar sesuai penamaan resmi ("Dan" →
// "dan"), mis. "Sub Bagian Umum Dan Kepegawaian" → "Sub Bagian Umum dan
// Kepegawaian".
var connectorRe = regexp.MustCompile(`(?i)\b(dan|di|ke|dari|yang)\b`)

func normalizeUnit(s string) string {
	s = strings.Join(strings.Fields(s), " ") // rapikan spasi ganda
	return connectorRe.ReplaceAllStringFunc(s, func(m string) string {
		return strings.ToLower(m)
	})
}

// sectionFromWorkUnit mengambil nama Bagian/Seksi dari work_unit dengan
// membuang ekor penanda induk. Mengembalikan "" bila work_unit kosong atau
// hanya berupa asal penempatan (sehingga pemanggil bisa fallback ke jabatan).
func sectionFromWorkUnit(workUnit string) string {
	parts := []string{}
	for _, p := range strings.Split(workUnit, ",") {
		if t := strings.TrimSpace(p); t != "" {
			parts = append(parts, t)
		}
	}
	// Buang ekor penanda induk selama masih ada segmen di depannya.
	for len(parts) > 1 && isParentSegment(parts[len(parts)-1]) {
		parts = parts[:len(parts)-1]
	}
	if len(parts) == 0 {
		return ""
	}
	lead := strings.Join(parts, ", ")
	// "Sekretariat Kecamatan" (berdiri sendiri) = Bagian Sekretariat.
	if strings.EqualFold(strings.TrimSpace(lead), "sekretariat kecamatan") {
		return "Sekretariat"
	}
	// Hanya asal penempatan (mis. "Kelurahan Bira") → bukan Bagian/Seksi.
	if isOriginOnly(lead) {
		return ""
	}
	return normalizeUnit(lead)
}

// DeriveSection menentukan Bagian/Seksi. Prioritas: nama unit pada work_unit;
// bila tidak ada, ditebak dari kata kunci jabatan (jobTexts). Mengembalikan
// "Staf / Umum" bila tak ada yang cocok sehingga pegawai tetap muncul di pohon
// disposisi.
func DeriveSection(workUnit string, jobTexts ...string) string {
	if s := sectionFromWorkUnit(workUnit); s != "" {
		return s
	}
	words := wordSet(append(append([]string{}, jobTexts...), workUnit)...)
	for _, r := range sectionRules {
		match := true
		for _, kw := range r.keywords {
			if !words[kw] {
				match = false
				break
			}
		}
		if match {
			return r.section
		}
	}
	return SectionFallback
}

// Derive mengembalikan (origin, section) sekaligus. jobTexts digabung untuk
// pencocokan kata kunci (posisi akun + nama jabatan profil + unit kerja).
func Derive(workUnit string, jobTexts ...string) (origin, section string) {
	all := append([]string{workUnit}, jobTexts...)
	return DeriveOrigin(all...), DeriveSection(workUnit, jobTexts...)
}
