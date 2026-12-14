package asisten

import (
	"context"
	"errors"
	"log"
	"strconv"
	"strings"
	"sync"
	"time"

	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ============================================================================
// Engine — penjadwal Asisten Notifikasi.
//
// Setiap menit: periksa sumber yang jatuh tempo (sesuai "periksa tiap"), catat
// kabar baru/pembaruan, lalu kirim kabar menurut cara kirim tiap sumber:
//   - langsung : setiap kabar dikirim begitu terdeteksi (satu pesan per kabar;
//                bila menumpuk melebihi "maks. item", digabung);
//   - berkala  : kabar dikumpulkan lalu dikirim sebagai satu pesan tiap N menit;
//   - jadwal   : rekap dikirim pada jam-jam tertentu (mis. 07:30, 12:00, 15:30).
// Srikandi & Lontara+ tidak menyediakan pemicu (webhook), jadi "langsung" berarti
// secepat interval pemeriksaan (minimal 1 menit).
//
// Pemeriksaan pertama setelah sumber dihubungkan hanya mencatat "garis awal"
// (baseline) tanpa mengirim apa pun, agar tumpukan lama tidak membanjiri grup.
// ============================================================================

// Cara kirim.
const (
	ModeLangsung = "langsung"
	ModeBerkala  = "berkala"
	ModeJadwal   = "jadwal"
)

const (
	logSimpan       = 500            // baris log yang dipertahankan
	kabarKedaluarsa = 72 * time.Hour // kabar tertunda lebih lama dari ini dibuang
	jedaSistem      = 12 * time.Hour // pengingat sistem yang sama paling sering 12 jam sekali
	kabarSimpan     = 90 * 24 * time.Hour
)

// Engine menjalankan pemantauan & pengiriman.
type Engine struct {
	db  *gorm.DB
	box *Box
	WA  *WA

	// uploadsDir & publicBaseURL dipakai saat mendaftarkan surat Srikandi
	// otomatis: PDF disimpan di volume unggahan dan URL-nya absolut.
	uploadsDir    string
	publicBaseURL string

	run       sync.Mutex // satu pemeriksaan/pengiriman pada satu waktu
	daftarMu  sync.Mutex // pendaftaran surat otomatis dijalankan berurutan
	sistemSig string     // tanda pengingat sistem terakhir (dalam memori)
}

// NewEngine membuat engine.
func NewEngine(db *gorm.DB, box *Box, wa *WA, uploadsDir, publicBaseURL string) *Engine {
	return &Engine{
		db:            db,
		box:           box,
		WA:            wa,
		uploadsDir:    uploadsDir,
		publicBaseURL: publicBaseURL,
	}
}

// TautanSuratMasuk adalah satu tautan publik yang dipakai template WhatsApp:
// halaman daftar surat masuk per hari, masing-masing dengan tautan suratnya.
func (e *Engine) TautanSuratMasuk() string {
	return strings.TrimRight(e.publicBaseURL, "/") + "/publik/surat-masuk"
}

// TautanSuratMasukDetail menunjuk halaman publik satu surat tertentu.
func (e *Engine) TautanSuratMasukDetail(id uint) string {
	return e.TautanSuratMasuk() + "/" + strconv.FormatUint(uint64(id), 10)
}

// Box mengembalikan pengenkripsi (dipakai handler untuk menyimpan rahasia).
func (e *Engine) Box() *Box { return e.box }

// DefaultSetting adalah nilai awal konfigurasi.
func DefaultSetting() model.AsistenSetting {
	return model.AsistenSetting{
		ID:                   1,
		SrikandiInterval:     5,
		SrikandiPasswordHari: 90,
		SrikandiMFAHari:      30,
		SrikandiStatus:       model.KoneksiMati,
		SrikandiAutoDaftar:   true,
		SrikandiMode:         ModeLangsung,
		SrikandiKirimTiap:    30,
		SrikandiJadwal:       "07:30,12:00,15:30",
		SrikandiLampiran:     true,
		LontaraInterval:      5,
		LontaraURL:           DefaultLontaraURL,
		LontaraKecamatan:     "Tamalanrea",
		LontaraStatus:        model.KoneksiMati,
		LontaraSumber:        "tugas",
		LontaraMode:          ModeLangsung,
		LontaraKirimTiap:     30,
		LontaraJadwal:        "07:30,12:00,15:30",
		LontaraLampiran:      true,
		LontaraMaksFoto:      3,
		LontaraUpdate:        true,
		LontaraUpdateTiap:    10,
		KopPesan:             "Kecamatan Tamalanrea",
		MaksItem:             8,
		JamTenangAktif:       true,
		JamTenangMulai:       "21:00",
		JamTenangSelesai:     "06:00",
		NotifInternal:        true,
		AIModel:              DefaultAIModel,
	}
}

// Normalisasi mengisi nilai kosong (mis. baris lama sebelum kolom baru ada) dan
// mengembalikan kolom yang diisi agar ikut disimpan.
func Normalisasi(s *model.AsistenSetting) map[string]any {
	d := DefaultSetting()
	f := map[string]any{}
	if s.SrikandiMode == "" {
		s.SrikandiMode, s.SrikandiKirimTiap, s.SrikandiJadwal, s.SrikandiLampiran = d.SrikandiMode, d.SrikandiKirimTiap, d.SrikandiJadwal, d.SrikandiLampiran
		f["srikandi_mode"], f["srikandi_kirim_tiap"], f["srikandi_jadwal"], f["srikandi_lampiran"] = s.SrikandiMode, s.SrikandiKirimTiap, s.SrikandiJadwal, s.SrikandiLampiran
	}
	if s.LontaraMode == "" {
		s.LontaraMode, s.LontaraKirimTiap, s.LontaraJadwal, s.LontaraLampiran = d.LontaraMode, d.LontaraKirimTiap, d.LontaraJadwal, d.LontaraLampiran
		s.LontaraMaksFoto, s.LontaraUpdate, s.LontaraUpdateTiap = d.LontaraMaksFoto, d.LontaraUpdate, d.LontaraUpdateTiap
		f["lontara_mode"], f["lontara_kirim_tiap"], f["lontara_jadwal"], f["lontara_lampiran"] = s.LontaraMode, s.LontaraKirimTiap, s.LontaraJadwal, s.LontaraLampiran
		f["lontara_maks_foto"], f["lontara_update"], f["lontara_update_tiap"] = s.LontaraMaksFoto, s.LontaraUpdate, s.LontaraUpdateTiap
	}
	set := func(cond bool, col string, apply func() any) {
		if cond {
			f[col] = apply()
		}
	}
	set(s.LontaraSumber == "", "lontara_sumber", func() any { s.LontaraSumber = d.LontaraSumber; return s.LontaraSumber })
	set(strings.TrimSpace(s.LontaraKecamatan) == "", "lontara_kecamatan", func() any { s.LontaraKecamatan = d.LontaraKecamatan; return s.LontaraKecamatan })
	set(s.KopPesan == "", "kop_pesan", func() any { s.KopPesan = d.KopPesan; return s.KopPesan })
	set(s.LontaraURL == "", "lontara_url", func() any { s.LontaraURL = d.LontaraURL; return s.LontaraURL })
	set(s.SrikandiInterval <= 0, "srikandi_interval", func() any { s.SrikandiInterval = d.SrikandiInterval; return s.SrikandiInterval })
	set(s.LontaraInterval <= 0, "lontara_interval", func() any { s.LontaraInterval = d.LontaraInterval; return s.LontaraInterval })
	set(s.SrikandiKirimTiap <= 0, "srikandi_kirim_tiap", func() any { s.SrikandiKirimTiap = d.SrikandiKirimTiap; return s.SrikandiKirimTiap })
	set(s.LontaraKirimTiap <= 0, "lontara_kirim_tiap", func() any { s.LontaraKirimTiap = d.LontaraKirimTiap; return s.LontaraKirimTiap })
	set(s.LontaraMaksFoto <= 0, "lontara_maks_foto", func() any { s.LontaraMaksFoto = d.LontaraMaksFoto; return s.LontaraMaksFoto })
	set(s.LontaraUpdateTiap <= 0, "lontara_update_tiap", func() any { s.LontaraUpdateTiap = d.LontaraUpdateTiap; return s.LontaraUpdateTiap })
	set(s.MaksItem <= 0, "maks_item", func() any { s.MaksItem = d.MaksItem; return s.MaksItem })
	// Template lama menyebut "Buka Srikandi"; tautan sekarang menuju SILITA.
	if strings.Contains(s.Template, "Buka Srikandi") {
		s.Template = strings.ReplaceAll(s.Template, "Buka Srikandi", "Buka Surat Masuk SILITA")
		f["template"] = s.Template
	}
	return f
}

// Setting membaca (atau membuat) konfigurasi tunggal.
func (e *Engine) Setting() (*model.AsistenSetting, error) {
	var s model.AsistenSetting
	err := e.db.First(&s, 1).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		s = DefaultSetting()
		if err := e.db.Create(&s).Error; err != nil {
			return nil, err
		}
		return &s, nil
	}
	if err != nil {
		return nil, err
	}
	if f := Normalisasi(&s); len(f) > 0 {
		e.db.Model(&model.AsistenSetting{}).Where("id = ?", 1).Updates(f)
	}
	return &s, nil
}

// Template mengembalikan template aktif (tersimpan + bawaan).
func (e *Engine) Template(s *model.AsistenSetting) map[string]string {
	return ParseTemplates(s.Template)
}

// Update menyimpan sebagian kolom konfigurasi (map → nilai false/0 ikut tersimpan).
func (e *Engine) Update(fields map[string]any) error {
	if _, err := e.Setting(); err != nil {
		return err
	}
	return e.db.Model(&model.AsistenSetting{}).Where("id = ?", 1).Updates(fields).Error
}

// Log mencatat aktivitas dan memangkas log lama.
func (e *Engine) Log(sumber, jenis, status, ringkasan string) {
	if len([]rune(ringkasan)) > 390 {
		ringkasan = string([]rune(ringkasan)[:390]) + "…"
	}
	e.db.Create(&model.AsistenLog{Waktu: time.Now(), Sumber: sumber, Jenis: jenis, Status: status, Ringkasan: ringkasan})
	e.db.Exec(`DELETE FROM silita_asisten_log WHERE id IN (
		SELECT id FROM silita_asisten_log ORDER BY id DESC OFFSET ?)`, logSimpan)
}

func (e *Engine) setStatus(sumber, status, pesan string) {
	now := time.Now()
	f := map[string]any{}
	switch sumber {
	case model.SumberSrikandi:
		f["srikandi_status"], f["srikandi_pesan"], f["srikandi_cek_at"] = status, pesan, now
	case model.SumberLontara:
		f["lontara_status"], f["lontara_pesan"], f["lontara_cek_at"] = status, pesan, now
	}
	_ = e.Update(f)
}

// Start menjalankan penjadwal di latar sampai ctx berakhir.
func (e *Engine) Start(ctx context.Context) {
	go func() {
		select {
		case <-ctx.Done():
			return
		case <-time.After(30 * time.Second): // beri waktu server & gateway menyala
		}
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			e.Tick(ctx)
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
		}
	}()
}

func jatuhTempo(last *time.Time, menit int, now time.Time) bool {
	if menit < 1 {
		menit = 1
	}
	return last == nil || now.Sub(*last) >= time.Duration(menit)*time.Minute-15*time.Second
}

// Tick: satu putaran penjadwal.
func (e *Engine) Tick(ctx context.Context) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("[SILITA][asisten] panik dipulihkan: %v", r)
		}
	}()
	s, err := e.Setting()
	if err != nil || !s.Aktif {
		return
	}
	now := time.Now()
	if s.SrikandiAktif && s.SrikandiStatus != model.KoneksiPerluSambung && s.SrikandiTokenEnc != "" &&
		jatuhTempo(s.SrikandiCekAt, s.SrikandiInterval, now) {
		e.PeriksaSrikandi(ctx)
	}
	if s.LontaraAktif && s.LontaraStatus != model.KoneksiPerluSambung && s.LontaraEmail != "" &&
		jatuhTempo(s.LontaraCekAt, s.LontaraInterval, now) {
		e.PeriksaLontara(ctx)
	}
	// Dijeda: sumber tetap diperiksa (kabar baru tetap dicatat), tetapi tidak
	// ada yang dikirim ke WhatsApp sampai jeda dilepas.
	if s.Dijeda {
		return
	}
	_, _ = e.Kirim(ctx, false)
	e.Pengingat(ctx)
	if now.Minute() == 7 { // sekali sejam: bersihkan kabar terkirim yang sudah tua
		e.db.Where("terkirim = ? AND dibuat_at < ?", true, now.Add(-kabarSimpan)).Delete(&model.AsistenKabar{})
	}
}

// Penerima aktif untuk satu sumber.
func (e *Engine) Penerima(sumber string) ([]model.AsistenPenerima, []string) {
	var all []model.AsistenPenerima
	e.db.Where("aktif = ?", true).Order("id").Find(&all)
	var out []model.AsistenPenerima
	var to []string
	for _, p := range all {
		if p.Menerima(sumber) {
			out = append(out, p)
			to = append(to, p.Tujuan)
		}
	}
	return out, to
}

// ParseJadwal membaca "07:30, 12:00" menjadi menit sejak tengah malam (terurut, unik).
func ParseJadwal(s string) ([]int, bool) {
	var out []int
	seen := map[int]bool{}
	for _, part := range strings.FieldsFunc(s, func(r rune) bool { return r == ',' || r == ';' || r == ' ' }) {
		m, ok := parseJam(part)
		if !ok {
			return nil, false
		}
		if !seen[m] {
			seen[m] = true
			out = append(out, m)
		}
	}
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && out[j] < out[j-1]; j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out, len(out) > 0
}

// waktuJadwalTerakhir: jadwal terakhir yang sudah lewat (≤ now), hari ini atau kemarin.
func waktuJadwalTerakhir(slots []int, now time.Time) time.Time {
	t := now.In(zonaWITA)
	mid := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, zonaWITA)
	cur := t.Hour()*60 + t.Minute()
	for i := len(slots) - 1; i >= 0; i-- {
		if slots[i] <= cur {
			return mid.Add(time.Duration(slots[i]) * time.Minute)
		}
	}
	return mid.Add(-24*time.Hour + time.Duration(slots[len(slots)-1])*time.Minute)
}

// waktunyaKirim memutuskan apakah kabar tertunda boleh dikirim sekarang.
func waktunyaKirim(mode string, tiap int, jadwal string, lastSend *time.Time, now time.Time) bool {
	switch mode {
	case ModeBerkala:
		if tiap < 1 {
			tiap = 1
		}
		return lastSend == nil || now.Sub(*lastSend) >= time.Duration(tiap)*time.Minute-15*time.Second
	case ModeJadwal:
		slots, ok := ParseJadwal(jadwal)
		if !ok {
			return true // jadwal rusak: jangan sampai kabar tertahan selamanya
		}
		last := waktuJadwalTerakhir(slots, now)
		return lastSend == nil || lastSend.Before(last)
	default:
		return true
	}
}

// JadwalBerikutnya untuk ditampilkan di dashboard (nil = segera / tidak berlaku).
func JadwalBerikutnya(mode string, tiap int, jadwal string, lastSend *time.Time, now time.Time) *time.Time {
	switch mode {
	case ModeBerkala:
		if lastSend == nil {
			return nil
		}
		t := lastSend.Add(time.Duration(tiap) * time.Minute)
		return &t
	case ModeJadwal:
		slots, ok := ParseJadwal(jadwal)
		if !ok {
			return nil
		}
		t := now.In(zonaWITA)
		mid := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, zonaWITA)
		cur := t.Hour()*60 + t.Minute()
		for _, m := range slots {
			if m > cur {
				x := mid.Add(time.Duration(m) * time.Minute)
				return &x
			}
		}
		x := mid.Add(24*time.Hour + time.Duration(slots[0])*time.Minute)
		return &x
	}
	return nil
}
