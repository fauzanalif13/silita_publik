package handler

import (
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// ---------------------------------------------------------------------------
// Edit & pembatalan (Admin Surat & Superadmin)
// ---------------------------------------------------------------------------

// validNomorStatus membatasi nilai status yang boleh ditulis lewat API.
var validNomorStatus = map[string]bool{
	model.NomorStatusReserved: true,
	model.NomorStatusUsed:     true,
	model.NomorStatusVoid:     true,
}

type updateNomorInput struct {
	NomorLengkap     *string `json:"nomor_lengkap"`
	KlasifikasiKode  *string `json:"klasifikasi_kode"`
	KlasifikasiLabel *string `json:"klasifikasi_label"`
	JenisNaskah      *string `json:"jenis_naskah"`
	Sifat            *string `json:"sifat"`
	Hal              *string `json:"hal"`
	Tujuan           *string `json:"tujuan"`
	UnitPengolah     *string `json:"unit_pengolah"`
	KodeUnit         *string `json:"kode_unit"`
	Keterangan       *string `json:"keterangan"`
	Status           *string `json:"status"`
	SuratID          *uint   `json:"surat_id"`
}

// Update — PUT /nomor-surat/:id. Mengubah metadata/status atau mengaitkan surat.
func (h *NomorSuratHandler) Update(c *gin.Context) {
	var ln model.LetterNumber
	if err := h.db.First(&ln, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Nomor surat tidak ditemukan")
		return
	}
	var in updateNomorInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data perubahan tidak valid", err.Error())
		return
	}
	setStr := func(dst *string, src *string) {
		if src != nil {
			*dst = strings.TrimSpace(*src)
		}
	}
	setStr(&ln.NomorLengkap, in.NomorLengkap)
	setStr(&ln.KlasifikasiKode, in.KlasifikasiKode)
	setStr(&ln.KlasifikasiLabel, in.KlasifikasiLabel)
	setStr(&ln.JenisNaskah, in.JenisNaskah)
	setStr(&ln.Sifat, in.Sifat)
	setStr(&ln.Hal, in.Hal)
	setStr(&ln.Tujuan, in.Tujuan)
	setStr(&ln.UnitPengolah, in.UnitPengolah)
	setStr(&ln.KodeUnit, in.KodeUnit)
	setStr(&ln.Keterangan, in.Keterangan)
	if in.Status != nil {
		status := strings.ToLower(strings.TrimSpace(*in.Status))
		// Status di luar daftar baku merusak filter & badge Buku Surat
		// (sebelumnya nilai bebas apa pun bisa tersimpan).
		if !validNomorStatus[status] {
			response.BadRequest(c, "Status nomor tidak dikenal",
				"gunakan: "+model.NomorStatusReserved+", "+model.NomorStatusUsed+", atau "+model.NomorStatusVoid)
			return
		}
		ln.Status = status
	}
	if in.SuratID != nil {
		ln.SuratID = in.SuratID
		if ln.Status == model.NomorStatusReserved {
			ln.Status = model.NomorStatusUsed
		}
	}
	if err := h.db.Save(&ln).Error; err != nil {
		response.InternalServerError(c, "Gagal memperbarui nomor surat", err.Error())
		return
	}
	h.syncArsipKeluar(&ln) // perubahan metadata ikut tersinkron ke arsip
	h.db.Preload("Surat").First(&ln, ln.ID)
	response.OK(c, "Nomor surat diperbarui", ln)
}

// Void — DELETE /nomor-surat/:id. Membatalkan nomor (status=void) namun tetap
// tercatat demi audit; nomor tidak didaur ulang.
func (h *NomorSuratHandler) Void(c *gin.Context) {
	var ln model.LetterNumber
	if err := h.db.First(&ln, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Nomor surat tidak ditemukan")
		return
	}
	if err := h.db.Model(&ln).Update("status", model.NomorStatusVoid).Error; err != nil {
		response.InternalServerError(c, "Gagal membatalkan nomor surat", err.Error())
		return
	}
	ln.Status = model.NomorStatusVoid
	h.syncArsipKeluar(&ln) // arsip turunannya ikut dibersihkan (bila tanpa berkas)
	response.OK(c, "Nomor surat dibatalkan", nil)
}

// DeletePermanent — DELETE /nomor-surat/:id/permanen. Menghapus PERMANEN
// sebuah nomor beserta arsip surat keluar turunannya (tidak dapat di-undo).
// Hak akses: pemilik nomor (yang mengambil sendiri) atau Superadmin.
func (h *NomorSuratHandler) DeletePermanent(c *gin.Context) {
	var ln model.LetterNumber
	if err := h.db.First(&ln, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Nomor surat tidak ditemukan")
		return
	}
	uid := c.GetInt(middleware.CtxUserID)
	if !isSuperadmin(c) && ln.RequestedByID != uid {
		response.Forbidden(c, "Hanya pemilik nomor atau Superadmin yang dapat menghapus nomor ini")
		return
	}
	// Hapus arsip surat keluar turunan + jejak lognya DALAM SATU TRANSAKSI,
	// agar tidak menyisakan arsip yatim bila penghapusan nomor gagal.
	var fileURL string
	err := h.db.Transaction(func(tx *gorm.DB) error {
		var s model.Surat
		adaArsip := tx.Where("letter_number_id = ?", ln.ID).First(&s).Error == nil

		if adaArsip {
			fileURL = s.FileURL
			// Kolom silita_letter_numbers.surat_id memiliki foreign key ke
			// tabel surat, sehingga arsipnya TIDAK bisa dihapus selama masih
			// ada entri buku nomor yang menunjuk ke sana. Lepaskan seluruh
			// tautannya lebih dulu — termasuk dari nomor lain yang mungkin
			// menunjuk arsip yang sama.
			if err := tx.Model(&model.LetterNumber{}).Where("surat_id = ?", s.ID).
				Update("surat_id", nil).Error; err != nil {
				return err
			}
		}

		// Nomor dihapus lebih dulu, baru arsip turunannya.
		if err := tx.Delete(&ln).Error; err != nil {
			return err
		}
		if !adaArsip {
			return nil
		}
		if err := tx.Where("surat_id = ?", s.ID).Delete(&model.ArsipLog{}).Error; err != nil {
			return err
		}
		return tx.Delete(&model.Surat{}, s.ID).Error
	})
	if err != nil {
		response.InternalServerError(c, "Gagal menghapus nomor surat", err.Error())
		return
	}
	// Berkas fisik dibersihkan setelah transaksi sukses (best-effort) agar
	// folder unggahan tidak menumpuk berkas yatim.
	hapusBerkasSurat(h.uploadsDir, fileURL)
	response.OK(c, "Nomor surat dihapus permanen (beserta arsip turunannya)", nil)
}
