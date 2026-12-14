# Panduan Deploy — SILITA (silita.tamalanreakec.makassarkota.go.id)

Pola deploy sama dengan project **pelayanan.tamalanreakec_web**: container frontend + backend join ke network eksternal `tamalanrea_network`, sedangkan routing domain & TLS ditangani **gateway proxy pusat** di VPS.

Alur yang dituju:
**Coding di laptop → `git push` ke GitHub → VPS `git pull` + `docker compose up -d --build` → `silita.tamalanreakec.makassarkota.go.id` ter-update.**

---

## 1. Prasyarat di VPS

Sudah terpasang dari project sebelumnya: Docker + Docker Compose, network `tamalanrea_network`, dan gateway proxy pusat.

```bash
# Cek network eksternal
docker network ls | grep tamalanrea_network
```

**PENTING — Database bersama.** SILITA memakai PostgreSQL milik tamalanreakec_web (database `tamalanrea`). Container DB tamalanreakec (`tamalanrea_db`) berada di network compose-nya sendiri (`appnet`), jadi hubungkan sekali ke network bersama:

```bash
docker network connect tamalanrea_network tamalanrea_db
# verifikasi:
docker inspect tamalanrea_db --format '{{json .NetworkSettings.Networks}}' | tr ',' '\n' | grep -o '"[a-z_]*network[a-z_]*"'
```

Setelah itu `silita_backend` bisa mengakses DB via host `tamalanrea_db`.

---

## 2. Clone & konfigurasi

```bash
cd /opt   # atau folder deploy Anda
git clone <URL-REPO-SILITA> silita.tamalanreakec_web
cd silita.tamalanreakec_web

cp infra/.env.example infra/.env
nano infra/.env
```

Isi minimal `infra/.env`:

```env
DB_HOST=tamalanrea_db
DB_USER=postgres
DB_PASSWORD=<samakan dengan DB tamalanreakec>
DB_NAME=tamalanrea
JWT_SECRET=<hasil: openssl rand -hex 32>
```

---

## 3. Build & jalankan

```bash
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
docker logs -f silita_backend   # pastikan: "Berhasil terhubung ke PostgreSQL" + seed selesai
```

Saat pertama jalan, backend otomatis:
1. Auto-migrate tabel SILITA (`silita_users`, `service_categories`, `service_items`, `site_settings`) — tabel `news` & `organization_members` milik tamalanreakec tidak diubah strukturnya.
2. Seeding akun bawaan (`superadmin` — terlindungi, `adminweb`) dan konten awal layanan/kontak/profil **hanya bila tabel masih kosong**.

---

## 4. Routing di gateway proxy pusat

Tambahkan server block untuk subdomain SILITA di konfigurasi gateway (tamalanrea-server/infra), lalu reload:

```nginx
# --- silita.tamalanreakec.makassarkota.go.id ---
server {
    listen 80;
    server_name silita.tamalanreakec.makassarkota.go.id;

    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    # setelah sertifikat terbit: return 301 https://$host$request_uri;

    location /api/ {
        proxy_pass http://silita_backend:8081;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://silita_frontend:80;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
# terbitkan sertifikat (sesuaikan dengan pola certbot gateway Anda)
docker compose exec certbot certbot certonly --webroot -w /var/www/certbot \
  -d silita.tamalanreakec.makassarkota.go.id

# lalu aktifkan blok 443 (salin pola dari domain lain) dan reload
docker compose exec gateway_proxy nginx -s reload
```

Jangan lupa tambahkan **DNS record** `silita.tamalanreakec` → IP VPS (sama seperti subdomain pelayanan).

---

## 5. Update versi berikutnya

```bash
cd /opt/silita.tamalanreakec_web
git pull
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

Data aman: SILITA tidak membawa volume database sendiri — semua data berada di volume PostgreSQL milik tamalanreakec (`pgdata`). **Jangan pernah** menjalankan `docker compose down -v` pada project tamalanreakec di produksi.

---

## 6. Checklist keamanan sebelum v1.0

- [ ] Ganti kata sandi `superadmin` & `adminweb` (menu Akun Saya / Manajemen Pengguna)
- [ ] Pegawai yang masih memakai sandi awal lama wajib menggantinya (sandi itu pernah tertulis di kode)
- [ ] Atur `DEFAULT_EMPLOYEE_PASSWORD` di `infra/.env` bila ingin sandi awal seragam untuk akun baru
- [ ] `JWT_SECRET` unik & acak (bukan bawaan)
- [ ] HTTPS aktif untuk subdomain silita
- [ ] `ALLOWED_ORIGINS` hanya berisi domain produksi
- [ ] `WA_SECRET` & `ASISTEN_KEY` unik & acak (bila Asisten Notifikasi dipakai)

---

## 7. Asisten Notifikasi (Srikandi & Lontara+ → WhatsApp)

Fitur ini butuh satu layanan tambahan, `silita_wa` (gateway WhatsApp, Go, folder `wa/`).
Layanan memakai profil Compose `wa`, jadi deploy otomatis **tidak terganggu** selama profil belum diaktifkan.

**Sekali saja di VPS:**

```bash
cd ~/tamalanrea-server/silita.tamalanreakec_web
bash infra/cek-vps.sh          # cek kesiapan (hanya membaca; aman)
nano infra/.env                # tambahkan 3 baris di bawah
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
bash infra/cek-vps.sh          # pastikan silita_wa sehat & tersambung ke backend
```

```env
COMPOSE_PROFILES=wa
WA_SECRET=<hasil: openssl rand -hex 24>
ASISTEN_KEY=<hasil: openssl rand -hex 32>
```

- `WA_SECRET`: kunci antara backend dan gateway. Gateway tidak membuka port publik.
- `ASISTEN_KEY`: kunci enkripsi token Srikandi, kata sandi Lontara+, dan kunci AI di database.
  Bila kosong, kunci diturunkan dari `JWT_SECRET`. **Jangan diganti setelah dipakai.** Bila diganti,
  Srikandi harus disambungkan ulang dan kata sandi Lontara+ diisi ulang.
- Sesi WhatsApp tersimpan di volume `silita_wa_data`. Jangan jalankan `docker compose down -v`.
- Kebutuhan sumber daya: RAM ±20–60 MB (batas 160 MB, karena lampiran foto/PDF), image ±18 MB.
- Batas kirim bawaan 120 pesan/jam dan 40 pesan/jam per tujuan (`WA_PER_HOUR`, `WA_PER_TARGET_HOUR`).
  Setiap lampiran dihitung sebagai satu pesan.

**Setelah itu, dari dashboard** (Kearsipan › Asisten Notifikasi; Superadmin & Admin Surat):

1. **WhatsApp**: tautkan nomor asisten (nomor terpisah) lewat QR atau kode pairing.
2. **Penerima**: masukkan nomor asisten ke grup kantor, lalu pilih grupnya dan tambah nomor pribadi.
3. **Srikandi**: pasang bookmark sekali, login Srikandi seperti biasa (captcha + autentikator),
   klik bookmark, lalu tempel kode sambung. Ulangi setiap autentikasi ulang (±30 hari) dan setelah
   mengganti kata sandi (±90 hari). SILITA mengingatkan lewat WhatsApp.
4. **Lontara+**: isi email & kata sandi akun petugas, lalu Simpan & uji.
5. **Pengiriman**: pilih cara kirim per sumber (Langsung / Berkala tiap N menit / Jam tertentu), interval
   pemeriksaan (1–120 menit), lampiran PDF surat & foto aduan, serta pemantauan pembaruan aduan.
6. **Template Pesan** (opsional): ubah isi pesan dengan isian seperti `{hal}`, `{kelurahan}`, `{balasan}`.
7. Aktifkan asisten (sakelar kanan atas).

Pemeriksaan pertama tiap sumber hanya mencatat **garis awal**: surat/aduan yang sudah ada tidak
dikabarkan, agar grup tidak kebanjiran.

---

## 8. Asisten JELITA (bot WhatsApp layanan publik)

JELITA kini berjalan **langsung di backend SILITA** dan tidak lagi membutuhkan n8n/WAHA. Basis
pengetahuan n8n "JELITA - Smart Menu v2" sudah diimpor ke tabel `silita_jelita_kb` saat pertama
kali server menyala. Setelah fitur ini terbukti berjalan, container n8n/WAHA boleh dihentikan.

### 8.1 Yang perlu disiapkan

Gateway WhatsApp yang sama (`silita_wa`) sudah meneruskan pesan masuk ke backend. Pastikan
`infra/.env` berisi:

```env
COMPOSE_PROFILES=wa
WA_SECRET=<openssl rand -hex 24>
WA_URL=http://silita_wa:8080
# WA_WEBHOOK_URL=http://silita_backend:8081/api/v1/internal/jelita/wa  # bawaan
```

Lalu deploy ulang:

```bash
cd ~/tamalanrea-server/silita.tamalanreakec_web
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
bash infra/cek-vps.sh
```

### 8.2 Menautkan nomor JELITA

1. **Putuskan nomor dari WAHA/n8n lebih dulu** (WAHA › sesi › Logout, atau hentikan
   `n8n_container`/`waha_container`). WhatsApp mengizinkan beberapa perangkat tertaut; bila
   keduanya tetap aktif, n8n dan JELITA SILITA akan membalas pesan yang sama (balasan ganda).
2. Buka **Superadmin › Asisten JELITA**.
3. Di kartu **Nomor WhatsApp JELITA**, pilih **Kode pairing** (lebih andal daripada QR),
   masukkan nomor layanan, lalu ikuti instruksi di ponsel.
4. Setelah status **Tersambung**, uji lewat tab **Uji Coba** (tanpa mengirim WhatsApp), lalu
   kirim pesan nyata ke nomor tersebut.

> Satu container `silita_wa` = satu nomor. Bila ingin nomor JELITA terpisah dari nomor Asisten
> Notifikasi, isi `JELITA_WA_SECRET` (min. 16 karakter) dan
> `JELITA_WA_URL=http://silita_jelita_wa:8080`, lalu aktifkan juga profil `jwa`
> (`COMPOSE_PROFILES=wa,jwa`). Tanpa itu, kedua fitur berbagi nomor `silita_wa`.

### 8.3 Login dengan WhatsApp

Aktifkan di **Asisten JELITA › Pengaturan › Login dengan WhatsApp**. Setiap pegawai harus mengisi
nomor WhatsApp di **Akun › Profil** (kolom Telepon/HP) atau lewat Manajemen Pengguna. Di halaman
login, tab **WhatsApp** mengirim kode 6 digit (berlaku 5 menit, maks. 5 percobaan, maks. 3 kiriman
per 15 menit). Kode tidak disimpan dalam bentuk asli.

### 8.4 AI opsional

Tab **Pengaturan › AI & Kunci API** menyediakan template Gemini, OpenAI, Anthropic, DeepSeek,
Groq, OpenRouter, dan penyedia kompatibel OpenAI. Kunci disimpan AES-256-GCM (kunci turunan
`ASISTEN_KEY`/`JWT_SECRET`) dan tidak pernah dikirim kembali ke peramban. Tombol **Uji koneksi**
memastikan kunci & model bekerja. Tanpa kunci AI, JELITA tetap menjawab dari basis pengetahuan.

### 8.5 Menonaktifkan n8n/WAHA (setelah verifikasi)

Jangan hapus apa pun sebelum JELITA terbukti membalas pesan nyata selama beberapa hari. Setelah itu:

```bash
# hentikan dulu, jangan hapus data
docker stop n8n_container waha_container waha_container_2 waha_container_3 nomor_manager
# arsipkan folder lama (jangan langsung hapus)
tar -czf ~/bak-jelita-n8n-$(date +%F).tgz -C ~/tamalanrea-server jelita-chatbot
```

Simpan arsip tersebut minimal sampai basis pengetahuan & nomor sudah stabil. Untuk mengembalikan
sementara, cukup `docker start` container lama. Jangan menjalankan webhook n8n dan JELITA SILITA
pada nomor yang sama secara bersamaan agar balasan tidak ganda.

---
