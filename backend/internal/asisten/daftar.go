package asisten

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/agenda"
	"github.com/tamalanreakec/silita-backend/internal/arsip"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/internal/surat"
)

// daftarkanSrikandi mendaftarkan satu naskah masuk Srikandi ke Buku Surat
// SILITA dengan status TERVERIFIKASI, menyimpan PDF aslinya, lalu membuat
// agenda Kalender Kegiatan bila rekognisi menemukan tanggal acara.
//
// Idempotent: surat.external_ref ("srikandi:<id>") mencegah naskah yang sama
// terdaftar dua kali ketika pemeriksaan berikutnya melihatnya lagi.
func (e *Engine) daftarkanSrikandi(ctx context.Context, cli *Srikandi, n Naskah) (uint, error) {
	if strings.TrimSpace(n.ID) == "" {
		return 0, fmt.Errorf("naskah tanpa ID")
	}
	ref := "srikandi:" + n.ID
	var ada model.Surat
	if err := e.db.Select("id").Where("external_ref = ?", ref).First(&ada).Error; err == nil {
		return ada.ID, nil
	}
	// Nomor surat yang sudah terdaftar (mis. registrasi manual atau naskah
	// ganda dengan ID Srikandi berbeda) tidak didaftarkan lagi.
	if s2 := e.suratDenganNomor(n.Nomor); s2 != nil {
		return s2.ID, nil
	}

	// PDF asli (opsional): bila gagal diunduh, metadata tetap didaftarkan.
	var pdf []byte
	if cli != nil {
		c, cancel := context.WithTimeout(ctx, 90*time.Second)
		pdf, _ = cli.Berkas(c, n)
		cancel()
	}
	var fileURL, fileName, path string
	if len(pdf) > 0 && bytes.HasPrefix(pdf, []byte("%PDF")) {
		dir := filepath.Join(e.uploadsDir, "srikandi")
		if err := os.MkdirAll(dir, 0o755); err != nil {
			log.Printf("[SILITA][asisten] gagal menyiapkan folder surat Srikandi: %v", err)
		} else {
			// Nama acak kriptografis: URL berkas tidak bisa ditebak, termasuk
			// untuk naskah yang tidak ditampilkan di halaman publik.
			fileName = namaBerkasAcak()
			path = filepath.Join(dir, fileName)
			if err := os.WriteFile(path, pdf, 0o644); err != nil {
				log.Printf("[SILITA][asisten] gagal menyimpan PDF Srikandi %s: %v", n.ID, err)
				path = ""
			} else {
				fileURL = strings.TrimRight(e.publicBaseURL, "/") + "/api/v1/uploads/srikandi/" + fileName
			}
		}
	}

	// Rekognisi memakai pipeline yang sama dengan unggahan manual.
	var text, method string
	var p surat.ParsedSurat
	if path != "" {
		if t, m, err := surat.ExtractAny(path); err == nil {
			text, method = t, m
			if strings.TrimSpace(text) != "" {
				p = surat.ParseFields(text)
			}
		}
	}

	perihal := firstNonEmpty(p.Perihal, n.Hal)
	nomor := firstNonEmpty(p.Nomor, n.Nomor)
	sifat := firstNonEmpty(p.Sifat, n.Sifat)
	now := time.Now()
	s := model.Surat{
		Nomor:           nomor,
		Perihal:         perihal,
		AsalInstansi:    firstNonEmpty(p.AsalInstansi, n.Instansi),
		Pengirim:        firstNonEmpty(p.Pengirim, n.Pengirim),
		Tujuan:          p.Tujuan,
		Lampiran:        p.Lampiran,
		Acara:           p.Acara,
		Lokasi:          p.Lokasi,
		JamAcara:        p.JamAcara,
		TanggalSurat:    firstTime(p.TanggalSurat, parseTanggalSrikandi(n.Tanggal)),
		TanggalAcara:    p.TanggalAcara,
		TanggalDiterima: &now, // naskah baru terdeteksi hari ini
		Sifat:           sifat,
		Media:           "aplikasi",
		Jenis:           model.SuratJenisMasuk,
		FileURL:         fileURL,
		FileName:        fileName,
		ExtractedText:   text,
		ExtractMethod:   method,
		Status:          model.SuratStatusVerified,
		UploadedBy:      "Asisten Srikandi",
		ExternalRef:     ref,
	}
	s.IsPengumuman = surat.DetectPengumuman(s.Perihal, text, s.TanggalAcara != nil)
	// Rekognisi bisa menghasilkan nomor yang lebih lengkap daripada daftar
	// Srikandi; periksa sekali lagi sebelum menyimpan.
	if normalisasiNomor(s.Nomor) != normalisasiNomor(n.Nomor) {
		if s2 := e.suratDenganNomor(s.Nomor); s2 != nil {
			return s2.ID, nil
		}
	}

	// Metadata kearsipan bawaan (JRA) — sama seperti registrasi manual.
	d := arsip.DefaultsFor(s.KlasifikasiKode, "", s.Sifat)
	d.ApplyDefaults(&s.RetensiAktif, &s.RetensiInaktif, &s.NasibAkhir,
		&s.KlasifikasiKeamanan, &s.TingkatPerkembangan, &s.SatuanArsip)
	if s.JumlahArsip == 0 {
		s.JumlahArsip = 1
	}

	if err := e.db.Create(&s).Error; err != nil {
		// Balapan dengan pemeriksaan lain: pakai baris yang sudah ada.
		if e.db.Select("id").Where("external_ref = ?", ref).First(&ada).Error == nil {
			return ada.ID, nil
		}
		return 0, err
	}
	agenda.SyncDariSurat(e.db, &s)
	e.Log(model.SumberSrikandi, "daftar", "ok",
		fmt.Sprintf("Surat %s terdaftar otomatis (ID %d)", firstNonEmpty(s.Nomor, s.Perihal), s.ID))
	return s.ID, nil
}

// daftarBaru memproses daftar naskah baru secara berurutan di latar belakang,
// agar unduhan PDF + OCR tidak memperlambat pemeriksaan berikutnya.
func (e *Engine) daftarBaru(cli *Srikandi, list []Naskah) {
	if len(list) == 0 {
		return
	}
	e.daftarMu.Lock()
	defer e.daftarMu.Unlock()
	for _, n := range list {
		func() {
			defer func() {
				if r := recover(); r != nil {
					log.Printf("[SILITA][asisten] panik saat mendaftarkan surat Srikandi: %v", r)
				}
			}()
			ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
			defer cancel()
			if _, err := e.daftarkanSrikandi(ctx, cli, n); err != nil {
				e.Log(model.SumberSrikandi, "daftar", "gagal",
					fmt.Sprintf("%s: %v", firstNonEmpty(n.Hal, n.ID), err))
			}
		}()
	}
}

// parseTanggalSrikandi membaca tanggal dengan beberapa format yang lazim dari
// daftar naskah (ISO, dd/mm/yyyy, dsb.).
func parseTanggalSrikandi(v string) *time.Time {
	v = strings.TrimSpace(v)
	if v == "" {
		return nil
	}
	for _, layout := range []string{
		time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05",
		"2006-01-02", "02/01/2006", "02-01-2006",
		"2 January 2006", "02 Jan 2006", "2 Januari 2006",
	} {
		if t, err := time.ParseInLocation(layout, v, zonaWITA); err == nil {
			return &t
		}
	}
	return nil
}

func firstTime(a, b *time.Time) *time.Time {
	if a != nil {
		return a
	}
	return b
}

// SuratUntukKabar mengembalikan ID surat yang terkait dengan kabar Srikandi:
// lewat external_ref, atau (bila belum terdaftar) lewat nomor surat. Dipakai
// preview kabar tertunda agar pengguna bisa langsung membuka suratnya.
func (e *Engine) SuratUntukKabar(refID, data string) (uint, bool) {
	var s model.Surat
	if err := e.db.Select("id").Where("external_ref = ?", "srikandi:"+refID).First(&s).Error; err == nil {
		return s.ID, true
	}
	var n Naskah
	if json.Unmarshal([]byte(data), &n) == nil {
		if x := e.suratDenganNomor(n.Nomor); x != nil {
			return x.ID, true
		}
	}
	return 0, false
}

// suratDenganNomor mencari surat masuk yang nomornya sama setelah
// dinormalisasi (huruf besar, tanpa tanda baca/spasi).
func (e *Engine) suratDenganNomor(nomor string) *model.Surat {
	norm := normalisasiNomor(nomor)
	if norm == "" {
		return nil
	}
	var s model.Surat
	err := e.db.Where(
		"jenis = ? AND regexp_replace(upper(nomor), '[^A-Z0-9]', '', 'g') = ?",
		model.SuratJenisMasuk, norm).First(&s).Error
	if err == nil {
		return &s
	}
	return nil
}

// namaBerkasAcak menyusun nama PDF dengan 128 bit acak agar tautan berkas
// (disajikan sebagai file statis) tidak dapat ditebak.
func namaBerkasAcak() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return "srikandi-" + hex.EncodeToString(b) + ".pdf"
}
