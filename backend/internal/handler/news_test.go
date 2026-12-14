package handler

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/model"
)

// ============================================================================
// Tes ini MENGUNCI perilaku yang baru diperbaiki agar tidak diam-diam kembali
// seperti semula. Ketiga hal di bawah sebelumnya menjadi sumber bug SEO nyata:
//
//   • resolveImageAlts  — alt yang tidak sejajar indeks membuat foto menampilkan
//     keterangan foto lain.
//   • resolvePublishedAt — tanggal terbit dulu ditimpa `time.Now()` sehingga
//     berita kegiatan lama semuanya tercatat terbit hari ini, dan draft yang
//     diterbitkan kehilangan tanggal aslinya.
//   • StringArray untuk kolom BARU (`image_alts`) — harus aman terhadap NULL
//     pada seluruh baris lama, tanpa backfill.
// ============================================================================

func TestResolveImageAlts_PanjangSelaluSamaDenganJumlahGambar(t *testing.T) {
	images := model.StringArray{"a.jpg", "b.jpg", "c.jpg"}

	cases := []struct {
		name string
		alts []string
		want []string
	}{
		{
			name: "alt kosong seluruhnya",
			alts: nil,
			want: []string{"", "", ""},
		},
		{
			name: "alt lebih pendek daripada gambar — sisanya diisi kosong",
			alts: []string{"Camat meninjau lokasi"},
			want: []string{"Camat meninjau lokasi", "", ""},
		},
		{
			name: "alt lebih panjang daripada gambar — kelebihan dipotong",
			alts: []string{"satu", "dua", "tiga", "empat", "lima"},
			want: []string{"satu", "dua", "tiga"},
		},
		{
			name: "spasi di ujung dibersihkan",
			alts: []string{"  rapat koordinasi  ", "", "  "},
			want: []string{"rapat koordinasi", "", ""},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := resolveImageAlts(tc.alts, images)
			if len(got) != len(images) {
				t.Fatalf("panjang alt = %d, wajib %d (harus sejajar indeks dengan gambar)", len(got), len(images))
			}
			for i := range tc.want {
				if got[i] != tc.want[i] {
					t.Errorf("alt[%d] = %q, ingin %q", i, got[i], tc.want[i])
				}
			}
		})
	}
}

func TestResolveImageAlts_TanpaGambarMenghasilkanDaftarKosong(t *testing.T) {
	got := resolveImageAlts([]string{"alt tertinggal"}, model.StringArray{})
	if len(got) != 0 {
		t.Fatalf("tanpa gambar, alt harus kosong; dapat %v", got)
	}
}

func TestResolvePublishedAt(t *testing.T) {
	admin := time.Date(2026, time.March, 17, 9, 30, 0, 0, time.UTC)
	tersimpan := time.Date(2025, time.December, 1, 8, 0, 0, 0, time.UTC)

	t.Run("masukan admin dipakai apa adanya", func(t *testing.T) {
		got := resolvePublishedAt(&admin, tersimpan)
		if !got.Equal(admin) {
			t.Fatalf("dapat %v, ingin %v", got, admin)
		}
	})

	t.Run("tanpa masukan, tanggal tersimpan DIPERTAHANKAN", func(t *testing.T) {
		// Inilah inti perbaikannya: dulu baris ini menimpa dengan time.Now()
		// setiap kali draft dipublikasikan.
		got := resolvePublishedAt(nil, tersimpan)
		if !got.Equal(tersimpan) {
			t.Fatalf("tanggal tersimpan tertimpa: dapat %v, ingin %v", got, tersimpan)
		}
	})

	t.Run("pointer ke waktu zero diperlakukan sebagai tidak diisi", func(t *testing.T) {
		var zero time.Time
		got := resolvePublishedAt(&zero, tersimpan)
		if !got.Equal(tersimpan) {
			t.Fatalf("dapat %v, ingin %v", got, tersimpan)
		}
	})

	t.Run("berita baru tanpa masukan memakai waktu sekarang", func(t *testing.T) {
		before := time.Now()
		got := resolvePublishedAt(nil, time.Time{})
		if got.Before(before.Add(-time.Second)) || got.IsZero() {
			t.Fatalf("berita baru harus dapat waktu sekarang; dapat %v", got)
		}
	})
}

// TestOptionalTime_TidakPernahMenggagalkanBinding mengunci sifat terpenting
// dari `published_at`: apa pun bentuk nilainya, permintaan TIDAK boleh gagal.
//
// Ini melindungi jalur nyata di CMS: tombol sematkan pada daftar berita
// mengirim `{ ...item, is_pinned: !item.is_pinned }`, sehingga seluruh field
// berita ikut terkirim — termasuk `published_at`. Bila field itu memakai
// `*time.Time` biasa, satu nilai yang tidak terurai akan menolak SELURUH
// permintaan dengan pesan yang menyesatkan ("Judul dan kategori wajib diisi").
func TestOptionalTime_TidakPernahMenggagalkanBinding(t *testing.T) {
	cases := []struct {
		name    string
		json    string
		wantNil bool
	}{
		{"RFC3339 dengan zona WITA", `"2026-08-13T09:24:31+08:00"`, false},
		{"RFC3339 UTC", `"2026-08-13T01:24:31Z"`, false},
		{"null literal", `null`, true},
		{"string kosong", `""`, true},
		{"format tidak dikenal", `"13 Agustus 2026"`, true},
		{"hanya tanggal", `"2026-08-13"`, true},
		{"zero value Go", `"0001-01-01T00:00:00Z"`, false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var payload struct {
				PublishedAt optionalTime `json:"published_at"`
			}
			body := []byte(`{"published_at":` + tc.json + `}`)
			if err := json.Unmarshal(body, &payload); err != nil {
				t.Fatalf("binding GAGAL untuk %s — ini tidak boleh terjadi: %v", tc.json, err)
			}
			if tc.wantNil && payload.PublishedAt.Value != nil {
				t.Errorf("ingin nil (diperlakukan sebagai tidak diisi), dapat %v", payload.PublishedAt.Value)
			}
			if !tc.wantNil && payload.PublishedAt.Value == nil {
				t.Errorf("ingin terurai, dapat nil")
			}
		})
	}
}

// TestOptionalTime_ZeroValueTetapDianggapTidakDiisi memastikan lapis kedua
// pertahanan bekerja: `0001-01-01T00:00:00Z` MEMANG terurai sebagai waktu yang
// sah, jadi yang menyaringnya adalah `resolvePublishedAt` lewat `IsZero()`.
// Tanpa ini, berita bisa tersimpan bertahun 0001 dan Google menolak seluruh
// markup tanggalnya.
func TestOptionalTime_ZeroValueTetapDianggapTidakDiisi(t *testing.T) {
	var payload struct {
		PublishedAt optionalTime `json:"published_at"`
	}
	if err := json.Unmarshal([]byte(`{"published_at":"0001-01-01T00:00:00Z"}`), &payload); err != nil {
		t.Fatalf("binding error: %v", err)
	}
	tersimpan := time.Date(2026, time.June, 1, 10, 0, 0, 0, time.UTC)
	got := resolvePublishedAt(payload.PublishedAt.Value, tersimpan)
	if !got.Equal(tersimpan) {
		t.Fatalf("zero value menimpa tanggal tersimpan: dapat %v, ingin %v", got, tersimpan)
	}
}

// TestSlugTidakBerubahSaatTidakDikirim mendokumentasikan kontrak
// resolveSlugOnUpdate untuk dua kasus yang tidak memerlukan database.
//
// Kasus "slug baru & berbeda" sengaja tidak diuji di sini karena melewati
// h.slugify() yang memerlukan koneksi DB untuk menjamin keunikan.
func TestSlugTidakBerubahSaatTidakDikirim(t *testing.T) {
	h := &NewsHandler{}
	item := &model.News{ID: 7, Slug: "musrenbang-tamalanrea-2026"}

	t.Run("tidak dikirim — slug dipertahankan", func(t *testing.T) {
		if got := h.resolveSlugOnUpdate("", item); got != item.Slug {
			t.Fatalf("dapat %q, ingin %q", got, item.Slug)
		}
	})

	t.Run("dikirim sama — slug dipertahankan", func(t *testing.T) {
		if got := h.resolveSlugOnUpdate("  musrenbang-tamalanrea-2026  ", item); got != item.Slug {
			t.Fatalf("dapat %q, ingin %q", got, item.Slug)
		}
	})
}

// TestStringArray_KolomBaruAmanTerhadapNULL memastikan kolom `image_alts` yang
// baru ditambahkan AutoMigrate tidak merusak pembacaan baris lama.
//
// Seluruh baris `news` yang sudah ada bernilai NULL pada kolom ini. Bila Scan
// gagal menanganinya, SETIAP pembacaan berita akan error — dan karena tabel
// `news` dipakai bersama, website publik ikut berhenti menampilkan berita.
// Itulah kegagalan yang tes ini cegah.
func TestStringArray_KolomBaruAmanTerhadapNULL(t *testing.T) {
	t.Run("Scan(nil) untuk baris lama", func(t *testing.T) {
		var a model.StringArray
		if err := a.Scan(nil); err != nil {
			t.Fatalf("Scan(nil) error: %v", err)
		}
		if a != nil {
			t.Fatalf("Scan(nil) harus menghasilkan nil, dapat %v", a)
		}
		// Nil harus terserialisasi menjadi JSON `null`, yang sudah ditangani
		// website publik dengan jatuh ke judul berita sebagai alt.
		b, err := json.Marshal(a)
		if err != nil {
			t.Fatalf("marshal error: %v", err)
		}
		if string(b) != "null" {
			t.Fatalf("JSON = %s, ingin null", b)
		}
	})

	t.Run("Scan string kosong", func(t *testing.T) {
		var a model.StringArray
		if err := a.Scan(""); err != nil {
			t.Fatalf("Scan(\"\") error: %v", err)
		}
		if a != nil {
			t.Fatalf("dapat %v, ingin nil", a)
		}
	})

	t.Run("Value untuk nil menghasilkan array JSON kosong", func(t *testing.T) {
		var a model.StringArray
		v, err := a.Value()
		if err != nil {
			t.Fatalf("Value() error: %v", err)
		}
		if v != "[]" {
			t.Fatalf("Value() = %v, ingin []", v)
		}
	})

	t.Run("bolak-balik simpan lalu baca", func(t *testing.T) {
		asal := model.StringArray{"Camat meninjau drainase", "", "Warga bergotong royong"}
		v, err := asal.Value()
		if err != nil {
			t.Fatalf("Value() error: %v", err)
		}
		var kembali model.StringArray
		if err := kembali.Scan(v); err != nil {
			t.Fatalf("Scan() error: %v", err)
		}
		if len(kembali) != len(asal) {
			t.Fatalf("panjang berubah: %d → %d", len(asal), len(kembali))
		}
		for i := range asal {
			if kembali[i] != asal[i] {
				t.Errorf("indeks %d: %q → %q", i, asal[i], kembali[i])
			}
		}
	})
}
