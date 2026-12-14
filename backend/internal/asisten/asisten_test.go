package asisten

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestBoxRoundTrip(t *testing.T) {
	b, err := NewBox("rahasia-uji")
	if err != nil {
		t.Fatal(err)
	}
	enc, err := b.Seal("token-123")
	if err != nil || !strings.HasPrefix(enc, "v1:") {
		t.Fatalf("seal: %q %v", enc, err)
	}
	if got, err := b.Open(enc); err != nil || got != "token-123" {
		t.Fatalf("open: %q %v", got, err)
	}
	other, _ := NewBox("kunci-lain")
	if _, err := other.Open(enc); err == nil {
		t.Fatal("kunci lain seharusnya gagal")
	}
	if e, _ := b.Seal(""); e != "" {
		t.Fatal("string kosong harus tetap kosong")
	}
}

func kode(t *testing.T, k KodeSambung) string {
	b, _ := json.Marshal(k)
	return "SLTSK1." + base64.RawURLEncoding.EncodeToString(b)
}

func TestParseKodeSambung(t *testing.T) {
	good := KodeSambung{V: 1, Token: "Bearer " + strings.Repeat("x", 40), Param: SrikandiParam{UserID: "9", GroupRole: "4", OrganisasiID: "166840", PublicOrganisasiID: "166665"}}
	k, err := ParseKodeSambung("  " + kode(t, good) + "\n")
	if err != nil {
		t.Fatal(err)
	}
	if k.Token != strings.Repeat("x", 40) || k.Param.OrganisasiID != "166840" {
		t.Fatalf("hasil salah: %+v", k)
	}
	if _, err := ParseKodeSambung("abc"); err == nil {
		t.Fatal("kode asal-asalan harus ditolak")
	}
	noParam := good
	noParam.Param = SrikandiParam{}
	if _, err := ParseKodeSambung(kode(t, noParam)); err == nil {
		t.Fatal("tanpa parameter akun harus ditolak")
	}
}

func TestSrikandiListURL(t *testing.T) {
	s := NewSrikandi("tok", SrikandiParam{UserID: "1", GroupRole: "4", OrganisasiID: "166840", PublicOrganisasiID: "166665"}, nil)
	u := s.listURL(20)
	for _, want := range []string{"naskah-dinas/naskah-masuk?", "organisasi_id=166840", "rows=20", "filters%5Bstatus_baca%5D%5Bvalue%5D="} {
		if !strings.Contains(u, want) {
			t.Errorf("URL tidak memuat %q: %s", want, u)
		}
	}
}

func TestParseNaskahList(t *testing.T) {
	body := `{"success":true,"result":{"data":[
	 {"id":101,"nomor":"800/205/BKPSDMD/XII/2026","hal":"Undangan Zoom Sosialisasi","tanggal":"2026-12-13","instansi_pengirim":"BKPSDMD KOTA MAKASSAR","status_baca":"0","sifat_naskah":{"nama":"Biasa"}},
	 {"id":"abc-2","hal":"Permohonan Data","urgensi_naskah_nama":"Segera"},
	 {"hal":"tanpa id"}],"next_cursor":"x"}}`
	list, err := parseNaskahList([]byte(body))
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || list[0].ID != "101" || list[0].Sifat != "Biasa" || list[1].Urgensi != "Segera" {
		t.Fatalf("hasil: %+v", list)
	}
}

func TestParseAduanSkipsPersonalDataAndFiltersKecamatan(t *testing.T) {
	row := func(id, kec string) []any {
		return []any{"", `<a href="https://x/admin/tickets/ticket/` + id + `">` + id + `</a>`,
			`<a href="https://x/admin/tickets/ticket/` + id + `">cctv mati tidak berfungsi</a><div class="row-options"><a>Lihat</a> | <a>Edit</a></div>`,
			"", nil, nil, "Nama Pelapor", "<span>Terbuka</span>", "", "Belum Dibalas", "14/12/2026 09:57:23",
			"081342442300", "Jl. Rahasia No. 1", kec, "Tamalanrea Indah", "text-danger"}
	}
	body, _ := json.Marshal(map[string]any{"aaData": []any{row("35780", "Tamalanrea"), row("35781", "Biringkanaya"), row("35790", "Kecamatan Tamalanrea")}})
	list, err := parseAduan(body, DefaultLontaraKolom, "https://x", "Tamalanrea")
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || list[0].ID != "35790" {
		t.Fatalf("saringan/urutan salah: %+v", list)
	}
	a := list[1]
	if a.Judul != "cctv mati tidak berfungsi" || a.Status != "Terbuka" || a.Kelurahan != "Tamalanrea Indah" || a.Tautan != "https://x/admin/tickets/ticket/35780" {
		t.Fatalf("aduan: %+v", a)
	}
	raw, _ := json.Marshal(a)
	for _, pribadi := range []string{"Nama Pelapor", "081342442300", "Rahasia"} {
		if strings.Contains(string(raw), pribadi) {
			t.Fatalf("data pribadi bocor ke ringkasan: %s", raw)
		}
	}
}

func TestFindCSRF(t *testing.T) {
	if got := findCSRF([]byte(`<input type="hidden" name="csrf_token_name" value="abc123" />`)); got != "abc123" {
		t.Fatal(got)
	}
	if got := findCSRF([]byte(`var csrfData = {"formatted":{"csrf_token_name":"def456"},"token_name":"csrf_token_name","hash":"def456"};`)); got != "def456" {
		t.Fatal(got)
	}
}

func TestJamTenang(t *testing.T) {
	at := func(h, m int) time.Time { return time.Date(2026, 12, 14, h, m, 0, 0, zonaWITA) }
	cases := []struct {
		h, m int
		want bool
	}{{22, 0, true}, {3, 0, true}, {5, 59, true}, {6, 0, false}, {12, 0, false}, {20, 59, false}}
	for _, c := range cases {
		if got := DalamJamTenang(true, "21:00", "06:00", at(c.h, c.m)); got != c.want {
			t.Errorf("%02d:%02d = %v", c.h, c.m, got)
		}
	}
	if DalamJamTenang(false, "21:00", "06:00", at(22, 0)) {
		t.Error("nonaktif harus false")
	}
	if !DalamJamTenang(true, "12:00", "13:00", at(12, 30)) {
		t.Error("rentang siang")
	}
}

func TestPesanSrikandiTemplate(t *testing.T) {
	now := time.Date(2026, 12, 14, 10, 5, 0, 0, zonaWITA)
	tpl := ParseTemplates("")
	list := []Naskah{
		{ID: "1", Hal: "Undangan Rapat Koordinasi", Instansi: "BAPPEDA KOTA MAKASSAR", Nomor: "005/1/2026", Tanggal: "2026-12-13"},
		{ID: "2", Hal: "Permohonan Data Penduduk", Urgensi: "Segera"},
		{ID: "3", Hal: "Isi rahasia", Sifat: "Rahasia"},
	}
	msg := PesanSrikandiGabungan(tpl, "Kecamatan Tamalanrea", list, 8, "", "https://silita.test/publik/surat-masuk", now)
	if !strings.Contains(msg, "Senin, 14 Des 2026 10.05 WITA") || !strings.Contains(msg, "3 naskah masuk") || !strings.Contains(msg, "(1 mendesak)") {
		t.Fatal(msg)
	}
	if strings.Index(msg, "Permohonan Data") > strings.Index(msg, "Undangan Rapat") {
		t.Fatal("yang mendesak harus di atas:\n" + msg)
	}
	if strings.Contains(msg, "Isi rahasia") || strings.Contains(msg, "{") {
		t.Fatal("perihal rahasia bocor / isian tersisa:\n" + msg)
	}
	one := PesanSrikandiSatuan(tpl, "Kecamatan Tamalanrea", list[0], "https://silita.test/publik/surat-masuk", now)
	if !strings.Contains(one, "*Undangan Rapat Koordinasi*") || !strings.Contains(one, "Jenis: Undangan/Rapat") ||
		strings.Contains(one, "Sifat:") || strings.Contains(one, "Urgensi:") || !strings.Contains(one, "13 Des 2026") {
		t.Fatal("baris kosong harus hilang:\n" + one)
	}
	// Template ubahan pengguna dipakai.
	custom := ParseTemplates(`{"srikandi_satuan":"SURAT: {hal} / {asal} / {xyz}"}`)
	if got := PesanSrikandiSatuan(custom, "", list[0], "https://silita.test/publik/surat-masuk", now); got != "SURAT: Undangan Rapat Koordinasi / Bappeda Kota Makassar / {xyz}" {
		t.Fatalf("template ubahan: %q", got)
	}
}

func TestRenderRules(t *testing.T) {
	got := Render("A {x}\nB: {y}\nC {x} {y}\n\n\n\nTetap\n{tak_dikenal}", map[string]string{"x": "1", "y": ""})
	want := "A 1\nC 1\n\nTetap\n{tak_dikenal}"
	if got != want {
		t.Fatalf("got %q want %q", got, want)
	}
	if unk, ok := ValidasiTemplate(TplLontaraBaru, "{judul} {salah}"); !ok || len(unk) != 1 || unk[0] != "salah" {
		t.Fatalf("validasi: %v %v", unk, ok)
	}
	for k := range DefaultTemplates {
		if unk, _ := ValidasiTemplate(k, DefaultTemplates[k]); len(unk) > 0 {
			t.Errorf("template bawaan %s memakai isian tak terdaftar: %v", k, unk)
		}
	}
}

func TestPesanLontaraTemplate(t *testing.T) {
	now := time.Date(2026, 12, 14, 10, 5, 0, 0, zonaWITA)
	tpl := ParseTemplates("")
	baru := AduanKabar{Jenis: "baru", ID: "35800", Judul: "sampah menumpuk", Kategori: "Persampahan", Status: "Terbuka", Kelurahan: "Kapasa", Lokasi: "-5.1,119.4", Tautan: "https://x/t/35800"}
	msg := PesanLontaraSatuan(tpl, "Kecamatan Tamalanrea", baru, 2, now)
	for _, want := range []string{"*#35800 sampah menumpuk*", "Kategori: Persampahan", "Kel. Kapasa · Terbuka", "maps.google.com/?q=-5.1,119.4", "2 foto terlampir."} {
		if !strings.Contains(msg, want) {
			t.Fatalf("kurang %q:\n%s", want, msg)
		}
	}
	upd := AduanKabar{Jenis: "update", ID: "35800", Judul: "sampah menumpuk", Status: "Selesai", StatusLama: "Dalam Proses", Kelurahan: "Kapasa",
		Balasan: &Balasan{Penulis: "DLH - Budi", Isi: "Sampah sudah diangkut\nhari ini."}, BalasanN: 2, Tautan: "https://x/t/35800"}
	m2 := PesanLontaraSatuan(tpl, "", upd, 1, now)
	for _, want := range []string{"Update Aduan", "Status: Dalam Proses → Selesai", "Balasan DLH - Budi:", "\"Sampah sudah diangkut hari ini.\"", "(+1 balasan lain)", "1 foto baru terlampir."} {
		if !strings.Contains(m2, want) {
			t.Fatalf("kurang %q:\n%s", want, m2)
		}
	}
	var list []AduanKabar
	for i := 0; i < 12; i++ {
		kel := "Bira"
		if i%3 == 0 {
			kel = "Kapasa"
		}
		list = append(list, AduanKabar{Jenis: "baru", ID: fmt.Sprint(35700 + i), Judul: "Sampah", Kelurahan: kel, Status: "Terbuka"})
	}
	list = append(list, upd)
	g := PesanLontaraGabungan(tpl, "", list, 5, "", now)
	for _, want := range []string{"13 kabar", "12 aduan baru, 1 pembaruan", "…dan 8 kabar lainnya", "Bira 8, Kapasa 4"} {
		if !strings.Contains(g, want) {
			t.Fatalf("kurang %q:\n%s", want, g)
		}
	}
}

func TestParseTugas(t *testing.T) {
	row := func(task, tiket, judul string) []any {
		return []any{"", `<a href="https://x/admin/tasks/view/` + task + `" onclick="init_task_modal(` + task + `); return false;">` + task + `</a>`,
			`<a href="https://x/admin/tasks/view/` + task + `" class="display-block main-tasks-table-href-name">#` + tiket + ` - ` + judul + `</a><span class="hide"> - </span><p class="text-muted">#` + tiket + ` - ` + judul + `</p><a href="https://x/admin/tickets/ticket/` + tiket + `">x</a> Mulai Timer`,
			`<span>Sedang Berlangsung</span> Tandai sebagai Belum Dimulai Tandai sebagai Selesai`, "07/12/2026", "", "Kec. Tamalanrea - Staf", "Tolong menjadi atensi", "Sedang", "has-row-options"}
	}
	body, _ := json.Marshal(map[string]any{"iTotalRecords": "2", "aaData": []any{row("36919", "34940", "Pembersihan drainase"), row("37298", "35310", "Tetangga Melanggar Batas"),
		[]any{"", "999", "Tugas manual tanpa tiket", "Belum Dimulai"}}})
	list, err := parseTugas(body)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || list[0].TiketID != "34940" || list[0].TaskID != "36919" || list[0].Judul != "Pembersihan drainase" ||
		list[0].Status != "Sedang Berlangsung" || list[0].Tag != "Tolong menjadi atensi" || list[0].Prioritas != "Sedang" {
		t.Fatalf("tugas: %+v", list)
	}
}

const tiketHTML = `<html><body>
<form><div class="form-group"><label>Judul</label><input name="subject" value="perbaikan jalanan"></div>
<select name="status"><option value="1">Terbuka</option><option value="2" selected>Dalam Proses</option></select>
<div class="form-group"><label>* Kategori Aduan</label><select name="custom_fields[tickets][1]"><option selected>Jalan Rusak</option></select></div>
<div class="form-group"><label>* No Handphone</label><input value="085300000000"></div>
<div class="form-group"><label>Tanggal Aduan</label><input value="11/12/2026 09:35:00"></div>
<div class="form-group"><label>* Lokasi Aduan</label><input value="Latitude: -5.137971, Longitude: 119.4750"></div>
<div class="form-group"><label>* Kecamatan</label><select><option>Biringkanaya</option><option selected>Tamalanrea</option></select></div>
<div class="form-group"><label>* Kelurahan</label><select><option selected>Tamalanrea Indah</option></select></div></form>
<div id="main-ticket-card" class="panel_s"><div id="main-ticket-body" class="panel-body client-reply"><div class="row">
 <div class="col-md-3 ticket-submitter-info"><p>Nama Warga<br><span>No. HP: 085300000000</span></p></div>
 <div class="col-md-9"><div data-ticket-id="35460" data-id="0" class="tc-content">mengajukan peping jalan<br><br>Mohon segera</div>
 <div class="preview_image"><a href="https://x/download/file/ticket/105870" class="display-block"> cmp_1.jpg <img src="https://x/download/preview_image?path=a.jpg"></a></div></div></div></div></div>
<div class="panel_s"><div class="panel-body"><div class="row"><div class="col-md-3 border-right ticket-submitter-info"><p><a href="https://x/admin/profile/191">Admin - Andi Harits</a></p></div>
 <div class="col-md-9"><div data-reply-id="110137" data-id="110137" class="tc-content"><p><span>Terima kasih.</span></p><p>Mohon menunggu &amp; bersabar.</p></div></div></div></div>
 <div class="panel-footer"><span>Dikirim: 11/12/2026 09:42:51</span></div></div>
<div class="panel_s"><div class="panel-body"><div class="row"><div class="col-md-3 ticket-submitter-info"><p><a href="https://x/admin/profile/108">Disperkim - Gianne</a></p></div>
 <div class="col-md-9"><div data-reply-id="110500" class="tc-content">Sudah ditinjau.</div><div class="preview_image"><a href="https://x/download/file/ticket/105999">hasil.jpg</a></div></div></div></div>
 <div class="panel-footer"><span>Dikirim: 12/12/2026 10:00:00</span></div></div>
</body></html>`

func TestParseTiket(t *testing.T) {
	d, err := parseTiket([]byte(tiketHTML), "https://x")
	if err != nil {
		t.Fatal(err)
	}
	if d.Judul != "perbaikan jalanan" || d.Status != "Dalam Proses" || d.Kategori != "Jalan Rusak" || d.Kecamatan != "Tamalanrea" ||
		d.Kelurahan != "Tamalanrea Indah" || d.Lokasi != "-5.137971,119.4750" || d.Tanggal != "11/12/2026 09:35:00" {
		t.Fatalf("field: %+v", d)
	}
	if d.Isi != "mengajukan peping jalan\nMohon segera" || len(d.Lampiran) != 1 || d.Lampiran[0].ID != "105870" || d.Lampiran[0].Nama != "cmp_1.jpg" {
		t.Fatalf("isi/lampiran: %q %+v", d.Isi, d.Lampiran)
	}
	if len(d.Balasan) != 2 || d.Balasan[0].Penulis != "Admin - Andi Harits" || d.Balasan[0].Isi != "Terima kasih.\nMohon menunggu & bersabar." ||
		d.Balasan[0].Waktu != "11/12/2026 09:42:51" || len(d.Balasan[1].Lampiran) != 1 || d.Balasan[1].Lampiran[0].ID != "105999" {
		t.Fatalf("balasan: %+v", d.Balasan)
	}
	raw, _ := json.Marshal(d)
	if strings.Contains(string(raw), "085300000000") || strings.Contains(string(raw), "Nama Warga") {
		t.Fatalf("data pelapor bocor: %s", raw)
	}
	sd := d.Sidik()
	if sd.Status != "Dalam Proses" || len(sd.Balasan) != 2 || len(sd.Lampiran) != 2 {
		t.Fatalf("sidik: %+v", sd)
	}
}

func TestWaktunyaKirim(t *testing.T) {
	at := func(h, m int) time.Time { return time.Date(2026, 12, 14, h, m, 0, 0, zonaWITA) }
	p := func(t time.Time) *time.Time { return &t }
	if !waktunyaKirim(ModeLangsung, 0, "", p(at(10, 0)), at(10, 0)) {
		t.Fatal("langsung selalu kirim")
	}
	if waktunyaKirim(ModeBerkala, 30, "", p(at(10, 0)), at(10, 20)) || !waktunyaKirim(ModeBerkala, 30, "", p(at(10, 0)), at(10, 30)) {
		t.Fatal("berkala 30 menit")
	}
	j := "12:00, 07:30,15:30"
	if s, ok := ParseJadwal(j); !ok || len(s) != 3 || s[0] != 450 {
		t.Fatalf("jadwal: %v", s)
	}
	if _, ok := ParseJadwal("25:00"); ok {
		t.Fatal("jam salah harus ditolak")
	}
	cases := []struct {
		last *time.Time
		now  time.Time
		want bool
	}{
		{p(at(7, 31)), at(11, 59), false}, // sudah kirim setelah 07:30, belum 12:00
		{p(at(7, 31)), at(12, 0), true},
		{p(at(16, 0)), at(23, 0), false},
		{nil, at(6, 0), true}, // diisi di bawah: kiriman terakhir kemarin 15:00, jadwal kemarin 15:30 belum terkirim
		{nil, at(3, 0), true},
	}
	cases[3].last = p(time.Date(2026, 12, 13, 15, 0, 0, 0, zonaWITA)) // kemarin 15:00 < kemarin 15:30
	for i, c := range cases {
		if got := waktunyaKirim(ModeJadwal, 0, j, c.last, c.now); got != c.want {
			t.Errorf("kasus %d: %v", i, got)
		}
	}
	if n := JadwalBerikutnya(ModeJadwal, 0, j, nil, at(13, 0)); n == nil || n.Hour() != 15 || n.Minute() != 30 {
		t.Fatalf("berikutnya: %v", n)
	}
	if n := JadwalBerikutnya(ModeJadwal, 0, j, nil, at(16, 0)); n == nil || n.Day() != 15 || n.Hour() != 7 {
		t.Fatalf("berikutnya besok: %v", n)
	}
}

func TestNamaBerkas(t *testing.T) {
	if got := namaBerkas("Naskah Masuk 800/205/BKPSDMD/XII/2026", ".pdf"); got != "Naskah Masuk 800 205 BKPSDMD XII 2026.pdf" {
		t.Fatal(got)
	}
	if got := namaBerkas("../../x", ".pdf"); strings.Contains(got, "/") {
		t.Fatal(got)
	}
	if got := namaBerkas("///", ".pdf"); got != "lampiran.pdf" {
		t.Fatal(got)
	}
}
