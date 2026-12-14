package asisten

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ============================================================================
// Pengiriman kabar menurut cara kirim tiap sumber, beserta lampiran:
//   - Srikandi: PDF naskah masuk (kecuali sifat Rahasia/Terbatas).
//   - Lontara+: foto aduan (kabar baru) atau foto baru (kabar pembaruan).
// Lampiran diunduh saat dikirim; bila gagal, pesan tetap terkirim tanpa lampiran.
// ============================================================================

const (
	maxLampiranPesan = 10       // batas gateway per pengiriman
	maxTotalLampiran = 30 << 20 // total ukuran lampiran per pengiriman
	maxFotoBytes     = 8 << 20
)

type sumberKirim struct {
	nama     string
	mode     string
	tiap     int
	jadwal   string
	lastSend *time.Time
	kolomAt  string
}

func sumberDari(s *model.AsistenSetting) []sumberKirim {
	return []sumberKirim{
		{model.SumberSrikandi, s.SrikandiMode, s.SrikandiKirimTiap, s.SrikandiJadwal, s.SrikandiKirimAt, "srikandi_kirim_at"},
		{model.SumberLontara, s.LontaraMode, s.LontaraKirimTiap, s.LontaraJadwal, s.LontaraKirimAt, "lontara_kirim_at"},
	}
}

// klien unduhan dibuat sekali per putaran kirim.
type pengunduh struct {
	e   *Engine
	s   *model.AsistenSetting
	sk  *Srikandi
	lt  *Lontara
	err map[string]error
}

func (p *pengunduh) srikandi() (*Srikandi, error) {
	if p.sk == nil && p.err[model.SumberSrikandi] == nil {
		p.sk, p.err[model.SumberSrikandi] = p.e.SrikandiClient(p.s)
	}
	return p.sk, p.err[model.SumberSrikandi]
}

func (p *pengunduh) lontara() (*Lontara, error) {
	if p.lt == nil && p.err[model.SumberLontara] == nil {
		p.lt, p.err[model.SumberLontara] = p.e.LontaraClient(p.s)
	}
	return p.lt, p.err[model.SumberLontara]
}

var reNamaBerkas = regexp.MustCompile(`[^\p{L}\p{N} ._-]+`)

func namaBerkas(s string, ext string) string {
	s = strings.TrimSpace(reNamaBerkas.ReplaceAllString(s, " "))
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > 80 {
		s = strings.TrimSpace(string(r[:80]))
	}
	if s == "" {
		s = "lampiran"
	}
	return s + ext
}

// lampiranSurat mengunduh PDF naskah (bila diizinkan).
func (p *pengunduh) lampiranSurat(ctx context.Context, n Naskah) (*Media, string) {
	if !p.s.SrikandiLampiran {
		return nil, ""
	}
	if rahasia(n) {
		return nil, "berkas tidak dilampirkan: naskah " + strings.ToLower(n.Sifat)
	}
	cli, err := p.srikandi()
	if err != nil {
		return nil, "berkas surat tidak dilampirkan: " + err.Error()
	}
	c, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	data, err := cli.Berkas(c, n)
	if err != nil {
		return nil, "berkas surat tidak dilampirkan: " + err.Error()
	}
	return &Media{Kind: "document", Data: data, Mime: "application/pdf",
		FileName: namaBerkas("Naskah Masuk "+firstNonEmpty(n.Nomor, n.Hal), ".pdf"),
		Caption:  potong(firstNonEmpty(n.Hal, "Naskah masuk"), 200)}, ""
}

// lampiranAduan mengunduh foto aduan (maks. LontaraMaksFoto).
func (p *pengunduh) lampiranAduan(ctx context.Context, a AduanKabar) ([]Media, string) {
	if !p.s.LontaraLampiran || len(a.Lampiran) == 0 {
		return nil, ""
	}
	cli, err := p.lontara()
	if err != nil {
		return nil, "foto tidak dilampirkan: " + err.Error()
	}
	var out []Media
	var catatan []string
	for _, lp := range a.Lampiran {
		if len(out) >= p.s.LontaraMaksFoto {
			catatan = append(catatan, fmt.Sprintf("%d lampiran lain tidak dikirim (batas %d)", len(a.Lampiran)-len(out), p.s.LontaraMaksFoto))
			break
		}
		c, cancel := context.WithTimeout(ctx, 45*time.Second)
		data, mime, err := cli.Unduh(c, lp, maxFotoBytes)
		cancel()
		if errors.Is(err, errSesiLontara) {
			if lerr := cli.Login(ctx); lerr == nil {
				c, cancel = context.WithTimeout(ctx, 45*time.Second)
				data, mime, err = cli.Unduh(c, lp, maxFotoBytes)
				cancel()
			}
		}
		if err != nil {
			catatan = append(catatan, err.Error())
			continue
		}
		label := "#" + a.ID + " " + potong(a.Judul, 80)
		switch {
		case strings.HasPrefix(mime, "image/"):
			out = append(out, Media{Kind: "image", Data: data, Mime: mime, FileName: lp.Nama,
				Caption: fmt.Sprintf("%s (foto %d)", label, len(out)+1)})
		case mime == "application/pdf":
			out = append(out, Media{Kind: "document", Data: data, Mime: mime, FileName: namaBerkas(strings.TrimSuffix(lp.Nama, ".pdf"), ".pdf"), Caption: label})
		default:
			catatan = append(catatan, "lampiran "+lp.Nama+" bukan foto/PDF, dilewati")
		}
	}
	if p.lt != nil {
		p.e.simpanCookie(p.lt)
	}
	return out, strings.Join(catatan, "; ")
}

// Kirim mengirim kabar yang tertunda menurut cara kirim tiap sumber.
// paksa=true (tombol "Kirim sekarang") mengabaikan jadwal & jam tenang.
func (e *Engine) Kirim(ctx context.Context, paksa bool) (terkirim int, err error) {
	e.run.Lock()
	defer e.run.Unlock()
	s, err := e.Setting()
	if err != nil {
		return 0, err
	}
	now := time.Now()
	if res := e.db.Model(&model.AsistenKabar{}).
		Where("terkirim = ? AND dibuat_at < ?", false, now.Add(-kabarKedaluarsa)).
		Updates(map[string]any{"terkirim": true, "catatan": "dibuang: tertunda lebih dari 3 hari"}); res.RowsAffected > 0 {
		e.Log(model.SumberSistem, "kirim", "gagal", fmt.Sprintf("%d kabar dibuang karena tertunda lebih dari 3 hari", res.RowsAffected))
	}
	if !paksa && DalamJamTenang(s.JamTenangAktif, s.JamTenangMulai, s.JamTenangSelesai, now) {
		return 0, nil
	}
	tpl := e.Template(s)
	dl := &pengunduh{e: e, s: s, err: map[string]error{}}
	var firstErr error
	for _, src := range sumberDari(s) {
		var kabar []model.AsistenKabar
		e.db.Where("sumber = ? AND terkirim = ?", src.nama, false).Order("id").Limit(100).Find(&kabar)
		// Srikandi kadang memuat naskah yang sama dengan ID berbeda. Buang
		// duplikat berdasarkan nomor surat agar yang terkirim hanya satu.
		if src.nama == model.SumberSrikandi && len(kabar) > 1 {
			seen := map[string]bool{}
			uniq := make([]model.AsistenKabar, 0, len(kabar))
			var dup []model.AsistenKabar
			for _, k := range kabar {
				var n Naskah
				_ = json.Unmarshal([]byte(k.Data), &n)
				nom := normalisasiNomor(n.Nomor)
				if nom != "" && seen[nom] {
					dup = append(dup, k)
					continue
				}
				if nom != "" {
					seen[nom] = true
				}
				uniq = append(uniq, k)
			}
			if len(dup) > 0 {
				e.tandai(dup, now, "dilewati: nomor surat sama dengan kabar lain")
				e.Log(src.nama, "kirim", "info",
					fmt.Sprintf("%d kabar duplikat dilewati (nomor surat sama)", len(dup)))
				kabar = uniq
			}
		}
		if len(kabar) == 0 {
			continue
		}
		if !paksa && !waktunyaKirim(src.mode, src.tiap, src.jadwal, src.lastSend, now) {
			continue
		}
		_, to := e.Penerima(src.nama)
		if len(to) == 0 {
			e.tandai(kabar, now, "tanpa penerima")
			e.Log(src.nama, "kirim", "info", fmt.Sprintf("%d kabar tidak dikirim: belum ada penerima untuk sumber ini", len(kabar)))
			e.notifInternal(s, src.nama, kabar)
			continue
		}
		if !e.WA.Enabled() {
			return terkirim, ErrWANotConfigured
		}
		if !e.WA.Connected(ctx) {
			return terkirim, errors.New("WhatsApp belum tersambung; kabar ditahan sampai tersambung")
		}
		// Langsung: satu pesan per kabar, kecuali menumpuk melebihi "maks. item".
		groups := [][]model.AsistenKabar{kabar}
		if src.mode == ModeLangsung && len(kabar) <= s.MaksItem {
			groups = groups[:0]
			for i := range kabar {
				groups = append(groups, kabar[i:i+1])
			}
		}
		for _, g := range groups {
			text, media, catatan := e.susun(ctx, s, tpl, dl, src.nama, g, now)
			ids := make([]string, len(g))
			for i, k := range g {
				ids[i] = fmt.Sprint(k.ID)
			}
			sum := sha1.Sum([]byte(strings.Join(ids, ",")))
			r, err := e.WA.Send(ctx, to, text, src.nama+":"+hex.EncodeToString(sum[:8]), media...)
			if err != nil && len(media) > 0 {
				// Lampiran ditolak (mis. terlalu besar): kirim teksnya saja.
				catatan = strings.TrimPrefix(catatan+"; lampiran gagal: "+err.Error(), "; ")
				r, err = e.WA.Send(ctx, to, text, src.nama+":"+hex.EncodeToString(sum[:8]))
			}
			if err != nil {
				e.Log(src.nama, "kirim", "gagal", err.Error())
				if firstErr == nil {
					firstErr = err
				}
				break
			}
			e.tandai(g, now, catatan)
			terkirim += len(g)
			ket := fmt.Sprintf("%d kabar diantrekan ke %d penerima", len(g), r.Queued)
			if len(media) > 0 {
				ket += fmt.Sprintf(" dengan %d lampiran", len(media))
			}
			if catatan != "" {
				ket += " — " + catatan
			}
			e.Log(src.nama, "kirim", "ok", ket)
			e.notifInternal(s, src.nama, g)
		}
		_ = e.Update(map[string]any{src.kolomAt: now})
	}
	return terkirim, firstErr
}

func (e *Engine) tandai(list []model.AsistenKabar, now time.Time, catatan string) {
	ids := make([]uint, len(list))
	for i, k := range list {
		ids[i] = k.ID
	}
	e.db.Model(&model.AsistenKabar{}).Where("id IN ?", ids).
		Updates(map[string]any{"terkirim": true, "kirim_at": now, "catatan": potong(catatan, 290)})
}

// susun membuat teks pesan + lampiran untuk sekelompok kabar satu sumber.
func (e *Engine) susun(ctx context.Context, s *model.AsistenSetting, tpl map[string]string, dl *pengunduh,
	sumber string, g []model.AsistenKabar, now time.Time) (string, []Media, string) {
	var media []Media
	var catatan []string
	total := 0
	tambah := func(m Media) {
		if len(media) >= maxLampiranPesan || total+len(m.Data) > maxTotalLampiran {
			catatan = append(catatan, "sebagian lampiran tidak dikirim (batas ukuran/jumlah)")
			return
		}
		media = append(media, m)
		total += len(m.Data)
	}
	if sumber == model.SumberSrikandi {
		list := make([]Naskah, 0, len(g))
		var judul []string
		for _, k := range g {
			var n Naskah
			if json.Unmarshal([]byte(k.Data), &n) != nil {
				continue
			}
			list = append(list, n)
			if !rahasia(n) {
				judul = append(judul, n.Hal+" (dari "+firstNonEmpty(n.Instansi, n.Pengirim)+")")
			}
			if m, c := dl.lampiranSurat(ctx, n); m != nil {
				tambah(*m)
			} else if c != "" {
				catatan = append(catatan, c)
			}
		}
		if len(list) == 1 && len(g) == 1 {
			return PesanSrikandiSatuan(tpl, s.KopPesan, list[0], e.TautanSuratMasuk(), now), media, strings.Join(catatan, "; ")
		}
		ai := e.pembuka(ctx, s, "naskah dinas masuk", judul)
		return PesanSrikandiGabungan(tpl, s.KopPesan, list, s.MaksItem, ai, e.TautanSuratMasuk(), now), media, strings.Join(catatan, "; ")
	}
	list := make([]AduanKabar, 0, len(g))
	var judul []string
	fotoPer := map[int]int{}
	for i, k := range g {
		var a AduanKabar
		if json.Unmarshal([]byte(k.Data), &a) != nil {
			continue
		}
		if a.Jenis == "" {
			a.Jenis = k.Jenis
		}
		list = append(list, a)
		judul = append(judul, a.Judul+" (Kel. "+a.Kelurahan+")")
		ms, c := dl.lampiranAduan(ctx, a)
		for _, m := range ms {
			tambah(m)
		}
		fotoPer[i] = len(ms)
		if c != "" {
			catatan = append(catatan, c)
		}
	}
	if len(list) == 1 && len(g) == 1 {
		return PesanLontaraSatuan(tpl, s.KopPesan, list[0], fotoPer[0], now), media, strings.Join(catatan, "; ")
	}
	ai := e.pembuka(ctx, s, "kabar aduan warga", judul)
	return PesanLontaraGabungan(tpl, s.KopPesan, list, s.MaksItem, ai, now), media, strings.Join(catatan, "; ")
}

func (e *Engine) pembuka(ctx context.Context, s *model.AsistenSetting, jenis string, judul []string) string {
	if !s.AIAktif || len(judul) < 2 {
		return ""
	}
	key, err := e.box.Open(s.AIKeyEnc)
	if err != nil || key == "" {
		return ""
	}
	txt, err := PembukaAI(ctx, key, s.AIModel, jenis, judul)
	if err != nil {
		e.Log(model.SumberSistem, "kirim", "info", "Ringkasan AI dilewati: "+err.Error())
		return ""
	}
	return txt
}

// notifInternal menambah notifikasi lonceng SILITA (tanpa WhatsApp).
func (e *Engine) notifInternal(s *model.AsistenSetting, sumber string, list []model.AsistenKabar) {
	if !s.NotifInternal || len(list) == 0 {
		return
	}
	n := model.Notification{Category: model.NotifCategoryInfo, TargetType: model.NotifTargetRole, CreatedByName: "Asisten SILITA"}
	judul := make([]string, 0, 6)
	baru, upd := 0, 0
	for i, k := range list {
		if k.Jenis == "update" {
			upd++
		} else {
			baru++
		}
		if i < 5 {
			pre := "• "
			if k.Jenis == "update" {
				pre = "• [update] "
			}
			judul = append(judul, pre+k.Judul)
		}
	}
	if len(list) > 5 {
		judul = append(judul, fmt.Sprintf("…dan %d lainnya", len(list)-5))
	}
	if sumber == model.SumberSrikandi {
		n.Title = fmt.Sprintf("%d surat masuk baru di Srikandi", len(list))
		n.TargetRole = string(model.RoleAdminSurat)
	} else {
		parts := []string{}
		if baru > 0 {
			parts = append(parts, fmt.Sprintf("%d aduan baru", baru))
		}
		if upd > 0 {
			parts = append(parts, fmt.Sprintf("%d pembaruan aduan", upd))
		}
		n.Title = strings.Join(parts, " & ") + " di Lontara+"
		n.TargetRole = string(model.RoleAtasan)
	}
	n.Body = strings.Join(judul, "\n")
	e.db.Create(&n)
}
