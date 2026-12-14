package database

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"gorm.io/gorm"
)

// holidaysJSON memuat hari libur nasional & peringatan yang di-embed.
//
//go:embed holidays.json
var holidaysJSON []byte

// UpcomingHolidayYears menetapkan cakupan sinkronisasi: tahun berjalan sampai
// 3 tahun ke depan (mis. 2026–2029).
const UpcomingHolidayYears = 3

const (
	createdByFixed = "holiday-fixed" // libur/peringatan bertanggal tetap (tahunan)
	createdByDated = "holiday-dated" // libur bergerak per tahun (Idulfitri, Nyepi, dll.)
)

type mdItem struct {
	MD    string `json:"md"` // MM-DD
	Title string `json:"title"`
}

type datedHoliday struct {
	Date  string `json:"date"` // YYYY-MM-DD
	Title string `json:"title"`
	Cuti  bool   `json:"cuti"`
}

type holidaysFile struct {
	RecurringLibur      []mdItem                  `json:"recurring_libur"`
	RecurringPeringatan []mdItem                  `json:"recurring_peringatan"`
	Dated               map[string][]datedHoliday `json:"dated"`
}

func loadHolidays() (*holidaysFile, error) {
	var f holidaysFile
	if err := json.Unmarshal(holidaysJSON, &f); err != nil {
		return nil, fmt.Errorf("gagal membaca data hari libur embed: %w", err)
	}
	return &f, nil
}

// SyncHolidays memastikan kalender berisi hari libur & peringatan untuk tahun
// berjalan hingga UpcomingHolidayYears tahun ke depan. Dipanggil saat startup.
//
//   - Libur/peringatan bertanggal tetap → disemai sekali sebagai agenda tahunan
//     (di-proyeksikan ke semua tahun oleh handler List).
//   - Libur bergerak (Idulfitri, Nyepi, Imlek, dll.) → per tahun; memakai data
//     resmi yang di-embed bila tersedia, selebihnya diambil dari API publik
//     (best-effort).
func SyncHolidays(db *gorm.DB) error {
	data, err := loadHolidays()
	if err != nil {
		return err
	}
	// Libur/peringatan tetap: cepat, tanpa jaringan.
	if err := seedFixedHolidays(db, data); err != nil {
		return err
	}

	nowYear := time.Now().Year()
	var apiYears []int
	for y := nowYear; y <= nowYear+UpcomingHolidayYears; y++ {
		if _, ok := data.Dated[fmt.Sprintf("%d", y)]; ok {
			// Data resmi ter-embed → semai langsung (tanpa jaringan).
			if err := ensureDatedHolidays(db, data, y); err != nil {
				log.Printf("[SILITA] Peringatan: gagal sinkron libur %d: %v", y, err)
			}
		} else {
			apiYears = append(apiYears, y)
		}
	}

	// Tahun yang butuh API dijalankan di latar belakang agar tidak memperlambat
	// startup. Setelah tersinkron sekali, cek per-tahun hanya COUNT ringan.
	if len(apiYears) > 0 {
		go func() {
			defer func() { _ = recover() }()
			for _, y := range apiYears {
				if err := ensureDatedHolidays(db, data, y); err != nil {
					log.Printf("[SILITA] Peringatan: gagal sinkron libur %d (API): %v", y, err)
				}
			}
		}()
	}
	return nil
}

// seedFixedHolidays menyemai libur nasional & peringatan bertanggal tetap
// sebagai agenda tahunan (Recurring=true). Idempotent.
func seedFixedHolidays(db *gorm.DB, data *holidaysFile) error {
	var count int64
	if err := db.Model(&model.Activity{}).
		Where("created_by = ?", createdByFixed).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	var acts []model.Activity
	for _, h := range data.RecurringLibur {
		acts = append(acts, model.Activity{
			Title:       h.Title,
			Description: "Hari libur nasional",
			Category:    model.ActivityLibur,
			StartDate:   "2000-" + h.MD, // tahun basis; proyeksi memakai MM-DD
			AllDay:      true,
			Recurring:   true,
			CreatedBy:   createdByFixed,
		})
	}
	for _, h := range data.RecurringPeringatan {
		acts = append(acts, model.Activity{
			Title:       h.Title,
			Description: "Hari peringatan nasional",
			Category:    model.ActivityPeringatan,
			StartDate:   "2000-" + h.MD,
			AllDay:      true,
			Recurring:   true,
			CreatedBy:   createdByFixed,
		})
	}
	if len(acts) == 0 {
		return nil
	}
	if err := db.CreateInBatches(&acts, 100).Error; err != nil {
		return err
	}
	log.Printf("[SILITA] Seed hari libur & peringatan tetap selesai: %d entri (tahunan)", len(acts))
	return nil
}

// ensureDatedHolidays memastikan libur bergerak untuk `year` tersedia.
// Idempotent per tahun. Sumber: data embed (bila ada) atau API publik.
func ensureDatedHolidays(db *gorm.DB, data *holidaysFile, year int) error {
	yearPrefix := fmt.Sprintf("%d-%%", year)
	var count int64
	if err := db.Model(&model.Activity{}).
		Where("created_by = ? AND start_date LIKE ?", createdByDated, yearPrefix).
		Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil // tahun ini sudah tersinkron
	}

	entries := data.Dated[fmt.Sprintf("%d", year)]
	if len(entries) == 0 {
		fetched, err := fetchHolidaysAPI(year)
		if err != nil {
			return err
		}
		entries = fetched
	}
	if len(entries) == 0 {
		return nil // tak ada data — coba lagi pada startup berikutnya
	}

	// Lewati tanggal yang sudah tercakup libur tetap tahunan (hindari duplikasi).
	fixedMD := map[string]bool{}
	for _, h := range data.RecurringLibur {
		fixedMD[h.MD] = true
	}

	var acts []model.Activity
	for _, e := range entries {
		if len(e.Date) != 10 {
			continue
		}
		if fixedMD[e.Date[5:]] {
			continue
		}
		desc := "Hari libur nasional"
		if e.Cuti || strings.Contains(strings.ToLower(e.Title), "cuti bersama") {
			desc = "Cuti bersama"
		}
		acts = append(acts, model.Activity{
			Title:       e.Title,
			Description: desc,
			Category:    model.ActivityLibur,
			StartDate:   e.Date,
			AllDay:      true,
			Recurring:   false,
			CreatedBy:   createdByDated,
		})
	}
	if len(acts) == 0 {
		return nil
	}
	if err := db.CreateInBatches(&acts, 100).Error; err != nil {
		return err
	}
	log.Printf("[SILITA] Sinkron libur bergerak %d selesai: %d entri", year, len(acts))
	return nil
}

// fetchHolidaysAPI mengambil hari libur nasional Indonesia untuk `year` dari
// API publik (best-effort, timeout singkat).
func fetchHolidaysAPI(year int) ([]datedHoliday, error) {
	url := fmt.Sprintf("https://dayoffapi.vercel.app/api?year=%d", year)
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("status API libur %d: %d", year, resp.StatusCode)
	}

	var raw []struct {
		Tanggal    string `json:"tanggal"`
		Keterangan string `json:"keterangan"`
		IsCuti     bool   `json:"is_cuti"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return nil, err
	}

	out := make([]datedHoliday, 0, len(raw))
	for _, r := range raw {
		date := strings.TrimSpace(r.Tanggal)
		if len(date) != 10 {
			continue
		}
		out = append(out, datedHoliday{Date: date, Title: strings.TrimSpace(r.Keterangan), Cuti: r.IsCuti})
	}
	return out, nil
}
