# silita_wa — Gateway WhatsApp SILITA

Layanan Go kecil (whatsmeow, mesin yang sama dengan engine GOWS di WAHA) yang memegang
**satu nomor WhatsApp** SILITA, mengirim kabar ke **nomor pribadi maupun grup**, dan
**meneruskan pesan masuk** ke backend untuk Asisten JELITA. Diturunkan dari gateway
`wa/` di repo Dekkeng AI, dengan tambahan kirim ke grup (`…@g.us`), daftar grup
(`GET /groups`), dan antrean webhook pesan masuk yang persisten.

| Endpoint | Fungsi |
|---|---|
| `GET /healthz` | Cek hidup (tanpa auth) |
| `GET /status` | Status sesi + antrean |
| `POST /connect` | Mulai penautan QR |
| `POST /pair {phone}` | Kode pairing 8 karakter |
| `POST /logout` | Putuskan sesi |
| `POST /check` | Cek apakah nomor terdaftar di WhatsApp |
| `GET /groups[?refresh=1]` | Grup yang diikuti nomor asisten (tanpa daftar anggota) |
| `POST /send {to[], text, key}` | Antrekan pesan; `to` = 62812… atau 1203…@g.us |

Semua kecuali `/healthz` wajib `Authorization: Bearer $WA_SECRET` (min. 16 karakter).

**Pesan masuk (JELITA):** setiap pesan pribadi (bukan grup/status/saluran/pesan sendiri, bukan
pesan lebih dari 2 menit) dinormalisasi lalu dikirim ke `WA_WEBHOOK_URL` dengan header
`Authorization: Bearer $WA_WEBHOOK_SECRET`. Antrean disimpan di `$WA_DATA/inbound.json` dan dicoba
ulang dengan backoff bila backend sedang restart/deploy. Balasan JELITA dikirim lewat `/send`
(antrean yang sama, jeda acak, batas per jam).

Perlindungan nomor dari tanda spam: antrean persisten, jeda acak 3,5–8 detik, maks. 60 pesan/jam
dan 15 pesan/jam per tujuan (bawaan gateway), cek nomor terdaftar, status "mengetik…", penolakan kiriman ganda
(kunci sama dalam 10 menit), pesan kedaluwarsa setelah 6 jam bila WhatsApp putus.

## Variabel Lingkungan

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `WA_SECRET` | wajib diisi | Kunci Bearer, min. 16 karakter (`openssl rand -hex 24`) |
| `WA_ADDR` | `:8080` | Alamat dengar |
| `WA_DATA` | `./data` | Folder sesi dan antrean |
| `WA_DEVICE_NAME` | `SILITA Tamalanrea` | Nama perangkat tertaut |
| `WA_WEBHOOK_URL` | kosong | Tujuan pesan masuk; kosong = tidak diteruskan |
| `WA_WEBHOOK_SECRET` | sama dengan `WA_SECRET` | Kunci webhook |
| `WA_PER_HOUR` | 60 (Compose: 120) | Batas kirim per jam |
| `WA_PER_TARGET_HOUR` | 15 (Compose: 40) | Batas per tujuan per jam |
| `WA_GAP_MIN_MS` / `WA_GAP_MAX_MS` | 3500 / 8000 | Jeda acak antarpesan |
| `WA_MAX_AGE_MIN` | 360 | Umur maksimal pesan dalam antrean |
| `WA_LOG_LEVEL` | `WARN` | Tingkat log |

## Menjalankan

```bash
# lokal (Go >= 1.26)
cd wa && WA_SECRET=<kunci> go run .
go test ./...

# server: tambahkan COMPOSE_PROFILES=wa dan WA_SECRET di infra/.env, lalu dari root repo
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

Catatan: whatsmeow adalah pustaka tidak resmi (bukan WhatsApp Business API), sehingga nomor tetap berisiko diblokir. Pakai nomor khusus. Sesi tersimpan di volume Docker; jangan jalankan `docker compose down -v`.
