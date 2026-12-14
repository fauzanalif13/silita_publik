package asisten

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ---------------------------------------------------------------------------
// Pengingat sesi
// ---------------------------------------------------------------------------

// JatuhTempo menghitung tanggal re-autentikasi MFA & ganti kata sandi Srikandi.
func JatuhTempo(s *model.AsistenSetting) (mfa, sandi *time.Time) {
	if s.SrikandiTersambungAt != nil && s.SrikandiMFAHari > 0 {
		t := s.SrikandiTersambungAt.AddDate(0, 0, s.SrikandiMFAHari)
		mfa = &t
	}
	if s.SrikandiPasswordAt != nil && s.SrikandiPasswordHari > 0 {
		t := s.SrikandiPasswordAt.AddDate(0, 0, s.SrikandiPasswordHari)
		sandi = &t
	}
	return
}

// DaftarPengingat menyusun pengingat yang berlaku sekarang (juga dipakai dashboard).
func DaftarPengingat(s *model.AsistenSetting, now time.Time) []string {
	out := []string{} // bukan nil: dikirim sebagai [] (bukan null) ke dashboard
	if s.SrikandiAktif && s.SrikandiStatus == model.KoneksiPerluSambung {
		out = append(out, "Sesi Srikandi terputus — buka SILITA › Asisten Notifikasi › Srikandi, lalu sambungkan ulang.")
	}
	if s.LontaraAktif && s.LontaraStatus == model.KoneksiPerluSambung {
		out = append(out, "Login Lontara+ ditolak — perbarui email/kata sandi di SILITA › Asisten Notifikasi › Lontara+.")
	}
	mfa, sandi := JatuhTempo(s)
	hari := func(t time.Time) int { return int(t.Sub(now).Hours() / 24) }
	if s.SrikandiAktif && mfa != nil && s.SrikandiStatus != model.KoneksiPerluSambung {
		if d := hari(*mfa); d <= 3 {
			out = append(out, fmt.Sprintf("Autentikasi ulang Srikandi (autentikator) jatuh tempo %s (%s). Siapkan aplikasi autentikator lalu sambungkan ulang.", tanggalPendek(mfa.In(zonaWITA).Format("2006-01-02")), sisaHari(d)))
		}
	}
	if s.SrikandiAktif && sandi != nil {
		if d := hari(*sandi); d <= 7 {
			out = append(out, fmt.Sprintf("Kata sandi Srikandi wajib diganti paling lambat %s (%s). Setelah mengganti, perbarui tanggalnya di SILITA dan sambungkan ulang.", tanggalPendek(sandi.In(zonaWITA).Format("2006-01-02")), sisaHari(d)))
		}
	}
	return out
}

func sisaHari(d int) string {
	switch {
	case d < 0:
		return fmt.Sprintf("lewat %d hari", -d)
	case d == 0:
		return "hari ini"
	default:
		return fmt.Sprintf("%d hari lagi", d)
	}
}

// Pengingat mengirim pengingat sesi ke penerima "sistem" bila ada perubahan,
// atau mengulang paling sering 12 jam sekali. Tidak dikirim saat jam tenang.
func (e *Engine) Pengingat(ctx context.Context) {
	s, err := e.Setting()
	if err != nil {
		return
	}
	now := time.Now()
	list := DaftarPengingat(s, now)
	if len(list) == 0 {
		e.sistemSig = ""
		return
	}
	sig := strings.Join(list, "|")
	if DalamJamTenang(s.JamTenangAktif, s.JamTenangMulai, s.JamTenangSelesai, now) {
		return
	}
	if sig == e.sistemSig && s.SistemKabarAt != nil && now.Sub(*s.SistemKabarAt) < jedaSistem {
		return
	}
	if sig != e.sistemSig && s.SistemKabarAt != nil && now.Sub(*s.SistemKabarAt) < time.Hour && e.sistemSig == "" {
		// Setelah server dinyalakan ulang: jangan mengulang yang baru dikirim.
		e.sistemSig = sig
		return
	}
	_, to := e.Penerima(model.SumberSistem)
	if len(to) == 0 || !e.WA.Enabled() || !e.WA.Connected(ctx) {
		return
	}
	var b strings.Builder
	fmt.Fprintf(&b, "*Pengingat Asisten SILITA*\n_%s_\n", Waktu(now))
	for _, l := range list {
		b.WriteString("\n• " + l)
	}
	b.WriteString("\n\nhttps://silita.tamalanreakec.makassarkota.go.id/dashboard/asisten")
	sum := sha1.Sum([]byte(sig + now.Format("2006-01-02T15")))
	if _, err := e.WA.Send(ctx, to, b.String(), "sistem:"+hex.EncodeToString(sum[:8])); err != nil {
		e.Log(model.SumberSistem, "sesi", "gagal", "Pengingat gagal dikirim: "+err.Error())
		return
	}
	e.sistemSig = sig
	_ = e.Update(map[string]any{"sistem_kabar_at": now})
	e.Log(model.SumberSistem, "sesi", "info", "Pengingat dikirim: "+list[0])
}
