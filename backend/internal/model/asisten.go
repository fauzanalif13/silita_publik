package model

import "time"

// ============================================================================
// Asisten Notifikasi — SILITA memantau Srikandi (surat masuk) & Lontara+
// (aduan warga), merangkumnya, lalu mengirim kabar lewat WhatsApp ke grup dan
// nomor pribadi. Gateway WhatsApp-nya layanan Go terpisah (folder wa/).
//
// Catatan: TIDAK memakai tag gorm `default:` — nilai false/0 yang disimpan
// sengaja harus tetap false/0 (lihat commit "remove gorm default tags"). Nilai
// bawaan diisi di kode (asisten.DefaultSetting).
//
// Rahasia (token Srikandi, kata sandi & cookie Lontara+, kunci AI) disimpan
// TERENKRIPSI (AES-256-GCM, lihat internal/asisten/secret.go) — kolom *_enc.
// ============================================================================

// Sumber kabar.
const (
	SumberSrikandi = "srikandi"
	SumberLontara  = "lontara"
	SumberSistem   = "sistem" // pengingat sesi, galat koneksi, dsb.
)

// Status koneksi sumber.
const (
	KoneksiMati         = "mati"          // belum disetel / dinonaktifkan
	KoneksiOK           = "ok"            // pemeriksaan terakhir berhasil
	KoneksiPerluSambung = "perlu_sambung" // sesi habis: admin harus menyambung ulang
	KoneksiGalat        = "galat"         // gagal sementara (jaringan, server sumber)
)

// AsistenSetting adalah konfigurasi tunggal (selalu ID = 1).
type AsistenSetting struct {
	ID    uint `gorm:"primaryKey" json:"-"`
	Aktif bool `json:"aktif"`
	// Dijeda menahan pengiriman kabar WhatsApp sementara tanpa mematikan
	// asisten: pemeriksaan Srikandi/Lontara tetap berjalan dan kabar baru tetap
	// dicatat, lalu dikirim saat dijeda dilepas (aktif=true, dijeda=false).
	Dijeda bool `json:"dijeda"`

	// ----- Srikandi -----
	SrikandiAktif bool `json:"srikandi_aktif"`
	// SrikandiAutoDaftar: setiap naskah masuk baru didaftarkan otomatis ke
	// Buku Surat (status terverifikasi) dan agendanya ke Kalender Kegiatan.
	SrikandiAutoDaftar bool   `json:"srikandi_auto_daftar"`
	SrikandiInterval   int    `json:"srikandi_interval"` // menit
	SrikandiTokenEnc   string `gorm:"type:text" json:"-"`
	// Parameter daftar naskah masuk milik akun (user_id, group_role,
	// organisasi_id, public_organisasi_id) — terenkripsi karena memuat ID akun.
	SrikandiParamEnc     string     `gorm:"type:text" json:"-"`
	SrikandiAkun         string     `gorm:"size:120" json:"srikandi_akun"` // label bebas, mis. nama operator
	SrikandiTersambungAt *time.Time `json:"srikandi_tersambung_at"`
	SrikandiPasswordAt   *time.Time `json:"srikandi_password_at"` // kata sandi terakhir diganti
	SrikandiPasswordHari int        `json:"srikandi_password_hari"`
	SrikandiMFAHari      int        `json:"srikandi_mfa_hari"`
	SrikandiStatus       string     `gorm:"size:20" json:"srikandi_status"`
	SrikandiPesan        string     `gorm:"size:300" json:"srikandi_pesan"`
	SrikandiCekAt        *time.Time `json:"srikandi_cek_at"`
	SrikandiBaseline     bool       `json:"-"`
	// Cara kirim: langsung | berkala | jadwal (lihat asisten.ModeKirim).
	SrikandiMode      string     `gorm:"size:12" json:"srikandi_mode"`
	SrikandiKirimTiap int        `json:"srikandi_kirim_tiap"`             // menit (mode berkala)
	SrikandiJadwal    string     `gorm:"size:120" json:"srikandi_jadwal"` // "07:30,12:00" (mode jadwal)
	SrikandiLampiran  bool       `json:"srikandi_lampiran"`               // lampirkan PDF surat
	SrikandiKirimAt   *time.Time `json:"srikandi_kirim_at"`

	// ----- Lontara+ -----
	LontaraAktif     bool       `json:"lontara_aktif"`
	LontaraInterval  int        `json:"lontara_interval"`
	LontaraURL       string     `gorm:"size:200" json:"lontara_url"`
	LontaraEmail     string     `gorm:"size:150" json:"lontara_email"`
	LontaraSandiEnc  string     `gorm:"type:text" json:"-"`
	LontaraCookieEnc string     `gorm:"type:text" json:"-"`
	LontaraKecamatan string     `gorm:"size:80" json:"lontara_kecamatan"`
	LontaraKolom     string     `gorm:"type:text" json:"lontara_kolom"` // JSON peta kolom tabel
	LontaraStatus    string     `gorm:"size:20" json:"lontara_status"`
	LontaraPesan     string     `gorm:"size:300" json:"lontara_pesan"`
	LontaraCekAt     *time.Time `json:"lontara_cek_at"`
	LontaraBaseline  bool       `json:"-"`
	// Sumber daftar aduan: tugas ("Tugas Saya" akun kecamatan) | tiket (tabel tiket, disaring kecamatan).
	LontaraSumber     string     `gorm:"size:10" json:"lontara_sumber"`
	LontaraMode       string     `gorm:"size:12" json:"lontara_mode"`
	LontaraKirimTiap  int        `json:"lontara_kirim_tiap"`
	LontaraJadwal     string     `gorm:"size:120" json:"lontara_jadwal"`
	LontaraLampiran   bool       `json:"lontara_lampiran"`    // lampirkan foto aduan & foto update
	LontaraMaksFoto   int        `json:"lontara_maks_foto"`   // foto per kabar
	LontaraUpdate     bool       `json:"lontara_update"`      // kabarkan update tiket (balasan/status/foto baru)
	LontaraUpdateTiap int        `json:"lontara_update_tiap"` // menit antar-pengecekan detail tiket
	LontaraKirimAt    *time.Time `json:"lontara_kirim_at"`

	// ----- Pesan -----
	KopPesan         string `gorm:"size:120" json:"kop_pesan"`
	MaksItem         int    `json:"maks_item"` // item per pesan; sisanya diringkas
	JamTenangAktif   bool   `json:"jam_tenang_aktif"`
	JamTenangMulai   string `gorm:"size:5" json:"jam_tenang_mulai"`
	JamTenangSelesai string `gorm:"size:5" json:"jam_tenang_selesai"`
	NotifInternal    bool   `json:"notif_internal"` // juga ke lonceng SILITA

	// Template pesan (JSON kunci → teks); kosong = bawaan.
	Template string `gorm:"type:text" json:"-"`

	// ----- AI (opsional) -----
	AIAktif  bool   `json:"ai_aktif"`
	AIKeyEnc string `gorm:"type:text" json:"-"`
	AIModel  string `gorm:"size:60" json:"ai_model"`

	// Pengingat sistem terakhir dikirim (anti-spam).
	SistemKabarAt *time.Time `json:"-"`

	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AsistenSetting) TableName() string { return "silita_asisten_settings" }

// AsistenPenerima adalah tujuan kabar WhatsApp: nomor pribadi atau grup.
type AsistenPenerima struct {
	ID     uint   `gorm:"primaryKey" json:"id"`
	Nama   string `gorm:"size:120;not null" json:"nama"`
	Jenis  string `gorm:"size:10;not null" json:"jenis"` // pribadi | grup
	Tujuan string `gorm:"size:80;not null" json:"-"`     // 62812… atau 1203…@g.us
	// Sumber yang dikabarkan ke penerima ini: srikandi, lontara, sistem.
	Sumber    []string  `gorm:"serializer:json" json:"sumber"`
	Aktif     bool      `json:"aktif"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AsistenPenerima) TableName() string { return "silita_asisten_penerima" }

// Menerima mengecek apakah penerima berlangganan sumber tertentu.
func (p *AsistenPenerima) Menerima(sumber string) bool {
	if !p.Aktif {
		return false
	}
	for _, s := range p.Sumber {
		if s == sumber {
			return true
		}
	}
	return false
}

// AsistenItem adalah surat/aduan yang sudah pernah terlihat. Dipakai untuk
// (1) tidak mengabarkan hal yang sama dua kali dan (2) menahan kabar selama
// jam tenang atau saat WhatsApp terputus.
type AsistenItem struct {
	ID         uint   `gorm:"primaryKey" json:"id"`
	Sumber     string `gorm:"size:20;not null;uniqueIndex:idx_asisten_item" json:"sumber"`
	ExternalID string `gorm:"size:80;not null;uniqueIndex:idx_asisten_item" json:"external_id"`
	// Nomor surat (dinormalisasi) untuk mencegah kabar ganda ketika Srikandi
	// memuat naskah yang sama dengan ID berbeda. Kosong untuk Lontara+.
	Nomor     string     `gorm:"size:120;index" json:"nomor,omitempty"`
	Judul     string     `gorm:"size:400" json:"judul"`
	Data      string     `gorm:"type:text" json:"-"` // JSON ringkas (tanpa data pribadi warga)
	Terkirim  bool       `gorm:"index" json:"terkirim"`
	Baseline  bool       `json:"baseline"` // sudah ada saat pertama dihubungkan
	DilihatAt time.Time  `gorm:"index" json:"dilihat_at"`
	KirimAt   *time.Time `json:"kirim_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AsistenItem) TableName() string { return "silita_asisten_items" }

// AsistenKabar adalah satu kabar yang menunggu/sudah dikirim: surat baru,
// aduan baru, atau pembaruan aduan. Data berisi ringkasan (tanpa data pribadi
// pelapor) beserta rujukan lampiran yang diunduh saat dikirim.
type AsistenKabar struct {
	ID       uint       `gorm:"primaryKey" json:"id"`
	Sumber   string     `gorm:"size:20;index" json:"sumber"`
	Jenis    string     `gorm:"size:10" json:"jenis"` // baru | update
	RefID    string     `gorm:"size:80;index" json:"ref_id"`
	Judul    string     `gorm:"size:400" json:"judul"`
	Data     string     `gorm:"type:text" json:"-"`
	Terkirim bool       `gorm:"index" json:"terkirim"`
	DibuatAt time.Time  `gorm:"index" json:"dibuat_at"`
	KirimAt  *time.Time `json:"kirim_at"`
	Catatan  string     `gorm:"size:300" json:"catatan,omitempty"` // mis. lampiran gagal diunduh
}

// TableName menetapkan nama tabel PostgreSQL.
func (AsistenKabar) TableName() string { return "silita_asisten_kabar" }

// AsistenLog mencatat aktivitas asisten untuk ditampilkan di dashboard.
type AsistenLog struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Waktu     time.Time `gorm:"index" json:"waktu"`
	Sumber    string    `gorm:"size:20;index" json:"sumber"`
	Jenis     string    `gorm:"size:20" json:"jenis"`  // periksa | kirim | sesi | uji | galat
	Status    string    `gorm:"size:10" json:"status"` // ok | gagal | info
	Ringkasan string    `gorm:"size:400" json:"ringkasan"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (AsistenLog) TableName() string { return "silita_asisten_log" }
