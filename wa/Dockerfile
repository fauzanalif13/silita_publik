# =====================================================================
# silita_wa — gateway WhatsApp Asisten Notifikasi SILITA (Go + whatsmeow).
# Satu biner statis di atas image kosong (scratch): ±18 MB, RAM ±20–40 MB.
# Sertifikat CA ikut di dalam biner (x509roots/fallback), jadi tidak perlu
# paket ca-certificates. Tidak membuka port publik: hanya silita_backend
# yang memanggilnya di jaringan Docker internal (Bearer WA_SECRET).
# =====================================================================
FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/silita-wa . \
 && mkdir -p /out/data

FROM scratch
COPY --from=build /out/silita-wa /silita-wa
# Folder data milik UID 1000: volume bernama baru akan mewarisi kepemilikan ini.
COPY --from=build --chown=1000:1000 /out/data /data
USER 1000:1000
ENV WA_DATA=/data TMPDIR=/data
ENTRYPOINT ["/silita-wa"]
