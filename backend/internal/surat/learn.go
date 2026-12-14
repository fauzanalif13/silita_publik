package surat

import (
	"regexp"
	"sort"
	"strings"
)

// wordRe menangkap kata (minimal 4 huruf) sebagai kandidat kata kunci.
var wordRe = regexp.MustCompile(`[a-zA-Zà-ÿ]{4,}`)

// LearnKeywords mengekstrak kata kunci kandidat dari perihal + teks surat:
// kata >= 4 huruf, bukan stopword, diurut berdasarkan frekuensi (perihal
// diberi bobot lebih tinggi karena paling menggambarkan isi). `max` membatasi
// jumlah kata kunci yang dikembalikan. Inilah mekanisme "belajar sendiri"
// menambah kategori — tanpa AI, murni statistik frekuensi kata.
func LearnKeywords(perihal, text string, max int) []string {
	freq := map[string]int{}
	add := func(s string, weight int) {
		for _, tok := range wordRe.FindAllString(strings.ToLower(s), -1) {
			if stopwords[tok] {
				continue
			}
			freq[tok] += weight
		}
	}
	add(perihal, 3)
	add(text, 1)

	type kv struct {
		word string
		n    int
	}
	arr := make([]kv, 0, len(freq))
	for w, n := range freq {
		arr = append(arr, kv{w, n})
	}
	sort.Slice(arr, func(i, j int) bool {
		if arr[i].n != arr[j].n {
			return arr[i].n > arr[j].n
		}
		return arr[i].word < arr[j].word
	})
	out := make([]string, 0, max)
	for _, e := range arr {
		if len(out) >= max {
			break
		}
		out = append(out, e.word)
	}
	return out
}

// NormalizeKeyword membakukan kata kunci (huruf kecil, tanpa spasi tepi).
func NormalizeKeyword(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

var nonSlug = regexp.MustCompile(`[^a-z0-9]+`)

// Slugify mengubah nama kategori menjadi slug URL-aman (mis. "Surat Edaran"
// → "surat-edaran").
func Slugify(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = nonSlug.ReplaceAllString(s, "-")
	return strings.Trim(s, "-")
}
