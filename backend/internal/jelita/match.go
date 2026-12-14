package jelita

import (
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// ============================================================================
// Mesin pencocokan pesan — port langsung dari workflow n8n
// "JELITA - Smart Menu v2" (node Pahami Pesan & Susun Balasan).
//
// Semua keputusan diambil berurutan; yang pertama cocok dipakai. Logika ini
// sengaja tidak memanggil AI/database sehingga dapat diuji cepat dan hasilnya
// dapat diprediksi.
// ============================================================================

var (
	urlRe        = regexp.MustCompile(`(?i)https?://\S+|www\.\S+`)
	nonAllowedRe = regexp.MustCompile(`[^a-z0-9/\s-]`)
	phRe         = regexp.MustCompile(`\{\{(\w+)\}\}`)
	numberRe     = regexp.MustCompile(`^(?:no|nomor|nmr|pilih|pilihan|angka|menu)?\s*(\d{1,2})$`)
	adminRe      = regexp.MustCompile(`^/?admin$`)
	startBotRe   = regexp.MustCompile(`^/?start-?\s?bot$`)
	menuCmdRe    = regexp.MustCompile(`^/(help|menu|start)$`)
	laughRe      = regexp.MustCompile(`^(wk|ha|he|hi)+$`)
	bukanNamaRe  = regexp.MustCompile(`^(admin|user|hp|wa|whatsapp|official|toko|cv|pt)$`)
)

var gelar = map[string]bool{
	"dg": true, "daeng": true, "pak": true, "bpk": true, "bapak": true,
	"bu": true, "ibu": true, "h": true, "hj": true, "haji": true, "hajjah": true,
	"dr": true, "drs": true, "ir": true, "kak": true, "mas": true, "mbak": true,
	"mba": true, "om": true, "tante": true, "andi": true, "a": true, "st": true,
	"muh": true, "muhammad": true, "m": true,
}

var emojiAngka = []string{"0️⃣", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"}

var namaHari = []string{"Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"}

type candidate struct {
	ke       string
	judul    string
	keywords []string // sudah dinormalisasi
	bobot    float64
}

// Matcher adalah basis pengetahuan yang sudah disiapkan untuk pencocokan.
// Aman dipakai bersamaan (read-only setelah dibuat).
type Matcher struct {
	KB *KB

	candidates []candidate
	sets       map[string]map[string]bool
	sapaSorted []string
	menuUtama  map[string]bool
	mauTanya   map[string]bool
	umum       map[string]bool
}

// NewMatcher menyiapkan basis pengetahuan. Matcher hanya membaca KB; pemanggil
// boleh mengganti isi KB dengan salinan baru lalu membuat Matcher baru.
func NewMatcher(kb *KB) *Matcher {
	m := &Matcher{
		KB:         kb,
		sets:       make(map[string]map[string]bool, len(kb.Kata)),
		candidates: make([]candidate, 0, len(kb.Topik)+len(kb.Menu)+len(kb.Kelurahan)),
	}
	for k, list := range kb.Kata {
		m.sets[k] = setDari(list)
	}
	m.umum = m.sets["umum"]
	if m.umum == nil {
		m.umum = map[string]bool{}
	}
	if mu, ok := kb.Menu["utama"]; ok {
		m.menuUtama = setDari(mu.KataKunci)
		_ = mu
	}
	if m.menuUtama == nil {
		m.menuUtama = map[string]bool{}
	}
	m.mauTanya = setDari([]string{"mau tanya", "izin tanya", "boleh tanya", "tanya", "bertanya", "nanya"})

	var salamSapa []string
	for _, list := range [][]string{kb.Kata["salamIslam"], kb.Kata["sapa"]} {
		for _, f := range list {
			f = normalize(f, kb.Sinonim)
			if f != "" {
				salamSapa = append(salamSapa, f)
			}
		}
	}
	// Frasa terpanjang diperiksa lebih dulu ("selamat pagi" sebelum "pagi").
	sort.Slice(salamSapa, func(i, j int) bool {
		li, lj := len([]rune(salamSapa[i])), len([]rune(salamSapa[j]))
		if li != lj {
			return li > lj
		}
		return salamSapa[i] < salamSapa[j]
	})
	m.sapaSorted = salamSapa

	// Kandidat: topik, lalu menu (selain utama, sedikit lebih rendah), lalu
	// kelurahan. Urutan kunci dibuat stabil agar hasil uji dapat diulang.
	for _, id := range sortedKeys(kb.Topik) {
		t := kb.Topik[id]
		if !t.IsAktif() {
			continue
		}
		m.candidates = append(m.candidates, candidate{
			ke: id, judul: t.Judul, keywords: normalizeList(t.KataKunci, kb.Sinonim), bobot: 0,
		})
	}
	for _, id := range sortedKeys(kb.Menu) {
		if id == "utama" {
			continue
		}
		mu := kb.Menu[id]
		if !mu.IsAktif() {
			continue
		}
		m.candidates = append(m.candidates, candidate{
			ke: "menu:" + id, judul: mu.Judul, keywords: normalizeList(mu.KataKunci, kb.Sinonim), bobot: -0.2,
		})
	}
	for _, k := range kb.Kelurahan {
		if !k.IsAktif() {
			continue
		}
		m.candidates = append(m.candidates, candidate{
			ke: "kelurahan:" + k.Slug, judul: "Kelurahan " + k.Nama, keywords: normalizeList(k.KataKunci, kb.Sinonim), bobot: 0,
		})
	}
	return m
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

func normalizeList(list []string, sinon map[string]string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(list))
	for _, s := range list {
		s = normalize(s, sinon)
		if s == "" || seen[s] {
			continue
		}
		seen[s] = true
		out = append(out, s)
	}
	return out
}

func setDari(list []string) map[string]bool {
	out := make(map[string]bool, len(list))
	for _, s := range list {
		if s = strings.TrimSpace(strings.ToLower(s)); s != "" {
			out[s] = true
		}
	}
	return out
}

// normalize meniru normalisasi n8n: huruf kecil, buang diakritik/tanda baca,
// pangkas huruf berulang ≥3, lalu bakukan kata gaul lewat SINONIM.
func normalize(s string, sinon map[string]string) string {
	s = strings.ToLower(s)
	s = norm.NFKD.String(s)
	s = strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return r
	}, s)
	s = urlRe.ReplaceAllString(s, " ")
	s = strings.NewReplacer("'", "", "`", "", "’", "", "‘", "").Replace(s)
	s = nonAllowedRe.ReplaceAllString(s, " ")
	// Tanda hubung dipisah menjadi spasi agar "ktp-nya" terbaca "ktp nya"
	// dan "N1-N4" menjadi dua token. Perintah "/start-bot" tetap cocok karena
	// polanya menerima spasi.
	s = strings.ReplaceAll(s, "-", " ")
	s = collapseRuns(s, 3)
	words := strings.Fields(s)
	for i, w := range words {
		if v, ok := sinon[w]; ok && v != "" {
			words[i] = v
		}
	}
	return strings.Join(words, " ")
}

// collapseRuns memendekkan deretan huruf yang sama (≥n) menjadi satu huruf.
// Deretan dua huruf dibiarkan ("kk" tetap "kk"), sama seperti regex
// ([a-z])\1{2,} pada n8n.
func collapseRuns(s string, n int) string {
	if n < 2 {
		return s
	}
	r := []rune(s)
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(r); {
		j := i + 1
		for j < len(r) && r[j] == r[i] {
			j++
		}
		b.WriteRune(r[i])
		// Hanya huruf yang dipendekkan, sama seperti regex [a-z] di n8n.
		if j-i == 2 && unicode.IsLetter(r[i]) {
			b.WriteRune(r[i])
		}
		i = j
	}
	return b.String()
}

// collapseTrailingRepeat meniru replace(/([a-z])\1+$/, '$1') di JS.
func collapseTrailingRepeat(s string) string {
	r := []rune(s)
	if len(r) < 2 {
		return s
	}
	last := r[len(r)-1]
	i := len(r) - 1
	for i > 0 && r[i-1] == last {
		i--
	}
	if i == len(r)-1 {
		return s
	}
	return string(r[:i+1])
}

func lev(a, b string) int {
	ar, br := []rune(a), []rune(b)
	if abs(len(ar)-len(br)) > 1 {
		return 2
	}
	dp := make([][]int, len(ar)+1)
	for i := range dp {
		dp[i] = make([]int, len(br)+1)
		dp[i][0] = i
	}
	for j := 0; j <= len(br); j++ {
		dp[0][j] = j
	}
	for i := 1; i <= len(ar); i++ {
		for j := 1; j <= len(br); j++ {
			cost := 1
			if ar[i-1] == br[j-1] {
				cost = 0
			}
			dp[i][j] = min3(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+cost)
		}
	}
	return dp[len(ar)][len(br)]
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

func min3(a, b, c int) int {
	if b < a {
		a = b
	}
	if c < a {
		a = c
	}
	return a
}

// skorFrasa: cocok persis = bobot penuh, salah ketik 1 huruf pada kata ≥5
// huruf = 90%. Kata umum hanya bernilai 0,5 agar "syarat" tidak mengalahkan
// kata khas seperti "ktp hilang".
func (m *Matcher) skorFrasa(tokens []string, frasa string) float64 {
	kw := strings.Fields(frasa)
	if len(kw) == 0 || len(tokens) < len(kw) {
		return 0
	}
	best := 0.0
	for i := 0; i+len(kw) <= len(tokens); i++ {
		fuzzy, cocok := false, true
		for j := range kw {
			a, b := tokens[i+j], kw[j]
			if a == b {
				continue
			}
			if len([]rune(b)) >= 6 && len([]rune(a)) >= 5 && lev(a, b) <= 1 {
				fuzzy = true
				continue
			}
			cocok = false
			break
		}
		if !cocok {
			continue
		}
		bobot := 0.0
		for _, w := range kw {
			if m.umum[w] {
				bobot += 0.5
			} else {
				bobot += 2
			}
		}
		if len([]rune(frasa)) >= 6 {
			bobot += 0.5
		}
		if fuzzy {
			bobot *= 0.9
		}
		if bobot > best {
			best = bobot
		}
	}
	return best
}

func (m *Matcher) search(teks string) []CandidateScore {
	tokens := strings.Fields(teks)
	if len(tokens) == 0 {
		return nil
	}
	out := make([]CandidateScore, 0, len(m.candidates))
	for _, c := range m.candidates {
		var skor []float64
		for _, kw := range c.keywords {
			if s := m.skorFrasa(tokens, kw); s > 0 {
				skor = append(skor, s)
			}
		}
		if len(skor) == 0 {
			continue
		}
		sort.Sort(sort.Reverse(sort.Float64Slice(skor)))
		total := skor[0] + 0.5*float64(len(skor)-1) + c.bobot
		out = append(out, CandidateScore{Ke: c.ke, Judul: c.judul, Skor: total})
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Skor != out[j].Skor {
			return out[i].Skor > out[j].Skor
		}
		return out[i].Ke < out[j].Ke
	})
	return out
}

// ContextTopics mengembalikan topik yang paling relevan untuk konteks AI.
func (m *Matcher) ContextTopics(teks string, n int) []TopikContext {
	res := m.search(teks)
	out := make([]TopikContext, 0, n)
	for _, c := range res {
		if len(out) >= n {
			break
		}
		t, ok := m.KB.Topik[c.Ke]
		if !ok || !t.IsAktif() {
			continue
		}
		out = append(out, TopikContext{Ke: c.Ke, Judul: t.Judul, Jawaban: t.Jawaban})
	}
	return out
}

// TopikContext adalah ringkasan topik untuk prompt AI.
type TopikContext struct {
	Ke      string `json:"ke"`
	Judul   string `json:"judul"`
	Jawaban string `json:"jawaban"`
}

func (m *Matcher) ada(set map[string]bool, s string) bool { return set[s] }

func (m *Matcher) mengandung(set map[string]bool, s string) bool {
	if s == "" {
		return false
	}
	pad := " " + s + " "
	for f := range set {
		if f != "" && strings.Contains(pad, " "+f+" ") {
			return true
		}
	}
	return false
}

func (m *Matcher) filter(kata []string, exclude map[string]bool) []string {
	out := make([]string, 0, len(kata))
	for _, w := range kata {
		if !exclude[w] {
			out = append(out, w)
		}
	}
	return out
}

func joinFields(s []string) string { return strings.Join(s, " ") }

type officeInfo struct {
	buka       bool
	tutupPukul string
	berikutnya string
}

func keyHari(t time.Time) string {
	wd := int(t.Weekday())
	if wd == 0 {
		return "7"
	}
	return strconv.Itoa(wd)
}

func keMenit(hhmm string) int {
	hhmm = strings.ReplaceAll(strings.TrimSpace(hhmm), ":", ".")
	parts := strings.Split(hhmm, ".")
	if len(parts) != 2 {
		return -1
	}
	h, e1 := strconv.Atoi(parts[0])
	m, e2 := strconv.Atoi(parts[1])
	if e1 != nil || e2 != nil || h < 0 || h > 23 || m < 0 || m > 59 {
		return -1
	}
	return h*60 + m
}

func (m *Matcher) kantorInfo(now time.Time) officeInfo {
	t := now.In(ZonaWITA)
	cur := t.Hour()*60 + t.Minute()
	jam := m.KB.Pengaturan.JamBuka
	today := jam[keyHari(t)]
	info := officeInfo{}
	if len(today) == 2 {
		open, close := keMenit(today[0]), keMenit(today[1])
		info.buka = open >= 0 && close >= 0 && cur >= open && cur < close
		info.tutupPukul = today[1]
	}
	for i := 0; i <= 7; i++ {
		d := t.AddDate(0, 0, i)
		j := jam[keyHari(d)]
		if len(j) != 2 {
			continue
		}
		open := keMenit(j[0])
		if open < 0 {
			continue
		}
		if i == 0 && cur >= open {
			continue
		}
		label := namaHari[int(d.Weekday())]
		if i == 0 {
			label = "hari ini"
		} else if i == 1 {
			label = "besok"
		}
		info.berikutnya = label + " pukul " + j[0] + " WITA"
		break
	}
	return info
}

func salamWaktu(t time.Time) string {
	t = t.In(ZonaWITA)
	h := t.Hour()
	switch {
	case h >= 4 && h < 10:
		return "selamat pagi"
	case h >= 10 && h < 15:
		return "selamat siang"
	case h >= 15 && h < 18:
		return "selamat sore"
	default:
		return "selamat malam"
	}
}

func (m *Matcher) panggilan(pushName string) string {
	panggilan := m.KB.Pengaturan.Panggilan
	if panggilan == "" {
		panggilan = "Kak"
	}
	bersihNama := strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsSpace(r) {
			return r
		}
		return ' '
	}, pushName)
	var nama string
	for _, w := range strings.Fields(bersihNama) {
		if !gelar[strings.ToLower(w)] {
			nama = w
			break
		}
	}
	l := len([]rune(nama))
	if l < 2 || l > 15 || bukanNamaRe.MatchString(nama) {
		return panggilan
	}
	r := []rune(nama)
	judul := strings.ToUpper(string(r[0])) + strings.ToLower(string(r[1:]))
	return panggilan + " " + judul
}

func (m *Matcher) isi(text, panggil string, kantor officeInfo, now time.Time, extra map[string]string) string {
	p := m.KB.Pengaturan
	status := "🔴 Kantor *sedang tutup* — buka kembali " + kantor.berikutnya
	if kantor.buka {
		status = "🟢 Kantor *sedang buka* (tutup pukul " + kantor.tutupPukul + " WITA)"
	}
	salam := salamWaktu(now)
	vals := map[string]string{
		"PANGGIL":             panggil,
		"SALAM_WAKTU":         salam,
		"SALAM_WAKTU_KAPITAL": strings.ToUpper(salam[:1]) + salam[1:],
		"STATUS_KANTOR":       status,
		"JAM_LAYANAN":         p.JamLayananTeks,
		"BUKA_BERIKUTNYA":     kantor.berikutnya,
		"WEBSITE":             p.Website,
		"PORTAL":              p.Portal,
		"EMAIL":               p.Email,
		"INSTAGRAM":           p.Instagram,
		"ALAMAT_KANTOR":       p.AlamatKantor,
		"PETA_KANTOR":         p.PetaKantor,
	}
	for k, v := range extra {
		vals[k] = v
	}
	return phRe.ReplaceAllStringFunc(text, func(s string) string {
		key := strings.TrimSuffix(strings.TrimPrefix(s, "{{"), "}}")
		if v, ok := vals[key]; ok {
			return v
		}
		return s
	})
}

func (m *Matcher) labelTujuan(ke string) string {
	switch {
	case strings.HasPrefix(ke, "menu:"):
		if mu, ok := m.KB.Menu[strings.TrimPrefix(ke, "menu:")]; ok {
			return mu.Judul
		}
		return ke
	case strings.HasPrefix(ke, "kelurahan:"):
		slug := strings.TrimPrefix(ke, "kelurahan:")
		for _, k := range m.KB.Kelurahan {
			if k.Slug == slug {
				return "Kelurahan " + k.Nama
			}
		}
		return ke
	case ke == "aksi:petugas":
		return "Bicara dengan Petugas"
	default:
		if t, ok := m.KB.Topik[ke]; ok {
			return t.Judul
		}
		return ke
	}
}

func (m *Matcher) daftarBernomor(choices []string) string {
	lines := make([]string, 0, len(choices))
	for i, ke := range choices {
		var no string
		if i+1 < len(emojiAngka) {
			no = emojiAngka[i+1]
		} else {
			no = "*" + strconv.Itoa(i+1) + ".*"
		}
		lines = append(lines, no+" "+m.labelTujuan(ke))
	}
	return strings.Join(lines, "\n")
}

func (m *Matcher) simpanPilihan(st *State, judul string, choices []string, nowMs int64) {
	ke := make([]string, 0, len(choices))
	for _, c := range choices {
		ke = append(ke, strings.TrimSpace(c))
	}
	st.Choices = ke
	st.ChoicesTitle = judul
	st.ChoicesAt = nowMs
}

func (m *Matcher) pilihanMenu(id string) []string {
	mu, ok := m.KB.Menu[id]
	if !ok {
		return nil
	}
	out := make([]string, 0, len(mu.Pilihan))
	for _, c := range mu.Pilihan {
		out = append(out, c.Ke)
	}
	return out
}

func (m *Matcher) teksMenu(id string, denganPembuka bool, st *State, panggil string, kantor officeInfo, now time.Time, nowMs int64) string {
	mu, ok := m.KB.Menu[id]
	if !ok {
		return ""
	}
	choices := m.pilihanMenu(id)
	m.simpanPilihan(st, mu.Judul, choices, nowMs)
	var bagian []string
	if denganPembuka && mu.Pembuka != "" {
		bagian = append(bagian, m.isi(mu.Pembuka, panggil, kantor, now, nil))
	}
	bagian = append(bagian, "📋 *"+mu.Judul+"*\n\n"+m.daftarBernomor(choices))
	if id == "utama" {
		if t := m.KB.Teks.One("petunjukMenu"); t != "" {
			bagian = append(bagian, m.isi(t, panggil, kantor, now, nil))
		}
	} else {
		if t := m.KB.Teks.One("navigasi"); t != "" {
			bagian = append(bagian, m.isi(t, panggil, kantor, now, nil))
		}
	}
	return strings.Join(bagian, "\n\n")
}

func (m *Matcher) teksKelurahan(slug, panggil string, kantor officeInfo, now time.Time) string {
	for _, k := range m.KB.Kelurahan {
		if k.Slug != slug {
			continue
		}
		var b strings.Builder
		b.WriteString("🏠 *Kelurahan " + k.Nama + "*\n\n")
		b.WriteString("👤 Lurah: *" + k.Lurah + "*\n")
		b.WriteString("📍 " + k.Alamat)
		if k.KodePos != "" {
			b.WriteString(", " + k.KodePos)
		}
		b.WriteString("\n")
		if k.Peta != "" {
			b.WriteString("🗺️ " + k.Peta + "\n")
		}
		b.WriteString("\n" + k.Deskripsi)
		if m.KB.Pengaturan.Website != "" {
			b.WriteString("\n\n🌐 Info lengkap: " + m.KB.Pengaturan.Website + "/kelurahan/" + k.Slug)
		}
		return b.String()
	}
	return ""
}

// Respond menjalankan satu putaran percakapan. state dimutasi.
func (m *Matcher) Respond(st *State, in Incoming, chatMode string, now time.Time) Result {
	nowMs := Ms(now)
	kantor := m.kantorInfo(now)
	panggil := m.panggilan(in.PushName)
	modePetugas := chatMode == "petugas"
	res := Result{Debug: Debug{ModePetugas: modePetugas, KantorBuka: kantor.buka}}

	teksAsli := in.Text
	t := normalize(teksAsli, m.KB.Sinonim)
	kata := strings.Fields(t)
	inti := m.filter(kata, m.sets["pengisi"])
	tanpaHormat := joinFields(m.filter(kata, m.sets["hormat"]))
	adalahPertanyaan := strings.Contains(teksAsli, "?") || m.mengandung(m.sets["tanya"], t)
	pendek := len(kata) <= 5
	salamIslam := m.mengandung(m.sets["salamIslam"], t)

	sisa := t
	for ulang := 0; ulang < 3; ulang++ {
		sebelum := sisa
		for _, f := range m.sapaSorted {
			if f == "" {
				continue
			}
			if sisa == f || strings.HasPrefix(sisa, f+" ") {
				sisa = strings.TrimSpace(sisa[len(f):])
				break
			}
		}
		if sisa == sebelum {
			break
		}
	}
	sisaInti := joinFields(m.filter(strings.Fields(sisa), m.sets["pengisi"]))
	adaSapaan := sisa != t
	tawaranPetugasAktif := st.OfferAdminAt > 0 && nowMs-st.OfferAdminAt < int64(m.KB.Pengaturan.TawaranPetugasMenit)*60000
	daftarAktif := len(st.Choices) > 0 && st.ChoicesAt > 0 && nowMs-st.ChoicesAt < int64(m.KB.Pengaturan.MenuBerlakuMenit)*60000

	res.Debug.TeksNormal = t
	res.Debug.TanpaSapaan = sisa

	var hasil *Result
	diam := func(intent string) *Result {
		return &Result{Action: ActionDiam, Intent: intent, Bubbles: []string{}, Debug: res.Debug}
	}
	balas := func(intent string, bubbles ...string) *Result {
		return &Result{Action: ActionBalas, Intent: intent, Bubbles: bubbles, Debug: res.Debug}
	}

	// 1. Anti-spam / anti bot-loop.
	hits := filterInt64(st.Hits, func(v int64) bool { return nowMs-v < 60000 })
	hits = append(hits, nowMs)
	st.Hits = hits
	if len(hits) > m.KB.Pengaturan.BatasPesanPerMenit {
		hasil = diam("spam")
	}

	// 2 & 3. Mode petugas / aktifkan kembali.
	mintaAktifkanBot := m.ada(m.sets["aktifkanBot"], t) || m.ada(m.sets["aktifkanBot"], joinFields(inti)) || startBotRe.MatchString(t)
	if hasil == nil && mintaAktifkanBot {
		teks := m.KB.Teks.One("botSudahAktif")
		if modePetugas {
			teks = m.KB.Teks.One("botAktifKembali")
		}
		menu := m.teksMenu("utama", false, st, panggil, kantor, now, nowMs)
		bubbles := nonEmpty(m.isi(teks, panggil, kantor, now, nil), menu)
		hasil = &Result{Action: ActionAktifkanBot, Intent: "aktifkan_bot", Bubbles: bubbles, Debug: res.Debug}
	}
	if hasil == nil && modePetugas {
		hasil = diam("mode_petugas")
	}

	// 4. Minta petugas.
	if hasil == nil {
		perintahAdmin := adminRe.MatchString(t) || m.ada(m.sets["petugas"], joinFields(inti)) || (pendek && m.mengandung(m.sets["petugas"], sisa))
		setujuTawaran := tawaranPetugasAktif && (m.ada(m.sets["setuju"], tanpaHormat) || m.ada(m.sets["setuju"], joinFields(inti)))
		if perintahAdmin || setujuTawaran {
			hasil = m.teruskanPetugas(st, panggil, kantor, now, nowMs)
		} else if tawaranPetugasAktif && (m.ada(m.sets["tolak"], tanpaHormat) || m.ada(m.sets["tolak"], joinFields(inti))) {
			st.OfferAdminAt = 0
			hasil = balas("tolak_petugas", m.isi(m.KB.Teks.One("tolakPetugas"), panggil, kantor, now, nil))
		}
	}

	// 5. Kiriman media tanpa teks.
	if hasil == nil && t == "" && (in.HasMedia || in.IsLocation) {
		baruSaja := st.MediaNoticeAt > 0 && nowMs-st.MediaNoticeAt < int64(m.KB.Pengaturan.JedaInfoMediaMenit)*60000
		if baruSaja {
			hasil = diam("media_berulang")
		} else {
			st.MediaNoticeAt = nowMs
			hasil = balas("media", m.isi(m.KB.Teks.One("infoMedia"), panggil, kantor, now, nil))
		}
	}

	// 6. Angka → pilih dari daftar terakhir (atau menu utama).
	if hasil == nil {
		if match := numberRe.FindStringSubmatch(strings.TrimSpace(sisaInti)); match != nil {
			n, _ := strconv.Atoi(match[1])
			if n == 0 {
				hasil = balas("menu:utama", m.teksMenu("utama", true, st, panggil, kantor, now, nowMs))
			} else {
				pakaiTerakhir := daftarAktif && n <= len(st.Choices)
				daftar := st.Choices
				judulDaftar := st.ChoicesTitle
				if !pakaiTerakhir {
					daftar = m.pilihanMenu("utama")
					judulDaftar = m.KB.Menu["utama"].Judul
				}
				if n >= 1 && n <= len(daftar) {
					hasil = m.jawabTujuan(daftar[n-1], judulDaftar, st, panggil, kantor, now, nowMs)
				} else {
					daftarUlang := ""
					for id := range m.KB.Menu {
						if m.KB.Menu[id].Judul == judulDaftar {
							daftarUlang = m.teksMenu(id, false, st, panggil, kantor, now, nowMs)
							break
						}
					}
					if daftarUlang == "" {
						daftarUlang = "📋 *" + judulDaftar + "*\n\n" + m.daftarBernomor(daftar)
						if nav := m.KB.Teks.One("navigasi"); nav != "" {
							daftarUlang += "\n\n" + m.isi(nav, panggil, kantor, now, nil)
						}
					}
					pesan := m.isi(m.KB.Teks.One("angkaTidakAda"), panggil, kantor, now, map[string]string{"ANGKA": strconv.Itoa(n)})
					hasil = balas("angka_salah", pesan+"\n\n"+daftarUlang)
				}
			}
		}
	}

	// 7a. Perintah menu eksplisit.
	if hasil == nil && (menuCmdRe.MatchString(t) || m.ada(m.menuUtama, sisaInti)) {
		hasil = balas("menu:utama", m.teksMenu("utama", true, st, panggil, kantor, now, nowMs))
	}

	// 8a. Obrolan ringan pendek (didahulukan agar "makasih kk" bukan "KK").
	if hasil == nil && len(strings.Fields(sisaInti)) <= 4 {
		s := collapseTrailingRepeat(sisaInti)
		if s == "" {
			s = collapseTrailingRepeat(sisa)
		}
		switch {
		case m.ada(m.sets["terimaKasih"], s) || (pendek && m.mengandung(m.sets["terimaKasih"], sisa)):
			bubbles := nonEmpty(
				m.isi(m.KB.Teks.One("terimaKasih"), panggil, kantor, now, nil),
				m.isi(m.KB.Teks.One("terimaKasihTambahan"), panggil, kantor, now, nil),
			)
			hasil = balas("terima_kasih", bubbles...)
		case m.ada(m.sets["pamit"], s):
			hasil = balas("pamit", m.isi(m.KB.Teks.One("pamit"), panggil, kantor, now, nil))
		case m.ada(m.sets["oke"], s):
			hasil = balas("oke", m.isi(m.KB.Teks.One("oke"), panggil, kantor, now, nil))
		case m.ada(m.sets["tertawa"], s) || laughRe.MatchString(strings.ReplaceAll(s, " ", "")):
			hasil = balas("tertawa", m.isi(m.KB.Teks.One("tertawa"), panggil, kantor, now, nil))
		case m.ada(m.sets["pujian"], s):
			hasil = balas("pujian", m.isi(m.KB.Teks.One("pujian"), panggil, kantor, now, nil))
		}
	}

	// 7b. Topik berdasarkan kata kunci.
	var kandidat []CandidateScore
	if hasil == nil && sisa != "" {
		kandidat = m.search(sisa)
		if len(kandidat) > 5 {
			res.Debug.KandidatTopik = append([]CandidateScore(nil), kandidat[:5]...)
		} else {
			res.Debug.KandidatTopik = append([]CandidateScore(nil), kandidat...)
		}
		if len(kandidat) > 0 {
			a := kandidat[0]
			cocokLemah := a.Skor < 3 && len(kata) >= 8
			if a.Skor >= 1.8 && !cocokLemah {
				setara := filterCandidates(kandidat, func(c CandidateScore) bool {
					return c.Skor >= a.Skor-0.5 && c.Skor >= 1.8
				})
				nonsMenu := filterCandidates(setara, func(c CandidateScore) bool { return !strings.HasPrefix(c.Ke, "menu:") })
				if len(nonsMenu) > 0 {
					setara = nonsMenu
				}
				if len(setara) > 4 {
					setara = setara[:4]
				}
				if len(setara) >= 2 {
					choices := make([]string, len(setara))
					for i, c := range setara {
						choices[i] = c.Ke
					}
					m.simpanPilihan(st, "Pilihan topik", choices, nowMs)
					pesan := m.isi(m.KB.Teks.One("bingungPilih"), panggil, kantor, now, nil) + "\n\n" + m.daftarBernomor(choices)
					if nav := m.KB.Teks.One("navigasi"); nav != "" {
						pesan += "\n\n" + m.isi(nav, panggil, kantor, now, nil)
					}
					hasil = balas("pilih_topik", pesan)
				} else {
					hasil = m.jawabTujuan(setara[0].Ke, "", st, panggil, kantor, now, nowMs)
				}
			}
		}
	}

	// 8b. Hanya sapaan / salam / "mau tanya".
	if hasil == nil && t != "" {
		sapaanSaja := sisaInti == "" || (adaSapaan && !adalahPertanyaan && len(strings.Fields(sisaInti)) <= 2)
		if sapaanSaja {
			if m.mengandung(m.mauTanya, sisaInti) {
				pesan := m.isi(m.KB.Teks.One("silakanTanya"), panggil, kantor, now, nil)
				menu := m.teksMenu("utama", false, st, panggil, kantor, now, nowMs)
				hasil = balas("mau_tanya", nonEmpty(pesan, menu)...)
			} else {
				hasil = balas("sapaan", m.teksMenu("utama", true, st, panggil, kantor, now, nowMs))
			}
		}
	}

	// 8c'. Hanya emoji / simbol.
	if hasil == nil && t == "" && strings.TrimSpace(teksAsli) != "" && !urlRe.MatchString(teksAsli) {
		hasil = balas("emoji", m.isi(m.KB.Teks.One("tertawa"), panggil, kantor, now, nil))
	}

	// 8c. Tautan / pesan terusan panjang tanpa pertanyaan.
	if hasil == nil && ((urlRe.MatchString(teksAsli) && len(kata) <= 3) || (len([]rune(teksAsli)) > 350 && !adalahPertanyaan)) {
		hasil = balas("berbagi", m.isi(m.KB.Teks.One("terimaBerbagi"), panggil, kantor, now, nil))
	}

	// 9. Tidak dipahami.
	if hasil == nil {
		var saran []CandidateScore
		for _, c := range kandidat {
			if c.Skor >= 1.5 {
				saran = append(saran, c)
			}
			if len(saran) >= 3 {
				break
			}
		}
		hasil = m.tidakPaham(st, adalahPertanyaan || len(kata) >= 6, saran, panggil, kantor, now, nowMs)
	}

	// Sentuhan akhir: sapa dulu bila baru pertama kali / lama tidak chat.
	if hasil.Action != ActionDiam {
		var pembuka []string
		if salamIslam {
			if s := m.KB.Teks.One("balasSalam"); s != "" {
				pembuka = append(pembuka, m.isi(s, panggil, kantor, now, nil))
			}
		}
		pertamaKali := st.LastSeenAt == 0
		lamaTakChat := st.LastSeenAt == 0 || nowMs-st.LastSeenAt > int64(m.KB.Pengaturan.SapaUlangSetelahJam)*3600000
		if pertamaKali || lamaTakChat || hasil.Intent == "sapaan" {
			key := "sapaanUlang"
			if pertamaKali {
				key = "sapaanPertama"
			}
			if s := m.KB.Teks.One(key); s != "" {
				pembuka = append(pembuka, m.isi(s, panggil, kantor, now, nil))
			}
		}
		if len(pembuka) > 0 {
			gabung := strings.Join(pembuka, "\n")
			if strings.HasPrefix(hasil.Intent, "topik:") && len(hasil.Bubbles) > 0 {
				hasil.Bubbles[0] = gabung + "\n" + hasil.Bubbles[0]
			} else {
				hasil.Bubbles = append([]string{gabung}, hasil.Bubbles...)
			}
		}
		if hasil.Intent != "tidak_paham" {
			st.UnknownStreak = 0
		}
		if hasil.Intent == "aktifkan_bot" {
			st.OfferAdminAt = 0
		}
	}
	st.LastSeenAt = nowMs
	st.LastIntent = hasil.Intent
	hasil.Debug = res.Debug
	return *hasil
}

func (m *Matcher) teruskanPetugas(st *State, panggil string, kantor officeInfo, now time.Time, nowMs int64) *Result {
	pesan := m.isi(m.KB.Teks.One("teruskanPetugas"), panggil, kantor, now, nil)
	if !kantor.buka {
		pesan += "\n\n" + m.isi(m.KB.Teks.One("teruskanPetugasLuarJam"), panggil, kantor, now, nil)
	}
	pesan += "\n\n" + m.isi(m.KB.Teks.One("catatanKembaliKeBot"), panggil, kantor, now, nil)
	st.OfferAdminAt = 0
	return &Result{Action: ActionTeruskanAdmin, Intent: "petugas", Bubbles: []string{pesan}}
}

func (m *Matcher) tidakPaham(st *State, adalahPertanyaan bool, saran []CandidateScore, panggil string, kantor officeInfo, now time.Time, nowMs int64) *Result {
	st.UnknownStreak++
	var bubbles []string
	if adalahPertanyaan || st.UnknownStreak >= 2 {
		key := "tidakPahamLagi"
		if adalahPertanyaan {
			key = "tidakPahamPertanyaan"
		}
		teks := m.isi(m.KB.Teks.One(key), panggil, kantor, now, nil)
		if len(saran) > 0 {
			choices := make([]string, len(saran))
			for i, c := range saran {
				choices[i] = c.Ke
			}
			m.simpanPilihan(st, "Saran topik", choices, nowMs)
			teks += "\n\n" + m.isi(m.KB.Teks.One("mungkinMaksud"), panggil, kantor, now, nil) + "\n" + m.daftarBernomor(choices)
		}
		bubbles = append(bubbles, teks)
		tawaran := m.isi(m.KB.Teks.One("tawarkanPetugas"), panggil, kantor, now, nil)
		if nav := m.KB.Teks.One("navigasi"); nav != "" {
			tawaran += "\n" + m.isi(nav, panggil, kantor, now, nil)
		}
		bubbles = append(bubbles, tawaran)
		st.OfferAdminAt = nowMs
	} else {
		pesan := m.isi(m.KB.Teks.One("tidakPahamObrolan"), panggil, kantor, now, nil) + "\n\n" + m.teksMenu("utama", false, st, panggil, kantor, now, nowMs)
		bubbles = append(bubbles, pesan)
	}
	return &Result{Action: ActionBalas, Intent: "tidak_paham", Bubbles: bubbles}
}

func (m *Matcher) jawabTujuan(ke, dariDaftar string, st *State, panggil string, kantor officeInfo, now time.Time, nowMs int64) *Result {
	switch {
	case ke == "aksi:petugas":
		return m.teruskanPetugas(st, panggil, kantor, now, nowMs)
	case strings.HasPrefix(ke, "menu:"):
		id := strings.TrimPrefix(ke, "menu:")
		return &Result{Action: ActionBalas, Intent: "menu:" + id, Bubbles: []string{m.teksMenu(id, true, st, panggil, kantor, now, nowMs)}}
	case strings.HasPrefix(ke, "kelurahan:"):
		slug := strings.TrimPrefix(ke, "kelurahan:")
		bubbles := []string{m.teksKelurahan(slug, panggil, kantor, now)}
		judul := dariDaftar
		if judul == "" {
			judul = m.KB.Menu["kelurahan"].Judul
			m.simpanPilihan(st, judul, m.pilihanMenu("kelurahan"), nowMs)
		}
		pilihUlang := m.isi(m.KB.Teks.One("pilihUlangDariDaftar"), panggil, kantor, now, map[string]string{"JUDUL_DAFTAR": judul})
		if nav := m.KB.Teks.One("navigasi"); nav != "" {
			pilihUlang += "\n" + m.isi(nav, panggil, kantor, now, nil)
		}
		bubbles = append(bubbles, pilihUlang)
		return &Result{Action: ActionBalas, Intent: ke, Bubbles: nonEmpty(bubbles...)}
	}
	t, ok := m.KB.Topik[ke]
	if !ok || !t.IsAktif() {
		return m.tidakPaham(st, true, nil, panggil, kantor, now, nowMs)
	}
	bubbles := nonEmpty(
		m.isi(m.KB.Teks.One("pengantarJawaban"), panggil, kantor, now, nil),
		m.isi(t.Jawaban, panggil, kantor, now, nil),
	)
	terkait := make([]string, 0, len(t.Terkait))
	for _, id := range t.Terkait {
		if tt, ok := m.KB.Topik[id]; ok && tt.IsAktif() {
			terkait = append(terkait, id)
		}
	}
	penutup := m.isi(m.KB.Teks.One("penutupJawaban"), panggil, kantor, now, nil)
	navigasi := m.isi(m.KB.Teks.One("navigasi"), panggil, kantor, now, nil)
	switch {
	case len(terkait) > 0:
		m.simpanPilihan(st, "Info terkait", terkait, nowMs)
		bagian := m.isi(m.KB.Teks.One("terkaitJudul"), panggil, kantor, now, nil) + "\n" + m.daftarBernomor(terkait)
		if penutup != "" {
			bagian += "\n\n" + penutup
		}
		if navigasi != "" {
			bagian += "\n" + navigasi
		}
		bubbles = append(bubbles, bagian)
	case dariDaftar != "":
		pilih := m.isi(m.KB.Teks.One("pilihUlangDariDaftar"), panggil, kantor, now, map[string]string{"JUDUL_DAFTAR": dariDaftar})
		bagian := joinNonEmpty("\n", nonEmpty(penutup, pilih, navigasi)...)
		bubbles = append(bubbles, bagian)
	default:
		bubbles = append(bubbles, joinNonEmpty("\n", nonEmpty(penutup, navigasi)...))
	}
	return &Result{Action: ActionBalas, Intent: "topik:" + ke, Bubbles: nonEmpty(bubbles...)}
}

func filterInt64(s []int64, keep func(int64) bool) []int64 {
	out := make([]int64, 0, len(s))
	for _, v := range s {
		if keep(v) {
			out = append(out, v)
		}
	}
	return out
}

func filterCandidates(s []CandidateScore, keep func(CandidateScore) bool) []CandidateScore {
	out := make([]CandidateScore, 0, len(s))
	for _, v := range s {
		if keep(v) {
			out = append(out, v)
		}
	}
	return out
}

func nonEmpty(items ...string) []string {
	out := make([]string, 0, len(items))
	for _, s := range items {
		if strings.TrimSpace(s) != "" {
			out = append(out, s)
		}
	}
	return out
}

func joinNonEmpty(sep string, items ...string) string {
	out := make([]string, 0, len(items))
	for _, s := range items {
		if strings.TrimSpace(s) != "" {
			out = append(out, s)
		}
	}
	return strings.Join(out, sep)
}
