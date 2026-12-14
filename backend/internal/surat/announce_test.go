package surat

import "testing"

func TestDetectPengumuman(t *testing.T) {
	cases := []struct {
		name            string
		perihal, text   string
		hasTanggalAcara bool
		want            bool
	}{
		{"edaran tanpa tanggal", "Surat Edaran Jam Kerja Ramadan", "diberitahukan kepada seluruh pegawai", false, true},
		{"pengumuman tanpa tanggal", "Pengumuman Libur Nasional", "diumumkan kepada seluruh staf", false, true},
		{"pemberitahuan tanpa tanggal", "Pemberitahuan Pemeliharaan Jaringan", "", false, true},
		{"undangan dengan tanggal acara", "Undangan Rapat Koordinasi", "dilaksanakan pada hari Senin", true, false},
		{"edaran TETAP bukan pengumuman bila ada tanggal acara", "Surat Edaran Apel Bersama", "", true, false},
		{"surat biasa tanpa frasa pengumuman", "Permohonan Data Kepegawaian", "mohon kiranya data terlampir", false, false},
	}
	for _, c := range cases {
		if got := DetectPengumuman(c.perihal, c.text, c.hasTanggalAcara); got != c.want {
			t.Errorf("%s: DetectPengumuman = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestPengumumanContent(t *testing.T) {
	got := PengumumanContent("Libur Bersama", "005/123", "Pemkot Makassar")
	want := "Libur Bersama (Surat No. 005/123) — Pemkot Makassar"
	if got != want {
		t.Errorf("PengumumanContent = %q, want %q", got, want)
	}
	if got := PengumumanContent("", "", ""); got != "Pengumuman dari surat masuk" {
		t.Errorf("PengumumanContent kosong = %q", got)
	}
}
