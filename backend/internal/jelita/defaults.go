package jelita

import (
	_ "embed"
	"encoding/json"
	"strings"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// defaultKBJSON adalah basis pengetahuan JELITA yang diwarisi dari workflow n8n
// "JELITA - Smart Menu v2". Disimpan sebagai berkas agar mudah diperiksa &
// diperbarui tanpa menyentuh logika Go.
//
//go:embed default_kb.json
var defaultKBJSON []byte

// DefaultKB memuat salinan basis pengetahuan bawaan.
func DefaultKB() (*KB, error) {
	var kb KB
	if err := json.Unmarshal(defaultKBJSON, &kb); err != nil {
		return nil, err
	}
	return &kb, nil
}

// DefaultSetting membentuk konfigurasi awal dari basis pengetahuan bawaan.
func DefaultSetting(kb *KB) model.JelitaSetting {
	p := kb.Pengaturan
	jam, _ := json.Marshal(p.JamBuka)
	return model.JelitaSetting{
		ID:                  1,
		Aktif:               true,
		Mode:                model.JelitaModeHibrida,
		NamaBot:             p.NamaBot,
		Panggilan:           p.Panggilan,
		Website:             p.Website,
		Portal:              p.Portal,
		Email:               p.Email,
		Instagram:           p.Instagram,
		AlamatKantor:        p.AlamatKantor,
		PetaKantor:          p.PetaKantor,
		JamLayananTeks:      p.JamLayananTeks,
		JamBuka:             string(jam),
		MenuBerlakuMenit:    p.MenuBerlakuMenit,
		TawaranPetugasMenit: p.TawaranPetugasMenit,
		SapaUlangSetelahJam: p.SapaUlangSetelahJam,
		BatasPesanPerMenit:  p.BatasPesanPerMenit,
		JedaInfoMediaMenit:  p.JedaInfoMediaMenit,
		LoginWAAktif:        true,
		AIProvider:          "gemini",
		AIModel:             "gemini-flash-latest",
		AITemperature:       0.3,
	}
}

// NormalisasiSetting mengisi nilai yang kosong/0 pada baris lama tanpa
// menimpa pilihan admin yang sah. Mengembalikan kolom yang perlu disimpan.
func NormalisasiSetting(s *model.JelitaSetting, d model.JelitaSetting) map[string]any {
	f := map[string]any{}
	if strings.TrimSpace(s.Mode) == "" {
		s.Mode = d.Mode
		f["mode"] = s.Mode
	}
	if s.Mode != model.JelitaModeKB && s.Mode != model.JelitaModeHibrida && s.Mode != model.JelitaModeAI {
		s.Mode = model.JelitaModeHibrida
		f["mode"] = s.Mode
	}
	if strings.TrimSpace(s.NamaBot) == "" {
		s.NamaBot = d.NamaBot
		f["nama_bot"] = s.NamaBot
	}
	if strings.TrimSpace(s.Panggilan) == "" {
		s.Panggilan = d.Panggilan
		f["panggilan"] = s.Panggilan
	}
	if strings.TrimSpace(s.Website) == "" {
		s.Website = d.Website
		f["website"] = s.Website
	}
	if strings.TrimSpace(s.Portal) == "" {
		s.Portal = d.Portal
		f["portal"] = s.Portal
	}
	if strings.TrimSpace(s.Email) == "" {
		s.Email = d.Email
		f["email"] = s.Email
	}
	if strings.TrimSpace(s.Instagram) == "" {
		s.Instagram = d.Instagram
		f["instagram"] = s.Instagram
	}
	if strings.TrimSpace(s.AlamatKantor) == "" {
		s.AlamatKantor = d.AlamatKantor
		f["alamat_kantor"] = s.AlamatKantor
	}
	if strings.TrimSpace(s.PetaKantor) == "" {
		s.PetaKantor = d.PetaKantor
		f["peta_kantor"] = s.PetaKantor
	}
	if strings.TrimSpace(s.JamLayananTeks) == "" {
		s.JamLayananTeks = d.JamLayananTeks
		f["jam_layanan_teks"] = s.JamLayananTeks
	}
	if strings.TrimSpace(s.JamBuka) == "" {
		s.JamBuka = d.JamBuka
		f["jam_buka"] = s.JamBuka
	}
	if s.MenuBerlakuMenit <= 0 {
		s.MenuBerlakuMenit = d.MenuBerlakuMenit
		f["menu_berlaku_menit"] = s.MenuBerlakuMenit
	}
	if s.TawaranPetugasMenit <= 0 {
		s.TawaranPetugasMenit = d.TawaranPetugasMenit
		f["tawaran_petugas_menit"] = s.TawaranPetugasMenit
	}
	if s.SapaUlangSetelahJam <= 0 {
		s.SapaUlangSetelahJam = d.SapaUlangSetelahJam
		f["sapa_ulang_setelah_jam"] = s.SapaUlangSetelahJam
	}
	if s.BatasPesanPerMenit <= 0 {
		s.BatasPesanPerMenit = d.BatasPesanPerMenit
		f["batas_pesan_per_menit"] = s.BatasPesanPerMenit
	}
	if s.JedaInfoMediaMenit <= 0 {
		s.JedaInfoMediaMenit = d.JedaInfoMediaMenit
		f["jeda_info_media_menit"] = s.JedaInfoMediaMenit
	}
	if strings.TrimSpace(s.AIProvider) == "" {
		s.AIProvider = d.AIProvider
		f["ai_provider"] = s.AIProvider
	}
	if strings.TrimSpace(s.AIModel) == "" {
		s.AIModel = d.AIModel
		f["ai_model"] = s.AIModel
	}
	if s.AITemperature < 0 || s.AITemperature > 1 {
		s.AITemperature = d.AITemperature
		f["ai_temperature"] = s.AITemperature
	}
	return f
}

// TerapkanSetting menimpa Pengaturan basis pengetahuan dengan nilai yang
// tersimpan di database. Dengan begitu perubahan kontak/jam layanan langsung
// berlaku pada seluruh placeholder tanpa mengubah dokumen KB.
func TerapkanSetting(kb *KB, s *model.JelitaSetting) {
	p := &kb.Pengaturan
	if s.NamaBot != "" {
		p.NamaBot = s.NamaBot
	}
	if s.Panggilan != "" {
		p.Panggilan = s.Panggilan
	}
	if s.Website != "" {
		p.Website = s.Website
	}
	if s.Portal != "" {
		p.Portal = s.Portal
	}
	if s.Email != "" {
		p.Email = s.Email
	}
	if s.Instagram != "" {
		p.Instagram = s.Instagram
	}
	if s.AlamatKantor != "" {
		p.AlamatKantor = s.AlamatKantor
	}
	if s.PetaKantor != "" {
		p.PetaKantor = s.PetaKantor
	}
	if s.JamLayananTeks != "" {
		p.JamLayananTeks = s.JamLayananTeks
	}
	if s.JamBuka != "" {
		var jam map[string][]string
		if json.Unmarshal([]byte(s.JamBuka), &jam) == nil && len(jam) > 0 {
			p.JamBuka = jam
		}
	}
	if s.MenuBerlakuMenit > 0 {
		p.MenuBerlakuMenit = s.MenuBerlakuMenit
	}
	if s.TawaranPetugasMenit > 0 {
		p.TawaranPetugasMenit = s.TawaranPetugasMenit
	}
	if s.SapaUlangSetelahJam > 0 {
		p.SapaUlangSetelahJam = s.SapaUlangSetelahJam
	}
	if s.BatasPesanPerMenit > 0 {
		p.BatasPesanPerMenit = s.BatasPesanPerMenit
	}
	if s.JedaInfoMediaMenit > 0 {
		p.JedaInfoMediaMenit = s.JedaInfoMediaMenit
	}
}
