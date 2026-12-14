# ---------- Tahap build ----------
FROM golang:1.25-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /server ./cmd/server

# ---------- Tahap runtime ----------
FROM alpine:3.20

# poppler-utils → pdftotext & pdftoppm; tesseract-ocr(+ind) → OCR surat scan.
RUN apk add --no-cache ca-certificates tzdata poppler-utils tesseract-ocr tesseract-ocr-data-ind imagemagick
ENV TZ=Asia/Makassar

WORKDIR /app
RUN mkdir -p /app/uploads
COPY --from=builder /server /app/server

EXPOSE 8081
ENTRYPOINT ["/app/server"]
