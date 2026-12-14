package handler

import (
	"fmt"
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ---------------------------------------------------------------------------
// Util waktu & pelabelan bahasa Indonesia
// ---------------------------------------------------------------------------

// witaLocation mengembalikan zona waktu Asia/Makassar (WITA). Bila basis data
// tzdata tidak tersedia di sistem, jatuh ke offset tetap UTC+8.
func witaLocation() *time.Location {
	if loc, err := time.LoadLocation("Asia/Makassar"); err == nil {
		return loc
	}
	return time.FixedZone("WITA", 8*3600)
}

// nowWITA mengembalikan waktu sekarang dalam zona WITA.
func nowWITA() time.Time { return time.Now().In(witaLocation()) }

var hariID = []string{"Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"}
var bulanID = []string{"", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
	"Juli", "Agustus", "September", "Oktober", "November", "Desember"}

// tanggalPanjang memformat "Senin, 13 Juli 2026" dari tanggal ISO YYYY-MM-DD.
func tanggalPanjang(iso string) string {
	t, err := time.Parse("2006-01-02", iso)
	if err != nil {
		return iso
	}
	return fmt.Sprintf("%s, %d %s %d", hariID[int(t.Weekday())], t.Day(), bulanID[int(t.Month())], t.Year())
}

// rentangPekan memformat "13–17 Juli 2026" (atau lintas bulan/tahun).
func rentangPekan(senin, jumat time.Time) string {
	if senin.Month() == jumat.Month() && senin.Year() == jumat.Year() {
		return fmt.Sprintf("%d-%d %s %d", senin.Day(), jumat.Day(), bulanID[int(senin.Month())], senin.Year())
	}
	if senin.Year() == jumat.Year() {
		return fmt.Sprintf("%d %s - %d %s %d", senin.Day(), bulanID[int(senin.Month())],
			jumat.Day(), bulanID[int(jumat.Month())], senin.Year())
	}
	return fmt.Sprintf("%d %s %d - %d %s %d", senin.Day(), bulanID[int(senin.Month())], senin.Year(),
		jumat.Day(), bulanID[int(jumat.Month())], jumat.Year())
}

// pekanKe menghitung "pekan ke-berapa" dalam bulan berdasarkan tanggal Senin
// pekan tersebut (mis. Senin 13 Juli → pekan 2). Rumus: (tanggal-1)/7 + 1.
func pekanKe(senin time.Time) int {
	return (senin.Day()-1)/7 + 1
}

// mondayOf mengembalikan tanggal Senin pada pekan yang memuat t (WITA).
func mondayOf(t time.Time) time.Time {
	t = t.In(witaLocation())
	off := (int(t.Weekday()) + 6) % 7
	m := t.AddDate(0, 0, -off)
	return time.Date(m.Year(), m.Month(), m.Day(), 0, 0, 0, 0, witaLocation())
}

// jamRapi mengubah "09:00" → "09.00" (kelaziman penulisan waktu Indonesia).
func jamRapi(hhmm string) string {
	return strings.ReplaceAll(strings.TrimSpace(hhmm), ":", ".")
}

// composeWeekly menyusun teks briefing mingguan yang rapi & mudah dipahami umum.
// Header: "Ringkasan Kegiatan Kecamatan Tamalanrea — Pekan 2 (13–17 Juli 2026)".
func composeWeekly(pekan int, rentang string, days []dayGroup, total int, surat []suratRingkas, link string, anns []model.BriefingAnnouncement) string {
	var b strings.Builder
	b.WriteString(fmt.Sprintf("🗓️ *Ringkasan Kegiatan Kecamatan Tamalanrea — Pekan %d (%s)*\n\n", pekan, rentang))
	b.WriteString("Assalamu'alaikum Wr. Wb. Selamat pagi Bapak/Ibu.\n")
	b.WriteString("Berikut poin-poin agenda kegiatan pekan ini:\n")
	b.WriteString(announcementBlock(anns))
	for _, d := range days {
		b.WriteString("\n📌 *" + strings.ToUpper(d.Label) + "*\n")
		if len(d.Items) == 0 {
			b.WriteString("– Belum ada agenda –\n")
			continue
		}
		for _, it := range d.Items {
			b.WriteString(bulletAgenda(it))
		}
	}
	b.WriteString(fmt.Sprintf("\nTotal agenda pekan ini: %d kegiatan.\n", total))
	b.WriteString(suratBlock("✉️ *Surat Masuk Terbaru (Pekan Ini)*", surat))
	b.WriteString("Mohon Bapak/Ibu menyesuaikan jadwal masing-masing. 🙏\n\n")
	b.WriteString("🔗 Lihat kalender lengkap (real-time):\n" + link + "\n\n")
	b.WriteString("_Dikirim melalui SILITA — Sistem Informasi Internal Kecamatan Tamalanrea_")
	return b.String()
}

// suratBlock menyusun daftar ringkasan surat masuk dengan judul tertentu.
func suratBlock(header string, surat []suratRingkas) string {
	var b strings.Builder
	b.WriteString("\n" + header + "\n")
	if len(surat) == 0 {
		b.WriteString("– Tidak ada surat baru –\n")
		return b.String()
	}
	for _, s := range surat {
		line := "• "
		if s.Nomor != "" {
			line += "No. " + s.Nomor + " — "
		}
		line += firstNonEmpty(s.Acara, s.Perihal, "(tanpa perihal)")
		if s.AsalInstansi != "" {
			line += " (" + s.AsalInstansi + ")"
		}
		b.WriteString(line + "\n")
	}
	return b.String()
}

// composeDaily menyusun teks briefing harian.
func composeDaily(tglLabel string, today, changes []briefItem, surat []suratRingkas, link string, anns []model.BriefingAnnouncement) string {
	var b strings.Builder
	b.WriteString("☀️ *Briefing Harian — Kecamatan Tamalanrea*\n")
	b.WriteString(tglLabel + "\n\n")
	b.WriteString("Selamat pagi Bapak/Ibu. Berikut poin-poin informasi hari ini:\n")
	b.WriteString(announcementBlock(anns))

	b.WriteString("\n📅 *Agenda Hari Ini*\n")
	if len(today) == 0 {
		b.WriteString("– Tidak ada agenda terjadwal hari ini –\n")
	} else {
		for _, it := range today {
			b.WriteString(bulletAgenda(it))
		}
	}

	b.WriteString("\n🔄 *Pembaruan Agenda Pekan Ini*\n")
	if len(changes) == 0 {
		b.WriteString("– Tidak ada perubahan agenda –\n")
	} else {
		for _, it := range changes {
			b.WriteString(bulletAgenda(it))
		}
	}

	b.WriteString(suratBlock("✉️ *Surat Masuk Terbaru (Kemarin)*", surat))

	b.WriteString("\n🔗 Kalender pekan ini (real-time):\n" + link + "\n\n")
	b.WriteString("_Dikirim melalui SILITA — Sistem Informasi Internal Kecamatan Tamalanrea_")
	return b.String()
}

// bulletAgenda memformat satu baris agenda: "• 09.00 — Judul (Lokasi) · Petugas: X".
func bulletAgenda(it briefItem) string {
	line := "• "
	if it.StartTime != "" {
		line += jamRapi(it.StartTime)
		if it.EndTime != "" {
			line += "–" + jamRapi(it.EndTime)
		}
		line += " — "
	}
	line += it.Title
	if it.Location != "" {
		line += " (" + it.Location + ")"
	}
	line += "\n"
	if it.Petugas != "" {
		line += "   Petugas: " + it.Petugas + "\n"
	}
	return line
}

// composeBirthdaySingle menyusun satu pesan gabungan bila ada >1 orang ultah,
// atau string kosong bila tidak ada.
func composeBirthdaySingle(people []birthdayPerson) string {
	if len(people) == 0 {
		return ""
	}
	if len(people) == 1 {
		return people[0].Message
	}
	var b strings.Builder
	b.WriteString("🎂 *Selamat Ulang Tahun* 🎂\n\n")
	for _, p := range people {
		b.WriteString(p.Message + "\n\n")
	}
	return strings.TrimRight(b.String(), "\n")
}
