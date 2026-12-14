package surat

import (
	"strings"
	"testing"
	"time"
)

// suratTugas meniru keluaran pdftotext untuk surat dinas digital (SRIKANDI).
const suratTugas = `PEMERINTAH KOTA MAKASSAR KECAMATAN TAMALANREA
Alamat: Jln Perintis Kemerdekaan No. 116 Kode Pos: 90245
E-mail: kecamatan.tamalana@gmail.com

SURAT TUGAS
Nomor: 800/150/KCT/III/2026

Dasar: Surat Sekretaris Daerah Kota Makassar Nomor: 800/9/BKPSDMD/1/2026

MEMERINTAHKAN

Kepada Yth. Budi Contoh, S.T

Untuk mengikuti Pelatihan Dasar (Latsar) CPNS yang dilaksanakan pada 29 Maret 2026.

Makassar, 27 Maret 2026
Camat Tamalanrea
Andi Patroli, SH., MH
`

func mustDate(y int, m time.Month, d int) time.Time {
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func TestParseFields_SuratTugas(t *testing.T) {
	p := ParseFields(suratTugas)

	if p.Nomor != "800/150/KCT/III/2026" {
		t.Errorf("Nomor = %q", p.Nomor)
	}
	// Asal instansi ditebak dari kode "KCT" pada nomor surat.
	if p.AsalInstansi != "Kecamatan Tamalanrea" {
		t.Errorf("AsalInstansi = %q", p.AsalInstansi)
	}
	if p.TanggalSurat == nil || !p.TanggalSurat.Equal(mustDate(2026, 3, 27)) {
		t.Errorf("TanggalSurat = %v", p.TanggalSurat)
	}
	if p.TanggalAcara == nil || !p.TanggalAcara.Equal(mustDate(2026, 3, 29)) {
		t.Errorf("TanggalAcara = %v", p.TanggalAcara)
	}
	if p.Tujuan == "" || !p.Confidence["tujuan"] {
		t.Errorf("Tujuan = %q", p.Tujuan)
	}
	if p.Pengirim == "" {
		t.Errorf("Pengirim kosong, harusnya terdeteksi nama penanda tangan")
	}
}

const suratUndangan = `PEMERINTAH KOTA MAKASSAR
BADAN KEPEGAWAIAN DAN PENGEMBANGAN SUMBER DAYA MANUSIA DAERAH

Nomor: 005/210/BKPSDMD/VI/2026
Lampiran: 1 (satu) berkas
Perihal: Undangan Rapat Koordinasi

Kepada Yth. Camat Tamalanrea di Makassar

Mengundang Bapak/Ibu untuk menghadiri rapat yang dilaksanakan pada 24 Juni 2026.

Makassar, 20 Juni 2026
`

func TestParseFields_Undangan(t *testing.T) {
	p := ParseFields(suratUndangan)
	if p.Perihal != "Undangan Rapat Koordinasi" {
		t.Errorf("Perihal = %q", p.Perihal)
	}
	if p.Lampiran != "1 (satu) berkas" {
		t.Errorf("Lampiran = %q", p.Lampiran)
	}
	if p.TanggalSurat == nil || !p.TanggalSurat.Equal(mustDate(2026, 6, 20)) {
		t.Errorf("TanggalSurat = %v", p.TanggalSurat)
	}
}

func sampleCats() []KategoriKeywords {
	return []KategoriKeywords{
		{ID: 1, Keywords: []WeightedKeyword{{"undangan", 3}, {"rapat", 2}, {"mengundang", 2}}},
		{ID: 2, Keywords: []WeightedKeyword{{"tugas", 3}, {"memerintahkan", 2}, {"latsar", 2}}},
		{ID: 3, Keywords: []WeightedKeyword{{"cuti", 3}}},
	}
}

func TestClassify(t *testing.T) {
	if id, score := Classify(suratTugas, sampleCats()); id != 2 || score == 0 {
		t.Errorf("Surat Tugas → id=%d score=%d, mau id=2", id, score)
	}
	if id, _ := Classify(suratUndangan, sampleCats()); id != 1 {
		t.Errorf("Undangan → id=%d, mau id=1", id)
	}
	if id, score := Classify("teks tanpa kata kunci apa pun", sampleCats()); id != 0 || score != 0 {
		t.Errorf("tanpa match → id=%d score=%d, mau 0/0", id, score)
	}
}

func TestLearnKeywords(t *testing.T) {
	kws := LearnKeywords("Undangan Rapat Koordinasi", suratUndangan, 6)
	if len(kws) == 0 {
		t.Fatal("LearnKeywords kosong")
	}
	found := false
	for _, k := range kws {
		if k == "undangan" || k == "koordinasi" {
			found = true
		}
		if stopwords[k] {
			t.Errorf("stopword bocor ke kata kunci: %q", k)
		}
	}
	if !found {
		t.Errorf("kata kunci menonjol tidak ditemukan: %v", kws)
	}
}

func TestSlugify(t *testing.T) {
	cases := map[string]string{"Surat Edaran": "surat-edaran", "  Nota  Dinas ": "nota-dinas", "Cuti/Izin": "cuti-izin"}
	for in, want := range cases {
		if got := Slugify(in); got != want {
			t.Errorf("Slugify(%q)=%q, mau %q", in, got, want)
		}
	}
}

// suratKopFallback: nomor tanpa kode instansi dikenal → asal diambil dari kop.
const suratKopFallback = `PEMERINTAH KOTA MAKASSAR SEKRETARIAT DAERAH
Nomor: 005/99/UMUM/VII/2026
Perihal: Pemberitahuan

Makassar, 1 Juli 2026
`

func TestParseFields_KopFallback(t *testing.T) {
	p := ParseFields(suratKopFallback)
	// Kop dirapikan: induk "PEMERINTAH KOTA MAKASSAR" dibuang karena sisanya
	// sudah menyebut nama lembaga, lalu kapital blok diubah ke kapital awal —
	// agar ejaannya sama dengan hasil kamus kode nomor surat.
	if p.AsalInstansi != "Sekretariat Daerah" {
		t.Errorf("AsalInstansi(kop fallback) = %q", p.AsalInstansi)
	}
}

// ---------------------------------------------------------------------------
// Regresi: PDF terbitan SRIKANDI
//
// suratSrikandi meniru PERSIS keluaran `pdftotext -layout` atas surat masuk
// SRIKANDI yang gagal dirokognisi (undangan DLH Kota Makassar). Ciri khasnya:
// penanda template "${…}" tertinggal di lapisan teks, nilai sebenarnya berada
// pada baris BERIKUTNYA, dan tanggal surat terpotong penanda di tengahnya.
// Kop surat berupa gambar sehingga tidak ada teksnya sama sekali — asal
// instansi HARUS datang dari kode "DLH" pada nomor surat.
// ---------------------------------------------------------------------------
const suratSrikandi = `                                                        Makassar, 11
                                                                  ${tanggal_naskah}
                                                                     September 2026

Nomor           :   ${nomor_naskah}
                    600.1.17.3/6662/DLH/IX/2026
Sifat           :   ${sifat}
                    Biasa
Lampiran        :   ---
Hal             :   UNDANGAN

Yth. Bapak/Ibu/Saudara (i)
(Daftar terlampir)
di–
     Makassar

        Dengan hormat,

    Sehubungan dengan pelaksanaan Program Iuran Sampah Gratis Tahun Anggaran
2026 di Kota Makassar, dengan ini kami mengundang Bapak/Ibu/Saudara (i) untuk
menghadiri kegiatan dimaksud yang akan dilaksanakan pada:
          Hari/Tanggal    :   Kamis / 17 September 2026
          Waktu           :   09.00 WITA – Selesai
          Tempat          :   Aula Kantor Kecamatan Tamalanrea
          Acara           :   Sosialisasi Program Iuran Sampah Gratis

                                               KEPALA DINAS,
                                                                  ${ttd_pengirim}
                                                                  ${ttd}

                                                         Dr. NAMA CONTOH, S.STP.,M.M
                                                         Pembina Tk.I / (IV/b)
                                                         Nip. 19800101 200001 1 001
Tembusan Kepada Yth :
   1.    Wali Kota Makassar (sebagai laporan).
`

func TestParseFields_Srikandi(t *testing.T) {
	p := ParseFields(suratSrikandi)

	// Nomor: penanda "${nomor_naskah}" tidak boleh bocor ke form.
	if p.Nomor != "600.1.17.3/6662/DLH/IX/2026" {
		t.Errorf("Nomor = %q", p.Nomor)
	}
	// Asal instansi dari kode DLH — kop surat berupa gambar (tanpa teks).
	if p.AsalInstansi != "Dinas Lingkungan Hidup" {
		t.Errorf("AsalInstansi = %q", p.AsalInstansi)
	}
	// Tanggal surat (11 September) terpotong penanda di tengah; JANGAN tertukar
	// dengan tanggal kegiatan (17 September).
	if p.TanggalSurat == nil || !p.TanggalSurat.Equal(mustDate(2026, 9, 11)) {
		t.Errorf("TanggalSurat = %v, mau 11 September 2026", p.TanggalSurat)
	}
	if p.TanggalAcara == nil || !p.TanggalAcara.Equal(mustDate(2026, 9, 17)) {
		t.Errorf("TanggalAcara = %v, mau 17 September 2026", p.TanggalAcara)
	}
	// Sifat & jam acara: nilainya berada di baris setelah label.
	if p.Sifat != "Biasa" {
		t.Errorf("Sifat = %q", p.Sifat)
	}
	if p.JamAcara != "09:00" {
		t.Errorf("JamAcara = %q", p.JamAcara)
	}
	if p.Perihal != "UNDANGAN" {
		t.Errorf("Perihal = %q", p.Perihal)
	}
	// Lampiran "---" = tidak ada lampiran, bukan isi.
	if p.Lampiran != "" {
		t.Errorf("Lampiran = %q, mau kosong", p.Lampiran)
	}
	// Tujuan diambil dari "Yth.", BUKAN dari blok Tembusan.
	if !strings.Contains(p.Tujuan, "Bapak/Ibu/Saudara") {
		t.Errorf("Tujuan = %q", p.Tujuan)
	}
	if strings.Contains(strings.ToLower(p.Tujuan), "wali kota") {
		t.Errorf("Tujuan terambil dari blok Tembusan: %q", p.Tujuan)
	}
	if p.Acara != "Sosialisasi Program Iuran Sampah Gratis" {
		t.Errorf("Acara = %q", p.Acara)
	}
	if p.Lokasi != "Aula Kantor Kecamatan Tamalanrea" {
		t.Errorf("Lokasi = %q", p.Lokasi)
	}
	if p.Pengirim == "" {
		t.Errorf("Pengirim kosong")
	}
	// Tidak satu pun field boleh memuat sisa penanda template.
	for nama, nilai := range map[string]string{
		"nomor": p.Nomor, "perihal": p.Perihal, "sifat": p.Sifat,
		"asal_instansi": p.AsalInstansi, "tujuan": p.Tujuan, "acara": p.Acara,
		"lokasi": p.Lokasi, "pengirim": p.Pengirim, "lampiran": p.Lampiran,
	} {
		if MengandungPenanda(nilai) {
			t.Errorf("field %s masih memuat penanda template: %q", nama, nilai)
		}
	}
}

// TestParseFields_TanggalTidakTertukar menjaga perbaikan terpenting: tanggal
// kegiatan tidak boleh tercatat sebagai tanggal surat. Inilah bug yang membuat
// sebagian surat masuk tercatat bertanggal lebih baru daripada tanggal
// diterimanya.
func TestParseFields_TanggalTidakTertukar(t *testing.T) {
	const s = `Nomor: 000/878/BAPPEDA/VIII/2026
Hal: UNDANGAN

Rapat akan dilaksanakan pada Hari/Tanggal: Senin / 24 Agustus 2026

Makassar, 20 Agustus 2026
Kepala Badan
Andi Patroli, SH., MH
`
	p := ParseFields(s)
	if p.TanggalSurat == nil || !p.TanggalSurat.Equal(mustDate(2026, 8, 20)) {
		t.Errorf("TanggalSurat = %v, mau 20 Agustus 2026", p.TanggalSurat)
	}
	if p.TanggalAcara == nil || !p.TanggalAcara.Equal(mustDate(2026, 8, 24)) {
		t.Errorf("TanggalAcara = %v, mau 24 Agustus 2026", p.TanggalAcara)
	}
	if p.AsalInstansi != "Badan Perencanaan Pembangunan Daerah" {
		t.Errorf("AsalInstansi = %q", p.AsalInstansi)
	}
}

// TestParseFields_TanpaKotaTanggal: surat yang tanggalnya TIDAK ditulis dengan
// pola "Kota, dd Bulan yyyy" tetap harus mengambil tanggal surat dari kepala
// surat, bukan tanggal kegiatan di badan surat.
func TestParseFields_TanpaKotaTanggal(t *testing.T) {
	const s = `Nomor: 005/210/DISKOMINFO/VI/2026
Tanggal: 19 Juni 2026
Hal: Undangan Sosialisasi PPID

Kegiatan dilaksanakan pada 26 Juni 2026 di Aula Kantor.
`
	p := ParseFields(s)
	if p.TanggalSurat == nil || !p.TanggalSurat.Equal(mustDate(2026, 6, 19)) {
		t.Errorf("TanggalSurat = %v, mau 19 Juni 2026", p.TanggalSurat)
	}
}

// TestInstansiFromNomor_KodeBertitik menjaga kode satuan kerja bertitik
// ("Adm.Pemb", "SP.BPBJ") tetap dikenali — dua kode itu muncul pada surat
// masuk dari Sekretariat Daerah.
func TestInstansiFromNomor_KodeBertitik(t *testing.T) {
	cases := map[string]string{
		"000/30/Adm.Pemb/Sekda/IX/2026":         "Sekretariat Daerah",
		"9/SP.BPBJ/IX/2026":                     "Sekretariat Daerah",
		"400.13/56/DPPKB/VIII/2026":             "Dinas Pengendalian Penduduk dan Keluarga Berencana",
		"000/4/SP/DISPERKIM/VII/2026":           "Dinas Perumahan dan Kawasan Permukiman",
		"000.1/18/RSDKM/VII/2026":               "RSUD Daya",
		"500.12.18.1/1521/DISKOMINFO/VIII/2026": "Dinas Komunikasi dan Informatika",
	}
	for nomor, mau := range cases {
		if got := InstansiFromNomor(nomor); got != mau {
			t.Errorf("InstansiFromNomor(%q) = %q, mau %q", nomor, got, mau)
		}
	}
}

// TestRapikanNamaInstansi memastikan kop surat dan kamus kode menghasilkan
// ejaan yang sama, dan kop provinsi/kementerian tidak kehilangan induknya.
func TestRapikanNamaInstansi(t *testing.T) {
	cases := map[string]string{
		"PEMERINTAH KOTA MAKASSAR DINAS PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA": "Dinas Pengendalian Penduduk dan Keluarga Berencana",
		"PEMERINTAH KOTA MAKASSAR SEKRETARIAT DAERAH":                                 "Sekretariat Daerah",
		"WALI KOTA MAKASSAR": "Wali Kota Makassar",
		"PEMERINTAH PROVINSI SULAWESI SELATAN DINAS KESEHATAN": "Pemerintah Provinsi Sulawesi Selatan Dinas Kesehatan",
		"Dinas Lingkungan Hidup":                               "Dinas Lingkungan Hidup",
		"":                                                     "",
	}
	for in, mau := range cases {
		if got := RapikanNamaInstansi(in); got != mau {
			t.Errorf("RapikanNamaInstansi(%q) = %q, mau %q", in, got, mau)
		}
	}
}

// ---------------------------------------------------------------------------
// Regresi: surat hasil PINDAI (jalur OCR)
//
// suratOCR adalah keluaran tesseract yang SEBENARNYA atas surat undangan DLH
// versi pindai. Perhatikan ciri khas OCR: tanda titik dua pada baris berlabel
// terbaca sebagai angka "1", tanda pisah lampiran terbaca "po", dan huruf "I"
// pada "Iuran" terbaca "l". Kop surat terbaca, namun asal instansi tetap harus
// mengikuti kode nomor surat agar ejaannya konsisten dengan arsip lain.
// ---------------------------------------------------------------------------
const suratOCR = `AS PEMERINTAH KOTA MAKASSAR
Pp.
Yah DINAS LINGKUNGAN HIDUP
, J Jl. Jenderal Urip Sumoharjo No. 8, Maccini, Makassar, Sulawesi Selatan, Kode Pos 90144
Pos-el dinaslingkunganhidup.mks@gmail.com
Makassar, 11 September 2026
Nomor 1 600.1.17.3/6662/DLH/IX/2026
Sifat 1 Biasa
Lampiran po
Hal : UNDANGAN
Yth. Bapak/Ibu/Saudara (i)
(Daftar terlampir)
di—

Makassar

Dengan hormat,

Sehubungan dengan pelaksanaan Program luran Sampah Gratis Tahun Anggaran
2026 di Kota Makassar, dengan ini kami mengundang Bapak/Ibu/Saudara (i) untuk
menghadiri kegiatan dimaksud yang akan dilaksanakan pada:

Hari/Tanggal : Kamis / 17 September 2026

Waktu 1 09.00 WITA - Selesai

Tempat 1 Aula Kantor Kecamatan Tamalanrea
Acara 1 Sosialisasi Program luran Sampah Gratis
`

func TestParseFields_OCR(t *testing.T) {
	p := ParseFields(suratOCR)

	if p.Nomor != "600.1.17.3/6662/DLH/IX/2026" {
		t.Errorf("Nomor = %q", p.Nomor)
	}
	if p.Sifat != "Biasa" {
		t.Errorf("Sifat = %q — pemisah ':' salah terbaca OCR belum ditangani", p.Sifat)
	}
	if p.JamAcara != "09:00" {
		t.Errorf("JamAcara = %q", p.JamAcara)
	}
	if p.Lokasi != "Aula Kantor Kecamatan Tamalanrea" {
		t.Errorf("Lokasi = %q", p.Lokasi)
	}
	if !strings.HasPrefix(p.Acara, "Sosialisasi Program") {
		t.Errorf("Acara = %q", p.Acara)
	}
	if p.AsalInstansi != "Dinas Lingkungan Hidup" {
		t.Errorf("AsalInstansi = %q", p.AsalInstansi)
	}
	if p.TanggalSurat == nil || !p.TanggalSurat.Equal(mustDate(2026, 9, 11)) {
		t.Errorf("TanggalSurat = %v, mau 11 September 2026", p.TanggalSurat)
	}
	if p.TanggalAcara == nil || !p.TanggalAcara.Equal(mustDate(2026, 9, 17)) {
		t.Errorf("TanggalAcara = %v", p.TanggalAcara)
	}
	// "Lampiran po" adalah sisa salah-baca, bukan isi.
	if p.Lampiran != "" {
		t.Errorf("Lampiran = %q, mau kosong", p.Lampiran)
	}
}

// TestNormalizeText_TidakMerusakKalimatBiasa menjaga agar perbaikan pemisah
// label OCR TIDAK mengubah kalimat biasa yang kebetulan memuat angka 1.
func TestNormalizeText_TidakMerusakKalimatBiasa(t *testing.T) {
	const asli = `Makassar 1 Januari 2026 menjadi hari pertama kerja
Rapat 1 jam saja
Nomor 1 800/150/KCT/III/2026`
	got := NormalizeText(asli)
	if !strings.Contains(got, "Makassar 1 Januari 2026") {
		t.Errorf("kalimat biasa ikut diubah: %q", got)
	}
	if !strings.Contains(got, "Nomor: 800/150/KCT/III/2026") {
		t.Errorf("pemisah label OCR tidak dinormalkan: %q", got)
	}
}

// TestNormalizeText_PenandaDibuang memastikan penanda template tidak pernah
// lolos ke teks yang dipindai heuristik.
func TestNormalizeText_PenandaDibuang(t *testing.T) {
	got := NormalizeText("Nomor : ${nomor_naskah}\n        800/1/KCT/I/2026\n")
	if strings.Contains(got, "${") {
		t.Errorf("penanda masih tersisa: %q", got)
	}
	if !strings.Contains(got, "800/1/KCT/I/2026") {
		t.Errorf("nilai asli hilang: %q", got)
	}
}
