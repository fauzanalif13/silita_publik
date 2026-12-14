package database

import (
	"encoding/json"
	"errors"
	"log"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"gorm.io/gorm"
)

// legacyPemilahanSampah membaca HANYA field warisan direktori bank sampah dari
// dokumen `pemilahan_sampah`. Sisa isinya (jenis sampah, kewajiban, sanksi,
// dsb.) sengaja tidak dipetakan — migrasi ini tidak boleh punya alasan untuk
// menulis ulang dokumen itu.
type legacyPemilahanSampah struct {
	BankSampahTitle       string            `json:"bank_sampah_title"`
	BankSampahDescription string            `json:"bank_sampah_description"`
	BankSampah            []json.RawMessage `json:"bank_sampah"`
}

// bankSampahDoc adalah bentuk dokumen setting `bank_sampah` yang baru.
type bankSampahDoc struct {
	Title       string            `json:"title"`
	Description string            `json:"description"`
	Units       []json.RawMessage `json:"units"`
}

// Judul & pengantar bawaan — disamakan dengan DEFAULT_BANK_SAMPAH_TITLE /
// DEFAULT_BANK_SAMPAH_DESCRIPTION pada frontend (lib/bankSampah.ts).
const (
	defaultBankSampahTitle       = "Direktori Bank Sampah"
	defaultBankSampahDescription = "Titik Bank Sampah Unit (BSU) tempat warga menyetorkan sampah anorganik bernilai ekonomi, " +
		"bersumber dari Daftar Bank Sampah Unit (BSU) 2026 Kecamatan Tamalanrea. " +
		"Pilih kelurahan untuk melihat daftar titiknya."
)

// migrateBankSampahSetting memindahkan direktori Bank Sampah dari dokumen
// `pemilahan_sampah` ke setting `bank_sampah`.
//
// MENGAPA DI SERVER, BUKAN DI CMS SAJA.
//
// Sejak pemisahan submenu, halaman Pemilahan Sampah tidak lagi menulis field
// `bank_sampah*` — sekali admin menekan Simpan di sana, sumber warisannya
// lenyap. Bila migrasi hanya terjadi saat admin kebetulan membuka halaman Bank
// Sampah lebih dulu, urutan kunjungan yang sebaliknya akan menghapus daftar
// hasil pendataan admin secara permanen. Lebih buruk lagi, hilangnya tidak
// terlihat: CMS maupun website sama-sama jatuh ke 59 titik bawaan yang tampak
// wajar.
//
// Menjalankannya saat backend menyala menutup celah itu: migrasi selesai
// sebelum ada satu pun permintaan HTTP yang dilayani.
//
// Idempotent dan konservatif:
//   - baris `bank_sampah` yang sudah ada TIDAK PERNAH disentuh;
//   - `pemilahan_sampah` yang tidak ada / tidak memuat field warisan dilewati
//     tanpa membuat apa pun (frontend memakai isi bawaannya sendiri);
//   - `"bank_sampah": []` DIHORMATI sebagai "sengaja dikosongkan admin" dan
//     ikut dipindahkan sebagai daftar kosong, bukan diisi ulang dengan bawaan;
//   - dokumen `pemilahan_sampah` dibiarkan apa adanya — pembersihan field
//     warisannya terjadi dengan sendirinya saat admin menyimpannya lain kali.
func migrateBankSampahSetting(db *gorm.DB) error {
	var existing model.SiteSetting
	err := db.Select("key").Where("key = ?", model.SettingBankSampah).First(&existing).Error
	if err == nil {
		return nil // sudah pernah disimpan — jangan diganggu
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	var legacySetting model.SiteSetting
	err = db.Where("key = ?", model.SettingPemilahanSampah).First(&legacySetting).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil // instalasi baru — tidak ada yang perlu dipindahkan
	}
	if err != nil {
		return err
	}

	var legacy legacyPemilahanSampah
	// JSON yang tak terbaca bukan alasan menggagalkan boot: tanpa migrasi,
	// frontend hanya jatuh ke isi bawaan — tidak ada data yang rusak.
	if jsonErr := json.Unmarshal(legacySetting.Value, &legacy); jsonErr != nil {
		log.Printf("[SILITA] Migrasi Bank Sampah dilewati: %v", jsonErr)
		return nil
	}
	if legacy.BankSampah == nil {
		return nil // dokumen lama tidak pernah menyimpan direktori
	}

	doc := bankSampahDoc{
		Title:       firstNonEmpty(legacy.BankSampahTitle, defaultBankSampahTitle),
		Description: firstNonEmpty(legacy.BankSampahDescription, defaultBankSampahDescription),
		Units:       legacy.BankSampah,
	}
	value, err := json.Marshal(doc)
	if err != nil {
		return err
	}

	if err := db.Create(&model.SiteSetting{
		Key:       model.SettingBankSampah,
		Value:     model.JSONValue(value),
		UpdatedBy: "migrasi",
	}).Error; err != nil {
		return err
	}

	log.Printf("[SILITA] Migrasi Bank Sampah selesai: %d titik dipindahkan dari `pemilahan_sampah`",
		len(legacy.BankSampah))
	return nil
}

// firstNonEmpty mengembalikan nilai pertama yang tidak kosong.
func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
