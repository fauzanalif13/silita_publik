// Package mailer mengirim email sederhana via SMTP (stdlib net/smtp).
// Bila SMTP tidak dikonfigurasi, pengiriman menjadi no-op yang aman.
package mailer

import (
	"fmt"
	"log"
	"net/smtp"
	"strings"
)

// Mailer mengirim email notifikasi. Aman dipakai walau SMTP kosong.
type Mailer struct {
	host     string
	port     string
	user     string
	password string
	from     string
	fromName string
	enabled  bool
}

// New membuat Mailer. enabled=false → semua pengiriman dilewati (no-op).
func New(host, port, user, password, from, fromName string, enabled bool) *Mailer {
	return &Mailer{host: host, port: port, user: user, password: password, from: from, fromName: fromName, enabled: enabled}
}

// SendHTML mengirim email HTML ke satu penerima. Mengembalikan nil bila SMTP
// tidak aktif (sengaja dilewati) agar alur utama tidak gagal.
func (m *Mailer) SendHTML(to, subject, htmlBody string) error {
	if !m.enabled {
		log.Printf("[mailer] SMTP nonaktif — email ke %s dilewati (subjek: %s)", to, subject)
		return nil
	}
	from := m.from
	fromHeader := from
	if m.fromName != "" {
		fromHeader = fmt.Sprintf("%s <%s>", m.fromName, from)
	}
	headers := map[string]string{
		"From":         fromHeader,
		"To":           to,
		"Subject":      subject,
		"MIME-Version": "1.0",
		"Content-Type": "text/html; charset=\"UTF-8\"",
	}
	var msg strings.Builder
	for k, v := range headers {
		msg.WriteString(fmt.Sprintf("%s: %s\r\n", k, v))
	}
	msg.WriteString("\r\n")
	msg.WriteString(htmlBody)

	addr := m.host + ":" + m.port
	var auth smtp.Auth
	if m.user != "" {
		auth = smtp.PlainAuth("", m.user, m.password, m.host)
	}
	if err := smtp.SendMail(addr, auth, from, []string{to}, []byte(msg.String())); err != nil {
		return fmt.Errorf("gagal mengirim email: %w", err)
	}
	return nil
}
