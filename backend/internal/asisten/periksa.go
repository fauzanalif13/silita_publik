package asisten

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm/clause"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// HasilPeriksa ringkasan satu pemeriksaan (ditampilkan di dashboard).
type HasilPeriksa struct {
	Total    int    `json:"total"`
	Baru     int    `json:"baru"`
	Update   int    `json:"update"`
	Diluar   int    `json:"diluar,omitempty"` // tiket di luar kecamatan yang dilewati
	Baseline bool   `json:"baseline"`
	Contoh   any    `json:"contoh,omitempty"`
	Galat    string `json:"galat,omitempty"`
}

// simpanItem mencatat item yang dipantau; true bila belum pernah terlihat.
func (e *Engine) simpanItem(sumber, id, nomor, judul string, data any, baseline bool) bool {
	b, _ := json.Marshal(data)
	it := model.AsistenItem{Sumber: sumber, ExternalID: id, Nomor: normalisasiNomor(nomor),
		Judul: potong(judul, 390), Data: string(b),
		Baseline: baseline, Terkirim: true, DilihatAt: time.Now()}
	res := e.db.Clauses(clause.OnConflict{DoNothing: true}).Create(&it)
	return res.Error == nil && res.RowsAffected > 0
}

// normalisasiNomor menyeragamkan nomor surat untuk perbandingan: hanya huruf
// besar & angka ("600.1.17.3/6662/DLH/IX/2026" → "60011736662DLHIX2026").
func normalisasiNomor(v string) string {
	var b strings.Builder
	for _, r := range strings.ToUpper(strings.TrimSpace(v)) {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// nomorSudahDikabarkan true bila sudah ada item NON-baseline dengan nomor yang
// sama (selain item saat ini). Dipakai untuk menahan kabar ganda.
func (e *Engine) nomorSudahDikabarkan(sumber, nomor, kecualiID string) bool {
	if nomor == "" {
		return false
	}
	var n int64
	e.db.Model(&model.AsistenItem{}).
		Where("sumber = ? AND nomor = ? AND baseline = ? AND external_id <> ?",
			sumber, nomor, false, kecualiID).
		Count(&n)
	return n > 0
}

// tambahKabar mengantrekan satu kabar untuk dikirim.
func (e *Engine) tambahKabar(sumber, jenis, ref, judul string, data any) {
	b, _ := json.Marshal(data)
	e.db.Create(&model.AsistenKabar{Sumber: sumber, Jenis: jenis, RefID: ref, Judul: potong(judul, 390), Data: string(b), DibuatAt: time.Now()})
}

// ---------------------------------------------------------------------------
// Srikandi
// ---------------------------------------------------------------------------

// SrikandiClient menyiapkan klien dari sesi tersimpan.
func (e *Engine) SrikandiClient(s *model.AsistenSetting) (*Srikandi, error) {
	tok, err := e.box.Open(s.SrikandiTokenEnc)
	if err != nil || tok == "" {
		return nil, errors.New("sesi Srikandi belum disambungkan")
	}
	pj, err := e.box.Open(s.SrikandiParamEnc)
	if err != nil {
		return nil, err
	}
	var p SrikandiParam
	_ = json.Unmarshal([]byte(pj), &p)
	return NewSrikandi(tok, p, func(newTok string) {
		if enc, err := e.box.Seal(newTok); err == nil {
			_ = e.Update(map[string]any{"srikandi_token_enc": enc})
			e.Log(model.SumberSrikandi, "sesi", "ok", "Token Srikandi diperpanjang otomatis")
		}
	}), nil
}

// PeriksaSrikandi mengambil naskah masuk terbaru.
func (e *Engine) PeriksaSrikandi(ctx context.Context) HasilPeriksa {
	e.run.Lock()
	defer e.run.Unlock()
	s, err := e.Setting()
	if err != nil {
		return HasilPeriksa{Galat: err.Error()}
	}
	cli, err := e.SrikandiClient(s)
	if err != nil {
		e.setStatus(model.SumberSrikandi, model.KoneksiPerluSambung, err.Error())
		return HasilPeriksa{Galat: err.Error()}
	}
	c, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	list, err := cli.NaskahMasuk(c, 20)
	if err != nil {
		st := model.KoneksiGalat
		if errors.Is(err, ErrSesiHabis) {
			st = model.KoneksiPerluSambung
		}
		if s.SrikandiStatus != st {
			e.Log(model.SumberSrikandi, "periksa", "gagal", err.Error())
		}
		e.setStatus(model.SumberSrikandi, st, err.Error())
		return HasilPeriksa{Galat: err.Error()}
	}
	baseline := !s.SrikandiBaseline
	baru := 0
	var baruList []Naskah
	nomorBatch := map[string]bool{}
	// Daftar Srikandi terbaru dulu; kabar diantrekan dari yang terlama agar urut.
	for i := len(list) - 1; i >= 0; i-- {
		n := list[i]
		nom := normalisasiNomor(n.Nomor)
		// Srikandi kadang memuat naskah yang sama dengan ID berbeda. Nomor
		// surat menjadi kunci: kabar hanya dikirim sekali.
		dup := nom != "" && (nomorBatch[nom] || e.nomorSudahDikabarkan(model.SumberSrikandi, nom, n.ID))
		baruItem := e.simpanItem(model.SumberSrikandi, n.ID, n.Nomor, n.Hal, n, baseline)
		if !baruItem || baseline {
			continue
		}
		if dup {
			e.Log(model.SumberSrikandi, "periksa", "info",
				fmt.Sprintf("Naskah ganda dilewati (nomor %s)", n.Nomor))
			continue
		}
		if nom != "" {
			nomorBatch[nom] = true
		}
		e.tambahKabar(model.SumberSrikandi, "baru", n.ID, n.Hal, n)
		baru++
		if s.SrikandiAutoDaftar {
			baruList = append(baruList, n)
		}
	}
	// Rekonsiliasi: item non-baseline yang sudah terlihat sebelum fitur
	// auto-daftar aktif (atau saat pendaftaran sempat gagal) tetap didaftarkan
	// pada pemeriksaan berikutnya. Idempotent lewat external_ref.
	if s.SrikandiAutoDaftar && len(list) > 0 {
		sudah := map[string]bool{}
		for _, n := range baruList {
			sudah["srikandi:"+n.ID] = true
		}
		for _, n := range list {
			ref := "srikandi:" + n.ID
			if n.ID == "" || sudah[ref] {
				continue
			}
			var it model.AsistenItem
			if err := e.db.Select("baseline").Where("sumber = ? AND external_id = ?",
				model.SumberSrikandi, n.ID).First(&it).Error; err != nil || it.Baseline {
				continue
			}
			var ada int64
			e.db.Model(&model.Surat{}).Where("external_ref = ?", ref).Count(&ada)
			if ada == 0 && e.suratDenganNomor(n.Nomor) != nil {
				ada = 1 // sudah terdaftar dengan nomor yang sama (mis. manual)
			}
			if ada == 0 {
				sudah[ref] = true
				baruList = append(baruList, n)
			}
		}
	}
	// Pendaftaran ke Buku Surat + Kalender dijalankan di latar belakang:
	// unduhan PDF & rekognisi tidak menahan pemeriksaan berikutnya.
	if len(baruList) > 0 {
		go e.daftarBaru(cli, baruList)
	}
	msg := fmt.Sprintf("%d naskah terbaca, %d baru", len(list), baru)
	if baseline {
		_ = e.Update(map[string]any{"srikandi_baseline": true})
		msg = fmt.Sprintf("Garis awal dicatat: %d naskah yang sudah ada tidak dikabarkan", len(list))
		e.Log(model.SumberSrikandi, "periksa", "info", msg)
	} else if baru > 0 {
		e.Log(model.SumberSrikandi, "periksa", "ok", msg)
	}
	e.setStatus(model.SumberSrikandi, model.KoneksiOK, msg)
	h := HasilPeriksa{Total: len(list), Baru: baru, Baseline: baseline}
	if len(list) > 0 {
		h.Contoh = list[:min(3, len(list))]
	}
	return h
}

// ---------------------------------------------------------------------------
// Lontara+
// ---------------------------------------------------------------------------

// snapTiket adalah keadaan tiket terakhir yang diketahui (disimpan di AsistenItem.Data).
type snapTiket struct {
	Aduan AduanKabar `json:"aduan"`
	Sidik SidikTiket `json:"sidik"`
	CekAt time.Time  `json:"cek_at"`
	Luar  bool       `json:"luar,omitempty"` // di luar kecamatan: tidak dipantau
	Awal  bool       `json:"awal,omitempty"` // tercatat saat garis awal; keadaan belum dibaca
}

// LontaraClient menyiapkan klien dari akun tersimpan.
func (e *Engine) LontaraClient(s *model.AsistenSetting) (*Lontara, error) {
	sandi, err := e.box.Open(s.LontaraSandiEnc)
	if err != nil {
		return nil, err
	}
	cookies, _ := e.box.Open(s.LontaraCookieEnc)
	return NewLontara(s.LontaraURL, s.LontaraEmail, sandi, ParseLontaraKolom(s.LontaraKolom), cookies), nil
}

func (e *Engine) simpanCookie(cli *Lontara) {
	if enc, err := e.box.Seal(cli.ExportCookies()); err == nil {
		_ = e.Update(map[string]any{"lontara_cookie_enc": enc})
	}
}

// maks. detail tiket yang dibaca dalam satu pemeriksaan (sopan terhadap server Lontara+).
const maksDetailPerPeriksa = 25

// PeriksaLontara mengambil aduan Tamalanrea dari "Tugas Saya" (atau tabel tiket),
// mencatat aduan baru, dan mendeteksi pembaruan tiket yang sudah dipantau.
func (e *Engine) PeriksaLontara(ctx context.Context) HasilPeriksa {
	e.run.Lock()
	defer e.run.Unlock()
	s, err := e.Setting()
	if err != nil {
		return HasilPeriksa{Galat: err.Error()}
	}
	cli, err := e.LontaraClient(s)
	if err != nil {
		e.setStatus(model.SumberLontara, model.KoneksiPerluSambung, "Kata sandi tersimpan tidak terbaca; isi ulang akun Lontara+")
		return HasilPeriksa{Galat: err.Error()}
	}
	c, cancel := context.WithTimeout(ctx, 3*time.Minute)
	defer cancel()
	defer e.simpanCookie(cli)

	gagal := func(err error) HasilPeriksa {
		st := model.KoneksiGalat
		if errors.Is(err, ErrLoginLontara) {
			st = model.KoneksiPerluSambung
		}
		if s.LontaraStatus != st {
			e.Log(model.SumberLontara, "periksa", "gagal", err.Error())
		}
		e.setStatus(model.SumberLontara, st, err.Error())
		return HasilPeriksa{Galat: err.Error()}
	}

	// 1) Daftar tiket kandidat.
	type kandidat struct {
		id    string
		tugas *Tugas
	}
	var cands []kandidat
	if s.LontaraSumber == "tiket" {
		list, err := cli.Aduan(c, s.LontaraKecamatan, 100)
		if err != nil {
			return gagal(err)
		}
		for _, a := range list {
			cands = append(cands, kandidat{id: a.ID})
		}
	} else {
		list, err := cli.Tugas(c)
		if err != nil {
			return gagal(err)
		}
		for i := range list {
			cands = append(cands, kandidat{id: list[i].TiketID, tugas: &list[i]})
		}
	}

	// 2) Keadaan yang sudah diketahui.
	ids := make([]string, len(cands))
	for i, k := range cands {
		ids[i] = k.id
	}
	known := map[string]*model.AsistenItem{}
	if len(ids) > 0 {
		var items []model.AsistenItem
		e.db.Where("sumber = ? AND external_id IN ?", model.SumberLontara, ids).Find(&items)
		for i := range items {
			known[items[i].ExternalID] = &items[i]
		}
	}

	baseline := !s.LontaraBaseline
	want := normKec(s.LontaraKecamatan)
	now := time.Now()
	h := HasilPeriksa{Total: len(cands), Baseline: baseline}
	if baseline {
		// Garis awal: catat semua tanpa membaca detail (cepat); keadaan tiapnya
		// dibaca bertahap pada pemeriksaan berikutnya tanpa mengirim kabar.
		var contoh []AduanKabar
		for _, k := range cands {
			a := AduanKabar{ID: k.id, Tautan: cli.base + "/admin/tickets/ticket/" + k.id}
			if k.tugas != nil {
				a.Judul, a.Status, a.Prioritas, a.Tag = k.tugas.Judul, k.tugas.Status, k.tugas.Prioritas, k.tugas.Tag
			}
			if len(contoh) < 3 {
				contoh = append(contoh, a)
			}
			e.simpanItem(model.SumberLontara, k.id, "", a.Judul, snapTiket{Aduan: a, Awal: true}, true)
		}
		_ = e.Update(map[string]any{"lontara_baseline": true})
		msg := fmt.Sprintf("Garis awal dicatat: %d aduan yang sudah ada tidak dikabarkan", len(cands))
		e.Log(model.SumberLontara, "periksa", "info", msg)
		e.setStatus(model.SumberLontara, model.KoneksiOK, msg)
		if len(contoh) > 0 {
			h.Contoh = contoh
		}
		return h
	}
	var contoh []AduanKabar
	dibaca := 0
	for i := len(cands) - 1; i >= 0; i-- { // terlama dulu agar kabar urut
		k := cands[i]
		item := known[k.id]
		var snap snapTiket
		if item != nil {
			_ = json.Unmarshal([]byte(item.Data), &snap)
			if snap.Luar {
				h.Diluar++
				continue
			}
			if !snap.Awal && (!s.LontaraUpdate || now.Sub(snap.CekAt) < time.Duration(s.LontaraUpdateTiap)*time.Minute-15*time.Second) {
				if len(contoh) < 3 {
					contoh = append(contoh, snap.Aduan)
				}
				continue
			}
		}
		if dibaca >= maksDetailPerPeriksa {
			continue // sisanya pada pemeriksaan berikutnya
		}
		if dibaca > 0 {
			select {
			case <-c.Done():
				return gagal(c.Err())
			case <-time.After(300 * time.Millisecond):
			}
		}
		dibaca++
		det, err := cli.Tiket(c, k.id)
		if err != nil {
			if errors.Is(err, ErrLoginLontara) {
				return gagal(err)
			}
			e.Log(model.SumberLontara, "periksa", "gagal", fmt.Sprintf("Tiket #%s tidak terbaca: %v", k.id, err))
			continue
		}
		a := aduanDari(det, k.tugas)
		if len(contoh) < 3 {
			contoh = append(contoh, a)
		}
		luar := want != "" && det.Kecamatan != "" && normKec(det.Kecamatan) != want
		if item == nil {
			ns := snapTiket{Aduan: a, Sidik: det.Sidik(), CekAt: now, Luar: luar}
			if luar {
				h.Diluar++
				e.simpanItem(model.SumberLontara, k.id, "", a.Judul, ns, true)
				continue
			}
			if e.simpanItem(model.SumberLontara, k.id, "", a.Judul, ns, false) {
				a.Jenis = "baru"
				a.Lampiran = det.Lampiran
				e.tambahKabar(model.SumberLontara, "baru", k.id, a.Judul, a)
				h.Baru++
			}
			continue
		}
		// Tiket dari garis awal: catat keadaannya saja, tanpa kabar.
		if snap.Awal {
			ns := snapTiket{Aduan: a, Sidik: det.Sidik(), CekAt: now, Luar: luar}
			b, _ := json.Marshal(ns)
			e.db.Model(item).Updates(map[string]any{"data": string(b), "judul": potong(a.Judul, 390)})
			if luar {
				h.Diluar++
			}
			continue
		}
		// Tiket yang sudah dipantau: bandingkan keadaan.
		lama := snap.Sidik
		baruSidik := det.Sidik()
		upd := a
		upd.Jenis = "update"
		berubah := false
		if lama.Status != baruSidik.Status && baruSidik.Status != "" {
			upd.StatusLama = lama.Status
			berubah = true
		}
		oldRep := setOf(lama.Balasan)
		var repBaru []Balasan
		for _, b := range det.Balasan {
			if !oldRep[b.ID] {
				repBaru = append(repBaru, b)
			}
		}
		if len(repBaru) > 0 {
			last := repBaru[len(repBaru)-1]
			upd.Balasan = &last
			upd.BalasanN = len(repBaru)
			berubah = true
		}
		oldAtt := setOf(lama.Lampiran)
		for _, lp := range det.SemuaLampiran() {
			if !oldAtt[lp.ID] {
				upd.Lampiran = append(upd.Lampiran, lp)
				berubah = true
			}
		}
		snap.Aduan, snap.Sidik, snap.CekAt, snap.Luar = a, baruSidik, now, luar
		b, _ := json.Marshal(snap)
		e.db.Model(item).Updates(map[string]any{"data": string(b), "judul": potong(a.Judul, 390)})
		if berubah && !luar {
			e.tambahKabar(model.SumberLontara, "update", k.id, a.Judul, upd)
			h.Update++
		}
	}

	msg := fmt.Sprintf("%d aduan dipantau, %d baru, %d pembaruan", h.Total-h.Diluar, h.Baru, h.Update)
	if h.Diluar > 0 {
		msg += fmt.Sprintf(" (%d di luar Kec. %s dilewati)", h.Diluar, s.LontaraKecamatan)
	}
	if h.Baru > 0 || h.Update > 0 {
		e.Log(model.SumberLontara, "periksa", "ok", msg)
	}
	e.setStatus(model.SumberLontara, model.KoneksiOK, msg)
	if len(contoh) > 0 {
		h.Contoh = contoh
	}
	return h
}

func aduanDari(t *TiketDetail, tg *Tugas) AduanKabar {
	a := AduanKabar{ID: t.ID, Judul: firstNonEmpty(t.Judul, func() string {
		if tg != nil {
			return tg.Judul
		}
		return ""
	}()), Kategori: t.Kategori, Status: t.Status, Kelurahan: t.Kelurahan, Kecamatan: t.Kecamatan,
		Tanggal: t.Tanggal, Lokasi: t.Lokasi, Isi: t.Isi, Tautan: t.Tautan}
	if tg != nil {
		a.Prioritas, a.Tag = tg.Prioritas, tg.Tag
	}
	return a
}

func setOf(xs []string) map[string]bool {
	m := make(map[string]bool, len(xs))
	for _, x := range xs {
		m[strings.TrimSpace(x)] = true
	}
	return m
}
