package main

import "strings"

// normalizePhone mengubah nomor Indonesia/internasional ke format WhatsApp (hanya angka,
// berkode negara): 0812-3456-789 → 628123456789, +62 812… → 62812…, 812… → 62812….
func normalizePhone(raw string) (string, bool) {
	var b strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	d := b.String()
	switch {
	case strings.HasPrefix(d, "00"):
		d = d[2:]
	case strings.HasPrefix(d, "0"):
		d = "62" + d[1:]
	case strings.HasPrefix(d, "8"):
		d = "62" + d
	}
	if len(d) < 10 || len(d) > 15 || d[0] == '0' {
		return "", false
	}
	return d, true
}

// groupSuffix menandai tujuan berupa grup WhatsApp (JID grup), mis. 120363012345678901@g.us.
const groupSuffix = "@g.us"

// normalizeGroup memeriksa JID grup. Bagian sebelum @g.us hanya boleh angka dan tanda
// hubung (format grup lama "62812…-1612345678" masih dipakai beberapa grup).
func normalizeGroup(raw string) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(raw))
	if !strings.HasSuffix(s, groupSuffix) {
		return "", false
	}
	id := strings.TrimSuffix(s, groupSuffix)
	if len(id) < 10 || len(id) > 40 {
		return "", false
	}
	for _, r := range id {
		if (r < '0' || r > '9') && r != '-' {
			return "", false
		}
	}
	return id + groupSuffix, true
}

// normalizeTarget menerima nomor pribadi atau JID grup. isGroup=true untuk grup.
func normalizeTarget(raw string) (target string, isGroup bool, ok bool) {
	if strings.Contains(raw, "@") {
		g, ok := normalizeGroup(raw)
		return g, ok, ok
	}
	p, ok := normalizePhone(raw)
	return p, false, ok
}

func isGroupTarget(t string) bool { return strings.HasSuffix(t, groupSuffix) }

// maskPhone menyamarkan nomor untuk log & dashboard: 6281234567890 → 6281******890.
// JID grup bukan data pribadi; cukup diringkas agar log tetap mudah dibaca.
func maskPhone(raw string) string {
	if g, ok := normalizeGroup(raw); ok {
		id := strings.TrimSuffix(g, groupSuffix)
		return "grup…" + id[len(id)-4:]
	}
	d, ok := normalizePhone(raw)
	if !ok {
		d = raw
	}
	if len(d) <= 7 {
		return strings.Repeat("*", len(d))
	}
	return d[:4] + strings.Repeat("*", len(d)-7) + d[len(d)-3:]
}
