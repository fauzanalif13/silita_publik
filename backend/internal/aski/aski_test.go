package aski

import (
	"strings"
	"testing"
)

// Instrumen resmi ASKI PEMDA 2025 memuat 28 butir (UP) & 19 butir (UK).
// Angka ini mengunci berkas data agar perubahan tak sengaja langsung ketahuan.
func TestInstrumenTermuat(t *testing.T) {
	for unit, want := range map[Unit]int{UnitPengolah: 28, UnitKearsipan: 19} {
		ins, err := Get(unit)
		if err != nil {
			t.Fatalf("Get(%s): %v", unit, err)
		}
		if got := ins.JumlahButir(); got != want {
			t.Errorf("%s: jumlah butir = %d, ingin %d", unit, got, want)
		}
		for _, ref := range ins.Butir() {
			p := ref.Pernyataan
			if len(p.Opsi) != 5 {
				t.Errorf("%s butir %s: %d opsi, ingin 5", unit, p.Kode, len(p.Opsi))
			}
			for i, o := range p.Opsi {
				if o.Level != i || o.Skor != SkorLevel[i] {
					t.Errorf("%s butir %s opsi %s: level/skor %d/%d, ingin %d/%d",
						unit, p.Kode, o.Huruf, o.Level, o.Skor, i, SkorLevel[i])
				}
			}
		}
	}
}

func TestKodeButirUnik(t *testing.T) {
	for _, unit := range []Unit{UnitPengolah, UnitKearsipan} {
		ins, _ := Get(unit)
		seen := map[string]bool{}
		for _, ref := range ins.Butir() {
			k := ref.Pernyataan.Kode
			if seen[k] {
				t.Errorf("%s: kode butir ganda %q", unit, k)
			}
			seen[k] = true
		}
	}
}

// Nilai penuh (seluruh butir level 4) harus menghasilkan 100 & predikat AA,
// berapa pun butir yang berlaku — inilah uji utama mesin penilaian.
func TestHitungNilaiPenuh(t *testing.T) {
	for _, unit := range []Unit{UnitPengolah, UnitKearsipan} {
		ins, _ := Get(unit)
		rek := Hitung(ins, jawabanPenuh(ins), KondisiDefault())
		if rek.NilaiAkhir != 100 {
			t.Errorf("%s: nilai akhir = %v, ingin 100", unit, rek.NilaiAkhir)
		}
		if rek.Predikat != "AA (SANGAT MEMUASKAN)" {
			t.Errorf("%s: predikat = %q", unit, rek.Predikat)
		}
		if !rek.Lengkap() {
			t.Errorf("%s: audit seharusnya lengkap (%d/%d)", unit, rek.JumlahDijawab, rek.JumlahButir)
		}
	}
}

func TestHitungNilaiNol(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	rek := Hitung(ins, map[string]Jawaban{}, KondisiDefault())
	if rek.NilaiAkhir != 0 || rek.Predikat != "D (SANGAT KURANG)" {
		t.Errorf("audit kosong: nilai %v predikat %q", rek.NilaiAkhir, rek.Predikat)
	}
	if rek.Lengkap() {
		t.Error("audit kosong seharusnya belum lengkap")
	}
}

// Unit yang sudah bebas arsip konvensional tidak boleh dinilai atas butir
// konvensional — dan bobot elektroniknya tetap menghasilkan skala 0–100.
func TestKondisiSepenuhnyaElektronik(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	k := Kondisi{Konvensional: false}
	jwb := jawabanPenuh(ins)
	rek := Hitung(ins, jwb, k)
	if rek.NilaiAkhir != 100 {
		t.Errorf("nilai akhir = %v, ingin 100", rek.NilaiAkhir)
	}
	for _, ref := range ins.Butir() {
		if ref.Bagian.Media == "konvensional" && ButirBerlaku(ref, jwb, k) {
			t.Errorf("butir konvensional %s seharusnya tidak berlaku", ref.Pernyataan.Kode)
		}
	}
}

// Prasyarat dijawab TIDAK → butir keluar dari nilai DAN dari nilai standar,
// sehingga nilai akhir unit yang lain tidak ikut turun.
func TestPrasyaratMenggugurkanButir(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	tidak := false
	jwb := jawabanPenuh(ins)
	jwb["1.3.B.7"] = Jawaban{Kode: "1.3.B.7", Level: -1, PrasyaratTerpenuhi: &tidak}

	rek := Hitung(ins, jwb, KondisiDefault())
	if rek.NilaiAkhir != 100 {
		t.Errorf("butir bergugur seharusnya tidak menurunkan nilai; dapat %v", rek.NilaiAkhir)
	}
	base := Hitung(ins, map[string]Jawaban{}, KondisiDefault())
	if rek.JumlahButir != base.JumlahButir-1 {
		t.Errorf("jumlah butir = %d, ingin %d", rek.JumlahButir, base.JumlahButir-1)
	}
}

func TestPredikat(t *testing.T) {
	cases := []struct {
		nilai float64
		want  string
	}{
		{95, "AA (SANGAT MEMUASKAN)"}, {85, "A (MEMUASKAN)"}, {75, "BB (SANGAT BAIK)"},
		{65, "B (BAIK)"}, {55, "CC (CUKUP)"}, {35, "C (KURANG)"}, {0, "D (SANGAT KURANG)"},
		{90, "A (MEMUASKAN)"}, {30, "D (SANGAT KURANG)"},
	}
	for _, c := range cases {
		if got := Predikat(c.nilai); got != c.want {
			t.Errorf("Predikat(%v) = %q, ingin %q", c.nilai, got, c.want)
		}
	}
}

func TestLevelPersen(t *testing.T) {
	cases := []struct {
		p    float64
		want int
	}{{0, 0}, {0.1, 1}, {50, 1}, {50.1, 2}, {70, 2}, {70.1, 3}, {90, 3}, {90.1, 4}, {100, 4}}
	for _, c := range cases {
		if got := levelPersen(c.p); got != c.want {
			t.Errorf("levelPersen(%v) = %d, ingin %d", c.p, got, c.want)
		}
	}
}

func TestLevelSampel(t *testing.T) {
	cases := []struct{ sesuai, total, want int }{
		{0, 10, 0}, {1, 10, 1}, {3, 10, 1}, {4, 10, 2}, {6, 10, 2},
		{7, 10, 3}, {9, 10, 3}, {10, 10, 4}, {0, 0, 0},
	}
	for _, c := range cases {
		if got := levelSampel(c.sesuai, c.total); got != c.want {
			t.Errorf("levelSampel(%d,%d) = %d, ingin %d", c.sesuai, c.total, got, c.want)
		}
	}
}

// Rekognisi harus memberi saran untuk SETIAP butir (walau berupa "manual"),
// dan setiap saran otomatis harus menunjuk huruf opsi yang benar-benar ada.
func TestKenaliMenjangkauSeluruhButir(t *testing.T) {
	f := Fakta{
		MasaAudit: 2025, KurunTahun: 5,
		SuratKeluar: 100, SuratKeluarBerkas: 95,
		SuratMasuk: 80, SuratMasukTindak: 60,
		SampelNaskah: 10, SampelSesuai: 8,
		KriteriaMasuk:  []string{"Penerimaan", "Pencatatan", "Pengarahan"},
		KriteriaKeluar: []string{"Pencatatan", "Pengiriman"},
		ArsipAktif:     200, ArsipAktifBerkas: 180, ArsipAktifKeamanan: 150,
		ArsipAktifDalamRetensi: 190, ArsipAktifPermanen: 20, ArsipAktifAlihMedia: 12,
		ArsipInaktif: 50, ArsipInaktifTertata: 40, ArsipInaktifLengkap: 35,
		ArsipInaktifKeamanan: 45, ArsipInaktifDalamRetensi: 48,
		ArsipInaktifPermanen: 10, ArsipInaktifAlihMedia: 9,
		Dipindahkan: 50, TahunPemindahan: []int{2022, 2023, 2024},
		Dimusnahkan: 10, BAPemusnahan: 10, TahunPemusnahan: []int{2023, 2024},
		Diserahkan: 5, BAPenyerahan: 3, TahunPenyerahan: []int{2024},
		DaftarArsipTersedia: true,
	}
	for _, unit := range []Unit{UnitPengolah, UnitKearsipan} {
		ins, _ := Get(unit)
		hasil := Kenali(ins, f)
		if len(hasil) != ins.JumlahButir() {
			t.Fatalf("%s: %d rekognisi untuk %d butir", unit, len(hasil), ins.JumlahButir())
		}
		for _, ref := range ins.Butir() {
			r, ok := hasil[ref.Pernyataan.Kode]
			if !ok {
				t.Errorf("%s: butir %s tanpa rekognisi", unit, ref.Pernyataan.Kode)
				continue
			}
			if r.Sumber == SumberOtomatis && (r.Level < 0 || r.Level > 4) {
				t.Errorf("%s butir %s: level saran %d di luar 0..4", unit, ref.Pernyataan.Kode, r.Level)
			}
			if r.Disarankan() && r.Opsi == "" {
				t.Errorf("%s butir %s: saran tanpa huruf opsi", unit, ref.Pernyataan.Kode)
			}
			if r.Ringkasan == "" {
				t.Errorf("%s butir %s: rekognisi tanpa ringkasan", unit, ref.Pernyataan.Kode)
			}
		}
	}
}

// Tanpa data sama sekali, rekognisi tidak boleh mengarang level.
func TestKenaliTanpaData(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	for kode, r := range Kenali(ins, Fakta{}) {
		if r.Sumber == SumberOtomatis && r.Level > 0 {
			t.Errorf("butir %s: menyarankan level %d tanpa data", kode, r.Level)
		}
	}
}

// Pemusnahan tanpa Berita Acara tidak boleh dinilai tinggi (PP 28/2012).
func TestPenyusutanTanpaBeritaAcara(t *testing.T) {
	r := penyusutan(20, 0, []int{2021, 2022, 2023, 2024}, 5, "Pemusnahan arsip")
	if r.Level > 2 {
		t.Errorf("level = %d, seharusnya ditahan maksimal 2 tanpa Berita Acara", r.Level)
	}
	full := penyusutan(20, 20, []int{2021, 2022, 2023, 2024}, 5, "Pemusnahan arsip")
	if full.Level <= r.Level {
		t.Errorf("dengan BA lengkap level (%d) harus lebih tinggi dari tanpa BA (%d)", full.Level, r.Level)
	}
}

// jawabanPenuh mengisi SELURUH butir instrumen pada level tertinggi — dasar
// bagi uji-uji yang memeriksa skala nilai akhir tetap 0–100.
func jawabanPenuh(ins *Instrumen) map[string]Jawaban {
	out := map[string]Jawaban{}
	for _, ref := range ins.Butir() {
		p := ref.Pernyataan
		out[p.Kode] = Jawaban{Kode: p.Kode, Level: 4, Opsi: hurufOpsi(p, 4)}
	}
	return out
}

// Butir bertanda "-" pada formulir resmi (mis. UP 1.4.A.1) tidak boleh ikut
// dinilai, sehingga nilai standar sub-aspek Penyusutan tetap 200 seperti pada
// Rekapitulasi resmi — bukan 300.
func TestButirTidakDinilai(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	rek := Hitung(ins, jawabanPenuh(ins), KondisiDefault())
	for _, na := range rek.Aspek {
		for _, ns := range na.Sub {
			if ns.Kode == "1.4" && ns.Standar != 200 {
				t.Errorf("nilai standar 1.4 = %d, ingin 200 (butir 1.4.A.1 tidak dinilai)", ns.Standar)
			}
		}
	}
	ref, ok := ins.Cari("1.4.A.1")
	if !ok || !ref.Pernyataan.TidakDinilai {
		t.Fatal("butir 1.4.A.1 seharusnya bertanda tidak dinilai")
	}
	if ButirBerlaku(ref, jawabanPenuh(ins), KondisiDefault()) {
		t.Error("butir bertanda \"-\" seharusnya tidak pernah berlaku")
	}
}

// Butir bersyarat (BerlakuBila) hanya dinilai saat butir acuannya dijawab pada
// opsi yang disyaratkan — inilah yang membuat nilai standar 2.1 berpindah
// antara 200 dan 300 persis seperti pada formulir resmi.
func TestButirBersyarat(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	standar21 := func(jwb map[string]Jawaban) int {
		for _, na := range Hitung(ins, jwb, KondisiDefault()).Aspek {
			for _, ns := range na.Sub {
				if ns.Kode == "2.1" {
					return ns.Standar
				}
			}
		}
		return -1
	}

	// Butir acuan dijawab "e" (tersedia arsiparis tersertifikasi) → 2 butir.
	jwb := jawabanPenuh(ins)
	if got := standar21(jwb); got != 200 {
		t.Errorf("nilai standar 2.1 = %d, ingin 200 saat butir 2.1.1 dijawab \"e\"", got)
	}

	// Butir acuan dijawab "c" (tidak ada arsiparis, ada pengelola arsip) → 3 butir.
	jwb["2.1.1"] = Jawaban{Kode: "2.1.1", Level: 2, Opsi: "c"}
	if got := standar21(jwb); got != 300 {
		t.Errorf("nilai standar 2.1 = %d, ingin 300 saat butir 2.1.1 dijawab \"c\"", got)
	}
}

// Reproduksi Rekapitulasi resmi: contoh terisi FORM ASKI PEMDA UP 2025
// (Sekretariat Dinas Ketahanan Pangan Kota Makassar) menghasilkan nilai akhir
// 45,05 dengan predikat C. Uji ini mengunci mesin penilaian pada angka nyata.
func TestReproduksiRekapitulasiResmi(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	level := map[string]int{
		"1.1.A.1": 4, "1.1.A.2": 4, "1.1.A.3": 4, "1.1.A.4": 4,
		"1.1.B.1": 0, "1.1.B.2": 0, "1.1.B.3": 0,
		"1.2.A.1": 4, "1.2.B.1": 4,
		"1.3.A.1": 4, "1.3.A.2": 1, "1.3.A.3": 1, "1.3.A.4": 0,
		"1.3.B.1": 0, "1.3.B.2": 0, "1.3.B.3": 0, "1.3.B.4": 0,
		"1.3.B.5": 0, "1.3.B.6": 0, "1.3.B.7": 3,
		"1.4.B.1": 3, "1.4.B.2": 1,
		"2.1.1": 0, "2.1.2": 0,
		"2.2.B.1": 3,
	}
	jwb := map[string]Jawaban{}
	for kode, lv := range level {
		ref, ok := ins.Cari(kode)
		if !ok {
			t.Fatalf("kode butir %s tidak ada pada instrumen", kode)
		}
		jwb[kode] = Jawaban{Kode: kode, Level: lv, Opsi: hurufOpsi(ref.Pernyataan, lv)}
	}
	// Prasyarat butir kartografi dijawab TIDAK → 2.2.B.2 gugur (standar 100).
	tidak := false
	jwb["2.2.B.2"] = Jawaban{Kode: "2.2.B.2", Level: -1, PrasyaratTerpenuhi: &tidak}

	rek := Hitung(ins, jwb, KondisiDefault())
	standar := map[string]int{"1.1": 700, "1.2": 200, "1.3": 1100, "1.4": 200, "2.1": 200, "2.2": 100}
	nilai := map[string]int{"1.1": 400, "1.2": 200, "1.3": 210, "1.4": 90, "2.1": 0, "2.2": 70}
	for _, na := range rek.Aspek {
		for _, ns := range na.Sub {
			if w, ada := standar[ns.Kode]; ada && ns.Standar != w {
				t.Errorf("nilai standar %s = %d, ingin %d", ns.Kode, ns.Standar, w)
			}
			if w, ada := nilai[ns.Kode]; ada && ns.Nilai != w {
				t.Errorf("nilai %s = %d, ingin %d", ns.Kode, ns.Nilai, w)
			}
		}
	}
	if rek.NilaiAkhir != 45.05 {
		t.Errorf("nilai akhir = %v, ingin 45.05 (sesuai Rekapitulasi resmi)", rek.NilaiAkhir)
	}
	if rek.Predikat != "C (KURANG)" {
		t.Errorf("predikat = %q, ingin \"C (KURANG)\"", rek.Predikat)
	}
}

// Keberlakuan wajib sepakat dengan ButirBerlaku — antarmuka membaca yang
// pertama, mesin penilaian memakai yang kedua; kalau keduanya berbeda, daftar
// "butir belum terisi" akan menyesatkan auditor.
func TestKeberlakuanSepakatDenganPenilaian(t *testing.T) {
	kondisi := []Kondisi{
		KondisiDefault(),
		{Konvensional: false},
		{Konvensional: true, SepenuhnyaKonvensional: true},
		{Konvensional: true, NaskahKonvensional: false},
	}
	for _, unit := range []Unit{UnitPengolah, UnitKearsipan} {
		ins, _ := Get(unit)
		for _, k := range kondisi {
			jwb := jawabanPenuh(ins)
			tidak := false
			for _, ref := range ins.Butir() {
				if ref.Pernyataan.Prasyarat != "" {
					j := jwb[ref.Pernyataan.Kode]
					j.PrasyaratTerpenuhi = &tidak
					jwb[ref.Pernyataan.Kode] = j
				}
			}
			status := Keberlakuan(ins, jwb, k)
			for _, ref := range ins.Butir() {
				kode := ref.Pernyataan.Kode
				if got, want := status[kode].Berlaku, ButirBerlaku(ref, jwb, k); got != want {
					t.Errorf("%s butir %s: Keberlakuan=%v tetapi ButirBerlaku=%v", unit, kode, got, want)
				}
			}
		}
	}
}

// Setiap butir yang gugur harus menyertakan alasan & penjelasannya — panel
// "butir belum terisi" menampilkan kalimat ini apa adanya kepada auditor.
func TestKeberlakuanSelaluBeralasan(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	status := Keberlakuan(ins, map[string]Jawaban{}, KondisiDefault())
	adaGugur := false
	for kode, st := range status {
		if st.Berlaku {
			if st.Alasan != "" {
				t.Errorf("butir %s berlaku tetapi punya alasan gugur %q", kode, st.Alasan)
			}
			continue
		}
		adaGugur = true
		if st.Alasan == "" || st.Penjelasan == "" {
			t.Errorf("butir %s gugur tanpa alasan/penjelasan", kode)
		}
	}
	if !adaGugur {
		t.Error("setidaknya butir bertanda \"-\" harus tercatat gugur")
	}
}

// Butir berprasyarat yang prasyaratnya belum dijawab ditandai ButuhPrasyarat,
// supaya panel arahan bisa menyuruh auditor menjawabnya lebih dulu.
func TestKeberlakuanMenandaiPrasyaratBelumDijawab(t *testing.T) {
	ins, _ := Get(UnitPengolah)
	status := Keberlakuan(ins, map[string]Jawaban{}, KondisiDefault())
	st, ok := status["1.3.B.7"] // "Terdapat arsip vital di unit pengolah terkait."
	if !ok {
		t.Fatal("butir 1.3.B.7 tidak ada pada instrumen")
	}
	if !st.Berlaku || !st.ButuhPrasyarat {
		t.Errorf("butir berprasyarat: Berlaku=%v ButuhPrasyarat=%v, ingin true/true", st.Berlaku, st.ButuhPrasyarat)
	}
	ya := true
	status = Keberlakuan(ins, map[string]Jawaban{"1.3.B.7": {Kode: "1.3.B.7", Level: -1, PrasyaratTerpenuhi: &ya}}, KondisiDefault())
	if status["1.3.B.7"].ButuhPrasyarat {
		t.Error("prasyarat sudah dijawab, ButuhPrasyarat seharusnya false")
	}
}

// Kegiatan yang tidak berjejak di SILITA tidak boleh ikut menaikkan level.
func TestKriteriaTakTerpantauTidakMenaikkanLevel(t *testing.T) {
	semua := []string{"Pencatatan", "Penggandaan", "Pengiriman", "Penyimpanan"}
	r := dariKriteria([]string{"Pencatatan", "Pengiriman", "Penyimpanan"}, semua,
		[]string{"Penggandaan"}, "Pengendalian naskah dinas keluar")
	if r.Level != 3 {
		t.Errorf("level = %d, ingin 3 (tiga dari empat kegiatan terekam)", r.Level)
	}
	if !strings.Contains(r.Ringkasan, "Penggandaan") {
		t.Error("ringkasan harus menyebut kegiatan yang perlu verifikasi manual")
	}
	penuh := dariKriteria(semua, semua, nil, "Pengendalian naskah dinas keluar")
	if penuh.Level != 4 {
		t.Errorf("seluruh kegiatan terekam seharusnya level 4, dapat %d", penuh.Level)
	}
}
