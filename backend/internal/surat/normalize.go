package surat

import (
	"regexp"
	"strings"
)

// ---------------------------------------------------------------------------
// Pembersihan lapisan teks surat (pra-rekognisi)
//
// MASALAH NYATA YANG DIPECAHKAN — PDF terbitan SRIKANDI.
// Hampir seluruh surat masuk Kecamatan Tamalanrea kini datang sebagai PDF
// SRIKANDI. Berkas itu dicetak dari template, dan template-nya meninggalkan
// NAMA PENANDA (placeholder) pada lapisan teks PDF — tidak terlihat mata,
// tetapi terbaca pdftotext:
//
//	Nomor   :   ${nomor_naskah}
//	            600.1.17.3/6662/DLH/IX/2026
//	Sifat   :   ${sifat}
//	            Biasa
//
// Akibatnya parser lama membaca "${nomor_naskah}" sebagai nomor surat, dan
// karena nomor itu palsu, tebakan asal instansi dari kode nomor ikut gagal.
// Lebih buruk pada tanggal: SRIKANDI menyisipkan penanda di TENGAH tanggal,
//
//	Makassar, 11
//	${tanggal_naskah}
//	September 2026
//
// sehingga "11 September 2026" tidak pernah utuh dan parser jatuh ke cadangan
// "ambil tanggal terakhir pada dokumen" — yang justru mengambil tanggal
// kegiatan. Itulah sebabnya banyak surat masuk tercatat bertanggal LEBIH BARU
// daripada tanggal diterimanya.
//
// Lapisan ini membersihkan teks SEBELUM heuristik field berjalan: penanda
// dibuang, baris yang isinya hanya penanda dihapus, lalu tanggal yang
// terpotong disambung kembali. Aman untuk surat non-SRIKANDI — bila tidak ada
// penanda, teks kembali apa adanya.
// ---------------------------------------------------------------------------

// rePenanda menangkap penanda template: ${...}, {{...}}, dan [[...]].
var rePenanda = regexp.MustCompile(`\$\{[^}\n]*\}|\{\{[^}\n]*\}\}|\[\[[^\]\n]*\]\]`)

// reEkorTanggal: baris yang BERAKHIR dengan "Kota, 11" — separuh awal tanggal
// yang terpotong penanda.
var reEkorTanggal = regexp.MustCompile(`,\s*\d{1,2}\s*$`)

// reKepalaBulanTahun: baris yang DIMULAI dengan "September 2026" — separuh
// akhir tanggal yang terpotong.
var reKepalaBulanTahun = regexp.MustCompile(`^([A-Za-z]+)\s+((?:19|20)\d{2})\b`)

// reSpasiGaris merapikan "600.1 / 6662 / DLH" menjadi "600.1/6662/DLH".
var reSpasiGaris = regexp.MustCompile(`\s*/\s*`)

// rePemisahLabelOCR memperbaiki salah-baca OCR yang paling sering terjadi pada
// surat hasil pindai: tanda titik dua pada baris berlabel terbaca sebagai
// angka/huruf tegak — "Nomor 1 600.1.17.3/…", "Waktu | 09.00", "Acara l Rapat".
//
// Perbaikan dibatasi pada LABEL NASKAH DINAS yang memang dikenal (daftar di
// dalam pola). Tanpa batasan itu, kalimat biasa seperti "Makassar 1 Januari"
// ikut berubah dan justru merusak isi surat.
var rePemisahLabelOCR = regexp.MustCompile(
	`(?i)^([ \t]*)((?:nomor surat|nomor naskah|nomor|no|sifat|lampiran|lamp|hal|perihal|` +
		`waktu|pukul|jam|tempat|lokasi|acara|kegiatan|agenda|hari\s*/\s*tanggal|hari|` +
		`tanggal|tgl|kepada|yth\.?|yang terhormat|dari|nama|jabatan|dasar|tembusan)` +
		`)[ \t]*[1IilǀĺΙ|¦!]([ \t]+)(\S.*)$`)

// MengandungPenanda melaporkan apakah sebuah nilai masih berupa penanda
// template (mis. "${sifat}") — nilai seperti itu harus diperlakukan sebagai
// TIDAK TERBACA, bukan sebagai isi surat.
func MengandungPenanda(s string) bool { return rePenanda.MatchString(s) }

// NormalizeText membersihkan hasil ekstraksi teks surat agar siap dipindai:
//  1. penanda template dibuang;
//  2. baris yang menjadi kosong KARENA penanda dihapus seluruhnya, sehingga
//     label dan nilainya kembali berdampingan;
//  3. tanggal yang terpotong antar-baris disambung kembali.
//
// Teks tanpa penanda dikembalikan praktis tanpa perubahan.
func NormalizeText(text string) string {
	if text == "" {
		return ""
	}

	raw := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
	bersih := make([]string, 0, len(raw))
	for _, baris := range raw {
		adaPenanda := rePenanda.MatchString(baris)
		if adaPenanda {
			baris = rePenanda.ReplaceAllString(baris, "")
		}
		// Baris yang isinya HANYA penanda: buang, jangan sisakan baris kosong
		// yang memisahkan label dari nilainya.
		if adaPenanda && strings.TrimSpace(baris) == "" {
			continue
		}
		bersih = append(bersih, rapikanPemisahLabelOCR(strings.TrimRight(baris, " \t")))
	}

	return strings.Join(sambungTanggalTerpotong(bersih), "\n")
}

// rapikanPemisahLabelOCR menormalkan pemisah label–nilai hasil OCR menjadi
// titik dua yang sebenarnya, sehingga seluruh heuristik field di fields.go
// tidak perlu mengenal setiap variasi salah-baca OCR.
func rapikanPemisahLabelOCR(baris string) string {
	if m := rePemisahLabelOCR.FindStringSubmatch(baris); m != nil {
		return m[1] + strings.TrimRight(m[2], " \t") + ": " + m[4]
	}
	return baris
}

// sambungTanggalTerpotong menyatukan "Makassar, 11" + "September 2026" menjadi
// satu baris "Makassar, 11 September 2026" sehingga pola tanggal surat
// ("Kota, dd Bulan yyyy") dapat dikenali kembali. Penyambungan hanya dilakukan
// bila baris berikutnya memang DIMULAI nama bulan Indonesia yang sah —
// syarat itu mencegah baris lain tersambung tanpa sengaja.
func sambungTanggalTerpotong(lines []string) []string {
	out := make([]string, 0, len(lines))
	for i := 0; i < len(lines); i++ {
		cur := lines[i]
		if !reEkorTanggal.MatchString(cur) {
			out = append(out, cur)
			continue
		}
		// Cari baris berisi berikutnya (lewati baris kosong).
		j := i + 1
		for j < len(lines) && strings.TrimSpace(lines[j]) == "" {
			j++
		}
		if j >= len(lines) {
			out = append(out, cur)
			continue
		}
		next := strings.TrimSpace(lines[j])
		m := reKepalaBulanTahun.FindStringSubmatch(next)
		if m == nil {
			out = append(out, cur)
			continue
		}
		if _, ok := monthID[strings.ToLower(m[1])]; !ok {
			out = append(out, cur)
			continue
		}
		// Sambung; sisa baris kedua (bila ada) tetap dipertahankan agar tidak
		// ada isi surat yang hilang.
		out = append(out, strings.TrimRight(cur, " \t")+" "+m[1]+" "+m[2])
		if sisa := strings.TrimSpace(next[len(m[0]):]); sisa != "" {
			out = append(out, sisa)
		}
		i = j
	}
	return out
}

// ---------------------------------------------------------------------------
// Pengambilan nilai berlabel ("Nomor : ...", "Sifat : ...")
// ---------------------------------------------------------------------------

// reBarisLabel memecah sebuah baris menjadi label dan nilainya.
var reBarisLabel = regexp.MustCompile(`^\s*([A-Za-z][A-Za-z./ ]{1,28}?)\s*[:：]\s*(.*)$`)

// nilaiKosong: penulisan "tidak ada" pada surat dinas — diperlakukan kosong
// agar form tidak terisi sampah seperti "---".
var nilaiKosong = map[string]bool{
	"": true, "-": true, "--": true, "---": true, "–": true, "—": true,
	".": true, "..": true, "...": true, "nihil": true, "tidak ada": true,
}

// isNilaiKosong melaporkan apakah sebuah nilai label layak dianggap kosong.
//
// Termasuk di dalamnya sisa salah-baca OCR yang sangat pendek: pada surat
// pindai, "Lampiran : —" sering terbaca "Lampiran po". Nilai satu-dua karakter
// tidak pernah menjadi isi field surat yang sah, jadi lebih baik dikosongkan
// daripada mengotori form.
func isNilaiKosong(s string) bool {
	s = strings.TrimSpace(s)
	if len([]rune(s)) <= 2 && !angkaSaja(s) {
		return true
	}
	return nilaiKosong[strings.ToLower(s)]
}

// angkaSaja melaporkan apakah s hanya berisi angka — "1" pada "Lampiran: 1"
// adalah isi yang sah, jadi jangan dibuang.
func angkaSaja(s string) bool {
	if s == "" {
		return false
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

// labelValue mengambil nilai sebuah label surat dari daftar baris.
//
// Kecerdasan yang ditambahkan (inti perbaikan SRIKANDI): bila nilai pada baris
// label itu KOSONG — karena isinya tadi hanya penanda template — nilai diambil
// dari baris berisi BERIKUTNYA, asalkan baris itu bukan label lain. Inilah yang
// membuat
//
//	Nomor :
//	600.1.17.3/6662/DLH/IX/2026
//
// terbaca sebagai nomor surat yang benar.
func labelValue(lines []string, labels ...string) string {
	cocok := func(l string) bool {
		l = strings.ToLower(strings.TrimSpace(l))
		l = strings.TrimSuffix(l, ".")
		for _, want := range labels {
			if l == want {
				return true
			}
		}
		return false
	}

	for i, baris := range lines {
		m := reBarisLabel.FindStringSubmatch(baris)
		if m == nil || !cocok(m[1]) {
			continue
		}
		if v := clean(m[2]); !isNilaiKosong(v) {
			return v
		}
		// Nilai kosong → lirik maksimal dua baris berisi berikutnya.
		dilihat := 0
		for j := i + 1; j < len(lines) && dilihat < 2; j++ {
			next := clean(lines[j])
			if next == "" {
				continue
			}
			dilihat++
			if reBarisLabel.MatchString(lines[j]) {
				break // sudah masuk label lain — nilainya memang kosong
			}
			if !isNilaiKosong(next) {
				return next
			}
		}
		return ""
	}
	return ""
}
