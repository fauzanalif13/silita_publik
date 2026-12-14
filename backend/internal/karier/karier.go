// Package karier memuat logika murni pengingat karier PNS di luar KGB:
//   - Kenaikan Pangkat (KP) reguler — siklus 4 tahun masa kerja golongan.
//   - Batas Usia Pensiun (BUP) — usia pensiun sesuai jenis jabatan.
//
// Dipisah dari handler agar mudah diuji & dipakai ulang (pengingat, notifikasi).
//
// Dasar hukum (riset per Juli 2026):
//   - UU No. 20 Tahun 2023 tentang Aparatur Sipil Negara (a.l. Pasal 55 — BUP).
//   - PP No. 11 Tahun 2017 jo. PP No. 17 Tahun 2020 tentang Manajemen PNS.
//   - Peraturan BKN No. 4 Tahun 2025 tentang Periodisasi Kenaikan Pangkat PNS —
//     KP ditetapkan 12 periode/tahun (tiap tanggal 1 setiap bulan), berlaku
//     1 Oktober 2025 (menggantikan Perban BKN No. 4 Tahun 2023 yang menetapkan
//     6 periode: 1 Feb, Apr, Jun, Agu, Okt, Des).
package karier

import (
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/kgb"
)

// KPPeriodYears adalah siklus Kenaikan Pangkat reguler (tahun).
const KPPeriodYears = 4

var legalKP = []string{
	"UU No. 20 Tahun 2023 tentang Aparatur Sipil Negara",
	"PP No. 11 Tahun 2017 jo. PP No. 17 Tahun 2020 tentang Manajemen PNS",
	"Peraturan BKN No. 4 Tahun 2025 — Periodisasi KP (12 periode/tahun, tiap tanggal 1 setiap bulan)",
}

var legalBUP = []string{
	"UU No. 20 Tahun 2023 tentang ASN, Pasal 55 (Batas Usia Pensiun)",
	"PP No. 11 Tahun 2017 jo. PP No. 17 Tahun 2020 tentang Manajemen PNS",
}

// ---------------------------------------------------------------------------
// Kenaikan Pangkat (KP) reguler
// ---------------------------------------------------------------------------

// KPInput adalah data minimum untuk memperkirakan jadwal KP reguler.
type KPInput struct {
	EmployeeStatus string
	Rank           string // golongan, mis. "III/c"
	RankTMT        string // TMT golongan (dasar hitung 4 tahun)
	JobTitle       string
}

// KPSchedule adalah hasil perkiraan jadwal KP reguler.
type KPSchedule struct {
	PeriodYears  int      `json:"period_years"`
	AnchorDate   string   `json:"anchor_date"`   // TMT golongan (ISO)
	Estimated    bool     `json:"estimated"`     // selalu true (perkiraan)
	EligibleDate string   `json:"eligible_date"` // tercapai 4 tahun MKG (ISO)
	NextDate     string   `json:"next_date"`     // periode KP berikutnya (tgl 1)
	DaysUntil    int      `json:"days_until"`
	Overdue      bool     `json:"overdue"`
	CurrentRank  string   `json:"current_rank,omitempty"`
	NextRank     string   `json:"next_rank,omitempty"`
	AtCeiling    bool     `json:"at_ceiling"` // sudah pangkat puncak (IV/e)
	Upcoming     []string `json:"upcoming"`
	Requirements []string `json:"requirements"`
	LegalBasis   []string `json:"legal_basis"`
	Notes        []string `json:"notes"`
}

// firstOfMonthOnOrAfter mengembalikan tanggal 1 pada bulan >= t (periode KP
// berlaku tiap tanggal 1). Bila t sudah tanggal 1, dikembalikan apa adanya.
func firstOfMonthOnOrAfter(t time.Time) time.Time {
	first := time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, t.Location())
	if t.Day() == 1 {
		return first
	}
	return first.AddDate(0, 1, 0)
}

// ComputeKP memperkirakan jadwal Kenaikan Pangkat reguler dari TMT golongan.
func ComputeKP(in KPInput, now time.Time) (*KPSchedule, bool) {
	now = now.Truncate(24 * time.Hour)
	anchor, ok := kgb.ParseTMT(in.RankTMT)
	if !ok {
		return nil, false
	}

	// Cari siklus 4 tahunan berikutnya yang jatuh tempo pada/sesudah kini.
	eligible := anchor.AddDate(KPPeriodYears, 0, 0)
	overdue := eligible.Before(now)
	nextEligible := eligible
	for nextEligible.Before(now) {
		nextEligible = nextEligible.AddDate(KPPeriodYears, 0, 0)
	}

	// NextDate = periode KP (tanggal 1) pada/sesudah tanggal jatuh tempo 4 tahun.
	// Bila sudah lewat, tetap tampilkan tanggal jatuh tempo asli (ditandai Overdue).
	next := firstOfMonthOnOrAfter(eligible)

	upcoming := make([]string, 0, 3)
	e := eligible
	if overdue {
		e = nextEligible
	}
	for i := 0; i < 3; i++ {
		upcoming = append(upcoming, firstOfMonthOnOrAfter(e).Format("2006-01-02"))
		e = e.AddDate(KPPeriodYears, 0, 0)
	}

	nextRank, ceiling := nextGolongan(in.Rank)

	sch := &KPSchedule{
		PeriodYears:  KPPeriodYears,
		AnchorDate:   anchor.Format("2006-01-02"),
		Estimated:    true,
		EligibleDate: eligible.Format("2006-01-02"),
		NextDate:     next.Format("2006-01-02"),
		DaysUntil:    int(next.Sub(now).Hours() / 24),
		Overdue:      overdue,
		CurrentRank:  strings.TrimSpace(in.Rank),
		NextRank:     nextRank,
		AtCeiling:    ceiling,
		Upcoming:     upcoming,
		Requirements: []string{
			"Sekurang-kurangnya 4 tahun dalam pangkat terakhir (KP reguler).",
			"Predikat kinerja paling rendah \"Baik\" dalam 2 tahun terakhir.",
			"Belum mencapai pangkat puncak sesuai jenjang pendidikan/jabatan.",
			"Tidak sedang menjalani hukuman disiplin / pemberhentian sementara.",
		},
		LegalBasis: legalKP,
		Notes: []string{
			"Jadwal ini PERKIRAAN dari TMT Golongan (siklus 4 tahun). Verifikasi ke SK & data BKN/SIASN.",
			"Sejak 1 Oktober 2025 (Perban BKN 4/2025) KP berlaku 12 periode/tahun — setiap tanggal 1.",
		},
	}
	if ceiling {
		sch.Notes = append(sch.Notes, "Pegawai diperkirakan sudah pada pangkat puncak (IV/e) — KP reguler tidak berlaku.")
	}
	return sch, true
}

// golonganLadder adalah urutan pangkat/golongan PNS dari terendah ke tertinggi.
var golonganLadder = []string{
	"I/a", "I/b", "I/c", "I/d",
	"II/a", "II/b", "II/c", "II/d",
	"III/a", "III/b", "III/c", "III/d",
	"IV/a", "IV/b", "IV/c", "IV/d", "IV/e",
}

// nextGolongan mengembalikan golongan berikutnya + apakah sudah puncak (IV/e).
// Perbandingan tak peka huruf besar/kecil & mengabaikan spasi ("iii / c" cocok).
func nextGolongan(rank string) (next string, ceiling bool) {
	r := strings.ReplaceAll(strings.TrimSpace(rank), " ", "")
	for i, g := range golonganLadder {
		if strings.EqualFold(g, r) {
			if i == len(golonganLadder)-1 {
				return "", true
			}
			return golonganLadder[i+1], false
		}
	}
	return "", false // tak dikenal → tidak menebak
}

// ---------------------------------------------------------------------------
// Batas Usia Pensiun (BUP)
// ---------------------------------------------------------------------------

// PensiunInput adalah data minimum untuk menghitung BUP.
type PensiunInput struct {
	BirthDateISO   string
	BirthDate      string
	JobTitle       string
	Eselon         string
	Position       string
	EmployeeStatus string
}

// PensiunSchedule adalah hasil perhitungan BUP.
type PensiunSchedule struct {
	BUPAge      int      `json:"bup_age"`
	Category    string   `json:"category"` // dasar penentuan usia BUP
	BirthDate   string   `json:"birth_date"`
	PensiunDate string   `json:"pensiun_date"` // TMT pensiun (ISO)
	AgeNow      int      `json:"age_now"`
	DaysUntil   int      `json:"days_until"`
	MonthsUntil int      `json:"months_until"`
	Retired     bool     `json:"retired"`
	LegalBasis  []string `json:"legal_basis"`
	Notes       []string `json:"notes"`
}

// bupFor menentukan usia BUP + kategori dari jabatan/eselon.
func bupFor(jobTitle, eselon, position string) (int, string) {
	t := strings.ToLower(strings.Join([]string{jobTitle, eselon, position}, " "))
	switch {
	case strings.Contains(t, "ahli utama"):
		return 65, "Pejabat Fungsional Ahli Utama"
	case strings.Contains(t, "dosen"):
		return 65, "Dosen"
	case strings.Contains(t, "guru besar"), strings.Contains(t, "profesor"):
		return 65, "Guru Besar"
	case strings.Contains(t, "guru"):
		return 60, "Guru"
	case strings.Contains(t, "madya"):
		return 60, "Pejabat Fungsional Madya"
	case strings.Contains(t, "pimpinan tinggi"),
		strings.Contains(t, "kepala dinas"), strings.Contains(t, "sekretaris daerah"),
		strings.Contains(t, "eselon i"), strings.Contains(t, "eselon ii"):
		return 60, "Pejabat Pimpinan Tinggi"
	default:
		// Pejabat Administrasi (administrator/pengawas/pelaksana) & Fungsional
		// Ahli Pertama/Muda/Keterampilan — dominan di kecamatan.
		return 58, "Pejabat Administrasi / Fungsional Ahli Pertama-Muda"
	}
}

// ComputePensiun menghitung BUP dari tanggal lahir & jenis jabatan.
func ComputePensiun(in PensiunInput, now time.Time) (*PensiunSchedule, bool) {
	now = now.Truncate(24 * time.Hour)
	birth, ok := parseBirth(in.BirthDateISO, in.BirthDate)
	if !ok {
		return nil, false
	}
	age, category := bupFor(in.JobTitle, in.Eselon, in.Position)

	// TMT pensiun = tanggal 1 bulan BERIKUTNYA setelah bulan pegawai mencapai
	// usia BUP (praktik umum: berhenti akhir bulan, TMT pensiun tanggal 1).
	reach := time.Date(birth.Year()+age, birth.Month(), 1, 0, 0, 0, 0, now.Location())
	pensiun := reach.AddDate(0, 1, 0)

	ageNow := now.Year() - birth.Year()
	if now.YearDay() < birth.YearDay() {
		ageNow--
	}

	days := int(pensiun.Sub(now).Hours() / 24)
	sch := &PensiunSchedule{
		BUPAge:      age,
		Category:    category,
		BirthDate:   birth.Format("2006-01-02"),
		PensiunDate: pensiun.Format("2006-01-02"),
		AgeNow:      ageNow,
		DaysUntil:   days,
		MonthsUntil: days / 30,
		Retired:     !pensiun.After(now),
		LegalBasis:  legalBUP,
		Notes: []string{
			"BUP ditentukan dari jenis jabatan (UU 20/2023 Pasal 55). Verifikasi jabatan terakhir pegawai.",
			"Berkas usul pensiun sebaiknya disiapkan ± 1 tahun sebelum TMT pensiun.",
		},
	}
	return sch, true
}

// parseBirth membaca tanggal lahir dari ISO (diutamakan) atau format bebas.
func parseBirth(iso, free string) (time.Time, bool) {
	if strings.TrimSpace(iso) != "" {
		if t, err := time.Parse("2006-01-02", strings.TrimSpace(iso)); err == nil {
			return t, true
		}
	}
	return kgb.ParseTMT(free)
}
