package aski

import (
	"fmt"
	"sort"
	"strings"
)

// ---------------------------------------------------------------------------
// Rekognisi otomatis butir ASKI dari data SILITA
//
// Gagasannya: sebagian besar butir ASKI menanyakan hal yang JEJAKNYA SUDAH ADA
// di SILITA — surat keluar yang terbit, disposisi surat masuk, kode klasifikasi
// yang terisi, retensi yang jatuh tempo, transisi arsip aktif → inaktif →
// musnah/serah beserta Berita Acaranya. Alih-alih meminta auditor menghitung
// ulang secara manual, sistem menghitungnya dari basis data lalu MENYARANKAN
// level beserta kondisi faktual dan angka pendukungnya.
//
// Saran TIDAK PERNAH mengunci jawaban: auditor tetap memilih level akhir. Butir
// yang tidak punya jejak digital (mis. verifikasi TTE, kondisi ruang simpan)
// sengaja tidak disarankan — ditandai Sumber "manual" agar jelas bahwa butir itu
// memang harus dinilai lewat verifikasi lapangan.
//
// Paket ini tetap bebas database: handler mengisi Fakta, paket ini menalar.
// ---------------------------------------------------------------------------

// Fakta adalah cuplikan angka kearsipan SILITA pada satu masa audit. Seluruh
// field bersifat opsional — nilai nol berarti "tidak ada data", dan detektor
// yang bergantung padanya akan menahan diri memberi saran.
type Fakta struct {
	// Masa audit (tahun) & kurun waktu penilaian ke belakang.
	MasaAudit  int `json:"masa_audit"`
	KurunTahun int `json:"kurun_tahun"`
	// Lingkup: nilai kolom "Unit Pengolah" pada data surat yang dipakai
	// menyaring seluruh angka di bawah. Kosong = seluruh kecamatan (dipakai
	// audit Unit Kearsipan, yang memang mengelola arsip semua unit pengolah).
	Lingkup string `json:"lingkup,omitempty"`

	// --- Penciptaan naskah dinas ---
	SuratKeluar       int `json:"surat_keluar"`        // naskah dinas terbit pada masa audit
	SuratKeluarBerkas int `json:"surat_keluar_berkas"` // yang berkasnya terunggah (terkirim)
	SuratMasuk        int `json:"surat_masuk"`         // naskah dinas masuk
	SuratMasukTindak  int `json:"surat_masuk_tindak"`  // yang telah didisposisikan/ditindaklanjuti

	// Sampel uji kesesuaian tata naskah dinas (maksimal 10 naskah terbaru).
	SampelNaskah int      `json:"sampel_naskah"`
	SampelSesuai int      `json:"sampel_sesuai"`
	SampelTemuan []string `json:"sampel_temuan,omitempty"` // ringkasan ketidaksesuaian

	// Kriteria pengendalian naskah dinas yang jejaknya ditemukan di SILITA
	// (masuk: penerimaan, pencatatan, pengarahan, penyampaian;
	//  keluar: pencatatan, penggandaan, pengiriman, penyimpanan).
	KriteriaMasuk  []string `json:"kriteria_masuk,omitempty"`
	KriteriaKeluar []string `json:"kriteria_keluar,omitempty"`

	// --- Arsip aktif (unit pengolah) ---
	ArsipAktif             int `json:"arsip_aktif"`
	ArsipAktifBerkas       int `json:"arsip_aktif_berkas"`        // sudah diberkaskan (ada kode klasifikasi)
	ArsipAktifKeamanan     int `json:"arsip_aktif_keamanan"`      // sudah berklasifikasi keamanan (SKKAAD)
	ArsipAktifDalamRetensi int `json:"arsip_aktif_dalam_retensi"` // belum lewat retensi aktif
	ArsipAktifPermanen     int `json:"arsip_aktif_permanen"`      // berpotensi permanen (JRA)
	ArsipAktifAlihMedia    int `json:"arsip_aktif_alih_media"`    // berpotensi permanen & sudah ada berkas digital

	// --- Arsip inaktif (unit kearsipan) ---
	ArsipInaktif             int `json:"arsip_inaktif"`
	ArsipInaktifTertata      int `json:"arsip_inaktif_tertata"` // ada nomor boks / lokasi simpan
	ArsipInaktifLengkap      int `json:"arsip_inaktif_lengkap"` // metadata daftar arsip inaktif lengkap
	ArsipInaktifKeamanan     int `json:"arsip_inaktif_keamanan"`
	ArsipInaktifDalamRetensi int `json:"arsip_inaktif_dalam_retensi"`
	ArsipInaktifPermanen     int `json:"arsip_inaktif_permanen"`
	ArsipInaktifAlihMedia    int `json:"arsip_inaktif_alih_media"`

	// --- Penyusutan (jejak transisi status + Berita Acara) ---
	Dipindahkan     int   `json:"dipindahkan"`      // aktif → inaktif pada kurun waktu
	TahunPemindahan []int `json:"tahun_pemindahan"` // tahun-tahun terjadinya pemindahan
	Dimusnahkan     int   `json:"dimusnahkan"`
	TahunPemusnahan []int `json:"tahun_pemusnahan"`
	BAPemusnahan    int   `json:"ba_pemusnahan"` // yang bernomor Berita Acara
	Diserahkan      int   `json:"diserahkan"`
	TahunPenyerahan []int `json:"tahun_penyerahan"`
	BAPenyerahan    int   `json:"ba_penyerahan"`

	// Ketersediaan daftar arsip baku (SILITA menyediakan ekspor .xlsx).
	DaftarArsipTersedia bool `json:"daftar_arsip_tersedia"`
}

// Sumber menandai asal usulan level sebuah butir.
type Sumber string

const (
	// SumberOtomatis: level disarankan dari data SILITA.
	SumberOtomatis Sumber = "otomatis"
	// SumberManual: butir tidak punya jejak digital — wajib verifikasi lapangan.
	SumberManual Sumber = "manual"
	// SumberDataKurang: butir sebenarnya terukur, tetapi datanya belum ada.
	SumberDataKurang Sumber = "data_kurang"
)

// Metrik adalah satu angka pendukung yang ditampilkan sebagai bukti hitung.
type Metrik struct {
	Label string `json:"label"`
	Nilai string `json:"nilai"`
}

// Rekognisi adalah saran sistem untuk satu pernyataan.
type Rekognisi struct {
	Kode string `json:"kode"`
	// Level saran (-1 bila tidak menyarankan).
	Level  int    `json:"level"`
	Opsi   string `json:"opsi,omitempty"` // huruf opsi yang bersesuaian
	Sumber Sumber `json:"sumber"`
	// Ringkasan siap pakai untuk kolom "Kondisi Faktual" pada risalah.
	Ringkasan string `json:"ringkasan"`
	// Metrik angka pendukung (bukti hitung).
	Metrik []Metrik `json:"metrik,omitempty"`
	// Catatan mengapa sistem tidak menyarankan level.
	Catatan string `json:"catatan,omitempty"`
}

// Disarankan menandai rekognisi yang menghasilkan level.
func (r Rekognisi) Disarankan() bool {
	return r.Sumber == SumberOtomatis && r.Level >= 0 && r.Level <= 4
}

// ---------------------------------------------------------------------------
// Pemetaan level
// ---------------------------------------------------------------------------

// levelPersen memetakan persentase → level, memakai tangga baku formulir:
// 0% → 0; >0–50% → 1; >50–70% → 2; >70–90% → 3; >90–100% → 4.
func levelPersen(p float64) int {
	switch {
	case p <= 0:
		return 0
	case p <= 50:
		return 1
	case p <= 70:
		return 2
	case p <= 90:
		return 3
	default:
		return 4
	}
}

// levelSampel memetakan jumlah sampel sesuai (dari 10) → level:
// 0 → 0; 1–3 → 1; 4–6 → 2; 7–9 → 3; seluruhnya → 4.
func levelSampel(sesuai, total int) int {
	if total <= 0 {
		return 0
	}
	if sesuai >= total {
		return 4
	}
	switch {
	case sesuai <= 0:
		return 0
	case sesuai <= 3:
		return 1
	case sesuai <= 6:
		return 2
	default:
		return 3
	}
}

// levelHitung memetakan "berapa dari N kegiatan/kriteria terpenuhi" → level.
func levelHitung(n, total int) int {
	if n <= 0 {
		return 0
	}
	if n >= total {
		return 4
	}
	if total <= 4 {
		return n
	}
	return int(float64(n) / float64(total) * 4)
}

// persen menghitung persentase aman-pembagi-nol.
func persen(bagian, total int) float64 {
	if total <= 0 {
		return 0
	}
	return float64(bagian) / float64(total) * 100
}

// ---------------------------------------------------------------------------
// Detektor
// ---------------------------------------------------------------------------

// detektor menghitung saran satu butir dari Fakta.
type detektor func(f Fakta) Rekognisi

// manual membuat rekognisi "harus dinilai manual" dengan alasannya.
func manual(alasan string) Rekognisi {
	return Rekognisi{Level: -1, Sumber: SumberManual, Catatan: alasan,
		Ringkasan: "Butir ini dinilai melalui verifikasi lapangan/bukti dukung — SILITA tidak menyimpan jejaknya."}
}

// kurangData membuat rekognisi tertahan karena datanya belum ada.
func kurangData(alasan string) Rekognisi {
	return Rekognisi{Level: -1, Sumber: SumberDataKurang, Catatan: alasan,
		Ringkasan: "Belum ada data yang cukup di SILITA untuk menyarankan level butir ini."}
}

// dariPersen menyusun rekognisi berbasis persentase.
func dariPersen(bagian, total int, satuan, kalimat string) Rekognisi {
	if total <= 0 {
		return kurangData(fmt.Sprintf("belum ada %s yang tercatat pada masa audit", satuan))
	}
	p := persen(bagian, total)
	return Rekognisi{
		Level:     levelPersen(p),
		Sumber:    SumberOtomatis,
		Ringkasan: fmt.Sprintf("%s: %d dari %d %s (%.1f%%).", kalimat, bagian, total, satuan, p),
		Metrik: []Metrik{
			{Label: "Terpenuhi", Nilai: fmt.Sprintf("%d %s", bagian, satuan)},
			{Label: "Total", Nilai: fmt.Sprintf("%d %s", total, satuan)},
			{Label: "Persentase", Nilai: fmt.Sprintf("%.1f%%", p)},
		},
	}
}

// dariKriteria menyusun rekognisi berbasis daftar kegiatan yang terpenuhi.
//
// takTerpantau berisi kegiatan yang TIDAK meninggalkan jejak di SILITA. Kegiatan
// itu tidak pernah dihitung terpenuhi — kalau dihitung, sistem akan menaikkan
// level atas sesuatu yang tidak pernah diperiksanya. Sebagai gantinya kegiatan
// tersebut disebut terang-terangan agar auditor menaikkan levelnya sendiri
// setelah verifikasi lapangan.
func dariKriteria(terpenuhi, semua, takTerpantau []string, kalimat string) Rekognisi {
	n := len(terpenuhi)
	r := Rekognisi{
		Level:     levelHitung(n, len(semua)),
		Sumber:    SumberOtomatis,
		Ringkasan: fmt.Sprintf("%s: %d dari %d kegiatan terekam di SILITA (%s).", kalimat, n, len(semua), gabung(terpenuhi)),
		Metrik: []Metrik{
			{Label: "Kegiatan terekam", Nilai: gabung(terpenuhi)},
			{Label: "Kegiatan diminta", Nilai: strings.Join(semua, ", ")},
		},
	}
	if len(takTerpantau) > 0 {
		r.Ringkasan += fmt.Sprintf(" Kegiatan %s tidak terekam SILITA — naikkan level bila terverifikasi di lapangan.",
			strings.Join(takTerpantau, " & "))
		r.Metrik = append(r.Metrik, Metrik{
			Label: "Perlu verifikasi manual", Nilai: strings.Join(takTerpantau, ", "),
		})
	}
	return r
}

// dariTahun menyusun rekognisi berbasis intensitas kegiatan per tahun dalam
// kurun waktu penilaian (mis. pemindahan/pemusnahan 5 tahun terakhir).
func dariTahun(tahun []int, kurun int, kalimat string) Rekognisi {
	if kurun <= 0 {
		kurun = 5
	}
	n := len(unikTerurut(tahun))
	return Rekognisi{
		Level:     levelHitung(n, kurun-1),
		Sumber:    SumberOtomatis,
		Ringkasan: fmt.Sprintf("%s pada %d dari %d tahun terakhir (%s).", kalimat, n, kurun, gabungTahun(tahun)),
		Metrik: []Metrik{
			{Label: "Tahun pelaksanaan", Nilai: gabungTahun(tahun)},
			{Label: "Kurun waktu", Nilai: fmt.Sprintf("%d tahun", kurun)},
		},
	}
}

func gabung(v []string) string {
	if len(v) == 0 {
		return "belum ada"
	}
	return strings.Join(v, ", ")
}

func gabungTahun(v []int) string {
	u := unikTerurut(v)
	if len(u) == 0 {
		return "belum ada"
	}
	s := make([]string, len(u))
	for i, t := range u {
		s[i] = fmt.Sprintf("%d", t)
	}
	return strings.Join(s, ", ")
}

func unikTerurut(v []int) []int {
	seen := map[int]bool{}
	out := make([]int, 0, len(v))
	for _, x := range v {
		if x > 0 && !seen[x] {
			seen[x] = true
			out = append(out, x)
		}
	}
	sort.Ints(out)
	return out
}

// kriteriaMasukBaku & kriteriaKeluarBaku adalah kegiatan pengendalian naskah
// dinas menurut tata kearsipan (dipakai sebagai penyebut).
var (
	kriteriaMasukBaku  = []string{"Penerimaan", "Pencatatan", "Pengarahan", "Penyampaian"}
	kriteriaKeluarBaku = []string{"Pencatatan", "Penggandaan", "Pengiriman", "Penyimpanan"}
	// Penggandaan naskah keluar (tembusan/salinan yang benar-benar dibuat)
	// tidak meninggalkan jejak apa pun di SILITA — kolom "tingkat
	// perkembangan" terisi otomatis oleh default JRA, jadi memakainya sebagai
	// bukti penggandaan hanya akan menaikkan nilai secara palsu.
	kriteriaKeluarTakTerpantau = []string{"Penggandaan"}
)

// detektorUP memetakan kode butir instrumen UNIT PENGOLAH → detektor.
var detektorUP = map[string]detektor{
	"1.1.A.1": func(f Fakta) Rekognisi {
		if f.SampelNaskah == 0 {
			return kurangData("belum ada naskah dinas keluar yang dapat dijadikan sampel")
		}
		r := Rekognisi{
			Level:  levelSampel(f.SampelSesuai, f.SampelNaskah),
			Sumber: SumberOtomatis,
			Ringkasan: fmt.Sprintf("Uji kesesuaian tata naskah dinas atas %d sampel naskah keluar terbaru: %d sesuai.",
				f.SampelNaskah, f.SampelSesuai),
			Metrik: []Metrik{
				{Label: "Sampel diuji", Nilai: fmt.Sprintf("%d naskah", f.SampelNaskah)},
				{Label: "Sesuai", Nilai: fmt.Sprintf("%d naskah", f.SampelSesuai)},
			},
		}
		if len(f.SampelTemuan) > 0 {
			r.Metrik = append(r.Metrik, Metrik{Label: "Ketidaksesuaian", Nilai: gabung(f.SampelTemuan)})
		}
		return r
	},
	"1.1.A.2": func(Fakta) Rekognisi {
		return manual("status Tanda Tangan Elektronik terverifikasi tidak direkam SILITA — verifikasi lewat Panter/BeSign atau verifikasi PDF Komdigi")
	},
	"1.1.A.3": func(f Fakta) Rekognisi {
		return dariPersen(f.SuratKeluarBerkas, f.SuratKeluar, "naskah dinas keluar",
			"Naskah dinas keluar yang telah diterbitkan lengkap dengan berkasnya di SILITA")
	},
	"1.1.A.4": func(f Fakta) Rekognisi {
		return dariPersen(f.SuratMasukTindak, f.SuratMasuk, "naskah dinas masuk",
			"Naskah dinas masuk yang telah ditindaklanjuti (didisposisikan) melalui SILITA")
	},
	"1.1.B.1": func(f Fakta) Rekognisi {
		if f.SampelNaskah == 0 {
			return kurangData("belum ada naskah dinas yang dapat dijadikan sampel")
		}
		return Rekognisi{
			Level:  levelSampel(f.SampelSesuai, f.SampelNaskah),
			Sumber: SumberOtomatis,
			Ringkasan: fmt.Sprintf("Sampel naskah dinas konvensional mengikuti hasil uji yang sama: %d dari %d sesuai tata naskah dinas.",
				f.SampelSesuai, f.SampelNaskah),
		}
	},
	"1.1.B.2": func(f Fakta) Rekognisi {
		return dariKriteria(f.KriteriaMasuk, kriteriaMasukBaku, nil, "Pengendalian naskah dinas masuk")
	},
	"1.1.B.3": func(f Fakta) Rekognisi {
		return dariKriteria(f.KriteriaKeluar, kriteriaKeluarBaku, kriteriaKeluarTakTerpantau,
			"Pengendalian naskah dinas keluar")
	},
	"1.2.A.1": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifKeamanan, f.ArsipAktif, "arsip aktif",
			"Arsip aktif yang telah diberi klasifikasi keamanan & akses (SKKAAD) di SILITA")
	},
	"1.2.B.1": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifKeamanan, f.ArsipAktif, "arsip aktif",
			"Layanan arsip aktif konvensional bersandar pada SKKAAD yang tercatat di SILITA")
	},
	"1.3.A.1": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifBerkas, f.ArsipAktif, "arsip aktif",
			"Pemberkasan arsip aktif (kode klasifikasi & indeks terisi) di SILITA")
	},
	"1.3.A.2": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifBerkas, f.ArsipAktif, "arsip aktif",
			"Rata-rata pemberkasan arsip aktif pada aplikasi")
	},
	"1.3.A.3": func(f Fakta) Rekognisi { return daftarArsip(f, f.ArsipAktifBerkas, f.ArsipAktif, "aktif") },
	"1.3.A.4": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifDalamRetensi, f.ArsipAktif, "arsip aktif",
			"Arsip aktif yang MASIH berada dalam retensi aktif sesuai JRA")
	},
	"1.3.B.1": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifBerkas, f.ArsipAktif, "arsip aktif",
			"Pemberkasan arsip aktif konvensional yang terdaftar di SILITA")
	},
	"1.3.B.2": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifBerkas, f.ArsipAktif, "arsip aktif",
			"Persentase pemberkasan arsip aktif konvensional")
	},
	"1.3.B.3": func(f Fakta) Rekognisi { return daftarArsip(f, f.ArsipAktifBerkas, f.ArsipAktif, "aktif") },
	"1.3.B.4": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifDalamRetensi, f.ArsipAktif, "arsip aktif",
			"Arsip aktif yang belum melewati retensi aktif sesuai JRA")
	},
	"1.3.B.5": func(Fakta) Rekognisi {
		return manual("kesesuaian sarana penyimpanan fisik (filing cabinet, folder, guide) dinilai lewat observasi lapangan")
	},
	"1.3.B.6": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipAktifAlihMedia, f.ArsipAktifPermanen, "arsip berpotensi permanen",
			"Alih media arsip aktif berpotensi permanen (berkas digital tersimpan di SILITA)")
	},
	"1.3.B.7": func(Fakta) Rekognisi {
		return manual("pengelolaan arsip vital (daftar, pelindungan, penyelamatan) belum direkam SILITA sebagai kategori tersendiri")
	},
	"1.4.A.1": func(f Fakta) Rekognisi { return pemindahan(f) },
	"1.4.B.1": func(f Fakta) Rekognisi { return pemindahan(f) },
	"1.4.B.2": func(f Fakta) Rekognisi {
		return dariTahun(f.TahunPemindahan, f.KurunTahun, "Pemindahan arsip inaktif dilaksanakan")
	},
	"2.1.1": func(Fakta) Rekognisi {
		return manual("ketersediaan arsiparis tersertifikasi dinilai dari data kepegawaian & sertifikat")
	},
	"2.1.2": func(Fakta) Rekognisi {
		return manual("jumlah arsiparis tersertifikasi dinilai dari data kepegawaian & sertifikat")
	},
	"2.1.3": func(Fakta) Rekognisi {
		return manual("kompetensi teknis pengelola arsip dinilai dari sertifikat diklat kearsipan")
	},
	"2.2.B.1": func(Fakta) Rekognisi {
		return manual("kriteria sarana penyimpanan arsip aktif dinilai lewat observasi lapangan")
	},
	"2.2.B.2": func(Fakta) Rekognisi {
		return manual("penyimpanan arsip kartografi/kearsitekturan/foto dinilai lewat observasi lapangan")
	},
}

// detektorUK memetakan kode butir instrumen UNIT KEARSIPAN → detektor.
var detektorUK = map[string]detektor{
	"1.1.1": func(f Fakta) Rekognisi {
		return dariKriteria(f.KriteriaMasuk, kriteriaMasukBaku, nil, "Pengendalian naskah dinas masuk")
	},
	"1.1.2": func(f Fakta) Rekognisi {
		return dariKriteria(f.KriteriaKeluar, kriteriaKeluarBaku, kriteriaKeluarTakTerpantau,
			"Pengendalian naskah dinas keluar")
	},
	"1.2.1": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipInaktifKeamanan, f.ArsipInaktif, "arsip inaktif",
			"Arsip inaktif yang telah berklasifikasi keamanan & akses (SKKAAD)")
	},
	"1.3.1": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipInaktifTertata, f.ArsipInaktif, "arsip inaktif",
			"Penataan arsip inaktif (nomor boks/lokasi simpan terisi) di SILITA")
	},
	"1.3.2": func(f Fakta) Rekognisi {
		return daftarArsip(f, f.ArsipInaktifLengkap, f.ArsipInaktif, "inaktif")
	},
	"1.3.3": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipInaktifLengkap, f.ArsipInaktif, "arsip inaktif",
			"Daftar arsip inaktif yang metadatanya lengkap sesuai ketentuan")
	},
	"1.3.4": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipInaktifDalamRetensi, f.ArsipInaktif, "arsip inaktif",
			"Arsip inaktif yang belum melewati retensi inaktif sesuai JRA")
	},
	"1.3.5": func(Fakta) Rekognisi {
		return manual("kesesuaian sarana penyimpanan arsip inaktif dinilai lewat observasi lapangan")
	},
	"1.3.6": func(f Fakta) Rekognisi {
		return dariPersen(f.ArsipInaktifAlihMedia, f.ArsipInaktifPermanen, "arsip berpotensi permanen",
			"Alih media arsip inaktif berpotensi permanen (berkas digital tersimpan di SILITA)")
	},
	"1.4.1": func(f Fakta) Rekognisi { return pemindahan(f) },
	"1.4.2": func(f Fakta) Rekognisi {
		return dariTahun(f.TahunPemindahan, f.KurunTahun, "Pemindahan arsip inaktif ke Unit Kearsipan I dilaksanakan")
	},
	"1.4.3": func(f Fakta) Rekognisi {
		return penyusutan(f.Dimusnahkan, f.BAPemusnahan, f.TahunPemusnahan, f.KurunTahun, "Pemusnahan arsip")
	},
	"1.4.4": func(f Fakta) Rekognisi {
		return penyusutan(f.Diserahkan, f.BAPenyerahan, f.TahunPenyerahan, f.KurunTahun, "Penyerahan arsip statis")
	},
	"2.1.1": func(Fakta) Rekognisi {
		return manual("ketersediaan arsiparis tersertifikasi dinilai dari data kepegawaian & sertifikat")
	},
	"2.1.2": func(Fakta) Rekognisi {
		return manual("jumlah arsiparis tersertifikasi dinilai dari data kepegawaian & sertifikat")
	},
	"2.1.3": func(Fakta) Rekognisi {
		return manual("pengembangan kompetensi arsiparis dinilai dari bukti diklat & angka kredit")
	},
	"2.1.4": func(Fakta) Rekognisi {
		return manual("kompetensi teknis pengelola arsip dinilai dari sertifikat diklat kearsipan")
	},
	"2.2.1": func(Fakta) Rekognisi {
		return manual("kriteria ruangan penyimpanan arsip inaktif dinilai lewat observasi lapangan")
	},
	"2.2.2": func(Fakta) Rekognisi {
		return manual("kriteria peralatan penyimpanan arsip inaktif dinilai lewat observasi lapangan")
	},
}

// daftarArsip menilai ketersediaan & kelengkapan daftar arsip — SILITA selalu
// dapat menerbitkannya, sehingga yang dinilai adalah kelengkapan isinya.
func daftarArsip(f Fakta, lengkap, total int, jenis string) Rekognisi {
	if total <= 0 {
		return kurangData("belum ada arsip " + jenis + " yang terdaftar")
	}
	r := dariPersen(lengkap, total, "arsip "+jenis,
		"Daftar arsip "+jenis+" dapat diterbitkan SILITA (menu Arsip & Penyusutan → Ekspor); kelengkapan metadatanya")
	if f.DaftarArsipTersedia && r.Level < 1 {
		r.Level = 1
		r.Ringkasan += " Daftar sudah tersedia, namun metadatanya belum terisi."
	}
	return r
}

// pemindahan menilai pelaksanaan pemindahan arsip inaktif dari jejak transisi
// status aktif → inaktif beserta Berita Acaranya.
func pemindahan(f Fakta) Rekognisi {
	if f.Dipindahkan <= 0 {
		return Rekognisi{
			Level: 0, Sumber: SumberOtomatis,
			Ringkasan: "Belum ada arsip yang dipindahkan dari aktif ke inaktif pada kurun waktu penilaian.",
			Metrik:    []Metrik{{Label: "Arsip dipindahkan", Nilai: "0"}},
		}
	}
	r := dariTahun(f.TahunPemindahan, f.KurunTahun, "Pemindahan arsip inaktif terekam")
	r.Metrik = append(r.Metrik, Metrik{Label: "Arsip dipindahkan", Nilai: fmt.Sprintf("%d berkas", f.Dipindahkan)})
	return r
}

// penyusutan menilai pemusnahan/penyerahan: selain intensitas per tahun, Berita
// Acara wajib ada (PP 28/2012) — tanpa BA, level ditahan maksimal 2.
func penyusutan(jumlah, denganBA int, tahun []int, kurun int, kalimat string) Rekognisi {
	if jumlah <= 0 {
		return Rekognisi{
			Level: 0, Sumber: SumberOtomatis,
			Ringkasan: kalimat + " belum pernah dilaksanakan pada kurun waktu penilaian.",
			Metrik:    []Metrik{{Label: "Jumlah", Nilai: "0"}},
		}
	}
	r := dariTahun(tahun, kurun, kalimat+" dilaksanakan")
	r.Metrik = append(r.Metrik,
		Metrik{Label: "Jumlah arsip", Nilai: fmt.Sprintf("%d berkas", jumlah)},
		Metrik{Label: "Bernomor Berita Acara", Nilai: fmt.Sprintf("%d berkas", denganBA)})
	if denganBA < jumlah && r.Level > 2 {
		r.Level = 2
		r.Ringkasan += " Sebagian pelaksanaan belum dilengkapi nomor Berita Acara, sehingga level ditahan."
	}
	return r
}

// ---------------------------------------------------------------------------
// Antarmuka publik
// ---------------------------------------------------------------------------

// Kenali menyusun saran level untuk SELURUH butir instrumen sebuah unit.
// Hasilnya berupa peta kode butir → rekognisi; butir tanpa detektor dikembalikan
// sebagai SumberManual agar tampil apa adanya di antarmuka.
func Kenali(ins *Instrumen, f Fakta) map[string]Rekognisi {
	tabel := detektorUP
	if ins.Unit == UnitKearsipan {
		tabel = detektorUK
	}
	out := make(map[string]Rekognisi, ins.JumlahButir())
	for _, ref := range ins.Butir() {
		kode := ref.Pernyataan.Kode
		var r Rekognisi
		if d, ok := tabel[kode]; ok {
			r = d(f)
		} else {
			r = manual("butir ini belum memiliki pemetaan rekognisi otomatis")
		}
		r.Kode = kode
		if r.Disarankan() {
			r.Opsi = hurufOpsi(ref.Pernyataan, r.Level)
		}
		out[kode] = r
	}
	return out
}

// hurufOpsi mencari huruf opsi (a–e) yang bersesuaian dengan sebuah level.
func hurufOpsi(p *Pernyataan, level int) string {
	for _, o := range p.Opsi {
		if o.Level == level {
			return o.Huruf
		}
	}
	return ""
}
