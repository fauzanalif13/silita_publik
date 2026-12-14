package jelita

import (
	"strings"
	"testing"
	"time"
)

func testMatcher(t *testing.T) *Matcher {
	t.Helper()
	kb, err := DefaultKB()
	if err != nil {
		t.Fatalf("DefaultKB: %v", err)
	}
	kb.Pengaturan.Website = "tamalanreakec.makassarkota.go.id"
	return NewMatcher(kb)
}

func jamKerja() time.Time {
	return time.Date(2026, time.December, 16, 10, 0, 0, 0, ZonaWITA) // Rabu
}

func sudahKenal(now time.Time) State {
	return State{LastSeenAt: Ms(now)}
}

func respond(t *testing.T, m *Matcher, st *State, text string) Result {
	t.Helper()
	in := Incoming{ChatID: "6281234567890", Phone: "6281234567890", PushName: "Nurul", MsgID: "t", Text: text}
	return m.Respond(st, in, "bot", jamKerja())
}

func containsAny(bubbles []string, needles ...string) bool {
	all := strings.Join(bubbles, "\n")
	for _, n := range needles {
		if strings.Contains(all, n) {
			return true
		}
	}
	return false
}

func TestRespondTopikDanMenu(t *testing.T) {
	m := testMatcher(t)
	now := jamKerja()

	cases := []struct {
		text   string
		intent string
		isi    string
	}{
		{"ktp hilang", "topik:ktp_hilang", "Surat Keterangan Hilang"},
		{"syarat ktp hilang", "topik:ktp_hilang", "Surat Keterangan Hilang"},
		{"domisil", "topik:domisili", "Surat Keterangan Domisili"},
		{"syarat sktm", "topik:sktm", "Surat Keterangan Tidak Mampu"},
		{"ahli waris", "topik:ahli_waris", "Ahli Waris"},
		{"jam buka kantor", "topik:jam_kontak", "Jam Pelayanan"},
		{"menu", "menu:utama", "Menu Layanan JELITA"},
		{"surat", "menu:surat", "Surat Keterangan"},
		{"bira", "kelurahan:bira", "Kelurahan Bira"},
	}
	for _, tc := range cases {
		st := sudahKenal(now)
		got := respond(t, m, &st, tc.text)
		if got.Intent != tc.intent {
			t.Errorf("%q: intent %q, mau %q (bubbles: %v)", tc.text, got.Intent, tc.intent, got.Bubbles)
			continue
		}
		if !containsAny(got.Bubbles, tc.isi) {
			t.Errorf("%q: jawaban tidak memuat %q: %v", tc.text, tc.isi, got.Bubbles)
		}
	}
}

func TestRespondAlurAngka(t *testing.T) {
	m := testMatcher(t)
	now := jamKerja()
	st := sudahKenal(now)

	// "menu" menyimpan 8 pilihan utama; "1" membuka submenu adminduk.
	first := respond(t, m, &st, "menu")
	if first.Intent != "menu:utama" {
		t.Fatalf("menu: %+v", first)
	}
	one := respond(t, m, &st, "1")
	if one.Intent != "menu:adminduk" {
		t.Fatalf("angka 1: intent %q bubbles %v", one.Intent, one.Bubbles)
	}
	// Pilihan "1" di submenu adminduk adalah KTP Baru.
	ktp := respond(t, m, &st, "1")
	if ktp.Intent != "topik:ktp_baru" {
		t.Fatalf("angka 1 (adminduk): intent %q bubbles %v", ktp.Intent, ktp.Bubbles)
	}
	// 0 selalu kembali ke menu utama.
	back := respond(t, m, &st, "0")
	if back.Intent != "menu:utama" {
		t.Fatalf("0: %+v", back)
	}
	// Angka di luar daftar → pesan angka_salah.
	st2 := sudahKenal(now)
	_ = respond(t, m, &st2, "menu")
	bad := respond(t, m, &st2, "99")
	if bad.Intent != "angka_salah" {
		t.Fatalf("99: %+v", bad)
	}
}

func TestRespondObrolanDanPetugas(t *testing.T) {
	m := testMatcher(t)
	now := jamKerja()

	st := sudahKenal(now)
	terima := respond(t, m, &st, "makasih kak")
	if terima.Intent != "terima_kasih" {
		t.Errorf("makasih: %+v", terima)
	}

	st = sudahKenal(now)
	sapa := respond(t, m, &st, "halo")
	if sapa.Intent != "sapaan" {
		t.Errorf("halo: %+v", sapa)
	}

	st = sudahKenal(now)
	admin := respond(t, m, &st, "admin")
	if admin.Action != ActionTeruskanAdmin || admin.Intent != "petugas" {
		t.Errorf("admin: %+v", admin)
	}

	// Dalam mode petugas bot diam; /start-bot mengaktifkan kembali.
	st = sudahKenal(now)
	diam := m.Respond(&st, Incoming{Text: "halo", PushName: "Nurul"}, "petugas", now)
	if diam.Action != ActionDiam || diam.Intent != "mode_petugas" {
		t.Errorf("mode petugas: %+v", diam)
	}
	aktif := m.Respond(&st, Incoming{Text: "/start-bot", PushName: "Nurul"}, "petugas", now)
	if aktif.Action != ActionAktifkanBot {
		t.Errorf("/start-bot: %+v", aktif)
	}
}

func TestRespondTawaranPetugas(t *testing.T) {
	m := testMatcher(t)
	now := jamKerja()
	st := sudahKenal(now)

	// Pertanyaan yang tidak dikenal → tawarkan petugas.
	unknown := respond(t, m, &st, "apakah bisa memperpanjang paspor di sini")
	if unknown.Intent != "tidak_paham" {
		t.Fatalf("unknown: %+v", unknown)
	}
	if st.OfferAdminAt == 0 {
		t.Fatalf("OfferAdminAt tidak diset")
	}
	ya := respond(t, m, &st, "ya")
	if ya.Action != ActionTeruskanAdmin {
		t.Fatalf("ya: %+v", ya)
	}

	st = sudahKenal(now)
	_ = respond(t, m, &st, "apakah bisa memperpanjang paspor di sini")
	no := respond(t, m, &st, "tidak")
	if no.Intent != "tolak_petugas" {
		t.Fatalf("tidak: %+v", no)
	}
}

func TestRespondMediaTautanDanEmoji(t *testing.T) {
	m := testMatcher(t)
	now := jamKerja()

	st := sudahKenal(now)
	media := m.Respond(&st, Incoming{Text: "", HasMedia: true, PushName: "Nurul"}, "bot", now)
	if media.Intent != "media" || !containsAny(media.Bubbles, "belum bisa membaca gambar") {
		t.Errorf("media: %+v", media)
	}
	// Info media yang sama dalam 10 menit tidak diulang.
	ulang := m.Respond(&st, Incoming{Text: "", HasMedia: true, PushName: "Nurul"}, "bot", now.Add(2*time.Minute))
	if ulang.Action != ActionDiam || ulang.Intent != "media_berulang" {
		t.Errorf("media berulang: %+v", ulang)
	}

	st = sudahKenal(now)
	emoji := respond(t, m, &st, "😀")
	if emoji.Intent != "emoji" {
		t.Errorf("emoji: %+v", emoji)
	}

	st = sudahKenal(now)
	link := respond(t, m, &st, "https://example.com")
	if link.Intent != "berbagi" {
		t.Errorf("tautan: %+v", link)
	}
}

func TestRespondAntiSpam(t *testing.T) {
	m := testMatcher(t)
	now := jamKerja()
	st := sudahKenal(now)
	limit := m.KB.Pengaturan.BatasPesanPerMenit
	var last Result
	for i := 0; i <= limit; i++ {
		last = respond(t, m, &st, "halo")
	}
	if last.Action != ActionDiam || last.Intent != "spam" {
		t.Fatalf("setelah %d pesan: %+v", limit+1, last)
	}
}

func TestNormalisasiDanKesalahanKetuk(t *testing.T) {
	if got := normalize("KTP-nya HILANG!!!", nil); got != "ktp nya hilang" {
		t.Errorf("normalize: %q", got)
	}
	if got := normalize("terimakasiiii", nil); got != "terimakasi" {
		t.Errorf("collapse runs: %q", got)
	}
	if got := collapseTrailingRepeat("terimakasii"); got != "terimakasi" {
		t.Errorf("trailing repeat: %q", got)
	}
	if lev("domisil", "domisili") != 1 {
		t.Errorf("lev: %d", lev("domisil", "domisili"))
	}
	if lev("ktp", "kantor") < 2 {
		t.Errorf("lev jauh: %d", lev("ktp", "kantor"))
	}
}

func TestKBValidDanPlaceholder(t *testing.T) {
	kb, err := DefaultKB()
	if err != nil {
		t.Fatal(err)
	}
	if errs := CheckKB(kb); len(errs) > 0 {
		t.Fatalf("default KB tidak valid: %v", errs)
	}
	if len(kb.Topik) < 30 || len(kb.Menu) < 6 || len(kb.Kelurahan) != 8 {
		t.Fatalf("jumlah data tak terduga: topik=%d menu=%d kelurahan=%d", len(kb.Topik), len(kb.Menu), len(kb.Kelurahan))
	}
	m := NewMatcher(kb)
	now := jamKerja()
	teks := m.isi("Halo {{PANGGIL}}, {{STATUS_KANTOR}} di {{ALAMAT_KANTOR}}", "Kak Nurul", m.kantorInfo(now), now, nil)
	if strings.Contains(teks, "{{") || !strings.Contains(teks, "Kak Nurul") || !strings.Contains(teks, "sedang buka") {
		t.Fatalf("placeholder tidak terisi: %q", teks)
	}
}

func TestMenuChoiceJSON(t *testing.T) {
	var c MenuChoice
	if err := c.UnmarshalJSON([]byte(`"ktp_hilang"`)); err != nil || c.Ke != "ktp_hilang" || c.Label != "" {
		t.Fatalf("string: %+v err=%v", c, err)
	}
	if err := c.UnmarshalJSON([]byte(`{"label":"KTP Hilang","ke":"ktp_hilang"}`)); err != nil || c.Ke != "ktp_hilang" || c.Label != "KTP Hilang" {
		t.Fatalf("objek: %+v err=%v", c, err)
	}
	b, _ := c.MarshalJSON()
	if !strings.Contains(string(b), "KTP Hilang") {
		t.Fatalf("marshal: %s", b)
	}
}
