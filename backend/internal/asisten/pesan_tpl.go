package asisten

import (
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/surat"
)

// ============================================================================
// Penyusun pesan berbasis template (lihat template.go).
// ============================================================================

// TautanSrikandi dipertahankan hanya untuk mengenali teks template lama;
// tautan yang dikirim sekarang berasal dari SILITA (lihat Engine.TautanSuratMasuk).
const TautanSrikandi = "https://srikandi.arsip.go.id/penerimaan-naskah-masuk/naskah-dinas-masuk"

// Pesan adalah satu pesan WA beserta lampiran yang perlu diunduh.
type Pesan struct {
	Teks string
	Ref  []string // ID kabar yang tercakup
}

func varsUmum(kop string, now time.Time) map[string]string {
	return map[string]string{"kop": firstNonEmpty(kop, "Kecamatan Tamalanrea"), "waktu": Waktu(now)}
}

func gabung(a, b map[string]string) map[string]string {
	out := make(map[string]string, len(a)+len(b))
	for k, v := range a {
		out[k] = v
	}
	for k, v := range b {
		out[k] = v
	}
	return out
}

// VarsNaskah adalah isian satu naskah masuk. tautan = URL SILITA yang dipakai
// template (satu tautan publik ke daftar surat masuk).
func VarsNaskah(n Naskah, no int, tautan string) map[string]string {
	hal := potong(n.Hal, 180)
	if rahasia(n) {
		hal = "(perihal tidak ditampilkan: naskah " + strings.ToLower(n.Sifat) + ")"
	}
	tanda := ""
	if mendesak(n) {
		tanda = "❗ "
	}
	return map[string]string{
		"no": strconv.Itoa(no), "tanda": tanda, "hal": hal,
		"asal":     potong(surat.RapikanNamaInstansi(firstNonEmpty(n.Instansi, n.Pengirim)), 100),
		"pengirim": potong(n.Pengirim, 100), "nomor": potong(n.Nomor, 70), "tanggal": tanggalPendek(n.Tanggal),
		"jenis": jenisNaskah(n), "sifat": n.Sifat, "urgensi": n.Urgensi, "tautan": tautan,
	}
}

// PesanSrikandiSatuan menyusun kabar satu naskah.
func PesanSrikandiSatuan(tpl map[string]string, kop string, n Naskah, tautan string, now time.Time) string {
	return potongPesan(Render(tpl[TplSrikandiSatuan], gabung(varsUmum(kop, now), VarsNaskah(n, 1, tautan))))
}

// PesanSrikandiGabungan menyusun satu pesan untuk beberapa naskah.
func PesanSrikandiGabungan(tpl map[string]string, kop string, list []Naskah, maks int, ai, tautan string, now time.Time) string {
	if maks <= 0 {
		maks = 8
	}
	sorted := append([]Naskah(nil), list...)
	sort.SliceStable(sorted, func(i, j int) bool { return mendesak(sorted[i]) && !mendesak(sorted[j]) })
	urgent := 0
	for _, n := range sorted {
		if mendesak(n) {
			urgent++
		}
	}
	rows := []string{}
	for i, n := range sorted {
		if i >= maks {
			break
		}
		rows = append(rows, Render(tpl[TplSrikandiBaris], VarsNaskah(n, i+1, tautan)))
	}
	v := varsUmum(kop, now)
	v["jumlah"] = strconv.Itoa(len(sorted))
	v["jumlah_mendesak"] = ""
	v["keterangan_mendesak"] = ""
	if urgent > 0 {
		v["jumlah_mendesak"] = strconv.Itoa(urgent)
		v["keterangan_mendesak"] = fmt.Sprintf(" (%d mendesak)", urgent)
	}
	v["daftar"] = strings.Join(rows, "\n\n")
	v["sisa"] = ""
	if len(sorted) > maks {
		v["sisa"] = fmt.Sprintf("…dan %d naskah lainnya.", len(sorted)-maks)
	}
	v["ringkasan_ai"] = ai
	v["tautan"] = tautan
	return potongPesan(Render(tpl[TplSrikandiGabungan], v))
}

// AduanKabar adalah isi kabar Lontara+ (aduan baru atau pembaruannya).
type AduanKabar struct {
	Jenis      string     `json:"jenis"` // baru | update
	ID         string     `json:"id"`
	Judul      string     `json:"judul"`
	Kategori   string     `json:"kategori,omitempty"`
	Status     string     `json:"status"`
	StatusLama string     `json:"status_lama,omitempty"`
	Kelurahan  string     `json:"kelurahan,omitempty"`
	Kecamatan  string     `json:"kecamatan,omitempty"`
	Tanggal    string     `json:"tanggal,omitempty"`
	Prioritas  string     `json:"prioritas,omitempty"`
	Tag        string     `json:"tag,omitempty"`
	Lokasi     string     `json:"lokasi,omitempty"`
	Isi        string     `json:"isi,omitempty"`
	Tautan     string     `json:"tautan"`
	Balasan    *Balasan   `json:"balasan,omitempty"`
	BalasanN   int        `json:"balasan_n,omitempty"`
	Lampiran   []Lampiran `json:"lampiran,omitempty"`
}

// VarsAduan adalah isian satu kabar aduan.
func VarsAduan(a AduanKabar, no int, jumlahFoto int) map[string]string {
	statusBerubah := a.Status
	if a.StatusLama != "" && a.StatusLama != a.Status {
		statusBerubah = a.StatusLama + " → " + a.Status
	}
	peta := ""
	if a.Lokasi != "" {
		peta = "https://maps.google.com/?q=" + a.Lokasi
	}
	v := map[string]string{
		"no": strconv.Itoa(no), "id": a.ID, "judul": potong(a.Judul, 140), "kategori": potong(a.Kategori, 60),
		"status": a.Status, "status_lama": a.StatusLama, "status_berubah": statusBerubah,
		"kelurahan": a.Kelurahan, "kecamatan": a.Kecamatan, "tanggal": tanggalPendek(a.Tanggal),
		"prioritas": a.Prioritas, "tag": potong(a.Tag, 60), "peta": peta, "isi": potong(a.Isi, 300),
		"tautan": a.Tautan, "balasan": "", "pembalas": "", "isi_balasan": "", "jumlah_foto": "",
	}
	if a.Balasan != nil && strings.TrimSpace(a.Balasan.Isi) != "" {
		isi := potong(strings.ReplaceAll(a.Balasan.Isi, "\n", " "), 300)
		v["pembalas"] = a.Balasan.Penulis
		v["isi_balasan"] = isi
		oleh := "Balasan"
		if a.Balasan.Penulis != "" {
			oleh += " " + a.Balasan.Penulis
		}
		v["balasan"] = oleh + ":\n\"" + isi + "\""
		if a.BalasanN > 1 {
			v["balasan"] += fmt.Sprintf("\n(+%d balasan lain)", a.BalasanN-1)
		}
	}
	if jumlahFoto > 0 {
		kata := "foto"
		if a.Jenis == "update" {
			kata = "foto baru"
		}
		v["jumlah_foto"] = fmt.Sprintf("%d %s terlampir.", jumlahFoto, kata)
	}
	return v
}

// PesanLontaraSatuan menyusun kabar satu aduan (baru/update).
func PesanLontaraSatuan(tpl map[string]string, kop string, a AduanKabar, jumlahFoto int, now time.Time) string {
	key := TplLontaraBaru
	if a.Jenis == "update" {
		key = TplLontaraUpdate
	}
	return potongPesan(Render(tpl[key], gabung(varsUmum(kop, now), VarsAduan(a, 1, jumlahFoto))))
}

// PesanLontaraGabungan menyusun satu pesan untuk beberapa kabar aduan.
func PesanLontaraGabungan(tpl map[string]string, kop string, list []AduanKabar, maks int, ai string, now time.Time) string {
	if maks <= 0 {
		maks = 8
	}
	baru, update := 0, 0
	rows := []string{}
	aduan := []Aduan{}
	for i, a := range list {
		if a.Jenis == "update" {
			update++
		} else {
			baru++
			aduan = append(aduan, Aduan{Kelurahan: a.Kelurahan})
		}
		if i < maks {
			key := TplLontaraBarisBaru
			if a.Jenis == "update" {
				key = TplLontaraBarisUpdat
			}
			rows = append(rows, Render(tpl[key], VarsAduan(a, i+1, len(a.Lampiran))))
		}
	}
	rincian := []string{}
	if baru > 0 {
		rincian = append(rincian, fmt.Sprintf("%d aduan baru", baru))
	}
	if update > 0 {
		rincian = append(rincian, fmt.Sprintf("%d pembaruan", update))
	}
	v := varsUmum(kop, now)
	v["jumlah"] = strconv.Itoa(len(list))
	v["jumlah_baru"] = strconv.Itoa(baru)
	v["jumlah_update"] = strconv.Itoa(update)
	v["rincian"] = strings.Join(rincian, ", ")
	v["daftar"] = strings.Join(rows, "\n\n")
	v["sisa"] = ""
	if len(list) > maks {
		v["sisa"] = fmt.Sprintf("…dan %d kabar lainnya.", len(list)-maks)
	}
	v["rekap_kelurahan"] = ""
	if baru > 1 {
		v["rekap_kelurahan"] = rekapKelurahan(aduan)
	}
	v["ringkasan_ai"] = ai
	return potongPesan(Render(tpl[TplLontaraGabungan], v))
}
