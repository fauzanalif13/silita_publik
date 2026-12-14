package model

import "time"

// ============================================================================
// Asisten JELITA — bot WhatsApp layanan publik Kecamatan Tamalanrea.
//
// Sebelumnya JELITA berjalan di n8n + WAHA. Sejak integrasi langsung di
// SILITA, seluruh logika balasan, basis pengetahuan, riwayat percakapan, dan
// konfigurasi AI disimpan di sini. Gateway WhatsApp tetap layanan Go terpisah
// (folder wa/) yang kini juga meneruskan pesan masuk ke backend.
//
// Konvensi: TIDAK memakai tag gorm `default:` untuk nilai bool/int yang sah
// bernilai false/0 (lihat catatan pada model AsistenSetting). Nilai bawaan
// diisi di kode (lihat internal/jelita/defaults.go).
// ============================================================================

// Mode jawaban JELITA.
const (
	JelitaModeKB      = "kb"      // hanya basis pengetahuan (deterministik)
	JelitaModeHibrida = "hibrida" // basis pengetahuan dulu, AI bila tidak paham
	JelitaModeAI      = "ai"      // AI untuk pertanyaan bebas, menu tetap deterministik
)

// Mode percakapan per chat.
const (
	JelitaChatBot     = "bot"     // JELITA membalas otomatis
	JelitaChatPetugas = "petugas" // ditangani petugas; bot diam
)

// Arah pesan.
const (
	JelitaArahMasuk  = "in"
	JelitaArahKeluar = "out"
)

// Sumber balasan.
const (
	JelitaSumberKB      = "kb"
	JelitaSumberAI      = "ai"
	JelitaSumberPetugas = "petugas"
	JelitaSumberSistem  = "sistem"
)

// JelitaSetting menyimpan konfigurasi tunggal bot (selalu ID = 1).
type JelitaSetting struct {
	ID    uint `gorm:"primaryKey" json:"-"`
	Aktif bool `json:"aktif"`
	// Mode: "kb" (tanpa AI), "hibrida" (AI hanya saat tidak paham), atau "ai"
	// (AI untuk pertanyaan bebas; perintah/menu tetap deterministik).
	Mode string `gorm:"size:10" json:"mode"`

	// Identitas & kontak (placeholder {{...}} pada basis pengetahuan).
	NamaBot        string `gorm:"size:40" json:"nama_bot"`
	Panggilan      string `gorm:"size:20" json:"panggilan"`
	Website        string `gorm:"size:150" json:"website"`
	Portal         string `gorm:"size:150" json:"portal"`
	Email          string `gorm:"size:150" json:"email"`
	Instagram      string `gorm:"size:80" json:"instagram"`
	AlamatKantor   string `gorm:"size:250" json:"alamat_kantor"`
	PetaKantor     string `gorm:"size:400" json:"peta_kantor"`
	JamLayananTeks string `gorm:"type:text" json:"jam_layanan_teks"`
	// JamBuka: JSON {"1":["08.00","16.00"], ...} (1 = Senin ... 7 = Minggu).
	JamBuka string `gorm:"type:text" json:"jam_buka"`

	// Perilaku percakapan.
	MenuBerlakuMenit    int `json:"menu_berlaku_menit"`
	TawaranPetugasMenit int `json:"tawaran_petugas_menit"`
	SapaUlangSetelahJam int `json:"sapa_ulang_setelah_jam"`
	BatasPesanPerMenit  int `json:"batas_pesan_per_menit"`
	JedaInfoMediaMenit  int `json:"jeda_info_media_menit"`

	// Login dengan WhatsApp (OTP). Hanya berlaku bila gateway WA tersambung.
	LoginWAAktif bool `json:"login_wa_aktif"`

	// ----- AI (opsional) -----
	// Kolom ditulis eksplisit: strategi penamaan GORM mengubah "AIProvider"
	// menjadi "a_iprovider" (bukan ai_provider) tanpa tag column.
	AIProvider    string  `gorm:"column:ai_provider;size:20" json:"ai_provider"`
	AIKeyEnc      string  `gorm:"column:ai_key_enc;type:text" json:"-"`
	AIModel       string  `gorm:"column:ai_model;size:120" json:"ai_model"`
	AIBaseURL     string  `gorm:"column:ai_base_url;size:300" json:"ai_base_url"`
	AITemperature float64 `gorm:"column:ai_temperature" json:"ai_temperature"`

	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (JelitaSetting) TableName() string { return "silita_jelita_settings" }

// JelitaKB menyimpan basis pengetahuan (topik, menu, kelurahan, teks, sinonim)
// sebagai satu dokumen JSONB. Satu baris (ID = 1) agar konsisten dengan n8n:
// seluruh isi yang bisa diubah admin ada di satu tempat, mudah dicadangkan &
// diekspor. Handler memvalidasi setiap suntingan sebelum menyimpan.
type JelitaKB struct {
	ID        uint      `gorm:"primaryKey" json:"-"`
	Data      JSONValue `gorm:"type:jsonb;not null" json:"data"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (JelitaKB) TableName() string { return "silita_jelita_kb" }

// JelitaChat adalah status percakapan per nomor WhatsApp. State menyimpan
// konteks jangka pendek (daftar pilihan terakhir, tawaran petugas, anti-spam).
type JelitaChat struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	ChatID        string    `gorm:"size:80;uniqueIndex;not null" json:"chat_id"`
	Phone         string    `gorm:"size:20" json:"phone"`
	PushName      string    `gorm:"size:120" json:"push_name"`
	Mode          string    `gorm:"size:10" json:"mode"` // bot | petugas
	State         string    `gorm:"type:text" json:"-"`
	LastIntent    string    `gorm:"size:50" json:"last_intent"`
	LastMessage   string    `gorm:"type:text" json:"last_message"`
	LastMessageAt time.Time `gorm:"index" json:"last_message_at"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (JelitaChat) TableName() string { return "silita_jelita_chats" }

// JelitaMessage adalah satu pesan masuk/keluar beserta hasil pemrosesan.
type JelitaMessage struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	ChatID    string    `gorm:"size:80;index" json:"chat_id"`
	WAID      string    `gorm:"size:120;uniqueIndex;not null" json:"wa_id"`
	Direction string    `gorm:"size:3;index" json:"direction"` // in | out
	Text      string    `gorm:"type:text" json:"text"`
	Intent    string    `gorm:"size:50" json:"intent"`
	Action    string    `gorm:"size:20" json:"action"`
	Sumber    string    `gorm:"size:10" json:"sumber"` // kb | ai | petugas | sistem
	Model     string    `gorm:"size:120" json:"model,omitempty"`
	Error     string    `gorm:"size:300" json:"error,omitempty"`
	CreatedAt time.Time `gorm:"index" json:"created_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (JelitaMessage) TableName() string { return "silita_jelita_messages" }

// JelitaLog mencatat aktivitas/kesalahan bot untuk dashboard.
type JelitaLog struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Waktu     time.Time `gorm:"index" json:"waktu"`
	Jenis     string    `gorm:"size:20;index" json:"jenis"` // masuk | balas | ai | login | galat
	Status    string    `gorm:"size:10" json:"status"`      // ok | gagal | info
	Ringkasan string    `gorm:"size:400" json:"ringkasan"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (JelitaLog) TableName() string { return "silita_jelita_log" }

// WALoginChallenge adalah permintaan kode OTP login lewat WhatsApp.
// Kode TIDAK disimpan dalam bentuk asli: hanya HMAC-SHA256 dengan kunci server.
type WALoginChallenge struct {
	ID        uint      `gorm:"primaryKey" json:"-"`
	Challenge string    `gorm:"size:64;uniqueIndex;not null" json:"-"`
	UserID    int       `gorm:"index;not null" json:"-"`
	Phone     string    `gorm:"size:20;not null" json:"-"`
	CodeHash  string    `gorm:"size:64;not null" json:"-"`
	ExpiresAt time.Time `gorm:"index" json:"-"`
	Attempts  int       `json:"-"`
	Used      bool      `json:"-"`
	CreatedAt time.Time `json:"-"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (WALoginChallenge) TableName() string { return "silita_wa_login_challenges" }
