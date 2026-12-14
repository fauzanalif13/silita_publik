package arsip

import "testing"

func TestDefaultsFor(t *testing.T) {
	// SK → permanen, meski kelompok kodenya musnah.
	d := DefaultsFor("000.5.1", "Surat Keputusan", "Biasa")
	if d.NasibAkhir != NasibPermanen || d.RetensiAktif != 2 {
		t.Errorf("SK = %+v, harus permanen 2 th", d)
	}
	// Undangan → retensi pendek, musnah.
	d = DefaultsFor("000.5", "Surat Undangan", "Biasa")
	if d.RetensiAktif != 1 || d.RetensiInaktif != 1 || d.NasibAkhir != NasibMusnah {
		t.Errorf("Undangan = %+v", d)
	}
	// Keuangan (900) → retensi inaktif panjang + Terbatas.
	d = DefaultsFor("900.1.1", "", "")
	if d.RetensiInaktif != 8 || d.Keamanan != "Terbatas" {
		t.Errorf("Keuangan = %+v", d)
	}
	// Sifat Rahasia menimpa keamanan kelompok.
	d = DefaultsFor("000.1", "Nota Dinas", "Rahasia")
	if d.Keamanan != "Rahasia" {
		t.Errorf("Rahasia = %+v", d)
	}
	// Kode tak dikenal → fallback.
	d = DefaultsFor("", "", "")
	if d.RetensiAktif != 2 || d.TingkatPerkembangan != "Asli" || d.Satuan != "Lembar" {
		t.Errorf("fallback = %+v", d)
	}
}

func TestApplyDefaults(t *testing.T) {
	d := DefaultsFor("000.5", "Surat Undangan", "Biasa")
	retA, retI := 0, 0
	nasib, keamanan, tingkat, satuan := "", "", "", ""
	d.ApplyDefaults(&retA, &retI, &nasib, &keamanan, &tingkat, &satuan)
	if retA != 1 || nasib != NasibMusnah || tingkat != "Asli" || satuan != "Lembar" {
		t.Errorf("apply kosong: %d %s %s %s", retA, nasib, tingkat, satuan)
	}
	// Isian admin TIDAK ditimpa.
	retA, retI = 5, 10
	nasib, keamanan = "permanen", "Rahasia"
	d.ApplyDefaults(&retA, &retI, &nasib, &keamanan, &tingkat, &satuan)
	if retA != 5 || retI != 10 || nasib != "permanen" || keamanan != "Rahasia" {
		t.Errorf("isian admin tertimpa: %d %d %s %s", retA, retI, nasib, keamanan)
	}
}
