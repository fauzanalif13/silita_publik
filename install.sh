#!/usr/bin/env bash
# Pasang SILITA lengkap (database, backend, web) dengan Docker.
#   ./install.sh          pasang atau perbarui
#   ./install.sh --wa     sekaligus jalankan gateway WhatsApp
# Pilihan (hanya dibaca saat pemasangan pertama):
#   SILITA_PORT=8080  SILITA_URL=https://domain.anda  SILITA_BIND=127.0.0.1
set -euo pipefail
cd "$(dirname "$0")"

ENV_FILE=infra/standalone/.env
COMPOSE=(docker compose -f infra/standalone/docker-compose.yml --env-file "$ENV_FILE")

gagal() { echo "GAGAL: $*" >&2; exit 1; }
acak() { LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c "$1" || true; }
baca() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -1; }

WA=0
case "${1:-}" in
  "") ;;
  --wa) WA=1 ;;
  *) gagal "pilihan tidak dikenal: $1 (yang ada: --wa)" ;;
esac

command -v docker >/dev/null || gagal "Docker belum terpasang: https://docs.docker.com/get-docker/"
docker compose version >/dev/null 2>&1 || gagal "plugin 'docker compose' belum ada"
docker info >/dev/null 2>&1 || gagal "Docker belum berjalan (buka Docker Desktop dulu)"

if [ ! -f "$ENV_FILE" ]; then
  PORT="${SILITA_PORT:-8080}"
  (umask 077; cat >"$ENV_FILE" <<ENV
SILITA_PORT=$PORT
SILITA_BIND=${SILITA_BIND:-127.0.0.1}
SILITA_URL=${SILITA_URL:-http://localhost:$PORT}
DB_PASSWORD=$(acak 32)
JWT_SECRET=$(acak 64)
ASISTEN_KEY=$(acak 64)
SEED_SUPERADMIN_PASSWORD=$(acak 16)
SEED_ADMINWEB_PASSWORD=$(acak 16)
DEFAULT_EMPLOYEE_PASSWORD=
ENV
  )
fi

# Gateway WhatsApp: sekali diaktifkan, tetap aktif pada pembaruan berikutnya.
if [ "$WA" = 1 ] && [ -z "$(baca WA_SECRET)" ]; then
  printf 'COMPOSE_PROFILES=wa\nWA_URL=http://wa:8080\nWA_SECRET=%s\n' "$(acak 48)" >>"$ENV_FILE"
fi

echo "Membangun dan menjalankan SILITA (pertama kali bisa beberapa menit)..."
"${COMPOSE[@]}" up -d --build

echo "Menunggu backend siap..."
for i in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T proxy wget -qO- http://127.0.0.1/api/v1/health >/dev/null 2>&1; then
    break
  fi
  [ "$i" = 60 ] && gagal "backend belum merespons. Lihat: ${COMPOSE[*]} logs backend"
  sleep 3
done

echo
echo "SILITA berjalan di $(baca SILITA_URL)"
# Ditampilkan sampai satu pemasangan berhasil, meski percobaan sebelumnya gagal.
if [ -z "$(baca SUDAH_TERPASANG)" ]; then
  echo "Login: superadmin / $(baca SEED_SUPERADMIN_PASSWORD)"
  echo "Ganti kata sandi setelah login. Rahasia tersimpan di $ENV_FILE (jangan hilang, jangan di-commit)."
  echo "SUDAH_TERPASANG=1" >>"$ENV_FILE"
fi
