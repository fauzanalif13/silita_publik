package database

import (
	"github.com/tamalanreakec/silita-backend/internal/model"
	"gorm.io/gorm"
)

// suratKategoriSeed adalah kategori surat bawaan beserta kata kunci awalnya.
// Kata kunci ini menjadi "modal awal" klasifikasi; sistem kemudian menambah
// kata kunci baru sendiri (source=learned) saat admin mengonfirmasi kategori.
var suratKategoriSeed = []struct {
	Nama      string
	Deskripsi string
	Keywords  []string
}{
	{"Undangan", "Surat undangan rapat, acara, atau kegiatan.",
		[]string{"undangan", "mengundang", "menghadiri", "rapat", "hadir", "kehadiran", "zoom"}},
	{"Surat Edaran", "Surat edaran/himbauan yang berlaku umum.",
		[]string{"edaran", "mengedarkan", "himbauan", "imbauan", "instruksi"}},
	{"Surat Tugas", "Surat tugas untuk melaksanakan kegiatan tertentu.",
		[]string{"tugas", "menugaskan", "penugasan", "latsar", "workshop", "pelatihan"}},
	{"Surat Perintah", "Surat perintah pelaksanaan pekerjaan.",
		[]string{"perintah", "memerintahkan", "diperintahkan"}},
	{"Surat Cuti", "Permohonan atau persetujuan cuti pegawai.",
		[]string{"cuti"}},
	{"Surat Pemberitahuan", "Pemberitahuan resmi kepada penerima.",
		[]string{"pemberitahuan", "memberitahukan", "pendataan", "pengisian"}},
	{"Surat Permohonan", "Permohonan atau permintaan sesuatu.",
		[]string{"permohonan", "memohon", "mengajukan", "permintaan", "peminjaman"}},
	{"Nota Dinas", "Nota dinas antar unit internal.",
		[]string{"nota"}},
	{"Surat Koordinasi", "Surat koordinasi/mediasi antar instansi.",
		[]string{"koordinasi", "mediasi", "sosialisasi", "reviu", "monev", "emonev"}},
	{"Lainnya", "Surat yang belum masuk kategori khusus.", nil},
}

// seedSuratKategori mengisi kategori surat bawaan bila tabel masih kosong
// (idempotent). Kategori bawaan ditandai IsSystem agar tidak terhapus.
func seedSuratKategori(db *gorm.DB) error {
	var count int64
	if err := db.Model(&model.SuratKategori{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	for _, k := range suratKategoriSeed {
		cat := model.SuratKategori{
			Nama:      k.Nama,
			Slug:      slugifyKategori(k.Nama),
			Deskripsi: k.Deskripsi,
			IsSystem:  true,
		}
		for _, kw := range k.Keywords {
			cat.Keywords = append(cat.Keywords, model.SuratKategoriKeyword{
				Keyword: kw, Weight: 2, Source: "seed",
			})
		}
		if err := db.Create(&cat).Error; err != nil {
			return err
		}
	}
	return nil
}

// slugifyKategori membuat slug sederhana dari nama kategori (huruf kecil,
// spasi → tanda hubung). Cukup untuk himpunan kategori bawaan yang terbatas.
func slugifyKategori(nama string) string {
	out := make([]rune, 0, len(nama))
	for _, r := range nama {
		switch {
		case r >= 'A' && r <= 'Z':
			out = append(out, r+32)
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			out = append(out, r)
		case r == ' ':
			out = append(out, '-')
		}
	}
	return string(out)
}
