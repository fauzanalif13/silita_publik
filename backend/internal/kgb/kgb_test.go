package kgb

import (
	"testing"
	"time"
)

func date(s string) time.Time {
	t, _ := time.Parse("2006-01-02", s)
	return t
}

func TestParseTMT(t *testing.T) {
	cases := map[string]bool{
		"01 April 2020": true,
		"2024-04-01":    true,
		"01 Maret 2020": true, // bulan Indonesia
		"":              false,
		"tidak jelas":   false,
	}
	for in, want := range cases {
		if _, ok := ParseTMT(in); ok != want {
			t.Errorf("ParseTMT(%q) ok=%v, want %v", in, ok, want)
		}
	}
}

// PNS dengan TMT KGB terakhir tercatat → jadwal = TMT + 2 tahun.
func TestComputePNSWithLastKGB(t *testing.T) {
	sch, err := Compute(Input{
		EmployeeStatus: "PNS",
		KGBLastTMT:     "2025-04-01",
		EmployeeTMT:    "01 January 1996",
	}, date("2026-07-12"))
	if err != nil {
		t.Fatal(err)
	}
	if sch.NextDate != "2027-04-01" {
		t.Errorf("NextDate = %s, want 2027-04-01", sch.NextDate)
	}
	if sch.Estimated || sch.Overdue {
		t.Errorf("Estimated=%v Overdue=%v, want false/false", sch.Estimated, sch.Overdue)
	}
}

// TMT KGB terakhir sudah lewat 2 tahun → overdue & jadwal maju ke siklus berikut.
func TestComputeOverdue(t *testing.T) {
	sch, err := Compute(Input{EmployeeStatus: "PNS", KGBLastTMT: "2022-04-01"}, date("2026-07-12"))
	if err != nil {
		t.Fatal(err)
	}
	if !sch.Overdue || sch.OverdueDate != "2024-04-01" {
		t.Errorf("Overdue=%v OverdueDate=%s, want true/2024-04-01", sch.Overdue, sch.OverdueDate)
	}
	if sch.NextDate != "2028-04-01" {
		t.Errorf("NextDate = %s, want 2028-04-01", sch.NextDate)
	}
}

// Tanpa TMT KGB → estimasi siklus 2 tahunan dari TMT Pegawai.
func TestComputeEstimatedFromEmployeeTMT(t *testing.T) {
	sch, err := Compute(Input{EmployeeStatus: "PNS", EmployeeTMT: "01 January 1996"}, date("2026-07-12"))
	if err != nil {
		t.Fatal(err)
	}
	if !sch.Estimated || sch.AnchorSource != SourceEmployeeTMT {
		t.Errorf("Estimated=%v Source=%s", sch.Estimated, sch.AnchorSource)
	}
	// 1996 + 2k tahun → tanggal genap berikutnya setelah 2026-07-12 = 2028-01-01
	if sch.NextDate != "2028-01-01" {
		t.Errorf("NextDate = %s, want 2028-01-01", sch.NextDate)
	}
}

// PPPK golongan V belum pernah KGB → siklus pertama 1 tahun.
func TestComputePPPKGolV(t *testing.T) {
	sch, err := Compute(Input{
		EmployeeStatus: "PPPK", Rank: "V", EmployeeTMT: "2026-03-01",
	}, date("2026-07-12"))
	if err != nil {
		t.Fatal(err)
	}
	if sch.NextDate != "2027-03-01" {
		t.Errorf("NextDate = %s, want 2027-03-01", sch.NextDate)
	}
	if sch.Status != "PPPK" {
		t.Errorf("Status = %s, want PPPK", sch.Status)
	}
}

func TestComputeNoAnchor(t *testing.T) {
	if _, err := Compute(Input{EmployeeStatus: "PNS"}, date("2026-07-12")); err == nil {
		t.Error("expected ErrNoAnchor")
	}
}
