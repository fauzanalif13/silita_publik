package surat

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	// minTextChars: bila teks digital hasil pdftotext lebih pendek dari ini,
	// PDF dianggap hasil scan sehingga OCR dijalankan.
	minTextChars = 200

	// maxOCRPages membatasi jumlah halaman yang di-OCR. Field surat dinas
	// (nomor, perihal, tanggal, acara) hampir selalu ada di halaman-halaman
	// awal — membatasi halaman memangkas waktu & memori secara drastis untuk
	// lampiran scan yang panjang.
	maxOCRPages = 6

	// ocrDPI 150 memadai untuk OCR surat dinas dan jauh lebih ringan dari 300.
	ocrDPI = "150"

	// maxOCRWorkers membatasi tesseract paralel agar server tetap responsif.
	maxOCRWorkers = 3

	// Batas waktu per proses eksternal — PDF rusak/aneh tidak boleh membuat
	// request menggantung sampai gateway timeout; lebih baik kembali cepat
	// dengan hasil kosong agar admin bisa mengisi manual.
	pdftotextTimeout = 20 * time.Second
	pdftoppmTimeout  = 45 * time.Second
	tesseractTimeout = 30 * time.Second // per halaman
	enhanceTimeout   = 30 * time.Second // ImageMagick (peningkatan foto)
)

// runWithTimeout menjalankan perintah eksternal dengan batas waktu.
func runWithTimeout(d time.Duration, name string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), d)
	defer cancel()
	return exec.CommandContext(ctx, name, args...).Output()
}

// ExtractAny mengambil teks dari PDF ATAU gambar (foto/scan surat).
// Gambar terlebih dulu melewati layer peningkatan kualitas (EnhanceScan,
// ala CamScanner) lalu di-OCR; bila enhancer tidak tersedia, foto asli
// tetap di-OCR — unggahan tidak pernah gagal karena enhancer.
func ExtractAny(path string) (text, method string, err error) {
	if IsImageFile(path) {
		img, cleanup := EnhanceScan(path)
		defer cleanup()
		out, oerr := runWithTimeout(tesseractTimeout, "tesseract", img, "stdout",
			"-l", "ind", "--psm", "6", "--oem", "1")
		if oerr != nil && img != path {
			// OCR pada hasil enhance gagal → coba sekali lagi dengan foto asli.
			out, oerr = runWithTimeout(tesseractTimeout, "tesseract", path, "stdout",
				"-l", "ind", "--psm", "6", "--oem", "1")
		}
		if oerr != nil {
			return "", "ocr", nil // tanpa error — admin bisa isi manual
		}
		return string(out), "ocr", nil
	}
	return ExtractText(path)
}

// ExtractText mengambil teks dari sebuah PDF. Strategi (ringan → berat):
//  1. Lapisan teks digital via `pdftotext -layout` (cepat, akurat).
//  2. Bila teks terlalu sedikit (PDF hasil scan), jatuh ke OCR:
//     `pdftoppm` (PDF → PNG grayscale, maks. maxOCRPages halaman) lalu
//     `tesseract` bahasa Indonesia — halaman diproses PARALEL (worker
//     dibatasi) sehingga jauh lebih cepat dari pemrosesan berurutan.
//
// method bernilai "text" atau "ocr". Keduanya berbasis pola/pengenalan
// karakter — BUKAN AI/LLM. Membutuhkan poppler-utils & tesseract-ocr(-ind)
// terpasang (lihat Dockerfile).
func ExtractText(pdfPath string) (text, method string, err error) {
	text = runPdftotext(pdfPath)
	if len(strings.TrimSpace(text)) >= minTextChars {
		return text, "text", nil
	}

	ocr, oerr := ocrPDF(pdfPath)
	if oerr != nil {
		// OCR gagal (mis. binari belum terpasang): pakai apa pun teks digital
		// yang ada agar admin tetap bisa mengoreksi manual.
		return text, "text", nil
	}
	if len(strings.TrimSpace(ocr)) > len(strings.TrimSpace(text)) {
		return ocr, "ocr", nil
	}
	return text, "text", nil
}

func runPdftotext(path string) string {
	out, err := runWithTimeout(pdftotextTimeout, "pdftotext", "-layout", path, "-")
	if err != nil {
		return ""
	}
	return string(out)
}

// ocrPDF merender maksimal maxOCRPages halaman pertama sebagai PNG grayscale
// lalu menjalankan tesseract per halaman secara paralel (bounded worker).
func ocrPDF(path string) (string, error) {
	dir, err := os.MkdirTemp("", "surat-ocr-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(dir)

	base := filepath.Join(dir, "page")
	// -gray: PNG grayscale ≈ 1/3 ukuran RGB — hemat I/O & memori, hasil OCR
	// surat (teks hitam-putih) tetap sama. -f/-l membatasi halaman.
	if _, err := runWithTimeout(pdftoppmTimeout, "pdftoppm",
		"-r", ocrDPI, "-gray", "-png",
		"-f", "1", "-l", strconv.Itoa(maxOCRPages),
		path, base); err != nil {
		return "", err
	}

	pages, _ := filepath.Glob(base + "*.png")
	sort.Strings(pages)
	if len(pages) == 0 {
		return "", os.ErrNotExist
	}

	results := make([]string, len(pages))
	workers := runtime.NumCPU()
	if workers > len(pages) {
		workers = len(pages)
	}
	if workers > maxOCRWorkers {
		workers = maxOCRWorkers
	}
	if workers < 1 {
		workers = 1
	}

	var wg sync.WaitGroup
	jobs := make(chan int)
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range jobs {
				// --psm 6: satu blok teks seragam (cocok untuk badan surat).
				// --oem 1: engine LSTM saja — lebih cepat dari mode gabungan.
				out, err := runWithTimeout(tesseractTimeout, "tesseract", pages[i], "stdout",
					"-l", "ind", "--psm", "6", "--oem", "1")
				if err == nil {
					results[i] = string(out)
				}
			}
		}()
	}
	for i := range pages {
		jobs <- i
	}
	close(jobs)
	wg.Wait()

	var sb strings.Builder
	for _, r := range results {
		if r != "" {
			sb.WriteString(r)
			sb.WriteString("\n")
		}
	}
	return sb.String(), nil
}
