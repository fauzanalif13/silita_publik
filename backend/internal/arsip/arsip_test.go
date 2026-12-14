package arsip

import "testing"

func TestCanTransition(t *testing.T) {
	valid := [][2]Status{
		{StatusAktif, StatusInaktif},
		{StatusInaktif, StatusUsulMusnah},
		{StatusInaktif, StatusUsulSerah},
		{StatusInaktif, StatusAktif}, // koreksi mundur
		{StatusUsulMusnah, StatusDimusnahkan},
		{StatusUsulMusnah, StatusInaktif}, // koreksi mundur
		{StatusUsulSerah, StatusDiserahkan},
	}
	for _, v := range valid {
		if err := CanTransition(v[0], v[1]); err != nil {
			t.Errorf("%s → %s harus sah: %v", v[0], v[1], err)
		}
	}
	invalid := [][2]Status{
		{StatusAktif, StatusDimusnahkan},   // lompat tahap
		{StatusAktif, StatusUsulMusnah},    // belum inaktif
		{StatusDimusnahkan, StatusInaktif}, // final tidak bisa kembali
		{StatusDiserahkan, StatusAktif},    // final tidak bisa kembali
		{StatusAktif, StatusAktif},         // tidak berubah
	}
	for _, v := range invalid {
		if err := CanTransition(v[0], v[1]); err == nil {
			t.Errorf("%s → %s harus ditolak", v[0], v[1])
		}
	}
}

func TestSeedKlasifikasi(t *testing.T) {
	seed, err := SeedKlasifikasi()
	if err != nil {
		t.Fatalf("SeedKlasifikasi error: %v", err)
	}
	if len(seed) < 2900 {
		t.Fatalf("jumlah kode seed = %d, harus ±2967 (SE 2026)", len(seed))
	}
	ix := map[string]string{}
	for _, k := range seed {
		if !ValidKode(k.Kode) {
			t.Errorf("kode tidak valid: %q", k.Kode)
		}
		if _, dup := ix[k.Kode]; dup {
			t.Errorf("kode ganda: %q", k.Kode)
		}
		ix[k.Kode] = k.Label
	}
	// hierarki: setiap kode non-root harus punya induk
	for _, k := range seed {
		if p := ParentKode(k.Kode); p != "" {
			if _, ok := ix[p]; !ok {
				t.Errorf("kode %q tanpa induk %q", k.Kode, p)
			}
		}
	}
	// sampel kode penting
	if ix["000"] != "UMUM" {
		t.Errorf("kode 000 = %q, harus UMUM", ix["000"])
	}
}

func TestValidKode(t *testing.T) {
	for _, ok := range []string{"000", "100.2", "000.5.1", "800.1.2.3"} {
		if !ValidKode(ok) {
			t.Errorf("%q harus valid", ok)
		}
	}
	for _, bad := range []string{"", "00", "abc", "000.", ".000", "000..1", "0000", "12"} {
		if ValidKode(bad) {
			t.Errorf("%q harus tidak valid", bad)
		}
	}
}
