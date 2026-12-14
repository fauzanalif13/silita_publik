package model

// ============================================================================
// TAKSONOMI BERITA — wilayah & rasio gambar
// ----------------------------------------------------------------------------
// Berkas ini adalah SATU-SATUNYA sumber kebenaran untuk daftar wilayah dan
// rasio gambar berita di sisi SILITA. Salinan identik ada di backend publik
// (tamalanreakec_web: internal/model/news_taxonomy.go) karena keduanya membaca
// tabel `news` yang sama. Bila daftar di sini berubah, perbarui juga:
//   - tamalanreakec_web/backend/internal/model/news_taxonomy.go
//   - silita/frontend/src/types/website.ts        (NEWS_REGIONS, NEWS_ASPECT_RATIOS)
//   - tamalanreakec_web/frontend/src/lib/newsTaxonomy.ts
// ============================================================================

// NewsRegion mendeskripsikan satu wilayah yang dapat dikaitkan ke berita.
type NewsRegion struct {
	// Slug dipakai sebagai nilai tersimpan di kolom `regions` dan sebagai
	// parameter filter di website publik. Selaras dengan slug halaman
	// /kelurahan/[slug] agar bisa saling tautan.
	Slug string `json:"slug"`
	// Label ditampilkan ke pengguna (admin CMS & pengunjung website).
	Label string `json:"label"`
	// Kind membedakan tingkat wilayah: "kecamatan" atau "kelurahan".
	Kind string `json:"kind"`
}

// Tingkat wilayah.
const (
	RegionKindKecamatan = "kecamatan"
	RegionKindKelurahan = "kelurahan"
)

// NewsRegions adalah daftar resmi wilayah Kecamatan Tamalanrea:
// 1 kecamatan + 8 kelurahan. Urutan di sini menentukan urutan tampil di CMS
// maupun pada filter website publik.
var NewsRegions = []NewsRegion{
	{Slug: "kecamatan-tamalanrea", Label: "Kecamatan Tamalanrea", Kind: RegionKindKecamatan},
	{Slug: "tamalanrea", Label: "Kelurahan Tamalanrea", Kind: RegionKindKelurahan},
	{Slug: "tamalanrea-indah", Label: "Kelurahan Tamalanrea Indah", Kind: RegionKindKelurahan},
	{Slug: "tamalanrea-jaya", Label: "Kelurahan Tamalanrea Jaya", Kind: RegionKindKelurahan},
	{Slug: "buntusu", Label: "Kelurahan Buntusu", Kind: RegionKindKelurahan},
	{Slug: "kapasa", Label: "Kelurahan Kapasa", Kind: RegionKindKelurahan},
	{Slug: "kapasa-raya", Label: "Kelurahan Kapasa Raya", Kind: RegionKindKelurahan},
	{Slug: "bira", Label: "Kelurahan Bira", Kind: RegionKindKelurahan},
	{Slug: "parangloe", Label: "Kelurahan Parangloe", Kind: RegionKindKelurahan},
}

// validRegionSlugs dibangun sekali saat inisialisasi untuk pencarian O(1).
var validRegionSlugs = func() map[string]bool {
	m := make(map[string]bool, len(NewsRegions))
	for _, r := range NewsRegions {
		m[r.Slug] = true
	}
	return m
}()

// IsValidRegion mengecek apakah slug wilayah dikenal sistem.
func IsValidRegion(slug string) bool { return validRegionSlugs[slug] }

// ---------------------------------------------------------------------------
// Rasio gambar berita
// ---------------------------------------------------------------------------

// NewsAspectRatio mendeskripsikan pilihan rasio gambar berita.
type NewsAspectRatio struct {
	// Value adalah nilai tersimpan di kolom `aspect_ratio`.
	Value string `json:"value"`
	// Label ditampilkan ke admin di CMS.
	Label string `json:"label"`
	// Width & Height adalah rasio numerik (dipakai CSS aspect-ratio & cropper).
	Width  int `json:"width"`
	Height int `json:"height"`
	// Hint menjelaskan peruntukan rasio ke admin.
	Hint string `json:"hint"`
}

// Nilai rasio yang dikenal.
const (
	AspectLandscape = "16:9" // lanskap — sampul & galeri standar
	AspectPortrait  = "9:16" // potret tinggi — story/reels
	AspectFeed      = "4:5"  // feed Instagram (1080x1350)
)

// DefaultNewsAspect dipakai bila berita belum menyimpan pilihan rasio
// (termasuk seluruh berita lama sebelum fitur ini ada).
const DefaultNewsAspect = AspectLandscape

// NewsAspectRatios adalah daftar rasio yang boleh dipilih admin.
var NewsAspectRatios = []NewsAspectRatio{
	{Value: AspectLandscape, Label: "Lanskap 16:9", Width: 16, Height: 9, Hint: "Rasio standar untuk sampul berita & tampilan desktop."},
	{Value: AspectFeed, Label: "Feed Instagram 4:5", Width: 4, Height: 5, Hint: "Setara 1080 × 1350 px — cocok untuk gambar yang juga diunggah ke Instagram."},
	{Value: AspectPortrait, Label: "Potret 9:16", Width: 9, Height: 16, Hint: "Potret tinggi ala story/reels. Paling nyaman dibaca di ponsel."},
}

// validAspects dibangun sekali saat inisialisasi.
var validAspects = func() map[string]bool {
	m := make(map[string]bool, len(NewsAspectRatios))
	for _, a := range NewsAspectRatios {
		m[a.Value] = true
	}
	return m
}()

// NormalizeAspect mengembalikan rasio yang valid — jatuh ke default bila nilai
// kosong atau tidak dikenal, sehingga data lama tetap aman dirender.
func NormalizeAspect(v string) string {
	if validAspects[v] {
		return v
	}
	return DefaultNewsAspect
}

// NormalizeRegions membuang slug kosong/tidak dikenal dan duplikat, sambil
// mempertahankan urutan resmi pada NewsRegions agar tampilan konsisten.
func NormalizeRegions(in []string) []string {
	if len(in) == 0 {
		return []string{}
	}
	seen := make(map[string]bool, len(in))
	for _, s := range in {
		if IsValidRegion(s) {
			seen[s] = true
		}
	}
	out := make([]string, 0, len(seen))
	for _, r := range NewsRegions {
		if seen[r.Slug] {
			out = append(out, r.Slug)
		}
	}
	return out
}
