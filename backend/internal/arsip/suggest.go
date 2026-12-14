package arsip

import (
	"regexp"
	"strings"
)

// tokenRe menangkap kata berhuruf ≥4 untuk pencocokan label klasifikasi.
var tokenRe = regexp.MustCompile(`[a-zà-ÿ]{4,}`)

// stopSuggest: kata umum surat dinas yang tidak membedakan klasifikasi.
var stopSuggest = map[string]bool{
	"yang": true, "untuk": true, "dengan": true, "dalam": true, "pada": true,
	"antara": true, "lain": true, "atau": true, "dari": true, "kepada": true,
	"surat": true, "tahun": true, "nomor": true, "tanggal": true, "kota": true,
	"pemerintah": true, "kecamatan": true, "kelurahan": true, "makassar": true,
	"daerah": true, "kegiatan": true, "pelaksanaan": true,
}

func suggestTokens(text string) map[string]bool {
	set := map[string]bool{}
	for _, t := range tokenRe.FindAllString(strings.ToLower(text), -1) {
		if !stopSuggest[t] {
			set[t] = true
		}
	}
	return set
}

// SuggestKlasifikasi menebak kode klasifikasi arsip yang paling cocok untuk
// sebuah teks surat (perihal + isi ringkas) dengan mencocokkan kata pada
// label kode (murni pola — tanpa AI/LLM). Mengembalikan kode kosong bila
// tidak ada kandidat yang cukup meyakinkan.
//
// Skoring: jumlah kata label yang muncul pada teks; seri (tie) dimenangkan
// kode berlevel lebih dalam (lebih spesifik) lalu rasio kecocokan label.
func SuggestKlasifikasi(text string, codes []KodeKlasifikasi) (string, int) {
	tokens := suggestTokens(text)
	if len(tokens) == 0 {
		return "", 0
	}

	bestKode := ""
	bestScore := 0
	bestLevel := 0
	bestRatio := 0.0
	for _, k := range codes {
		lv := LevelKode(k.Kode)
		if lv < 2 {
			continue // kode level-1 terlalu umum untuk disarankan
		}
		labelToks := tokenRe.FindAllString(strings.ToLower(k.Label), -1)
		if len(labelToks) == 0 {
			continue
		}
		score := 0
		uniq := map[string]bool{}
		for _, lt := range labelToks {
			if stopSuggest[lt] || uniq[lt] {
				continue
			}
			uniq[lt] = true
			if tokens[lt] {
				score++
			}
		}
		if score == 0 {
			continue
		}
		ratio := float64(score) / float64(len(uniq))
		better := score > bestScore ||
			(score == bestScore && lv > bestLevel) ||
			(score == bestScore && lv == bestLevel && ratio > bestRatio)
		if better {
			bestKode, bestScore, bestLevel, bestRatio = k.Kode, score, lv, ratio
		}
	}
	// Ambang: minimal 2 kata cocok, atau 1 kata dengan rasio label tinggi.
	if bestScore >= 2 || (bestScore == 1 && bestRatio >= 0.5) {
		return bestKode, bestScore
	}
	return "", 0
}
