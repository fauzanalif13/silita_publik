package handler

import (
	"strings"
	"time"

	"gorm.io/gorm"

	arsipDomain "github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/aski"
	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ---------------------------------------------------------------------------
// Penghimpun fakta kearsipan untuk rekognisi otomatis ASKI
//
// Berkas ini adalah SATU-SATUNYA tempat kueri basis data untuk audit: paket
// internal/aski menalar di atas struct Fakta, dan tidak tahu-menahu soal SQL.
// Menambah indikator baru cukup dengan menambah kolom pada Fakta dan satu
// kueri di sini — mesin penilaian tidak perlu disentuh.
// ---------------------------------------------------------------------------

// tanggalEfektif adalah ekspresi tanggal arsip yang dipakai konsisten di
// seluruh modul kearsipan: tanggal surat, atau tanggal input bila kosong.
const tanggalEfektif = "COALESCE(tanggal_surat, created_at)"

// jendelaMasa mengembalikan awal & akhir masa audit (satu tahun penuh).
func jendelaMasa(tahun int) (time.Time, time.Time) {
	awal := time.Date(tahun, time.January, 1, 0, 0, 0, 0, time.Local)
	return awal, awal.AddDate(1, 0, 0)
}

// jendelaKurun mengembalikan awal & akhir kurun waktu penilaian (mis. 5 tahun
// terakhir dihitung mundur dari masa audit).
func jendelaKurun(tahun, kurun int) (time.Time, time.Time) {
	if kurun < 1 {
		kurun = 5
	}
	_, akhir := jendelaMasa(tahun)
	return akhir.AddDate(-kurun, 0, 0), akhir
}

// lingkupSurat menerapkan penyaring unit pengolah pada sebuah kueri surat.
//
// Audit Unit Pengolah menilai SATU seksi/subbagian; tanpa penyaring ini
// angkanya diambil dari seluruh surat kecamatan sehingga sebuah seksi bisa
// tampak sangat baik hanya karena seksi lain rajin. Audit Unit Kearsipan
// justru memang berlingkup seluruh kecamatan, jadi lingkupnya dikosongkan.
func lingkupSurat(q *gorm.DB, lingkup string) *gorm.DB {
	if strings.TrimSpace(lingkup) == "" {
		return q
	}
	return q.Where("unit_pengolah = ?", strings.TrimSpace(lingkup))
}

// hitung menjalankan COUNT dengan kondisi tambahan di atas tabel surat.
func hitung(db *gorm.DB, lingkup, kondisi string, args ...any) int {
	var n int64
	q := lingkupSurat(db.Model(&model.Surat{}), lingkup)
	if kondisi != "" {
		q = q.Where(kondisi, args...)
	}
	q.Count(&n)
	return int(n)
}

// hitungPeriode menghitung surat pada rentang tanggal efektif tertentu.
func hitungPeriode(db *gorm.DB, lingkup string, awal, akhir time.Time, kondisi string, args ...any) int {
	var n int64
	q := lingkupSurat(db.Model(&model.Surat{}), lingkup).
		Where(tanggalEfektif+" >= ? AND "+tanggalEfektif+" < ?", awal, akhir)
	if kondisi != "" {
		q = q.Where(kondisi, args...)
	}
	q.Count(&n)
	return int(n)
}

// tahunTransisi mengambil tahun-tahun terjadinya sebuah transisi status arsip
// dalam kurun waktu, sekaligus jumlah arsip yang berpindah.
func tahunTransisi(db *gorm.DB, lingkup, keStatus string, awal, akhir time.Time) (jumlah int, tahun []int) {
	type baris struct {
		Tahun int
		N     int64
	}
	var rows []baris
	q := db.Model(&model.ArsipLog{}).
		Select("EXTRACT(YEAR FROM arsip_log.created_at)::int AS tahun, COUNT(*) AS n").
		Where("arsip_log.ke_status = ? AND arsip_log.created_at >= ? AND arsip_log.created_at < ?",
			keStatus, awal, akhir)
	if strings.TrimSpace(lingkup) != "" {
		q = q.Joins("JOIN surat ON surat.id = arsip_log.surat_id").
			Where("surat.unit_pengolah = ?", strings.TrimSpace(lingkup))
	}
	q.Group("tahun").Order("tahun").Scan(&rows)
	for _, r := range rows {
		jumlah += int(r.N)
		tahun = append(tahun, r.Tahun)
	}
	return jumlah, tahun
}

// ---------------------------------------------------------------------------
// Uji sampel tata naskah dinas
// ---------------------------------------------------------------------------

// syaratNaskah adalah unsur kesesuaian tata naskah dinas yang JEJAKNYA ADA di
// SILITA. Unsur yang tidak terekam (struktur & format naskah, logo, tembusan)
// sengaja tidak diuji otomatis — auditor tetap memeriksanya secara manual, dan
// hal itu dinyatakan pada ringkasan rekognisi.
var syaratNaskah = []struct {
	label string
	ok    func(s model.Surat) bool
}{
	{"nomor naskah", func(s model.Surat) bool { return s.Nomor != "" }},
	{"kode klasifikasi", func(s model.Surat) bool { return s.KlasifikasiKode != "" }},
	{"hal/perihal", func(s model.Surat) bool { return s.Perihal != "" }},
	{"tujuan naskah", func(s model.Surat) bool { return s.Tujuan != "" }},
	{"tanggal naskah", func(s model.Surat) bool { return s.TanggalSurat != nil }},
	{"berkas naskah tersimpan", func(s model.Surat) bool { return s.FileURL != "" }},
}

// jumlahSampelNaskah mengikuti ketentuan formulir: 10 naskah dinas terbaru.
const jumlahSampelNaskah = 10

// ujiSampelNaskah mengambil sampel naskah dinas keluar terbaru pada masa audit
// dan menghitung berapa yang lengkap unsur-unsur terekamnya.
func ujiSampelNaskah(db *gorm.DB, lingkup string, awal, akhir time.Time) (total, sesuai int, temuan []string) {
	var sampel []model.Surat
	lingkupSurat(db.Model(&model.Surat{}), lingkup).
		Where("jenis = ?", model.SuratJenisKeluar).
		Where(tanggalEfektif+" >= ? AND "+tanggalEfektif+" < ?", awal, akhir).
		Order(tanggalEfektif + " DESC").Limit(jumlahSampelNaskah).Find(&sampel)

	gagal := map[string]int{}
	for _, s := range sampel {
		lengkap := true
		for _, syarat := range syaratNaskah {
			if !syarat.ok(s) {
				lengkap = false
				gagal[syarat.label]++
			}
		}
		if lengkap {
			sesuai++
		}
	}
	for _, syarat := range syaratNaskah {
		if n := gagal[syarat.label]; n > 0 {
			temuan = append(temuan, syarat.label+" kosong pada "+itoa(n)+" naskah")
		}
	}
	return len(sampel), sesuai, temuan
}

// ---------------------------------------------------------------------------
// Perakitan Fakta
// ---------------------------------------------------------------------------

// susunFakta menghimpun seluruh angka kearsipan SILITA yang dibutuhkan mesin
// rekognisi untuk satu dokumen audit.
func susunFakta(db *gorm.DB, a *model.AskiAudit) aski.Fakta {
	masa := a.MasaAudit
	if masa <= 0 {
		masa = a.TahunPengawasan - 1
	}
	kurun := a.KurunTahun
	if kurun < 1 {
		kurun = 5
	}
	awal, akhir := jendelaMasa(masa)
	kAwal, kAkhir := jendelaKurun(masa, kurun)

	// Lingkup hanya berlaku bagi audit Unit Pengolah; Unit Kearsipan memang
	// mengelola arsip seluruh unit pengolah kecamatan.
	lingkup := ""
	if a.Unit == string(aski.UnitPengolah) {
		lingkup = strings.TrimSpace(a.LingkupUnitPengolah)
	}

	f := aski.Fakta{MasaAudit: masa, KurunTahun: kurun, Lingkup: lingkup, DaftarArsipTersedia: true}

	// --- Penciptaan & pengendalian naskah dinas (masa audit) ---
	f.SuratKeluar = hitungPeriode(db, lingkup, awal, akhir, "jenis = ?", model.SuratJenisKeluar)
	f.SuratKeluarBerkas = hitungPeriode(db, lingkup, awal, akhir, "jenis = ? AND file_url <> ''", model.SuratJenisKeluar)
	f.SuratMasuk = hitungPeriode(db, lingkup, awal, akhir, "jenis = ?", model.SuratJenisMasuk)
	f.SuratMasukTindak = hitungPeriode(db, lingkup, awal, akhir,
		"jenis = ? AND (COALESCE(disposisi_staff,'') <> '' OR COALESCE(disposisi_seksi,'') <> '' OR COALESCE(disposisi_uker,'') <> '')",
		model.SuratJenisMasuk)

	f.SampelNaskah, f.SampelSesuai, f.SampelTemuan = ujiSampelNaskah(db, lingkup, awal, akhir)

	// Kegiatan pengendalian naskah dinas yang jejaknya ditemukan di SILITA.
	f.KriteriaMasuk = kriteriaTerekam(db, lingkup, awal, akhir, []kriteriaUji{
		{"Penerimaan", "jenis = ? AND tanggal_diterima IS NOT NULL", []any{model.SuratJenisMasuk}},
		{"Pencatatan", "jenis = ?", []any{model.SuratJenisMasuk}},
		{"Pengarahan", "jenis = ? AND (COALESCE(disposisi_uker,'') <> '' OR COALESCE(disposisi_seksi,'') <> '')", []any{model.SuratJenisMasuk}},
		{"Penyampaian", "jenis = ? AND COALESCE(disposisi_staff,'') <> ''", []any{model.SuratJenisMasuk}},
	})
	f.KriteriaKeluar = kriteriaTerekam(db, lingkup, awal, akhir, []kriteriaUji{
		{"Pencatatan", "jenis = ?", []any{model.SuratJenisKeluar}},
		{"Penggandaan", "jenis = ? AND COALESCE(tingkat_perkembangan,'') <> ''", []any{model.SuratJenisKeluar}},
		{"Pengiriman", "jenis = ? AND COALESCE(tujuan,'') <> ''", []any{model.SuratJenisKeluar}},
		{"Penyimpanan", "jenis = ? AND file_url <> ''", []any{model.SuratJenisKeluar}},
	})

	// --- Arsip aktif (keadaan terkini, bukan per masa audit) ---
	const aktif = "status_arsip = 'aktif'"
	f.ArsipAktif = hitung(db, lingkup, aktif)
	f.ArsipAktifBerkas = hitung(db, lingkup, aktif+" AND COALESCE(klasifikasi_kode,'') <> ''")
	f.ArsipAktifKeamanan = hitung(db, lingkup, aktif+" AND COALESCE(klasifikasi_keamanan,'') <> ''")
	f.ArsipAktifDalamRetensi = f.ArsipAktif - hitung(db, lingkup, dueAktifCond)
	f.ArsipAktifPermanen = hitung(db, lingkup, aktif+" AND nasib_akhir = ?", arsipDomain.NasibPermanen)
	f.ArsipAktifAlihMedia = hitung(db, lingkup, aktif+" AND nasib_akhir = ? AND file_url <> ''", arsipDomain.NasibPermanen)

	// --- Arsip inaktif ---
	const inaktif = "status_arsip = 'inaktif'"
	f.ArsipInaktif = hitung(db, lingkup, inaktif)
	f.ArsipInaktifTertata = hitung(db, lingkup, inaktif+" AND (COALESCE(nomor_boks,'') <> '' OR COALESCE(lokasi_simpan,'') <> '')")
	f.ArsipInaktifLengkap = hitung(db, lingkup, inaktif+
		" AND COALESCE(klasifikasi_kode,'') <> '' AND COALESCE(nomor_boks,'') <> ''"+
		" AND COALESCE(nasib_akhir,'') <> '' AND retensi_inaktif > 0")
	f.ArsipInaktifKeamanan = hitung(db, lingkup, inaktif+" AND COALESCE(klasifikasi_keamanan,'') <> ''")
	f.ArsipInaktifDalamRetensi = f.ArsipInaktif - hitung(db, lingkup, dueInaktifCond)
	f.ArsipInaktifPermanen = hitung(db, lingkup, inaktif+" AND nasib_akhir = ?", arsipDomain.NasibPermanen)
	f.ArsipInaktifAlihMedia = hitung(db, lingkup, inaktif+" AND nasib_akhir = ? AND file_url <> ''", arsipDomain.NasibPermanen)

	// --- Penyusutan (jejak transisi status pada kurun waktu) ---
	f.Dipindahkan, f.TahunPemindahan = tahunTransisi(db, lingkup, "inaktif", kAwal, kAkhir)
	f.Dimusnahkan, f.TahunPemusnahan = tahunTransisi(db, lingkup, "dimusnahkan", kAwal, kAkhir)
	f.Diserahkan, f.TahunPenyerahan = tahunTransisi(db, lingkup, "diserahkan", kAwal, kAkhir)
	f.BAPemusnahan = hitung(db, lingkup, "status_arsip = 'dimusnahkan' AND COALESCE(nomor_berita_acara,'') <> ''")
	f.BAPenyerahan = hitung(db, lingkup, "status_arsip = 'diserahkan' AND COALESCE(nomor_berita_acara,'') <> ''")

	// Nilai negatif mustahil, tetapi jaga-jaga bila data retensi tidak konsisten.
	f.ArsipAktifDalamRetensi = maxInt(f.ArsipAktifDalamRetensi, 0)
	f.ArsipInaktifDalamRetensi = maxInt(f.ArsipInaktifDalamRetensi, 0)
	return f
}

// kriteriaUji adalah satu kegiatan pengendalian beserta kondisi SQL yang
// membuktikan kegiatan itu terjadi.
type kriteriaUji struct {
	label   string
	kondisi string
	args    []any
}

// kriteriaTerekam mengembalikan label kegiatan yang benar-benar ada jejaknya.
func kriteriaTerekam(db *gorm.DB, lingkup string, awal, akhir time.Time, uji []kriteriaUji) []string {
	out := make([]string, 0, len(uji))
	for _, u := range uji {
		if hitungPeriode(db, lingkup, awal, akhir, u.kondisi, u.args...) > 0 {
			out = append(out, u.label)
		}
	}
	return out
}
