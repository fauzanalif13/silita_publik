package handler

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"github.com/tamalanreakec/silita-backend/internal/aski"
	"github.com/tamalanreakec/silita-backend/internal/model"
)

// Peta baris tidak boleh melenceng dari templat: setiap kode butir instrumen
// wajib punya padanan, dan baris yang ditunjuk wajib benar-benar berisi
// pernyataan/opsi yang sama. Uji ini yang menangkap pergeseran baris bila
// ANRI menerbitkan formulir versi baru.
func TestPetaFormulirSelarasInstrumen(t *testing.T) {
	for _, unit := range []aski.Unit{aski.UnitPengolah, aski.UnitKearsipan} {
		ins, err := aski.Get(unit)
		if err != nil {
			t.Fatalf("%s: instrumen gagal dimuat: %v", unit, err)
		}
		peta, ok := petaUnit(string(unit))
		if !ok {
			t.Fatalf("%s: peta formulir tidak ada", unit)
		}
		f, err := bukaFormulir(peta)
		if err != nil {
			t.Fatalf("%s: templat gagal dibuka: %v", unit, err)
		}
		defer f.Close()

		butir := ins.Butir()
		if len(peta.Butir) != len(butir) {
			t.Errorf("%s: peta memuat %d butir, instrumen %d", unit, len(peta.Butir), len(butir))
		}
		for _, ref := range butir {
			p := ref.Pernyataan
			pb, ada := peta.Butir[p.Kode]
			if !ada {
				t.Errorf("%s: butir %s tidak ada di peta", unit, p.Kode)
				continue
			}
			// Baris pernyataan harus memuat teks butir yang sama.
			got, _ := f.GetCellValue(peta.Lembar, sel("B", pb.Baris))
			if !samaTeks(got, p.Teks) {
				t.Errorf("%s butir %s: B%d = %q, ingin %q",
					unit, p.Kode, pb.Baris, ringkas(got, 60), ringkas(p.Teks, 60))
			}
			// Setiap opsi instrumen harus punya baris, dan sebaliknya.
			if len(pb.Opsi) != len(p.Opsi) {
				t.Errorf("%s butir %s: peta punya %d opsi, instrumen %d", unit, p.Kode, len(pb.Opsi), len(p.Opsi))
			}
			for _, o := range p.Opsi {
				baris, ada := pb.Opsi[strings.ToLower(o.Huruf)]
				if !ada {
					t.Errorf("%s butir %s: opsi %s tidak dipetakan", unit, p.Kode, o.Huruf)
					continue
				}
				huruf, _ := f.GetCellValue(peta.Lembar, sel("A", baris))
				if strings.TrimSpace(strings.ToLower(huruf)) != strings.ToLower(o.Huruf)+"." {
					t.Errorf("%s butir %s opsi %s: A%d = %q", unit, p.Kode, o.Huruf, baris, huruf)
				}
			}
			// Baris prasyarat wajib ada persis ketika instrumen memintanya.
			if (p.Prasyarat != "") != (pb.Prasyarat > 0) {
				t.Errorf("%s butir %s: prasyarat instrumen=%q peta=%d", unit, p.Kode, p.Prasyarat, pb.Prasyarat)
			}
			// Baris RHAS & BAB II harus benar-benar merujuk butir ini: RHAS
			// menyalin dari lembar kerja, BAB II menyalin dari RHAS.
			if pb.Rhas == 0 || pb.Bab == 0 {
				t.Errorf("%s butir %s: baris RHAS=%d BAB II=%d belum dipetakan", unit, p.Kode, pb.Rhas, pb.Bab)
				continue
			}
			rumusRhas, _ := f.GetCellFormula(peta.Rhas, sel("B", pb.Rhas))
			if !strings.Contains(rumusRhas, "B"+itoa(pb.Baris)) {
				t.Errorf("%s butir %s: RHAS B%d = %q, tidak merujuk baris %d",
					unit, p.Kode, pb.Rhas, rumusRhas, pb.Baris)
			}
			rumusBab, _ := f.GetCellFormula(peta.Bab, sel("B", pb.Bab))
			if !strings.Contains(rumusBab, "B"+itoa(pb.Rhas)) {
				t.Errorf("%s butir %s: BAB II B%d = %q, tidak merujuk baris RHAS %d",
					unit, p.Kode, pb.Bab, rumusBab, pb.Rhas)
			}
		}
	}
}

// Formulir terisi harus tetap terbaca, mempertahankan seluruh lembar resmi,
// dan memuat tanda centang tepat satu per butir.
func TestIsiFormulirLama(t *testing.T) {
	for _, unit := range []aski.Unit{aski.UnitPengolah, aski.UnitKearsipan} {
		a, ins := contohAudit(unit)
		a.AlamatUnit = "Jl. Perintis Kemerdekaan, Makassar"
		a.JumlahArsiparis = 1
		a.JumlahPengelola = 4
		a.Narahubung = "Andi Sri"
		a.NomorHP = "081234567890"

		peta, _ := petaUnit(string(unit))
		f, err := bukaFormulir(peta)
		if err != nil {
			t.Fatalf("%s: templat gagal dibuka: %v", unit, err)
		}
		isiFormulirLama(f, peta, a, ins, indeksJawaban(a.Jawaban))
		peta.Kalkulator(f, peta.Lembar, aski.Fakta{})
		f.UpdateLinkedValue()

		path := filepath.Join(t.TempDir(), "form.xlsx")
		if err := f.SaveAs(path); err != nil {
			t.Fatalf("%s: gagal menyimpan: %v", unit, err)
		}
		f.Close()
		if info, err := os.Stat(path); err != nil || info.Size() < 20000 {
			t.Fatalf("%s: berkas tidak wajar (%v)", unit, err)
		}

		ulang, err := excelize.OpenFile(path)
		if err != nil {
			t.Fatalf("%s: berkas tidak terbaca ulang: %v", unit, err)
		}
		defer ulang.Close()

		// Seluruh lembar resmi harus ada DAN terlihat — templat mengirim RHAS,
		// BAB II, dan REKAPITULASI dalam keadaan tersembunyi, sedangkan berkas
		// terisi justru harus membukanya.
		daftar := ulang.GetSheetList()
		rekap := "REKAPITULASI " + strings.ToUpper(string(unit))
		for _, l := range []string{"DATA UMUM", peta.Lembar, peta.Rhas, peta.Bab, rekap} {
			if !berisi(daftar, l) {
				t.Fatalf("%s: lembar %q hilang (ada: %v)", unit, l, daftar)
			}
		}
		if len(daftar) != 5 {
			t.Errorf("%s: %d lembar, ingin 5 (%v)", unit, len(daftar), daftar)
		}
		for _, l := range daftar {
			tampak, err := ulang.GetSheetVisible(l)
			if err != nil {
				t.Errorf("%s: lembar %q: %v", unit, l, err)
				continue
			}
			if !tampak {
				t.Errorf("%s: lembar %q masih tersembunyi", unit, l)
			}
		}

		// Identitas objek pengawasan.
		if v, _ := ulang.GetCellValue("DATA UMUM", peta.DataUmum["nama_unit"]); v != a.NamaUnit {
			t.Errorf("%s: nama unit = %q, ingin %q", unit, v, a.NamaUnit)
		}
		if v, _ := ulang.GetCellValue("DATA UMUM", peta.DataUmum["perangkat_daerah"]); v != a.PerangkatDaerah {
			t.Errorf("%s: perangkat daerah = %q, ingin %q", unit, v, a.PerangkatDaerah)
		}

		// Tepat satu tanda centang per butir terjawab, pada baris opsi yang benar.
		jwb := indeksJawaban(a.Jawaban)
		for kode, pb := range peta.Butir {
			var tertanda []int
			for _, baris := range pb.Opsi {
				v, _ := ulang.GetCellValue(peta.Lembar, sel("C", baris))
				if strings.TrimSpace(v) != "" {
					tertanda = append(tertanda, baris)
				}
			}
			j, ada := jwb[kode]
			if !ada || j.Level < 0 {
				if len(tertanda) != 0 {
					t.Errorf("%s butir %s: tertanda %v padahal belum dijawab", unit, kode, tertanda)
				}
				continue
			}
			if len(tertanda) != 1 {
				t.Errorf("%s butir %s: %d tanda pilihan, ingin 1", unit, kode, len(tertanda))
				continue
			}
			if mau := pb.Opsi[strings.ToLower(j.Opsi)]; tertanda[0] != mau {
				t.Errorf("%s butir %s: tanda di baris %d, ingin %d (opsi %s)",
					unit, kode, tertanda[0], mau, j.Opsi)
			}
		}

		// Kolom LEVEL & SKOR milik formulir tidak boleh ikut tertimpa —
		// dibandingkan langsung dengan templat aslinya.
		asli, err := bukaFormulir(peta)
		if err != nil {
			t.Fatalf("%s: templat pembanding gagal dibuka: %v", unit, err)
		}
		for kode, pb := range peta.Butir {
			for _, kol := range []string{"F", "G"} {
				mau, _ := asli.GetCellFormula(peta.Lembar, sel(kol, pb.Baris))
				got, _ := ulang.GetCellFormula(peta.Lembar, sel(kol, pb.Baris))
				if got != mau {
					t.Errorf("%s butir %s: rumus %s%d berubah\n got = %q\nmau = %q",
						unit, kode, kol, pb.Baris, got, mau)
				}
			}
		}
		asli.Close()

		// Kolom REKOMENDASI pada BAB II diisi dari rekomendasi tiap butir, dan
		// kolom A–E-nya tetap rumus penyalin dari RHAS.
		for kode, pb := range peta.Butir {
			if pb.Bab == 0 {
				continue
			}
			j := jwb[kode]
			mau := strings.TrimSpace(j.Rekomendasi)
			got, _ := ulang.GetCellValue(peta.Bab, sel("F", pb.Bab))
			if got != mau {
				t.Errorf("%s butir %s: BAB II F%d = %q, ingin %q", unit, kode, pb.Bab, got, mau)
			}
			rumus, _ := ulang.GetCellFormula(peta.Bab, sel("B", pb.Bab))
			if rumus == "" {
				t.Errorf("%s butir %s: rumus BAB II B%d hilang", unit, kode, pb.Bab)
			}
		}
	}
}

// Jawaban kosong tidak boleh meninggalkan tanda contoh dari templat.
func TestFormulirLamaTanpaJawaban(t *testing.T) {
	peta, _ := petaUnit("up")
	ins, _ := aski.Get(aski.UnitPengolah)
	a := &model.AskiAudit{Unit: "up", NamaUnit: "Seksi Pemerintahan", TahunPengawasan: 2026}

	f, err := bukaFormulir(peta)
	if err != nil {
		t.Fatalf("templat gagal dibuka: %v", err)
	}
	defer f.Close()
	isiFormulirLama(f, peta, a, ins, map[string]model.AskiJawaban{})

	for kode, pb := range peta.Butir {
		for huruf, baris := range pb.Opsi {
			if v, _ := f.GetCellValue(peta.Lembar, sel("C", baris)); strings.TrimSpace(v) != "" {
				t.Errorf("butir %s opsi %s: C%d = %q, ingin kosong", kode, huruf, baris, v)
			}
		}
	}
	// Sel contoh bawaan templat ("BIDANG ABC"/"DINAS ABC") harus tergantikan.
	for _, s := range []string{peta.DataUmum["nama_unit"], peta.DataUmum["perangkat_daerah"]} {
		v, _ := f.GetCellValue("DATA UMUM", s)
		if strings.Contains(strings.ToUpper(v), "ABC") {
			t.Errorf("%s masih berisi contoh templat: %q", s, v)
		}
	}
}

func berisi(xs []string, v string) bool {
	for _, x := range xs {
		if x == v {
			return true
		}
	}
	return false
}

// samaTeks membandingkan teks formulir yang kerap berbeda pada spasi & baris baru.
func samaTeks(a, b string) bool {
	norm := func(s string) string {
		return strings.Join(strings.Fields(strings.ToLower(s)), " ")
	}
	return norm(a) == norm(b)
}
