package handler

import "testing"

// TestIsDikecualikan menjaga aturan keterbukaan informasi: berkas surat yang
// bersifat Rahasia atau berklasifikasi keamanan Terbatas/Rahasia TIDAK boleh
// bocor ke halaman publik, sementara surat biasa tetap terbuka.
func TestIsDikecualikan(t *testing.T) {
	cases := []struct {
		nama     string
		sifat    string
		keamanan string
		want     bool
	}{
		{"surat biasa", "Biasa", "Biasa/Terbuka", false},
		{"segera tetap terbuka", "Segera", "", false},
		{"sangat segera tetap terbuka", "Sangat Segera", "Biasa", false},
		{"tanpa metadata", "", "", false},
		{"sifat rahasia", "Rahasia", "", true},
		{"sifat sangat rahasia", "Sangat Rahasia", "", true},
		{"huruf kecil", "rahasia", "", true},
		{"berspasi", "  Rahasia  ", "", true},
		{"keamanan terbatas", "Biasa", "Terbatas", true},
		{"keamanan terbatas varian", "Biasa", "Terbatas/Internal", true},
		{"keamanan rahasia", "Biasa", "Rahasia", true},
		// "Terbuka" mengandung kata "terbuka", bukan "terbatas" — pastikan
		// pencocokan longgar tidak salah menandai surat terbuka.
		{"keamanan terbuka", "Biasa", "Terbuka", false},
	}
	for _, tc := range cases {
		t.Run(tc.nama, func(t *testing.T) {
			if got := isDikecualikan(tc.sifat, tc.keamanan); got != tc.want {
				t.Errorf("isDikecualikan(%q, %q) = %v, ingin %v", tc.sifat, tc.keamanan, got, tc.want)
			}
		})
	}
}
