package surat

import "strings"

// KategoriKeywords adalah representasi ringan sebuah kategori beserta kata
// kuncinya untuk klasifikasi. Handler memetakan model DB ke tipe ini agar
// paket parser tetap bebas dari ketergantungan database.
type KategoriKeywords struct {
	ID       uint
	Keywords []WeightedKeyword
}

// WeightedKeyword adalah kata kunci beserta bobotnya.
type WeightedKeyword struct {
	Word   string
	Weight int
}

// Classify memilih kategori dengan skor tertinggi berdasarkan kecocokan kata
// kunci pada teks surat. Mengembalikan (kategoriID, skor); id=0 & skor=0 bila
// tidak ada kata kunci yang cocok. Murni pencocokan pola — tanpa AI/LLM.
func Classify(text string, cats []KategoriKeywords) (uint, int) {
	low := strings.ToLower(text)
	tokens := tokenSet(low)

	var bestID uint
	bestScore := 0
	for _, c := range cats {
		score := 0
		for _, kw := range c.Keywords {
			w := strings.ToLower(strings.TrimSpace(kw.Word))
			if w == "" {
				continue
			}
			weight := kw.Weight
			if weight <= 0 {
				weight = 1
			}
			if strings.Contains(w, " ") {
				// frasa: cocokkan sebagai substring
				score += strings.Count(low, w) * weight
			} else if tokens[w] {
				score += weight
			}
		}
		if score > bestScore {
			bestScore = score
			bestID = c.ID
		}
	}
	return bestID, bestScore
}

// tokenSet memecah teks menjadi himpunan token kata (huruf/angka).
func tokenSet(low string) map[string]bool {
	set := map[string]bool{}
	for _, tok := range wordRe.FindAllString(low, -1) {
		set[tok] = true
	}
	return set
}
