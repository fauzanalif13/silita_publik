package surat

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestParseFieldDefs(t *testing.T) {
	raw := json.RawMessage(`[
		{"label":"Nomor Agenda","type":"text","required":true},
		{"label":"Sifat","type":"select","options":[" Biasa ","Segera",""]},
		{"label":"Catatan","type":"textarea","hint":" opsional "}
	]`)
	out, err := ParseFieldDefs(raw)
	if err != nil {
		t.Fatalf("ParseFieldDefs error: %v", err)
	}
	var defs []FieldDef
	if err := json.Unmarshal(out, &defs); err != nil {
		t.Fatalf("unmarshal hasil: %v", err)
	}
	if len(defs) != 3 {
		t.Fatalf("len = %d, want 3", len(defs))
	}
	if defs[0].Key != "nomor-agenda" || !defs[0].Required {
		t.Errorf("def[0] = %+v", defs[0])
	}
	if len(defs[1].Options) != 2 || defs[1].Options[0] != "Biasa" {
		t.Errorf("options select tidak dirapikan: %+v", defs[1].Options)
	}
	if defs[2].Hint != "opsional" {
		t.Errorf("hint tidak dirapikan: %q", defs[2].Hint)
	}
}

func TestParseFieldDefsInvalid(t *testing.T) {
	if _, err := ParseFieldDefs(json.RawMessage(`[{"label":""}]`)); err == nil {
		t.Error("label kosong harus error")
	}
	if _, err := ParseFieldDefs(json.RawMessage(`[{"label":"A","type":"checkbox"}]`)); err == nil {
		t.Error("tipe tak didukung harus error")
	}
	if _, err := ParseFieldDefs(json.RawMessage(`[{"label":"A","type":"select"}]`)); err == nil {
		t.Error("select tanpa options harus error")
	}
	if _, err := ParseFieldDefs(json.RawMessage(`[{"label":"A"},{"label":"a"}]`)); err == nil {
		t.Error("key ganda harus error")
	}
	if out, err := ParseFieldDefs(nil); err != nil || out != nil {
		t.Errorf("nil harus (nil,nil), dapat (%v,%v)", out, err)
	}
}

func TestFilterExtra(t *testing.T) {
	defs := json.RawMessage(`[{"key":"nomor-agenda","label":"Nomor Agenda","type":"text"}]`)
	out, err := FilterExtra(defs, map[string]string{
		"nomor-agenda": "  AG-42 ",
		"tidak-dikenal": "dibuang",
	})
	if err != nil {
		t.Fatalf("FilterExtra error: %v", err)
	}
	s := string(out)
	if !strings.Contains(s, `"nomor-agenda":"AG-42"`) || strings.Contains(s, "tidak-dikenal") {
		t.Errorf("FilterExtra = %s", s)
	}
	if out, _ := FilterExtra(nil, map[string]string{"a": "b"}); out != nil {
		t.Error("tanpa skema harus nil")
	}
}
