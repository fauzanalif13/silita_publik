package surat

import (
	"regexp"
	"strings"
	"time"
)

// ParsedSurat adalah hasil rekognisi field dari teks surat. Pointer tanggal
// bernilai nil bila tidak terdeteksi. Confidence menandai field mana yang
// berhasil dikenali otomatis (true) — field ber-confidence false sebaiknya
// diperiksa/diketik ulang oleh admin lewat form.
type ParsedSurat struct {
	Nomor        string          `json:"nomor"`
	Perihal      string          `json:"perihal"`
	Sifat        string          `json:"sifat"`
	AsalInstansi string          `json:"asal_instansi"`
	Pengirim     string          `json:"pengirim"`
	Tujuan       string          `json:"tujuan"`
	Lampiran     string          `json:"lampiran"`
	Acara        string          `json:"acara"`
	Lokasi       string          `json:"lokasi"`
	JamAcara     string          `json:"jam_acara"`
	TanggalSurat *time.Time      `json:"tanggal_surat,omitempty"`
	TanggalAcara *time.Time      `json:"tanggal_acara,omitempty"`
	Confidence   map[string]bool `json:"confidence"`
}

var (
	reLampiran  = regexp.MustCompile(`(?im)^\s*Lampiran\s*[:：]?\s*(.+)$`)
	reYthInline = regexp.MustCompile(`(?im)^\s*(?:Kepada\s+)?(?:Yth\.?|Yang\s+Terhormat)\s*[:：]?\s*(.*)$`)
	reTglKota   = regexp.MustCompile(`(?im)^\s*([A-Za-z][A-Za-z .'-]{2,30}?)\s*,\s*(\d{1,2}\s+[A-Za-z]+\s+(?:19|20)\d{2})\s*$`)
	reAcara     = regexp.MustCompile(`(?is)(?:hari\s*(?:/|dan)?\s*tanggal|dilaksanakan\s+pada|diselenggarakan\s+pada|pada\s+hari)\s*[:：]?\s*(.{0,70})`)
	reKopLine   = regexp.MustCompile(`^[A-Z0-9][A-Z0-9 .,'/&()-]{5,}$`)
	reAcaraNama = regexp.MustCompile(`(?im)^\s*(?:acara|kegiatan|agenda)\s*[:：]\s*(.+)$`)
	reTempat    = regexp.MustCompile(`(?im)(?:bertempat\s+di|tempat\s*[:：]|lokasi\s*[:：])\s*(.{3,90})`)
	reJam       = regexp.MustCompile(`(?im)^\s*(?:waktu|pukul|jam)\s*[:：]?\s*(\d{1,2})[.:](\d{2})`)
	spaceRe     = regexp.MustCompile(`\s+`)

	// reNomorBentuk mengenali BENTUK nomor naskah dinas, bukan labelnya:
	// "<kode>/<urut>/<KODE OPD>/<bulan romawi>/<tahun>" — mis.
	// "600.1.17.3/6662/DLH/IX/2026" atau "800/150/KCT/III/2026".
	// Bulan romawi + tahun 4 digit adalah penanda paling khas nomor surat
	// dinas Indonesia, sehingga pola ini menemukan nomor yang benar meski
	// labelnya tertutup penanda template SRIKANDI.
	reNomorBentuk = regexp.MustCompile(
		`[0-9A-Za-z][0-9A-Za-z.\-]*(?:\s*/\s*[^\s/]+){1,6}\s*/\s*(?:I{1,3}|IV|VI{0,3}|IX|XI{0,2})\s*/\s*(?:19|20)\d{2}`)

	// reNomorTahun mengenali nomor produk hukum: "36 / TAHUN 2026"
	// (mis. Surat Edaran Wali Kota).
	reNomorTahun = regexp.MustCompile(`(?i)\b(\d{1,5}\s*/\s*TAHUN\s*(?:19|20)\d{2})\b`)

	// reBarisNomorLabel menandai baris yang memang baris "Nomor".
	reBarisNomorLabel = regexp.MustCompile(`(?i)^\s*(?:nomor|no)\b`)
)

// sifatSah membatasi nilai Sifat pada ragam yang dipakai naskah dinas — nilai
// di luar daftar ini hampir pasti salah baca, jadi lebih baik dikosongkan
// agar admin memilih sendiri lewat dropdown form.
var sifatSah = map[string]string{
	"biasa": "Biasa", "segera": "Segera", "sangat segera": "Sangat Segera",
	"penting": "Penting", "rahasia": "Rahasia", "sangat rahasia": "Sangat Rahasia",
	"terbatas": "Terbatas", "konfidensial": "Konfidensial",
}

// clean merapikan spasi berlebih dan memangkas tepi.
func clean(s string) string { return strings.TrimSpace(spaceRe.ReplaceAllString(s, " ")) }

// Jendela pemindaian: field identitas surat hampir selalu berada di halaman
// awal, sedangkan blok tanda tangan (pengirim + tanggal surat) di bagian
// akhir. Membatasi area regex membuat parsing tetap ringan meski lampiran
// surat panjang (puluhan halaman OCR).
const (
	maxHeadChars = 12000 // ± 4 halaman awal untuk field identitas/acara
	maxTailLines = 60    // baris terakhir untuk blok tanda tangan
)

// HeadOf mengambil bagian awal teks surat (jendela head) — dipakai juga
// modul lain (mis. saran kode klasifikasi arsip) agar tetap ringan.
func HeadOf(text string) string { return headOf(NormalizeText(text)) }

// headOf mengambil bagian awal teks untuk pemindaian field identitas.
func headOf(text string) string {
	if len(text) > maxHeadChars {
		return text[:maxHeadChars]
	}
	return text
}

// tailLines mengambil maksimal n baris terakhir (blok tanda tangan).
func tailLines(lines []string, n int) []string {
	if len(lines) > n {
		return lines[len(lines)-n:]
	}
	return lines
}

// ParseFields menjalankan seluruh heuristik rekognisi atas teks surat.
//
// Teks lebih dulu dinormalkan (penanda template SRIKANDI dibuang, tanggal yang
// terpotong antar-baris disambung — lihat normalize.go), lalu dipecah per baris
// SEKALI dan dipindai pada jendela head/tail yang relevan.
func ParseFields(text string) ParsedSurat {
	text = NormalizeText(text)

	p := ParsedSurat{Confidence: map[string]bool{}}
	head := headOf(text)
	lines := strings.Split(head, "\n")
	allLines := lines
	if len(text) > len(head) {
		allLines = strings.Split(text, "\n")
	}

	p.Nomor = detectNomor(head, lines)
	p.Perihal = bukanPenanda(labelValue(lines, "perihal", "hal"))
	p.Sifat = detectSifat(lines)
	p.Lampiran = detectLampiran(lines)
	p.Tujuan = detectTujuan(lines)
	if m := reAcaraNama.FindStringSubmatch(head); m != nil {
		p.Acara = bukanPenanda(clean(m[1]))
	}
	if m := reTempat.FindStringSubmatch(head); m != nil {
		p.Lokasi = bukanPenanda(clean(m[1]))
	}
	if m := reJam.FindStringSubmatch(head); m != nil {
		p.JamAcara = normalizeJamSurat(m[1], m[2])
	}
	// Asal instansi: utamakan tebakan dari KODE pada nomor surat (mis.
	// "…/DLH/…" → Dinas Lingkungan Hidup); bila tak ada, pakai kop surat.
	if inst := InstansiFromNomor(p.Nomor); inst != "" {
		p.AsalInstansi = inst
	} else {
		p.AsalInstansi = detectKop(lines)
	}
	if t, ok := detectTanggalAcara(head); ok {
		p.TanggalAcara = &t
	}
	if t, ok := detectTanggalSurat(text, lines, p.TanggalAcara); ok {
		p.TanggalSurat = &t
	}
	p.Pengirim = detectPengirim(tailLines(allLines, maxTailLines))

	p.Confidence["nomor"] = p.Nomor != ""
	p.Confidence["perihal"] = p.Perihal != ""
	p.Confidence["sifat"] = p.Sifat != ""
	p.Confidence["lampiran"] = p.Lampiran != ""
	p.Confidence["tujuan"] = p.Tujuan != ""
	p.Confidence["asal_instansi"] = p.AsalInstansi != ""
	p.Confidence["acara"] = p.Acara != ""
	p.Confidence["lokasi"] = p.Lokasi != ""
	p.Confidence["jam_acara"] = p.JamAcara != ""
	p.Confidence["pengirim"] = p.Pengirim != ""
	p.Confidence["tanggal_surat"] = p.TanggalSurat != nil
	p.Confidence["tanggal_acara"] = p.TanggalAcara != nil
	return p
}

// bukanPenanda mengosongkan nilai yang ternyata masih berupa penanda template
// — "${sifat}" bukan isi surat, dan menampilkannya di form lebih buruk daripada
// membiarkan field kosong dengan tanda "tidak terbaca".
func bukanPenanda(s string) string {
	if s == "" || MengandungPenanda(s) {
		return ""
	}
	return s
}

// ---------------------------------------------------------------------------
// Nomor surat
// ---------------------------------------------------------------------------

// detectNomor menemukan nomor surat dengan mengutamakan BENTUKNYA, bukan
// labelnya. Urutan:
//  1. bentuk nomor naskah pada baris berlabel "Nomor" (paling meyakinkan);
//  2. nilai label "Nomor" — bila bentuknya memang menyerupai nomor surat;
//  3. bentuk nomor naskah di mana pun pada kepala surat;
//  4. nomor produk hukum "36/TAHUN 2026";
//  5. nilai label "Nomor" apa adanya (cadangan terakhir).
//
// Mengutamakan bentuk membuat rekognisi tahan terhadap PDF SRIKANDI yang
// menaruh penanda "${nomor_naskah}" tepat di tempat nomornya.
func detectNomor(head string, lines []string) string {
	for _, baris := range lines {
		if !reBarisNomorLabel.MatchString(baris) {
			continue
		}
		if m := reNomorBentuk.FindString(baris); m != "" {
			return rapikanNomor(m)
		}
	}

	labelNomor := bukanPenanda(labelValue(lines, "nomor", "no", "nomor surat", "nomor naskah"))
	if miripNomorSurat(labelNomor) {
		return rapikanNomor(labelNomor)
	}

	if m := reNomorBentuk.FindString(head); m != "" {
		return rapikanNomor(m)
	}
	if m := reNomorTahun.FindStringSubmatch(head); m != nil {
		return rapikanNomor(m[1])
	}
	return labelNomor
}

// miripNomorSurat menyaring nilai label "Nomor" yang jelas bukan nomor surat
// (mis. sisa kalimat) — minimal mengandung pemisah garis miring dan angka.
func miripNomorSurat(s string) bool {
	if s == "" || len(s) > 60 {
		return false
	}
	return strings.Contains(s, "/") && strings.ContainsAny(s, "0123456789")
}

// rapikanNomor membakukan penulisan nomor: spasi di sekitar garis miring
// dibuang sehingga "600.1 / 6662 / DLH" menjadi "600.1/6662/DLH".
func rapikanNomor(s string) string {
	s = clean(s)
	s = reSpasiGaris.ReplaceAllString(s, "/")
	return strings.Trim(s, " .,;:")
}

// ---------------------------------------------------------------------------
// Sifat, lampiran, jam
// ---------------------------------------------------------------------------

// detectSifat membaca sifat naskah ("Biasa", "Segera", "Rahasia", …). Nilai
// yang tidak dikenal dikosongkan — lihat sifatSah.
func detectSifat(lines []string) string {
	v := bukanPenanda(labelValue(lines, "sifat"))
	if v == "" {
		return ""
	}
	// Buang keterangan tambahan di belakang, mis. "Biasa (mohon hadir)".
	v = strings.TrimSpace(strings.SplitN(v, "(", 2)[0])
	if baku, ok := sifatSah[strings.ToLower(v)]; ok {
		return baku
	}
	return ""
}

// detectLampiran membaca keterangan lampiran; penulisan "-" / "---" dianggap
// tidak ada lampiran sehingga form tidak terisi sampah.
func detectLampiran(lines []string) string {
	if v := bukanPenanda(labelValue(lines, "lampiran", "lamp")); v != "" {
		return v
	}
	// Cadangan untuk teks OCR yang labelnya tidak berada di awal baris.
	return ""
}

// normalizeJamSurat membakukan jam acara ke "HH:MM"; jam di luar rentang wajar
// dikosongkan.
func normalizeJamSurat(jam, menit string) string {
	t, err := time.Parse("15:04", pad2(jam)+":"+menit)
	if err != nil {
		return ""
	}
	return t.Format("15:04")
}

func pad2(s string) string {
	if len(s) == 1 {
		return "0" + s
	}
	return s
}

// ---------------------------------------------------------------------------
// Tujuan
// ---------------------------------------------------------------------------

// reTembusan menandai awal blok tembusan/salinan — semua "Kepada Yth" di bawah
// baris ini adalah penerima SALINAN, bukan tujuan surat.
var reTembusan = regexp.MustCompile(`(?i)^\s*(?:tembusan|salinan\s+(?:surat\s+)?(?:ini\s+)?(?:disampaikan|kepada)?)\b`)

// detectTujuan mengambil tujuan surat dari baris "Kepada Yth" / "Yth." /
// "Yang Terhormat".
//
// PERBAIKAN PENTING: pemindaian DIHENTIKAN di blok "Tembusan". Sebelumnya
// parser memindai seluruh teks, sehingga pada surat yang tujuannya ditulis
// "(Daftar terlampir)" ia justru mengambil baris tembusan — mis. tujuan surat
// undangan DLH tercatat sebagai "Wali Kota Makassar (sebagai laporan)".
func detectTujuan(lines []string) string {
	for i, baris := range lines {
		if reTembusan.MatchString(baris) {
			break // masuk blok tembusan — berhenti
		}
		m := reYthInline.FindStringSubmatch(baris)
		if m == nil {
			continue
		}
		v := bukanPenanda(clean(m[1]))
		if isNilaiKosong(v) {
			v = ""
		}
		// Label sendirian ("Yang Terhormat :") → ambil baris berisi berikutnya.
		if v == "" {
			for j := i + 1; j < len(lines) && j <= i+3; j++ {
				next := clean(lines[j])
				if next == "" || isNilaiKosong(next) {
					continue
				}
				v = bukanPenanda(next)
				break
			}
		}
		if v == "" {
			continue
		}
		// Keterangan dalam tanda kurung pada baris berikutnya adalah bagian
		// dari tujuan, mis. "Bapak/Ibu/Saudara (i)" + "(Daftar terlampir)".
		if i+1 < len(lines) {
			next := clean(lines[i+1])
			if strings.HasPrefix(next, "(") && len(next) <= 40 && !strings.Contains(v, next) {
				v += " " + next
			}
		}
		return v
	}
	return ""
}

// ---------------------------------------------------------------------------
// Kop surat / asal instansi
// ---------------------------------------------------------------------------

// kataLabelKop: baris-baris yang BUKAN kop meski hurufnya kapital semua.
var kataLabelKop = []string{
	"SURAT", "NOMOR", "NO.", "UNDANGAN", "SIFAT", "LAMPIRAN", "HAL", "PERIHAL",
	"YTH", "KEPADA", "TEMBUSAN", "MEMERINTAHKAN", "MENUGASKAN", "DOKUMEN",
	"YANG TERHORMAT", "CATATAN", "POWERED", "DASAR", "MENIMBANG", "LAMPIRAN",
}

// reBarisNomorMurni menandai baris yang sebenarnya sebuah nomor surat —
// penyebab bug lama: nomor surat SRIKANDI berhuruf/angka kapital sehingga
// lolos sebagai "kop" dan tercatat menjadi asal instansi.
var reBarisNomorMurni = regexp.MustCompile(`^[0-9][0-9./-]*\s*/`)

// detectKop menyatukan blok baris kapital pertama (kop surat) sebagai asal
// instansi, mis. "PEMERINTAH KOTA MAKASSAR KECAMATAN TAMALANREA".
func detectKop(lines []string) string {
	var block []string
	limit := len(lines)
	if limit > 18 {
		limit = 18
	}
	for i := 0; i < limit; i++ {
		l := clean(lines[i])
		if l == "" {
			if len(block) > 0 {
				break
			}
			continue
		}
		if layakBarisKop(l) {
			block = append(block, l)
			if len(block) >= 3 {
				break
			}
		} else if len(block) > 0 {
			break
		}
	}
	return RapikanNamaInstansi(clean(strings.Join(block, " ")))
}

// layakBarisKop menyaring baris kandidat kop surat.
func layakBarisKop(l string) bool {
	if !reKopLine.MatchString(l) {
		return false
	}
	if reBarisNomorMurni.MatchString(l) || reNomorBentuk.MatchString(l) {
		return false // baris nomor surat, bukan kop
	}
	if reTglKota.MatchString(l) {
		return false // baris tanggal, bukan kop
	}
	up := strings.ToUpper(l)
	for _, kata := range kataLabelKop {
		if strings.HasPrefix(up, kata) {
			return false
		}
	}
	// Kop surat berisi nama lembaga; baris yang lebih banyak angka daripada
	// huruf hampir pasti bukan kop.
	var huruf, angka int
	for _, r := range l {
		switch {
		case r >= 'A' && r <= 'Z', r >= 'a' && r <= 'z':
			huruf++
		case r >= '0' && r <= '9':
			angka++
		}
	}
	return huruf > angka
}

// ---------------------------------------------------------------------------
// Tanggal
// ---------------------------------------------------------------------------

// reCueAcara menandai baris yang memuat tanggal KEGIATAN — tanggal pada baris
// seperti ini tidak boleh dipakai sebagai tanggal surat.
var reCueAcara = regexp.MustCompile(`(?i)hari\s*(?:/|dan)?\s*tanggal|dilaksanakan|diselenggarakan|pada\s+hari|waktu\s*[:：]|jadwal|batas\s+waktu|paling\s+lambat`)

// detectTanggalSurat memilih tanggal SURAT (bukan tanggal kegiatan).
//
// Urutan, dari paling meyakinkan:
//  1. baris bertanda kota — "Makassar, 11 September 2026". Inilah penulisan
//     resmi tanggal naskah dinas; pada surat SRIKANDI ia berada di kanan atas,
//     pada surat cetak biasa di blok tanda tangan. Bila ada beberapa, yang
//     TERAKHIR dipakai (blok tanda tangan berada di bawah).
//  2. tanggal PERTAMA pada kepala surat yang barisnya tidak memuat petunjuk
//     kegiatan.
//  3. cadangan: tanggal terakhir pada dokumen, tetapi TIDAK dipakai bila sama
//     dengan tanggal kegiatan.
//
// Langkah 2 & 3 adalah perbaikan atas perilaku lama "ambil tanggal terakhir",
// yang membuat tanggal kegiatan tercatat sebagai tanggal surat sehingga surat
// tampak bertanggal lebih baru daripada tanggal diterimanya.
func detectTanggalSurat(text string, lines []string, tglAcara *time.Time) (time.Time, bool) {
	if ms := reTglKota.FindAllStringSubmatch(text, -1); len(ms) > 0 {
		last := ms[len(ms)-1]
		if t, ok := parseIndoDate(last[2]); ok {
			return t, true
		}
	}

	for _, baris := range lines {
		if reCueAcara.MatchString(baris) {
			continue
		}
		if kandidat := findAllIndoDates(baris); len(kandidat) > 0 {
			t := kandidat[0]
			if tglAcara == nil || !t.Equal(*tglAcara) {
				return t, true
			}
		}
	}

	all := findAllIndoDates(text)
	if len(all) > 0 {
		t := all[len(all)-1]
		if tglAcara == nil || !t.Equal(*tglAcara) {
			return t, true
		}
	}
	return time.Time{}, false
}

// detectTanggalAcara mencari tanggal acara/kegiatan yang dituju (setelah kata
// "hari/tanggal", "dilaksanakan pada", dll).
func detectTanggalAcara(text string) (time.Time, bool) {
	if m := reAcara.FindStringSubmatch(text); m != nil {
		if t, ok := parseIndoDate(m[1]); ok {
			return t, true
		}
	}
	return time.Time{}, false
}

// nameRe mencocokkan baris yang menyerupai nama penanda tangan, mis.
// "KAMELIA THAMRIN TANTU, SE., M.Si." atau "Andi Patroli, SH., MH".
var nameRe = regexp.MustCompile(`^[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){1,4}(?:\s*,\s*[A-Za-z.]+)*$`)

// detectPengirim menebak nama pengirim/penanda tangan: baris menyerupai nama
// yang muncul PALING AKHIR (blok tanda tangan ada di bawah surat).
func detectPengirim(lines []string) string {
	for i := len(lines) - 1; i >= 0; i-- {
		l := clean(lines[i])
		if l == "" || len(l) < 5 || len(l) > 60 {
			continue
		}
		low := strings.ToLower(l)
		if stopwords[low] || strings.Contains(low, "nip") || strings.Contains(low, "pangkat") {
			continue
		}
		if nameRe.MatchString(l) {
			return l
		}
	}
	return ""
}
