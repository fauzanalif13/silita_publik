package karier

import (
	"testing"
	"time"
)

func TestComputeKP(t *testing.T) {
	now := time.Date(2026, 7, 16, 0, 0, 0, 0, time.UTC)
	// TMT golongan 1 April 2020 → jatuh tempo 4 tahun = 1 April 2024 (sudah lewat).
	sch, ok := ComputeKP(KPInput{Rank: "III/c", RankTMT: "01 April 2020"}, now)
	if !ok {
		t.Fatal("ComputeKP gagal padahal TMT valid")
	}
	if sch.EligibleDate != "2024-04-01" {
		t.Errorf("EligibleDate = %s, mau 2024-04-01", sch.EligibleDate)
	}
	if !sch.Overdue {
		t.Errorf("harusnya Overdue (jatuh tempo 2024)")
	}
	if sch.NextRank != "III/d" {
		t.Errorf("NextRank = %s, mau III/d", sch.NextRank)
	}

	// Belum jatuh tempo: TMT 2024 → jatuh tempo 2028.
	sch2, _ := ComputeKP(KPInput{Rank: "IV/e", RankTMT: "2024-10-01"}, now)
	if sch2.Overdue {
		t.Errorf("harusnya belum overdue")
	}
	if !sch2.AtCeiling {
		t.Errorf("IV/e harusnya pangkat puncak")
	}
	if sch2.NextDate != "2028-10-01" {
		t.Errorf("NextDate = %s, mau 2028-10-01", sch2.NextDate)
	}
}

func TestComputePensiun(t *testing.T) {
	now := time.Date(2026, 7, 16, 0, 0, 0, 0, time.UTC)
	// Lahir 15 Maret 1970, pelaksana → BUP 58 → capai 2028, TMT pensiun 1 April 2028.
	sch, ok := ComputePensiun(PensiunInput{BirthDateISO: "1970-03-15", Position: "Staf"}, now)
	if !ok {
		t.Fatal("ComputePensiun gagal")
	}
	if sch.BUPAge != 58 {
		t.Errorf("BUPAge = %d, mau 58", sch.BUPAge)
	}
	if sch.PensiunDate != "2028-04-01" {
		t.Errorf("PensiunDate = %s, mau 2028-04-01", sch.PensiunDate)
	}
	if sch.Retired {
		t.Errorf("belum pensiun di 2026")
	}

	// Camat (pejabat administrator) tetap 58; fungsional madya 60.
	if age, _ := bupFor("Penyuluh Ahli Madya", "", ""); age != 60 {
		t.Errorf("fungsional madya BUP = %d, mau 60", age)
	}
	if age, _ := bupFor("", "", "Camat"); age != 58 {
		t.Errorf("Camat BUP = %d, mau 58", age)
	}
}
