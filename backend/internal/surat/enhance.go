package surat

import (
	"os"
	"path/filepath"
	"strings"
)

// ---------------------------------------------------------------------------
// Peningkatan kualitas hasil scan/foto (ala CamScanner) sebelum OCR.
//
// Foto surat dari kamera HP biasanya miring, redup, dan ber-noise — OCR
// langsung sering gagal. Layer ini "meng-HD-kan" gambar via ImageMagick:
// grayscale → deskew (pelurusan) → contrast-stretch → sharpen → upscale.
//
// TAHAN-GAGAL: bila ImageMagick tidak terpasang atau prosesnya error/timeout,
// fungsi mengembalikan gambar ASLI tanpa error — unggahan tidak pernah gagal
// hanya karena enhancer tidak tersedia.
// ---------------------------------------------------------------------------

// imageExts: ekstensi gambar yang didukung unggahan surat (foto/scan).
var imageExts = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".webp": true, ".tif": true, ".tiff": true,
}

// IsImageFile memeriksa apakah sebuah path adalah berkas gambar yang didukung.
func IsImageFile(path string) bool {
	return imageExts[strings.ToLower(filepath.Ext(path))]
}

// EnhanceScan menghasilkan versi "HD & bersih" dari sebuah foto/scan surat
// untuk OCR. Mengembalikan path gambar hasil enhance dan fungsi cleanup;
// bila enhancer gagal dalam bentuk apa pun, path ASLI dikembalikan (cleanup
// no-op) sehingga alur unggah tetap berjalan normal.
func EnhanceScan(imgPath string) (string, func()) {
	noop := func() {}

	dir, err := os.MkdirTemp("", "surat-enhance-*")
	if err != nil {
		return imgPath, noop
	}
	cleanup := func() { _ = os.RemoveAll(dir) }
	out := filepath.Join(dir, "enhanced.png")

	// ImageMagick v7 memakai "magick"; v6 memakai "convert". Coba keduanya.
	args := []string{
		imgPath,
		"-auto-orient",              // ikuti orientasi EXIF kamera
		"-colorspace", "Gray",       // hilangkan warna (teks hitam-putih)
		"-deskew", "40%",            // luruskan kemiringan foto
		"-contrast-stretch", "1x1%", // tarik kontras (latar putih, teks tegas)
		"-sharpen", "0x1.5",         // pertajam tepi huruf
		"-resize", "200%",           // upscale ≈ efek HD untuk OCR
		out,
	}
	for _, bin := range []string{"magick", "convert"} {
		if _, err := runWithTimeout(enhanceTimeout, bin, args...); err == nil {
			if st, serr := os.Stat(out); serr == nil && st.Size() > 0 {
				return out, cleanup
			}
		}
	}
	// Enhancer gagal → pakai gambar asli, tanpa error.
	cleanup()
	return imgPath, noop
}
