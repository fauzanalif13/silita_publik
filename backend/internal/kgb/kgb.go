// Package kgb memuat logika murni perhitungan jadwal Kenaikan Gaji Berkala
// (KGB) bagi PNS & PPPK. Dipisah dari handler agar mudah diuji dan dipakai
// ulang (mis. untuk pengingat otomatis di masa depan).
//
// Dasar aturan:
//   - PNS  : PP No. 7 Tahun 1977 (Pasal 11) tentang Peraturan Gaji PNS beserta
//     perubahannya (terakhir PP No. 5 Tahun 2024) — KGB diberikan setiap
//     mencapai masa kerja golongan (MKG) 2 tahun, dengan penilaian
//     pelaksanaan pekerjaan rata-rata minimal "Cukup" (praktik saat ini:
//     predikat kinerja minimal "Baik").
//   - PPPK : PermenPANRB No. 7 Tahun 2023 — KGB diberikan bagi PPPK dengan
//     masa perjanjian kerja lebih dari 2 tahun dan predikat kinerja tahunan
//     paling rendah "Baik". Khusus golongan V, KGB pertama diberikan setelah
//     1 tahun MKG.
package kgb

import (
	"errors"
	"strings"
	"time"
)

// PeriodYears adalah siklus KGB reguler (tahun).
const PeriodYears = 2

// Sumber tanggal jangkar (anchor) perhitungan.
const (
	SourceKGBLast     = "kgb_last"     // TMT KGB terakhir (paling akurat)
	SourceEmployeeTMT = "employee_tmt" // estimasi dari TMT Pegawai
	SourceRankTMT     = "rank_tmt"     // estimasi dari TMT Golongan
)

// ErrNoAnchor dikembalikan bila tidak ada satu pun tanggal TMT yang bisa
// dipakai sebagai dasar perhitungan.
var ErrNoAnchor = errors.New("data TMT belum lengkap untuk menghitung jadwal KGB")

// Input adalah data minimum yang dibutuhkan perhitungan KGB.
type Input struct {
	EmployeeStatus string // "PNS" / "PPPK"
	Rank           string // golongan, mis. "IV/a" (PNS) atau "V", "IX" (PPPK)
	KGBLastTMT     string // TMT KGB terakhir (boleh kosong)
	EmployeeTMT    string // TMT Pegawai
	RankTMT        string // TMT Golongan
}

// Schedule adalah hasil perhitungan jadwal KGB siap tampil.
type Schedule struct {
	Status       string   `json:"status"`        // PNS / PPPK / lainnya
	PeriodYears  int      `json:"period_years"`  // siklus (2 tahun)
	AnchorDate   string   `json:"anchor_date"`   // ISO — dasar hitung
	AnchorSource string   `json:"anchor_source"` // kgb_last | employee_tmt | rank_tmt
	Estimated    bool     `json:"estimated"`     // true bila bukan dari TMT KGB resmi
	NextDate     string   `json:"next_date"`     // ISO — KGB berikutnya
	DaysUntil    int      `json:"days_until"`    // hari menuju NextDate
	Overdue      bool     `json:"overdue"`       // jadwal seharusnya sudah lewat
	OverdueDate  string   `json:"overdue_date,omitempty"`
	Upcoming     []string `json:"upcoming"` // 3 jadwal berikutnya (ISO)
	Requirements []string `json:"requirements"`
	LegalBasis   []string `json:"legal_basis"`
	Notes        []string `json:"notes"`
}

// tmtLayouts adalah format tanggal yang dikenal pada data TMT SILITA.
var tmtLayouts = []string{
	"02 January 2006", // format impor spreadsheet ("01 April 2020")
	"2006-01-02",      // ISO
	"02-01-2006",
	"02/01/2006",
	"2 January 2006",
}

// bulanIndonesia memetakan nama bulan Indonesia → Inggris agar input seperti
// "01 Maret 2020" tetap terbaca.
var bulanIndonesia = strings.NewReplacer(
	"Januari", "January", "Februari", "February", "Maret", "March",
	"Mei", "May", "Juni", "June", "Juli", "July", "Agustus", "August",
	"Oktober", "October", "Desember", "December",
	"januari", "January", "februari", "February", "maret", "March",
	"mei", "May", "juni", "June", "juli", "July", "agustus", "August",
	"oktober", "October", "desember", "December",
)

// ParseTMT mencoba membaca tanggal TMT dalam berbagai format yang dikenal.
func ParseTMT(s string) (time.Time, bool) {
	s = strings.TrimSpace(bulanIndonesia.Replace(s))
	if s == "" {
		return time.Time{}, false
	}
	for _, layout := range tmtLayouts {
		if t, err := time.Parse(layout, s); err == nil {
			return t, true
		}
	}
	return time.Time{}, false
}

// isPPPK mendeteksi status PPPK dari string status pegawai.
func isPPPK(status string) bool {
	return strings.Contains(strings.ToUpper(status), "PPPK") ||
		strings.Contains(strings.ToUpper(status), "P3K")
}

// isGolonganVPPPK mendeteksi golongan V PPPK (KGB pertama cukup 1 tahun MKG).
func isGolonganVPPPK(rank string) bool {
	r := strings.TrimSpace(strings.ToUpper(rank))
	return r == "V" || r == "5" || strings.HasPrefix(r, "V ")
}

// Compute menghitung jadwal KGB dari data profil pegawai.
func Compute(in Input, now time.Time) (*Schedule, error) {
	now = now.Truncate(24 * time.Hour)

	// 1) Tentukan tanggal jangkar (anchor) — urutan prioritas akurasi.
	var (
		anchor time.Time
		source string
	)
	if t, ok := ParseTMT(in.KGBLastTMT); ok {
		anchor, source = t, SourceKGBLast
	} else if t, ok := ParseTMT(in.EmployeeTMT); ok {
		anchor, source = t, SourceEmployeeTMT
	} else if t, ok := ParseTMT(in.RankTMT); ok {
		anchor, source = t, SourceRankTMT
	} else {
		return nil, ErrNoAnchor
	}

	pppk := isPPPK(in.EmployeeStatus)
	status := "PNS"
	if pppk {
		status = "PPPK"
	} else if s := strings.TrimSpace(in.EmployeeStatus); s != "" && !strings.Contains(strings.ToUpper(s), "PNS") {
		status = s
	}

	// 2) Periode pertama: umumnya 2 tahun; khusus PPPK golongan V yang belum
	//    pernah KGB, jadwal pertamanya 1 tahun sejak TMT.
	firstPeriod := PeriodYears
	if pppk && source != SourceKGBLast && isGolonganVPPPK(in.Rank) {
		firstPeriod = 1
	}

	// 3) Cari jadwal KGB berikutnya: maju per siklus dari anchor hingga
	//    melewati hari ini. Bila jadwal pertama sudah lewat namun TMT KGB
	//    terakhir yang tercatat lebih lama dari itu → tandai "overdue" agar
	//    pegawai/pengelola menindaklanjuti usul KGB.
	next := anchor.AddDate(firstPeriod, 0, 0)
	overdue := false
	overdueDate := ""
	if source == SourceKGBLast && !next.After(now) {
		overdue = true
		overdueDate = next.Format("2006-01-02")
	}
	for !next.After(now) {
		next = next.AddDate(PeriodYears, 0, 0)
	}

	upcoming := []string{
		next.Format("2006-01-02"),
		next.AddDate(PeriodYears, 0, 0).Format("2006-01-02"),
		next.AddDate(2*PeriodYears, 0, 0).Format("2006-01-02"),
	}

	sch := &Schedule{
		Status:       status,
		PeriodYears:  PeriodYears,
		AnchorDate:   anchor.Format("2006-01-02"),
		AnchorSource: source,
		Estimated:    source != SourceKGBLast,
		NextDate:     next.Format("2006-01-02"),
		DaysUntil:    int(next.Sub(now).Hours() / 24),
		Overdue:      overdue,
		OverdueDate:  overdueDate,
		Upcoming:     upcoming,
	}

	// 4) Syarat & dasar hukum sesuai status kepegawaian.
	if pppk {
		sch.Requirements = []string{
			"Telah mencapai masa kerja golongan (MKG) 2 tahun sejak KGB terakhir / TMT.",
			"Memiliki masa perjanjian kerja lebih dari 2 tahun.",
			"Predikat kinerja tahunan paling rendah bernilai \"Baik\".",
		}
		sch.LegalBasis = []string{
			"PermenPANRB No. 7 Tahun 2023 tentang Kenaikan Gaji Berkala dan Kenaikan Gaji Istimewa bagi PPPK",
			"Perpres No. 11 Tahun 2024 tentang Gaji dan Tunjangan PPPK",
		}
		sch.Notes = append(sch.Notes,
			"Khusus PPPK golongan V, KGB pertama diberikan setelah mencapai 1 tahun MKG.")
	} else {
		sch.Requirements = []string{
			"Telah mencapai masa kerja golongan (MKG) 2 tahun sejak KGB terakhir / TMT golongan.",
			"Penilaian pelaksanaan pekerjaan rata-rata sekurang-kurangnya \"Cukup\" (praktik saat ini: predikat kinerja minimal \"Baik\").",
		}
		sch.LegalBasis = []string{
			"PP No. 7 Tahun 1977 (Pasal 11) tentang Peraturan Gaji PNS beserta perubahannya",
			"PP No. 5 Tahun 2024 tentang perubahan gaji PNS (tabel gaji terbaru)",
		}
	}

	if sch.Estimated {
		label := "TMT Pegawai"
		if source == SourceRankTMT {
			label = "TMT Golongan"
		}
		sch.Notes = append(sch.Notes,
			"Jadwal bersifat ESTIMASI (dihitung dari "+label+" dengan siklus 2 tahunan) karena TMT KGB terakhir belum tercatat. Hubungi pengelola kepegawaian untuk mencatat TMT KGB sesuai SK terakhir agar akurat.")
	}
	if overdue {
		sch.Notes = append(sch.Notes,
			"Jadwal KGB berdasarkan TMT KGB terakhir seharusnya jatuh pada "+overdueDate+" — segera tindak lanjuti usul KGB bila belum diproses.")
	}
	sch.Notes = append(sch.Notes,
		"KGB tidak otomatis cair — tetap memerlukan SK/usul KGB yang diproses pengelola kepegawaian & BKPSDMD Kota Makassar.")

	return sch, nil
}
