package handler

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// NewsHandler menangani CRUD berita — menulis langsung ke tabel `news`
// yang dibaca oleh website publik tamalanreakec_web.
type NewsHandler struct {
	db *gorm.DB
}

// NewNewsHandler membuat instance baru NewsHandler
func NewNewsHandler(db *gorm.DB) *NewsHandler {
	return &NewsHandler{db: db}
}

var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

// slugify mengubah judul menjadi slug URL, lalu memastikan keunikannya.
func (h *NewsHandler) slugify(title string, excludeID int) string {
	base := strings.Trim(nonAlnum.ReplaceAllString(strings.ToLower(title), "-"), "-")
	if base == "" {
		base = "berita"
	}
	slug := base
	for i := 2; ; i++ {
		var count int64
		h.db.Model(&model.News{}).Where("slug = ? AND id <> ?", slug, excludeID).Count(&count)
		if count == 0 {
			return slug
		}
		slug = fmt.Sprintf("%s-%d", base, i)
	}
}

// resolveSlugOnUpdate menentukan slug saat berita diperbarui.
//
// ============================================================================
// SLUG TIDAK LAGI BERUBAH OTOMATIS SAAT JUDUL DIEDIT — INI PERBAIKAN PENTING.
// ----------------------------------------------------------------------------
// Kode sebelumnya:
//
//     if strings.TrimSpace(body.Title) != item.Title {
//         item.Slug = h.slugify(body.Title, item.ID)   // ← URL BERUBAH
//     }
//
// Itu jebakan yang tenang tapi merugikan, dan skenarionya sangat lazim:
// sebuah berita terbit, dibagikan di grup WhatsApp, lalu terindeks Google.
// Beberapa hari kemudian admin memperbaiki satu typo di judul — slug berubah,
// URL lama menjadi 404. Semua tautan yang sudah tersebar mati, dan seluruh
// otoritas indeks yang sudah terbangun di URL itu hilang. Memperbaiki judul
// adalah hal yang PALING SERING dilakukan admin setelah menerbitkan berita,
// jadi ini bukan kasus tepi.
//
// Aturan sekarang:
//   • Slug ditetapkan SEKALI saat berita dibuat, dari judul saat itu.
//   • Mengedit judul TIDAK mengubah slug.
//   • Slug hanya berubah bila admin MENGIRIMKANNYA secara sengaja (field
//     "Ubah URL" di CMS, yang memberi peringatan lebih dulu).
//
// Ini pola yang dipakai WordPress dan hampir semua CMS berita, dengan alasan
// yang persis sama.
//
// LANGKAH BERIKUTNYA (belum dikerjakan, sengaja): tabel `news_slug_history`
// agar slug lama tetap mengembalikan 301 ke slug baru ketika admin memang
// mengubah URL. Sampai itu ada, mengubah URL secara sengaja tetap memutus
// tautan lama — karena itu CMS memperingatkannya.
func (h *NewsHandler) resolveSlugOnUpdate(requested string, item *model.News) string {
	requested = strings.TrimSpace(requested)
	// Tidak dikirim, atau sama dengan yang sekarang → pertahankan apa adanya.
	if requested == "" || requested == item.Slug {
		return item.Slug
	}
	// Dikirim & berbeda → admin memang ingin mengubah URL. Tetap dinormalisasi
	// dan dijamin unik agar input bebas tidak menghasilkan slug rusak/duplikat.
	return h.slugify(requested, item.ID)
}

// List menangani GET /news — semua berita termasuk draft (untuk CMS)
func (h *NewsHandler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 10
	}

	q := h.db.Model(&model.News{})
	if cat := c.Query("category"); cat != "" {
		q = q.Where("category = ?", cat)
	}
	if status := c.Query("status"); status == "published" {
		q = q.Where("is_published = true")
	} else if status == "draft" {
		q = q.Where("is_published = false")
	}
	if search := c.Query("q"); search != "" {
		q = q.Where("title ILIKE ?", "%"+search+"%")
	}
	// Filter wilayah — `regions` disimpan sebagai JSON array pada kolom text,
	// jadi dicocokkan dengan pola string ("...\"bira\"..."). Slug divalidasi
	// dulu agar input bebas tidak bocor ke pola LIKE.
	if region := c.Query("region"); model.IsValidRegion(region) {
		q = q.Where("regions LIKE ?", "%\""+region+"\"%")
	}

	var total int64
	q.Count(&total)

	var items []model.News
	if err := q.Order("published_at DESC, id DESC").
		Offset((page - 1) * limit).Limit(limit).
		Find(&items).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil daftar berita", err.Error())
		return
	}
	response.Paginated(c, "Daftar berita", items, total, page, limit)
}

// Get menangani GET /news/:id
func (h *NewsHandler) Get(c *gin.Context) {
	var item model.News
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Berita tidak ditemukan")
		return
	}
	response.OK(c, "Detail berita", item)
}

// optionalTime adalah waktu opsional yang TIDAK PERNAH menggagalkan binding.
//
// ============================================================================
// MENGAPA BUKAN `*time.Time` BIASA — INI MENCEGAH BUG YANG SANGAT MUDAH TERJADI
// ----------------------------------------------------------------------------
// `published_at` kini ikut dikirim oleh pemanggil yang menyalin seluruh objek
// berita, bukan hanya oleh form. Contoh nyatanya ada di CMS: tombol sematkan di
// daftar berita mengirim `{ ...item, is_pinned: !item.is_pinned }`, sehingga
// SELURUH field berita — termasuk `published_at` dan `slug` — ikut terkirim.
//
// Dengan `*time.Time` biasa, satu nilai yang tidak terurai (string kosong,
// `null` literal, atau format non-RFC3339 dari pemanggil lain di masa depan)
// membuat `ShouldBindJSON` menolak SELURUH permintaan. Gejalanya menyesatkan:
// tombol sematkan gagal dengan pesan "Judul dan kategori berita wajib diisi",
// padahal judul dan kategorinya jelas ada.
//
// Karena itu tipe ini menelan galat urai dan memperlakukannya sebagai "tidak
// diisi" — yang di `resolvePublishedAt` berarti "pertahankan tanggal tersimpan".
// Perilaku paling aman: tanggal tidak pernah rusak karena masukan aneh, dan
// tidak ada operasi lain yang ikut gagal karenanya.
// ============================================================================
type optionalTime struct {
	Value *time.Time
}

// UnmarshalJSON menerima string RFC3339, `null`, atau string kosong.
func (o *optionalTime) UnmarshalJSON(data []byte) error {
	s := strings.Trim(strings.TrimSpace(string(data)), `"`)
	if s == "" || s == "null" {
		return nil
	}
	t, err := time.Parse(time.RFC3339, s)
	if err != nil {
		// Sengaja TIDAK mengembalikan error — lihat catatan pada tipe di atas.
		return nil
	}
	o.Value = &t
	return nil
}

type newsPayload struct {
	Title    string `json:"title" binding:"required"`
	Content  string `json:"content"`
	Summary  string `json:"summary"`
	Category string `json:"category" binding:"required"`
	Author   string `json:"author"`
	ImageURL string `json:"image_url"`
	Images   []string `json:"images"`
	// ImageAlts: teks alternatif tiap gambar, sejajar indeks dengan Images.
	// Boleh lebih pendek/kosong — diselaraskan oleh resolveImageAlts.
	ImageAlts []string `json:"image_alts"`
	// Regions: slug wilayah terkait (kecamatan/kelurahan). Slug tak dikenal
	// dibuang diam-diam oleh model.NormalizeRegions.
	Regions []string `json:"regions"`
	// AspectRatio: "16:9" | "4:5" | "9:16". Kosong/tak dikenal → default 16:9.
	AspectRatio string `json:"aspect_ratio"`
	IsPublished *bool  `json:"is_published"`
	IsPinned    *bool  `json:"is_pinned"`
	PinOrder    int    `json:"pin_order"`
	// PublishedAt: tanggal & jam terbit yang diisi admin. Memakai optionalTime
	// agar nilai yang tidak terurai tidak menggagalkan seluruh permintaan —
	// lihat catatan panjang pada tipe optionalTime.
	PublishedAt optionalTime `json:"published_at"`
	// Slug: hanya diperhatikan bila admin sengaja mengubah URL berita. Kosong
	// berarti "pertahankan slug yang ada" — lihat resolveSlugOnUpdate.
	Slug string `json:"slug"`
}

// maxNewsImages membatasi jumlah gambar per berita. Satu-satunya sumber
// kebenaran di backend — CMS (NewsImagesField) memakai batas yang sama.
const maxNewsImages = 10

// resolveImages memangkas galeri berita ke maxNewsImages gambar dan
// menyelaraskan image_url (gambar utama) dengan gambar pertama galeri bila ada.
func resolveImages(images []string, imageURL string) (model.StringArray, string) {
	cleaned := make([]string, 0, len(images))
	for _, u := range images {
		u = strings.TrimSpace(u)
		if u != "" {
			cleaned = append(cleaned, u)
		}
	}
	if len(cleaned) > maxNewsImages {
		cleaned = cleaned[:maxNewsImages]
	}
	if len(cleaned) > 0 {
		return model.StringArray(cleaned), cleaned[0]
	}
	// Tanpa galeri: pertahankan kompatibilitas dengan image_url tunggal.
	imageURL = strings.TrimSpace(imageURL)
	if imageURL != "" {
		return model.StringArray{imageURL}, imageURL
	}
	return model.StringArray{}, ""
}

// resolveImageAlts menyelaraskan panjang daftar alt dengan jumlah gambar.
//
// PENTING: panjangnya SELALU dibuat sama dengan `len(images)`. Bila daftar alt
// lebih pendek (admin baru mengisi sebagian) sisanya diisi string kosong, dan
// bila lebih panjang (admin menghapus gambar tapi alt-nya tertinggal) kelebihannya
// dipotong. Tanpa penyelarasan ini pemetaan indeks alt↔gambar bisa bergeser
// sehingga foto menampilkan keterangan foto lain — kesalahan yang tidak terlihat
// di CMS tapi terbaca Google dan pembaca layar.
func resolveImageAlts(alts []string, images model.StringArray) model.StringArray {
	out := make([]string, len(images))
	for i := range out {
		if i < len(alts) {
			out[i] = strings.TrimSpace(alts[i])
		}
	}
	return model.StringArray(out)
}

// resolvePublishedAt menentukan tanggal terbit dari masukan admin.
//
// ---------------------------------------------------------------------------
// MENGAPA INI TIDAK LAGI `time.Now()` BEGITU SAJA
// ---------------------------------------------------------------------------
// Sebelumnya Create selalu menulis `time.Now()` dan Update menimpanya dengan
// `time.Now()` setiap kali draft dipublikasikan. Dua akibat nyata:
//
//   1. TANGGAL KEGIATAN LAMA TIDAK BISA DIISI. Saat admin mengunggah berita
//      kegiatan yang terjadi bulan-bulan lalu, semuanya tercatat terbit HARI
//      INI. Google melihat puluhan berita bertimestamp sama — pola yang tidak
//      wajar untuk situs instansi dan tidak membantu peringkat sama sekali.
//   2. TANGGAL TER-RESET. Berita yang disiapkan sebagai draft lalu diterbitkan
//      kehilangan tanggal aslinya.
//
// Sekarang: nilai dari admin dipakai bila ada; bila tidak, tanggal yang SUDAH
// tersimpan dipertahankan; `time.Now()` hanya untuk berita yang benar-benar
// belum punya tanggal. Aturan pentingnya — tanggal yang sudah ada TIDAK PERNAH
// ditimpa diam-diam.
func resolvePublishedAt(input *time.Time, existing time.Time) time.Time {
	if input != nil && !input.IsZero() {
		return *input
	}
	if !existing.IsZero() {
		return existing
	}
	return time.Now()
}

// Create menangani POST /news
func (h *NewsHandler) Create(c *gin.Context) {
	var body newsPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dan kategori berita wajib diisi", err.Error())
		return
	}

	images, primary := resolveImages(body.Images, body.ImageURL)
	item := model.News{
		Title:   strings.TrimSpace(body.Title),
		// Slug dibuat dari judul HANYA di sini, sekali seumur hidup berita.
		// Setelah ini ia tidak lagi mengikuti judul — lihat resolveSlugOnUpdate.
		Slug:        h.slugify(body.Title, 0),
		Content:     body.Content,
		Summary:     body.Summary,
		Category:    body.Category,
		Author:      body.Author,
		ImageURL:    primary,
		Images:      images,
		ImageAlts:   resolveImageAlts(body.ImageAlts, images),
		Regions:     model.StringArray(model.NormalizeRegions(body.Regions)),
		AspectRatio: model.NormalizeAspect(body.AspectRatio),
		IsPublished: true,
		PinOrder:    body.PinOrder,
		// Tanggal dari admin bila diisi (mis. berita kegiatan bulan lalu);
		// `time.Now()` hanya sebagai cadangan. Lihat resolvePublishedAt.
		PublishedAt: resolvePublishedAt(body.PublishedAt.Value, time.Time{}),
	}
	if body.IsPublished != nil {
		item.IsPublished = *body.IsPublished
	}
	if body.IsPinned != nil {
		item.IsPinned = *body.IsPinned
	}
	if err := h.db.Create(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan berita", err.Error())
		return
	}
	response.Created(c, "Berita berhasil dibuat", item)
}

// Update menangani PUT /news/:id
func (h *NewsHandler) Update(c *gin.Context) {
	var item model.News
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Berita tidak ditemukan")
		return
	}

	var body newsPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Judul dan kategori berita wajib diisi", err.Error())
		return
	}

	// Slug TIDAK mengikuti judul. Ia hanya berubah bila admin mengirimkannya
	// secara sengaja lewat field "Ubah URL". Lihat alasan lengkapnya pada
	// komentar resolveSlugOnUpdate — ringkasnya: mengedit typo di judul dulu
	// membuat URL berubah dan seluruh tautan yang sudah tersebar menjadi 404.
	item.Slug = h.resolveSlugOnUpdate(body.Slug, &item)
	item.Title = strings.TrimSpace(body.Title)
	item.Content = body.Content
	item.Summary = body.Summary
	item.Category = body.Category
	item.Author = body.Author
	item.Images, item.ImageURL = resolveImages(body.Images, body.ImageURL)
	item.ImageAlts = resolveImageAlts(body.ImageAlts, item.Images)
	item.Regions = model.StringArray(model.NormalizeRegions(body.Regions))
	item.AspectRatio = model.NormalizeAspect(body.AspectRatio)
	item.PinOrder = body.PinOrder
	// Tanggal terbit: masukan admin menang; bila tidak dikirim, tanggal yang
	// sudah tersimpan DIPERTAHANKAN.
	//
	// Perhatikan bahwa blok `if *body.IsPublished && !item.IsPublished {
	// item.PublishedAt = time.Now() }` yang dulu ada di sini sudah DIHAPUS: itu
	// yang membuat berita yang disiapkan sebagai draft kehilangan tanggal
	// aslinya begitu diterbitkan.
	item.PublishedAt = resolvePublishedAt(body.PublishedAt.Value, item.PublishedAt)
	if body.IsPublished != nil {
		item.IsPublished = *body.IsPublished
	}
	if body.IsPinned != nil {
		item.IsPinned = *body.IsPinned
	}

	if err := h.db.Save(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan berita", err.Error())
		return
	}
	response.OK(c, "Berita berhasil diperbarui", item)
}

// Delete menangani DELETE /news/:id
func (h *NewsHandler) Delete(c *gin.Context) {
	var item model.News
	if err := h.db.First(&item, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Berita tidak ditemukan")
		return
	}
	if err := h.db.Delete(&item).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus berita", err.Error())
		return
	}
	response.OK(c, "Berita berhasil dihapus", nil)
}
