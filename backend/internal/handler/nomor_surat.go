package handler

import (
	"fmt"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/middleware"
	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// NomorSuratHandler menangani "Buku Nomor Surat": pengambilan (reservasi) nomor
// surat keluar oleh seluruh staf tanpa persetujuan, riwayat lengkap ber-indeks
// & bertahun, serta input manual/edit/pembatalan oleh Admin Surat.
type NomorSuratHandler struct {
	db *gorm.DB
	// uploadsDir dipakai saat menghapus nomor secara permanen agar berkas
	// surat turunannya ikut dibersihkan dari disk (tidak jadi berkas yatim).
	uploadsDir string
}

// NewNomorSuratHandler membuat instance baru NomorSuratHandler.
func NewNomorSuratHandler(db *gorm.DB, uploadsDir string) *NomorSuratHandler {
	return &NomorSuratHandler{db: db, uploadsDir: uploadsDir}
}

var romawiBulan = []string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"}

const defaultKodeUnit = "KCT"

// seqLabel menggabungkan nomor urut dengan sisipan huruf, mis. (315,"a")→"315a".
func seqLabel(seq int, suffix string) string {
	return fmt.Sprintf("%d%s", seq, strings.TrimSpace(suffix))
}

// formatNomor menyusun nomor surat terformat sesuai SE Setda Kota Makassar
// No. 000.5.1/1/DK/I/2026 (Lampiran C): KodeKlasifikasi/NomorUrut/Singkatan
// PerangkatDaerah/BulanRomawi/Tahun — mis. "000.5.1/12/KCT/VII/2026".
// Sisipan huruf (bila ada) menempel pada nomor urut, mis. "…/315a/…".
// formatNomor menerima `custom` opsional yang disisipkan sebagai segmen
// tersendiri SEBELUM kode unit, mis. custom "PANITIA" →
// "000.5.1/315/PANITIA/KCT/VII/2026". Bila kosong, format tidak berubah.
func formatNomor(seq int, suffix, klas, custom, unit string, t time.Time) string {
	klas = strings.TrimSpace(klas)
	if klas == "" {
		klas = "000"
	}
	unit = strings.TrimSpace(unit)
	if unit == "" {
		unit = defaultKodeUnit
	}
	mid := seqLabel(seq, suffix)
	if custom = strings.TrimSpace(custom); custom != "" {
		mid = mid + "/" + custom
	}
	return fmt.Sprintf("%s/%s/%s/%s/%d", klas, mid, unit, romawiBulan[int(t.Month())], t.Year())
}

// suffixLabel mengubah indeks (1, 2, 3, …) menjadi sisipan huruf bijektif
// basis-26 tanpa batas: a…z, aa…az, ba…zz, aaa, dst. (pola kolom spreadsheet).
func suffixLabel(n int) string {
	var b []byte
	for n > 0 {
		n--
		b = append([]byte{byte('a' + n%26)}, b...)
		n /= 26
	}
	return string(b)
}

// nextSeqSuffix mencari sisipan huruf berikutnya yang belum dipakai untuk
// pasangan (year, seq) tertentu — TANPA batas: a…z lalu aa…zz dan seterusnya.
func nextSeqSuffix(tx *gorm.DB, year, seq int) (string, error) {
	var used []string
	tx.Model(&model.LetterNumber{}).
		Where("year = ? AND seq = ?", year, seq).
		Pluck("seq_suffix", &used)
	taken := map[string]bool{}
	for _, s := range used {
		taken[strings.TrimSpace(s)] = true
	}
	for i := 1; ; i++ {
		s := suffixLabel(i)
		if !taken[s] {
			return s, nil
		}
	}
}

// reserveSeqs menaikkan pencacah tahun secara atomik sebanyak count dan
// mengembalikan nilai kumulatif terakhir. Rentang nomor yang direservasi adalah
// (last-count+1 .. last). Aman terhadap balapan berkat UPSERT ... RETURNING.
func reserveSeqs(tx *gorm.DB, year, count int) (int, error) {
	var last int
	err := tx.Raw(`
		INSERT INTO silita_letter_number_counters (year, last_seq)
		VALUES (?, ?)
		ON CONFLICT (year) DO UPDATE
		SET last_seq = silita_letter_number_counters.last_seq + EXCLUDED.last_seq
		RETURNING last_seq`, year, count).Scan(&last).Error
	return last, err
}

// ---------------------------------------------------------------------------
// Pengambilan nomor (seluruh staf, tanpa persetujuan)
// ---------------------------------------------------------------------------

type ambilInput struct {
	KlasifikasiKode  string `json:"klasifikasi_kode"`
	KlasifikasiLabel string `json:"klasifikasi_label"`
	JenisNaskah      string `json:"jenis_naskah"`
	Sifat            string `json:"sifat"`
	Hal              string `json:"hal"`
	Tujuan           string `json:"tujuan"`
	UnitPengolah     string `json:"unit_pengolah"`
	KodeUnit         string `json:"kode_unit"`
	Keterangan       string `json:"keterangan"`
	KustomNomor      string `json:"kustom_nomor"` // segmen kustom sebelum kode unit
	KategoriID       *uint  `json:"kategori_id"`
	Acara            string `json:"acara"`
	Media            string `json:"media"`
	Count            int    `json:"count"` // jumlah nomor yang dibooking sekaligus
	// Berkas surat keluar (hasil unggah /surat-parse) — dilampirkan ke arsip
	// sehingga isi surat dapat dipratinjau dari Buku Surat.
	FileURL       string `json:"file_url"`
	FileName      string `json:"file_name"`
	ExtractedText string `json:"extracted_text"`
	ExtractMethod string `json:"extract_method"`
}

// Ambil — POST /nomor-surat/ambil. Mereservasi satu atau beberapa nomor
// sekaligus untuk pengguna saat ini. Nomor yang sudah diambil tidak akan pernah
// terambil lagi (indeks unik per tahun + pencacah atomik).
func (h *NomorSuratHandler) Ambil(c *gin.Context) {
	var in ambilInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data pengambilan nomor tidak valid", err.Error())
		return
	}
	count := in.Count
	if count < 1 {
		count = 1
	}
	if count > 20 {
		response.BadRequest(c, "Maksimal 20 nomor sekali ambil", "count terlalu besar")
		return
	}

	now := nowWITA()
	year := now.Year()
	tanggal := now.Format("2006-01-02")
	uid := c.GetInt(middleware.CtxUserID)
	uname := c.GetString(middleware.CtxName)
	if uname == "" {
		uname = c.GetString(middleware.CtxUsername)
	}

	var created []model.LetterNumber
	err := h.db.Transaction(func(tx *gorm.DB) error {
		last, err := reserveSeqs(tx, year, count)
		if err != nil {
			return err
		}
		start := last - count + 1
		for seq := start; seq <= last; seq++ {
			ln := model.LetterNumber{
				Year:             year,
				Seq:              seq,
				NomorLengkap:     formatNomor(seq, "", in.KlasifikasiKode, in.KustomNomor, in.KodeUnit, now),
				KlasifikasiKode:  strings.TrimSpace(in.KlasifikasiKode),
				KlasifikasiLabel: strings.TrimSpace(in.KlasifikasiLabel),
				JenisNaskah:      strings.TrimSpace(in.JenisNaskah),
				Sifat:            strings.TrimSpace(in.Sifat),
				Hal:              strings.TrimSpace(in.Hal),
				Tujuan:           strings.TrimSpace(in.Tujuan),
				UnitPengolah:     strings.TrimSpace(in.UnitPengolah),
				KodeUnit:         strings.TrimSpace(in.KodeUnit),
				Keterangan:       strings.TrimSpace(in.Keterangan),
				KustomNomor:      strings.TrimSpace(in.KustomNomor),
				KategoriID:       in.KategoriID,
				Acara:            strings.TrimSpace(in.Acara),
				Media:            strings.TrimSpace(in.Media),
				Status:           model.NomorStatusUsed, // tanpa konsep draft — nomor teregistrasi = terpakai
				Source:           model.NomorSourceAuto,
				RequestedByID:    uid,
				RequestedByName:  uname,
				Tanggal:          tanggal,
			}
			if err := tx.Create(&ln).Error; err != nil {
				return err
			}
			created = append(created, ln)
		}
		return nil
	})
	if err != nil {
		response.InternalServerError(c, "Gagal mengambil nomor surat", err.Error())
		return
	}
	// Setiap nomor yang diregistrasi otomatis terindeks di Kearsipan sebagai
	// arsip surat KELUAR (sinkron dua arah lewat letter_number_id).
	for i := range created {
		h.syncArsipKeluar(&created[i])
	}
	// Lampirkan berkas surat (bila ada) ke arsip nomor pertama.
	if len(created) > 0 {
		h.attachBerkasArsip(created[0].ID, berkasMeta{
			FileURL: in.FileURL, FileName: in.FileName,
			ExtractedText: in.ExtractedText, ExtractMethod: in.ExtractMethod,
		})
	}
	response.Created(c, fmt.Sprintf("%d nomor surat berhasil diregistrasi & terindeks di arsip", len(created)), created)
}

// ---------------------------------------------------------------------------
// Input manual (Admin Surat & Superadmin)
// ---------------------------------------------------------------------------

type manualInput struct {
	NomorLengkap     string `json:"nomor_lengkap"`
	Seq              *int   `json:"seq"`  // opsional; bila kosong diambil dari pencacah
	Year             *int   `json:"year"` // opsional; default tahun berjalan
	Tanggal          string `json:"tanggal"`
	KlasifikasiKode  string `json:"klasifikasi_kode"`
	KlasifikasiLabel string `json:"klasifikasi_label"`
	JenisNaskah      string `json:"jenis_naskah"`
	Sifat            string `json:"sifat"`
	Hal              string `json:"hal"`
	Tujuan           string `json:"tujuan"`
	UnitPengolah     string `json:"unit_pengolah"`
	KodeUnit         string `json:"kode_unit"`
	Keterangan       string `json:"keterangan"`
	KustomNomor      string `json:"kustom_nomor"`
	KategoriID       *uint  `json:"kategori_id"`
	Acara            string `json:"acara"`
	Media            string `json:"media"`
	Status           string `json:"status"`
	// AllowSuffix: bila true dan Seq sudah dipakai, sistem memberi sisipan huruf
	// berikutnya (315a, 315b, … lalu 315aa dst. — tanpa batas) alih-alih
	// menolak. Bila false, nomor ganda ditolak.
	AllowSuffix bool `json:"allow_suffix"`
	// Berkas surat keluar (hasil unggah /surat-parse) — dilampirkan ke arsip.
	FileURL       string `json:"file_url"`
	FileName      string `json:"file_name"`
	ExtractedText string `json:"extracted_text"`
	ExtractMethod string `json:"extract_method"`
}

// Manual — POST /nomor-surat/manual. Mencatat nomor yang belum tersinkron
// sebelumnya ke Buku Nomor Surat. Bila Seq diisi dan melampaui pencacah, maka
// pencacah dimajukan agar reservasi otomatis berikutnya tidak bertabrakan.
func (h *NomorSuratHandler) Manual(c *gin.Context) {
	var in manualInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.BadRequest(c, "Data nomor manual tidak valid", err.Error())
		return
	}
	now := nowWITA()
	year := now.Year()
	if in.Year != nil && *in.Year >= 2000 && *in.Year <= 2100 {
		year = *in.Year
	}
	tanggal := strings.TrimSpace(in.Tanggal)
	if !isValidDate(tanggal) {
		tanggal = now.Format("2006-01-02")
	}
	uid := c.GetInt(middleware.CtxUserID)
	uname := c.GetString(middleware.CtxName)
	if uname == "" {
		uname = c.GetString(middleware.CtxUsername)
	}
	status := strings.TrimSpace(in.Status)
	if status == "" {
		status = model.NomorStatusUsed
	}

	var ln model.LetterNumber
	err := h.db.Transaction(func(tx *gorm.DB) error {
		seq := 0
		suffix := ""
		if in.Seq != nil && *in.Seq > 0 {
			seq = *in.Seq
			// Cek keterpakaian nomor dasar (year, seq, suffix kosong).
			var cnt int64
			tx.Model(&model.LetterNumber{}).
				Where("year = ? AND seq = ? AND seq_suffix = ?", year, seq, "").Count(&cnt)
			if cnt > 0 {
				if !in.AllowSuffix {
					return fmt.Errorf("nomor urut %d tahun %d sudah dipakai. Aktifkan sisipan huruf untuk menomori ulang (mis. %da)", seq, year, seq)
				}
				// Beri sisipan huruf berikutnya yang tersedia (315a, 315b, …).
				s, err := nextSeqSuffix(tx, year, seq)
				if err != nil {
					return err
				}
				suffix = s
			}
			// Majukan pencacah bila perlu (hanya untuk nomor dasar).
			if suffix == "" {
				tx.Exec(`
					INSERT INTO silita_letter_number_counters (year, last_seq)
					VALUES (?, ?)
					ON CONFLICT (year) DO UPDATE
					SET last_seq = GREATEST(silita_letter_number_counters.last_seq, EXCLUDED.last_seq)`,
					year, seq)
			}
		} else {
			last, err := reserveSeqs(tx, year, 1)
			if err != nil {
				return err
			}
			seq = last
		}
		nomor := strings.TrimSpace(in.NomorLengkap)
		if nomor == "" {
			nomor = formatNomor(seq, suffix, in.KlasifikasiKode, in.KustomNomor, in.KodeUnit, now)
		}
		ln = model.LetterNumber{
			Year: year, Seq: seq, SeqSuffix: suffix, NomorLengkap: nomor,
			KlasifikasiKode:  strings.TrimSpace(in.KlasifikasiKode),
			KlasifikasiLabel: strings.TrimSpace(in.KlasifikasiLabel),
			JenisNaskah:      strings.TrimSpace(in.JenisNaskah),
			Sifat:            strings.TrimSpace(in.Sifat),
			Hal:              strings.TrimSpace(in.Hal),
			Tujuan:           strings.TrimSpace(in.Tujuan),
			UnitPengolah:     strings.TrimSpace(in.UnitPengolah),
			KodeUnit:         strings.TrimSpace(in.KodeUnit),
			Keterangan:       strings.TrimSpace(in.Keterangan),
			KustomNomor:      strings.TrimSpace(in.KustomNomor),
			KategoriID:       in.KategoriID,
			Acara:            strings.TrimSpace(in.Acara),
			Media:            strings.TrimSpace(in.Media),
			Status:           status, Source: model.NomorSourceManual,
			RequestedByID: uid, RequestedByName: uname, Tanggal: tanggal,
		}
		return tx.Create(&ln).Error
	})
	if err != nil {
		response.Conflict(c, "Gagal mencatat nomor manual", err.Error())
		return
	}
	h.syncArsipKeluar(&ln) // otomatis terindeks di Kearsipan (surat keluar)
	h.attachBerkasArsip(ln.ID, berkasMeta{
		FileURL: in.FileURL, FileName: in.FileName,
		ExtractedText: in.ExtractedText, ExtractMethod: in.ExtractMethod,
	})
	response.Created(c, "Nomor surat berhasil dicatat & terindeks di arsip", ln)
}

// NextSuffix — GET /nomor-surat/next-suffix?year=&seq=. Memeriksa apakah
// sebuah nomor urut sudah terpakai dan sisipan huruf berikutnya yang akan
// diberikan (a…z, aa…zz, dst. — tanpa batas) untuk preview di form registrasi.
func (h *NomorSuratHandler) NextSuffix(c *gin.Context) {
	year := atoiDefault(c.Query("year"), nowWITA().Year())
	seq := atoiDefault(c.Query("seq"), 0)
	if seq <= 0 {
		response.OK(c, "Nomor belum diisi", gin.H{"exists": false, "suffix": ""})
		return
	}
	var cnt int64
	h.db.Model(&model.LetterNumber{}).
		Where("year = ? AND seq = ? AND seq_suffix = ?", year, seq, "").Count(&cnt)
	if cnt == 0 {
		response.OK(c, "Nomor tersedia", gin.H{"exists": false, "suffix": ""})
		return
	}
	suffix, err := nextSeqSuffix(h.db, year, seq)
	if err != nil {
		response.InternalServerError(c, "Gagal menghitung sisipan", err.Error())
		return
	}
	response.OK(c, "Nomor sudah terpakai — sisipan berikutnya disiapkan", gin.H{
		"exists": true,
		"suffix": suffix,
	})
}
