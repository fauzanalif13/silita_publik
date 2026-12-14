package penempatan

import "testing"

// TestDeriveFromJob menguji fallback penurunan Bagian/Seksi dari jabatan saat
// work_unit hanya berupa asal penempatan (tanpa nama unit).
func TestDeriveFromJob(t *testing.T) {
	cases := []struct {
		workUnit, job           string
		wantOrigin, wantSection string
	}{
		{"KECAMATAN TAMALANREA", "Camat Tamalanrea", "Kecamatan Tamalanrea", "Pimpinan"},
		{"KECAMATAN TAMALANREA", "Sekretaris Kecamatan", "Kecamatan Tamalanrea", "Sekretariat"},
		{"KECAMATAN TAMALANREA", "Kepala Sub Bagian Umum dan Kepegawaian", "Kecamatan Tamalanrea", "Sub Bagian Umum dan Kepegawaian"},
		{"KECAMATAN TAMALANREA", "Kasubag Perencanaan dan Keuangan", "Kecamatan Tamalanrea", "Sub Bagian Perencanaan dan Keuangan"},
		{"KECAMATAN TAMALANREA", "Kepala Seksi Pemerintahan", "Kecamatan Tamalanrea", "Seksi Pemerintahan"},
		{"KECAMATAN TAMALANREA", "Kasi Ketentraman dan Ketertiban Umum", "Kecamatan Tamalanrea", "Seksi Ketentraman dan Ketertiban Umum"},
		{"KECAMATAN TAMALANREA", "Staf Seksi Pemberdayaan Masyarakat", "Kecamatan Tamalanrea", "Seksi Pemberdayaan Masyarakat dan Kesejahteraan Sosial"},
		{"KECAMATAN TAMALANREA", "Kasi Perekonomian dan Pembangunan", "Kecamatan Tamalanrea", "Seksi Perekonomian dan Pembangunan"},
		{"KELURAHAN TAMALANREA JAYA", "Lurah Tamalanrea Jaya", "Kelurahan Tamalanrea Jaya", "Pimpinan"},
		{"KELURAHAN BIRA", "Sekretaris Kelurahan", "Kelurahan Bira", "Sekretariat"},
		{"KELURAHAN KAPASA RAYA", "Staf", "Kelurahan Kapasa Raya", "Staf / Umum"},
		// Tamalanrea Indah harus tidak tertukar dengan Tamalanrea
		{"KELURAHAN TAMALANREA INDAH", "Kasi Pelayanan Umum", "Kelurahan Tamalanrea Indah", "Seksi Pelayanan Umum"},
		{"", "Operator Komputer", "Kecamatan Tamalanrea", "Staf / Umum"},
	}
	for _, c := range cases {
		o, s := Derive(c.workUnit, c.job)
		if o != c.wantOrigin || s != c.wantSection {
			t.Errorf("Derive(%q, %q) = (%q, %q); want (%q, %q)",
				c.workUnit, c.job, o, s, c.wantOrigin, c.wantSection)
		}
	}
}

// TestDeriveFromWorkUnit menguji sumber kebenaran utama: Bagian/Seksi diambil
// dari segmen depan work_unit (persis format data kepegawaian), dengan ekor
// penanda induk ("…, Sekretariat Kecamatan" / "…, Kelurahan X") dibuang.
func TestDeriveFromWorkUnit(t *testing.T) {
	cases := []struct {
		workUnit, job           string
		wantOrigin, wantSection string
	}{
		{"Sub Bagian Umum Dan Kepegawaian, Sekretariat Kecamatan", "Analis", "Kecamatan Tamalanrea", "Sub Bagian Umum dan Kepegawaian"},
		{"Sub Bagian Perencanaan Dan Keuangan, Sekretariat Kecamatan", "Bendahara", "Kecamatan Tamalanrea", "Sub Bagian Perencanaan dan Keuangan"},
		{"Sekretariat Kecamatan", "Staf", "Kecamatan Tamalanrea", "Sekretariat"},
		{"Seksi Pemerintahan", "Staf", "Kecamatan Tamalanrea", "Seksi Pemerintahan"},
		{"Seksi Pengelolaan Kebersihan Dan Pertamanan,", "Petugas", "Kecamatan Tamalanrea", "Seksi Pengelolaan Kebersihan dan Pertamanan"},
		{"Seksi Pemberdayaan Masyarakat Dan Kesejahteraan Sosial", "Staf", "Kecamatan Tamalanrea", "Seksi Pemberdayaan Masyarakat dan Kesejahteraan Sosial"},
		// Kelurahan: nama seksi mengandung koma di dalamnya; ekor kelurahan dibuang.
		{"Seksi Pemberdayaan Masyarakat, Pembangunan dan Sosial, Kelurahan Tamalanrea", "Staf", "Kelurahan Tamalanrea", "Seksi Pemberdayaan Masyarakat, Pembangunan dan Sosial"},
		{"Seksi Pemerintahan, Ketentraman dan Ketertiban Umum, Kelurahan Buntusu", "Staf", "Kelurahan Buntusu", "Seksi Pemerintahan, Ketentraman dan Ketertiban Umum"},
		{"Sekretariat Kelurahan, Kelurahan Bira", "Staf", "Kelurahan Bira", "Sekretariat Kelurahan"},
		{"Seksi Pengelolaan Kebersihan Dan Pertamanan, Kelurahan Kapasa", "Petugas", "Kelurahan Kapasa", "Seksi Pengelolaan Kebersihan dan Pertamanan"},
		// work_unit hanya kelurahan → fallback jabatan.
		{"Kelurahan Tamalanrea Indah", "Lurah", "Kelurahan Tamalanrea Indah", "Pimpinan"},
	}
	for _, c := range cases {
		o, s := Derive(c.workUnit, c.job)
		if o != c.wantOrigin || s != c.wantSection {
			t.Errorf("Derive(%q, %q) = (%q, %q); want (%q, %q)",
				c.workUnit, c.job, o, s, c.wantOrigin, c.wantSection)
		}
	}
}
