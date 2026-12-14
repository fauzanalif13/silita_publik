#!/usr/bin/env bash
# =====================================================================
# Cek kesiapan VPS untuk Asisten Notifikasi SILITA (HANYA MEMBACA).
# Jalankan dari root repo di VPS:   bash infra/cek-vps.sh
# Tidak mengubah apa pun dan tidak menampilkan isi rahasia (.env hanya
# dilaporkan "terisi/kosong"). Salin seluruh keluarannya ke Claude.
# =====================================================================
set +e
cd "$(dirname "$0")/.." || exit 1
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$*"; }
hdr()  { printf '\n== %s ==\n' "$*"; }

hdr "Sistem"
echo "  $(uname -srm) · $(date '+%F %T %Z')"
free -m | awk '/Mem:/{printf "  RAM: %s MB total, %s MB tersedia\n",$2,$7}'
df -h / | awk 'NR==2{printf "  Disk /: %s terpakai dari %s (sisa %s)\n",$5,$2,$4}'

hdr "Docker"
docker --version >/dev/null 2>&1 && ok "$(docker --version)" || bad "docker tidak ada"
docker compose version >/dev/null 2>&1 && ok "$(docker compose version)" || bad "docker compose v2 tidak ada"
docker network inspect tamalanrea_network >/dev/null 2>&1 && ok "network tamalanrea_network ada" || bad "network tamalanrea_network TIDAK ada"

hdr "Kontainer terkait"
docker ps -a --format '{{.Names}}\t{{.Status}}\t{{.Image}}' 2>/dev/null | grep -E 'silita|dekkeng|gateway_proxy|tamalanrea_db|waha|n8n' | sed 's/^/  /' || warn "tidak ada kontainer terkait"
docker stats --no-stream --format '  {{.Name}}: RAM {{.MemUsage}} · CPU {{.CPUPerc}}' $(docker ps --format '{{.Names}}' 2>/dev/null | grep -E 'silita|dekkeng|waha') 2>/dev/null

hdr "infra/.env (hanya terisi/kosong)"
if [ -f infra/.env ]; then
  for k in JWT_SECRET DB_HOST DB_PASSWORD COMPOSE_PROFILES WA_SECRET ASISTEN_KEY WA_URL; do
    v=$(grep -E "^$k=" infra/.env | tail -1 | cut -d= -f2-)
    if [ -n "$v" ]; then
      if [ "$k" = COMPOSE_PROFILES ] || [ "$k" = WA_URL ]; then ok "$k=$v"; else ok "$k terisi (${#v} karakter)"; fi
    else
      case $k in WA_URL|ASISTEN_KEY) warn "$k kosong (boleh: memakai bawaan)";; *) warn "$k kosong";; esac
    fi
  done
  grep -qE '^COMPOSE_PROFILES=.*\bwa\b' infra/.env || warn "COMPOSE_PROFILES belum memuat 'wa' → silita_wa belum ikut dijalankan"
else
  bad "infra/.env tidak ada"
fi

hdr "Akses keluar dari VPS (dibutuhkan asisten)"
chk() { # nama url harapan
  code=$(curl -s -o /tmp/cek.$$ -m 15 -A 'Mozilla/5.0 SILITA-cek' -w '%{http_code}' "$2")
  body=$(head -c 400 /tmp/cek.$$ 2>/dev/null); rm -f /tmp/cek.$$
  if echo "$body" | grep -qi 'just a moment\|cf-chl\|challenge-platform'; then bad "$1: DIBLOKIR Cloudflare (HTTP $code)"; return; fi
  case " $3 " in *" $code "*) ok "$1: HTTP $code";; *) warn "$1: HTTP $code (diharapkan $3)";; esac
}
chk "API Srikandi"            "https://api.arsip.go.id/user/api/dashboard/announcement" "401 200"
chk "Lontara+ (login petugas)" "https://aduan-lontara.makassarkota.go.id/admin/authentication" "200"
chk "WhatsApp Web"            "https://web.whatsapp.com/" "200 301 302"
chk "Gemini (opsional)"       "https://generativelanguage.googleapis.com/" "404 200 301 302"

hdr "Gateway WhatsApp SILITA"
if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx silita_wa; then
  ok "silita_wa berjalan ($(docker inspect -f '{{.State.Health.Status}}' silita_wa 2>/dev/null))"
  docker exec silita_backend wget -q -O- -T 5 http://silita_wa:8080/healthz >/dev/null 2>&1 \
    && ok "silita_backend → silita_wa:8080 tersambung" || bad "silita_backend tidak bisa menghubungi silita_wa:8080"
  docker logs --tail 5 silita_wa 2>&1 | sed 's/^/    /'
else
  warn "silita_wa belum berjalan"
fi
docker volume inspect silita_wa_data >/dev/null 2>&1 && ok "volume sesi silita_wa_data ada" || warn "volume silita_wa_data belum ada (dibuat saat silita_wa pertama dijalankan)"

hdr "Backend SILITA"
docker logs --tail 200 silita_backend 2>&1 | grep -E 'asisten|WA_URL|Asisten' | tail -5 | sed 's/^/    /'
echo
echo "Selesai. Salin seluruh keluaran di atas."
