package surat

import "strings"

// pengumumanCues adalah frasa khas surat yang bersifat pengumuman/edaran —
// informasinya untuk diketahui bersama, bukan agenda kegiatan bertanggal.
var pengumumanCues = []string{
	"pengumuman", "surat edaran", "edaran", "pemberitahuan", "diberitahukan",
	"himbauan", "imbauan", "dihimbau", "diimbau", "diumumkan",
	"untuk diketahui", "disampaikan kepada seluruh", "maklumat",
}

// DetectPengumuman menyarankan apakah sebuah surat sebaiknya diperlakukan
// sebagai PENGUMUMAN (tampil di briefing/dashboard) alih-alih agenda kalender.
// Kriteria: surat TIDAK memiliki tanggal acara DAN teks/perihalnya memuat
// frasa khas pengumuman. Murni heuristik pola — keputusan akhir tetap di
// tangan admin lewat toggle pada form.
func DetectPengumuman(perihal, text string, hasTanggalAcara bool) bool {
	if hasTanggalAcara {
		return false
	}
	low := strings.ToLower(perihal + "\n" + text)
	for _, cue := range pengumumanCues {
		if strings.Contains(low, cue) {
			return true
		}
	}
	return false
}

// PengumumanContent merangkai isi pengumuman yang ringkas & informatif dari
// data surat untuk ditampilkan di briefing/dashboard.
func PengumumanContent(perihal, nomor, asalInstansi string) string {
	var b strings.Builder
	if perihal != "" {
		b.WriteString(perihal)
	} else {
		b.WriteString("Pengumuman dari surat masuk")
	}
	if nomor != "" {
		b.WriteString(" (Surat No. " + nomor + ")")
	}
	if asalInstansi != "" {
		b.WriteString(" — " + asalInstansi)
	}
	return b.String()
}
