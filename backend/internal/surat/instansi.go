package surat

import (
	"regexp"
	"sort"
	"strings"
	"sync"
)

// instansiByKode memetakan kode singkat pada nomor surat (mis. "DLH",
// "DISKOMINFO") ke nama instansi resmi. Dipakai untuk menebak asal surat dari
// nomornya — murni kamus (tanpa AI).
//
// Kode yang dipakai PENULIS SURAT, bukan kode ideal: daftar ini disusun dari
// nomor surat masuk yang sudah terdaftar di SILITA, dan nama hasilnya
// mengikuti penulisan yang dipakai petugas kearsipan Tamalanrea (mis. kode
// "RSDKM" → "RSUD Daya", bukan nama panjangnya) supaya Buku Surat tetap
// konsisten dengan arsip yang sudah ada.
//
// Kode satuan kerja di bawah Sekretariat Daerah (mis. "Adm.Pemb", "SP.BPBJ")
// dipetakan ke "Sekretariat Daerah" karena itulah asal instansi yang dicatat
// petugas untuk surat-surat tersebut.
var instansiByKode = map[string]string{
	// Kecamatan & internal
	"KCT": "Kecamatan Tamalanrea",

	// Sekretariat Daerah dan bagian-bagiannya
	"SETDA":    "Sekretariat Daerah",
	"SEKDA":    "Sekretariat Daerah",
	"ADM.PEMB": "Sekretariat Daerah",
	"ADMPEMB":  "Sekretariat Daerah",
	"SP.BPBJ":  "Sekretariat Daerah",
	"BPBJ":     "Sekretariat Daerah",
	"HUKUM":    "Sekretariat Daerah",
	"ORTALA":   "Sekretariat Daerah",

	// Dinas
	"DISPORA":     "Dinas Pemuda dan Olahraga",
	"DISDIK":      "Dinas Pendidikan",
	"DINKES":      "Dinas Kesehatan",
	"DISKES":      "Dinas Kesehatan",
	"DISDUKCAPIL": "Dinas Kependudukan dan Pencatatan Sipil",
	"DUKCAPIL":    "Dinas Kependudukan dan Pencatatan Sipil",
	"DISHUB":      "Dinas Perhubungan",
	"DLH":         "Dinas Lingkungan Hidup",
	"DLHK":        "Dinas Lingkungan Hidup",
	"DISKOMINFO":  "Dinas Komunikasi dan Informatika",
	"KOMINFO":     "Dinas Komunikasi dan Informatika",
	"DPMPTSP":     "Dinas Penanaman Modal dan Pelayanan Terpadu Satu Pintu",
	"DINSOS":      "Dinas Sosial",
	"DP3A":        "Dinas Pemberdayaan Perempuan dan Perlindungan Anak",
	"DPPPA":       "Dinas Pemberdayaan Perempuan dan Perlindungan Anak",
	"DPPKB":       "Dinas Pengendalian Penduduk dan Keluarga Berencana",
	"DP2KB":       "Dinas Pengendalian Penduduk dan Keluarga Berencana",
	"DISPERKIM":   "Dinas Perumahan dan Kawasan Permukiman",
	"DPRKP":       "Dinas Perumahan dan Kawasan Permukiman",
	"DPU":         "Dinas Pekerjaan Umum",
	"DISPU":       "Dinas Pekerjaan Umum",
	"DISBUDPAR":   "Dinas Kebudayaan dan Pariwisata",
	"DISPAR":      "Dinas Kebudayaan dan Pariwisata",
	"DKP":         "Dinas Ketahanan Pangan",
	"DPKP":        "Dinas Pertanian dan Ketahanan Pangan",
	"DISNAKER":    "Dinas Ketenagakerjaan",
	"DISKOPUKM":   "Dinas Koperasi dan Usaha Kecil Menengah",
	"DKUKM":       "Dinas Koperasi dan Usaha Kecil Menengah",
	"DISDAG":      "Dinas Perdagangan",
	"DISPERINDAG": "Dinas Perindustrian dan Perdagangan",
	"DISPUSIP":    "Dinas Perpustakaan dan Kearsipan",
	"DPK":         "Dinas Perpustakaan dan Kearsipan",
	"DISKAR":      "Dinas Pemadam Kebakaran dan Penyelamatan",
	"DISPERUM":    "Dinas Perumahan dan Kawasan Permukiman",

	// Badan
	"BKPSDMD":    "Badan Kepegawaian dan Pengembangan Sumber Daya Manusia Daerah",
	"BKPSDM":     "Badan Kepegawaian dan Pengembangan Sumber Daya Manusia",
	"BKD":        "Badan Kepegawaian Daerah",
	"BAPPEDA":    "Badan Perencanaan Pembangunan Daerah",
	"BPKAD":      "Badan Pengelola Keuangan dan Aset Daerah",
	"BAPENDA":    "Badan Pendapatan Daerah",
	"KESBANGPOL": "Badan Kesatuan Bangsa dan Politik",
	"BPBD":       "Badan Penanggulangan Bencana Daerah",
	"BPS":        "Badan Pusat Statistik",
	"BNN":        "Badan Narkotika Nasional",

	// Lembaga lain
	"SATPOLPP":    "Satuan Polisi Pamong Praja",
	"POLPP":       "Satuan Polisi Pamong Praja",
	"ITDA":        "Inspektorat Daerah",
	"INSPEKTORAT": "Inspektorat Daerah",
	"RSDKM":       "RSUD Daya",
	"RSUD":        "RSUD Daya",
	"PUSKESMAS":   "Puskesmas",
	"DPRD":        "Dewan Perwakilan Rakyat Daerah",
	"KEMENAG":     "Kementerian Agama",
	"KEMENPANRB":  "Kementerian Pendayagunaan Aparatur Negara dan Reformasi Birokrasi",
	"MENPANRB":    "Kementerian Pendayagunaan Aparatur Negara dan Reformasi Birokrasi",
	"KEMENDAGRI":  "Kementerian Dalam Negeri",
	"ANRI":        "Arsip Nasional Republik Indonesia",
}

var (
	kodeSplit = regexp.MustCompile(`[^A-Za-z]+`)

	// kodeUrut menyimpan kunci kamus terurut dari yang TERPANJANG. Pencarian
	// substring wajib deterministik: iterasi langsung atas map membuat
	// hasilnya berubah-ubah antar-request bila dua kode sama-sama cocok
	// (mis. "DPK" dan "DPKP"), sehingga asal instansi surat yang sama bisa
	// berbeda tiap kali dibaca.
	kodeUrutOnce sync.Once
	kodeUrut     []string
)

func kodeTerurut() []string {
	kodeUrutOnce.Do(func() {
		kodeUrut = make([]string, 0, len(instansiByKode))
		for k := range instansiByKode {
			kodeUrut = append(kodeUrut, k)
		}
		sort.Slice(kodeUrut, func(i, j int) bool {
			if len(kodeUrut[i]) != len(kodeUrut[j]) {
				return len(kodeUrut[i]) > len(kodeUrut[j])
			}
			return kodeUrut[i] < kodeUrut[j]
		})
	})
	return kodeUrut
}

// InstansiFromNomor menebak nama instansi dari kode pada nomor surat.
//
// Urutan pencocokan dibuat dari yang paling tepat ke paling longgar:
//  1. segmen antar-garis-miring apa adanya (menangani kode bertitik seperti
//     "Adm.Pemb" dan "SP.BPBJ");
//  2. segmen yang dipecah lagi pada karakter non-huruf;
//  3. cadangan: substring, dicoba dari kode terpanjang lebih dulu.
func InstansiFromNomor(nomor string) string {
	if nomor == "" {
		return ""
	}
	up := strings.ToUpper(nomor)

	// 1) Segmen antar "/" apa adanya — kode bertitik tetap utuh.
	segmen := strings.Split(up, "/")
	for _, seg := range segmen {
		seg = strings.Trim(strings.TrimSpace(seg), ".,;:-")
		if seg == "" {
			continue
		}
		if v, ok := instansiByKode[seg]; ok {
			return v
		}
	}

	// 2) Segmen dipecah pada karakter non-huruf.
	for _, seg := range kodeSplit.Split(up, -1) {
		seg = strings.TrimSpace(seg)
		if seg == "" {
			continue
		}
		if v, ok := instansiByKode[seg]; ok {
			return v
		}
	}

	// 3) Cadangan substring, deterministik (kode terpanjang menang).
	for _, kode := range kodeTerurut() {
		if len(kode) >= 4 && strings.Contains(up, kode) {
			return instansiByKode[kode]
		}
	}
	return ""
}

// ---------------------------------------------------------------------------
// Perapian nama instansi hasil kop surat
// ---------------------------------------------------------------------------

// reKopIndukPemda menangkap kop berlapis "PEMERINTAH KOTA MAKASSAR <LEMBAGA>".
var reKopIndukPemda = regexp.MustCompile(`(?i)^PEMERINTAH\s+KOTA\s+MAKASSAR\s+(.+)$`)

// awalanLembaga: kata pembuka nama lembaga yang berdiri sendiri — hanya bila
// sisa kop dimulai salah satu kata ini, induk "PEMERINTAH KOTA MAKASSAR" boleh
// dibuang. Untuk kop provinsi/kementerian nama induk tetap dipertahankan
// karena di situlah informasi asalnya.
var awalanLembaga = []string{
	"DINAS", "BADAN", "SEKRETARIAT", "KECAMATAN", "KELURAHAN", "KANTOR",
	"INSPEKTORAT", "SATUAN", "BAGIAN", "RUMAH SAKIT", "RSUD", "PUSKESMAS",
	"DEWAN", "LEMBAGA", "UNIT", "BALAI",
}

// kataSambungID: kata yang tetap huruf kecil di tengah nama lembaga.
var kataSambungID = map[string]bool{
	"dan": true, "atau": true, "di": true, "ke": true, "dari": true, "pada": true,
	"untuk": true, "yang": true, "atas": true, "serta": true, "dalam": true,
}

// RapikanNamaInstansi membakukan nama instansi hasil pembacaan kop surat:
// induk "PEMERINTAH KOTA MAKASSAR" dibuang bila sisanya sudah menyebut nama
// lembaga, lalu huruf kapital blok diubah menjadi Huruf Kapital Di Awal Kata.
//
// Tujuannya satu: kop surat dan kamus kode menghasilkan penulisan yang SAMA,
// sehingga kolom "Asal instansi" di Buku Surat bisa difilter dan diurutkan
// tanpa satu instansi muncul dalam dua ejaan berbeda.
func RapikanNamaInstansi(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	if m := reKopIndukPemda.FindStringSubmatch(s); m != nil {
		sisa := strings.TrimSpace(m[1])
		up := strings.ToUpper(sisa)
		for _, awalan := range awalanLembaga {
			if strings.HasPrefix(up, awalan) {
				s = sisa
				break
			}
		}
	}
	return titleCaseID(s)
}

// titleCaseID mengubah teks kapital blok menjadi huruf kapital di awal kata,
// dengan kata sambung tetap kecil. Teks yang memang sudah bercampur huruf
// besar-kecil (mis. nama yang diketik manual) dibiarkan apa adanya.
func titleCaseID(s string) string {
	if s != strings.ToUpper(s) {
		return s // bukan kapital blok — jangan diutak-atik
	}
	kata := strings.Fields(strings.ToLower(s))
	for i, w := range kata {
		if i > 0 && kataSambungID[w] {
			continue
		}
		kata[i] = kapitalAwal(w)
	}
	return strings.Join(kata, " ")
}

// kapitalAwal mengapitalkan huruf pertama setiap bagian kata (menangani
// "kota/kabupaten" dan singkatan berpenghubung).
func kapitalAwal(w string) string {
	ubah := func(s string) string {
		if s == "" {
			return s
		}
		r := []rune(s)
		return strings.ToUpper(string(r[0])) + string(r[1:])
	}
	for _, sep := range []string{"/", "-"} {
		if strings.Contains(w, sep) {
			bagian := strings.Split(w, sep)
			for i := range bagian {
				bagian[i] = ubah(bagian[i])
			}
			return strings.Join(bagian, sep)
		}
	}
	return ubah(w)
}
