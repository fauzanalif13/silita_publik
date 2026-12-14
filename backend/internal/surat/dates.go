package surat

import (
	"regexp"
	"strconv"
	"strings"
	"time"
)

// monthID memetakan nama bulan bahasa Indonesia (lengkap & singkatan) ke
// time.Month. Dipakai untuk mengurai tanggal surat yang selalu ditulis dalam
// bahasa Indonesia (mis. "27 Maret 2026").
var monthID = map[string]time.Month{
	"januari": 1, "februari": 2, "maret": 3, "april": 4, "mei": 5, "juni": 6,
	"juli": 7, "agustus": 8, "september": 9, "oktober": 10, "november": 11, "desember": 12,
	"jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7,
	"agu": 8, "agt": 8, "sep": 9, "sept": 9, "okt": 10, "nov": 11, "des": 12,
}

// dateRe menangkap tanggal berbentuk "12 Juli 2026" / "27 Maret 2026".
var dateRe = regexp.MustCompile(`(?i)(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})`)

// parseIndoDate mengurai satu string tanggal Indonesia. ok=false bila format
// tidak dikenali.
func parseIndoDate(s string) (time.Time, bool) {
	m := dateRe.FindStringSubmatch(s)
	if m == nil {
		return time.Time{}, false
	}
	return buildDate(m[1], m[2], m[3])
}

// findAllIndoDates mengembalikan seluruh tanggal pada teks sesuai urutan
// kemunculan.
func findAllIndoDates(s string) []time.Time {
	var out []time.Time
	for _, m := range dateRe.FindAllStringSubmatch(s, -1) {
		if t, ok := buildDate(m[1], m[2], m[3]); ok {
			out = append(out, t)
		}
	}
	return out
}

func buildDate(dayStr, monStr, yearStr string) (time.Time, bool) {
	day, _ := strconv.Atoi(dayStr)
	mon, ok := monthID[strings.ToLower(monStr)]
	year, _ := strconv.Atoi(yearStr)
	if !ok || day < 1 || day > 31 || year < 1900 || year > 3000 {
		return time.Time{}, false
	}
	return time.Date(year, mon, day, 0, 0, 0, 0, time.UTC), true
}
