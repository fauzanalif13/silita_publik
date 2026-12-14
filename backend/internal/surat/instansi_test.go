package surat

import "testing"

func TestInstansiFromNomor(t *testing.T) {
	cases := map[string]string{
		"800/150/KCT/III/2026":    "Kecamatan Tamalanrea",
		"005/12/DISPORA/VI/2026":  "Dinas Pemuda dan Olahraga",
		"800/207/BKPSDMD/IV/2026": "Badan Kepegawaian dan Pengembangan Sumber Daya Manusia Daerah",
		"123/456/XYZ/I/2026":      "",
	}
	for n, want := range cases {
		if got := InstansiFromNomor(n); got != want {
			t.Errorf("InstansiFromNomor(%q) = %q, mau %q", n, got, want)
		}
	}
}
