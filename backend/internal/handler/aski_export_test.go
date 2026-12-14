package handler

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"

	"github.com/tamalanreakec/silita-backend/internal/aski"
	"github.com/tamalanreakec/silita-backend/internal/model"
)

// contohAudit menyusun dokumen audit terisi untuk menguji perenderan laporan.
func contohAudit(unit aski.Unit) (*model.AskiAudit, *aski.Instrumen) {
	ins, err := aski.Get(unit)
	if err != nil {
		panic(err)
	}
	now := time.Now()
	a := &model.AskiAudit{
		ID: 1, Unit: string(unit), TahunPengawasan: 2026, MasaAudit: 2025, KurunTahun: 5,
		NamaUnit:        "Subbagian Umum dan Kepegawaian",
		PerangkatDaerah: "Kecamatan Tamalanrea Kota Makassar",
		PenanggungJawab: "Sekretaris Kecamatan",
		Konvensional:    true, NaskahKonvensional: true,
		LingkupUnitPengolah: "Subbagian Umum dan Kepegawaian",
		Status:              model.AskiStatusDraft, DitetapkanAt: &now,
	}
	lv := 0
	for _, ref := range ins.Butir() {
		p := ref.Pernyataan
		if p.TidakDinilai {
			continue
		}
		j := model.AskiJawaban{
			AuditID: 1, KodeButir: p.Kode, Level: lv % 5,
			Opsi:            hurufOpsiButir(ref, lv%5),
			KondisiFaktual:  "Kondisi faktual butir " + p.Kode + " berdasarkan data SILITA.",
			CatatanPengawas: "Catatan tim pengawas.",
			Rekomendasi:     "Rekomendasi perbaikan tahun berikutnya.",
			AutoLevel:       (lv + 1) % 5,
			AutoRingkasan:   "Saran sistem dari rekognisi otomatis.",
			AutoSumber:      string(aski.SumberOtomatis),
			Bukti: []model.AskiBukti{
				{ID: uint(lv*3 + 1), Jenis: model.AskiBuktiBerkas,
					Judul: "Tangkapan layar daftar naskah keluar", FileName: "bukti.pdf"},
				{ID: uint(lv*3 + 2), Jenis: model.AskiBuktiTautan,
					Judul: "Map bukti dukung", Tautan: "https://drive.google.com/drive/folders/contoh"},
				{ID: uint(lv*3 + 3), Jenis: model.AskiBuktiCatatan,
					Judul: "Rujukan arsip fisik", Keterangan: "Berita Acara No. 005/KCT/2025, boks 12 Subbag Umum."},
			},
		}
		a.Jawaban = append(a.Jawaban, j)
		lv++
	}
	return a, ins
}

// Laporan harus tersusun tanpa panik, memuat kelima lembar, dan terbaca ulang
// oleh pembaca Excel — jaring pengaman termurah untuk berkas biner.
func TestRenderLaporanAski(t *testing.T) {
	for _, unit := range []aski.Unit{aski.UnitPengolah, aski.UnitKearsipan} {
		a, ins := contohAudit(unit)
		rek := aski.Hitung(ins, petaJawaban(a.Jawaban), kondisiDari(a))
		jwb := indeksJawaban(a.Jawaban)

		f := excelize.NewFile()
		g := susunGaya(f)
		h := &AskiHandler{}
		f.SetSheetName("Sheet1", "Ringkasan")
		h.lembarRingkasan(f, g, "Ringkasan", a, ins, rek)
		for _, nama := range []string{"Data Umum", "Lembar Kerja", "Risalah", "Rekapitulasi"} {
			f.NewSheet(nama)
		}
		h.lembarDataUmum(f, g, "Data Umum", a, ins)
		h.lembarKerja(f, g, "Lembar Kerja", a, ins, jwb)
		h.lembarRisalah(f, g, "Risalah", a, ins, jwb)
		h.lembarRekapitulasi(f, g, "Rekapitulasi", a, rek)

		path := filepath.Join(t.TempDir(), "aski.xlsx")
		if err := f.SaveAs(path); err != nil {
			t.Fatalf("%s: gagal menyimpan laporan: %v", unit, err)
		}
		f.Close()

		info, err := os.Stat(path)
		if err != nil || info.Size() < 4096 {
			t.Fatalf("%s: berkas laporan tidak wajar (%v)", unit, err)
		}
		ulang, err := excelize.OpenFile(path)
		if err != nil {
			t.Fatalf("%s: laporan tidak terbaca ulang: %v", unit, err)
		}
		defer ulang.Close()
		mau := []string{"Ringkasan", "Data Umum", "Lembar Kerja", "Risalah", "Rekapitulasi"}
		if got := ulang.GetSheetList(); len(got) != len(mau) {
			t.Errorf("%s: lembar = %v, ingin %v", unit, got, mau)
		}
		// Lembar Kerja wajib memuat seluruh butir yang berlaku.
		rows, _ := ulang.GetRows("Lembar Kerja")
		if len(rows) < ins.JumlahButir() {
			t.Errorf("%s: Lembar Kerja hanya %d baris untuk %d butir", unit, len(rows), ins.JumlahButir())
		}
	}
}

// Nama berkas unduhan harus aman lintas sistem berkas.
func TestSlugBerkas(t *testing.T) {
	cases := map[string]string{
		"Subbagian Umum & Kepegawaian": "subbagian-umum-kepegawaian",
		"  Seksi   Pemerintahan  ":     "seksi-pemerintahan",
		"":                             "unit",
		"///":                          "unit",
	}
	for in, want := range cases {
		if got := slugBerkas(in); got != want {
			t.Errorf("slugBerkas(%q) = %q, ingin %q", in, got, want)
		}
	}
}
