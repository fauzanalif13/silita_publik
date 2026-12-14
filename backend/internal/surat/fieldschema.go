package surat

import (
	"encoding/json"
	"fmt"
	"strings"
)

// FieldDef adalah definisi satu form field dinamis milik sebuah kategori surat.
// Sistem modular: admin (superadmin & admin_surat) bebas menambah/mengubah
// definisi lewat halaman Kategori — form surat menyesuaikan otomatis.
type FieldDef struct {
	Key      string   `json:"key"`               // identifier unik (slug), kunci nilai di Surat.Extra
	Label    string   `json:"label"`             // label yang tampil di form
	Type     string   `json:"type"`              // text | textarea | date | number | select
	Options  []string `json:"options,omitempty"` // pilihan (khusus type select)
	Required bool     `json:"required,omitempty"`
	Hint     string   `json:"hint,omitempty"` // petunjuk singkat di bawah input
}

// fieldTypes adalah tipe input yang didukung form dinamis.
var fieldTypes = map[string]bool{
	"text": true, "textarea": true, "date": true, "number": true, "select": true,
}

// MaxFieldsPerKategori membatasi jumlah field dinamis agar form tetap ringkas.
const MaxFieldsPerKategori = 20

// ParseFieldDefs memvalidasi & menormalkan definisi field dari payload JSON.
// Mengembalikan JSON ternormalisasi yang siap disimpan di kolom JSONB, atau
// error yang ramah ditampilkan ke admin.
func ParseFieldDefs(raw json.RawMessage) (json.RawMessage, error) {
	if len(raw) == 0 || string(raw) == "null" {
		return nil, nil
	}
	var defs []FieldDef
	if err := json.Unmarshal(raw, &defs); err != nil {
		return nil, fmt.Errorf("format definisi field tidak valid: %w", err)
	}
	if len(defs) == 0 {
		return nil, nil
	}
	if len(defs) > MaxFieldsPerKategori {
		return nil, fmt.Errorf("maksimal %d field per kategori", MaxFieldsPerKategori)
	}

	seen := make(map[string]bool, len(defs))
	out := make([]FieldDef, 0, len(defs))
	for i, d := range defs {
		d.Label = strings.TrimSpace(d.Label)
		if d.Label == "" {
			return nil, fmt.Errorf("field ke-%d: label wajib diisi", i+1)
		}
		if d.Key = Slugify(firstNonBlank(d.Key, d.Label)); d.Key == "" {
			return nil, fmt.Errorf("field %q: key tidak valid", d.Label)
		}
		if seen[d.Key] {
			return nil, fmt.Errorf("field %q: key %q ganda", d.Label, d.Key)
		}
		seen[d.Key] = true
		d.Type = strings.ToLower(strings.TrimSpace(d.Type))
		if d.Type == "" {
			d.Type = "text"
		}
		if !fieldTypes[d.Type] {
			return nil, fmt.Errorf("field %q: tipe %q tidak didukung", d.Label, d.Type)
		}
		if d.Type == "select" {
			opts := d.Options[:0]
			for _, o := range d.Options {
				if o = strings.TrimSpace(o); o != "" {
					opts = append(opts, o)
				}
			}
			if len(opts) == 0 {
				return nil, fmt.Errorf("field %q: tipe select butuh minimal satu pilihan", d.Label)
			}
			d.Options = opts
		} else {
			d.Options = nil
		}
		d.Hint = strings.TrimSpace(d.Hint)
		out = append(out, d)
	}
	return json.Marshal(out)
}

// FilterExtra menyaring nilai form dinamis: hanya key yang terdefinisi pada
// skema kategori yang disimpan, nilai dirapikan, dan string kosong dibuang.
// defsJSON boleh nil (kategori tanpa field dinamis → hasil nil).
func FilterExtra(defsJSON json.RawMessage, values map[string]string) (json.RawMessage, error) {
	if len(defsJSON) == 0 || len(values) == 0 {
		return nil, nil
	}
	var defs []FieldDef
	if err := json.Unmarshal(defsJSON, &defs); err != nil {
		return nil, err
	}
	out := make(map[string]string, len(defs))
	for _, d := range defs {
		if v := strings.TrimSpace(values[d.Key]); v != "" {
			out[d.Key] = v
		}
	}
	if len(out) == 0 {
		return nil, nil
	}
	return json.Marshal(out)
}

func firstNonBlank(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return a
	}
	return b
}
