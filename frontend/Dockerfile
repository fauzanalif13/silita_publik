# syntax=docker/dockerfile:1
# =====================================================================
# silita.tamalanreakec.makassarkota.go.id — SPA Vite/React.
# Build menjadi file statis lalu disajikan oleh Nginx (ringan).
# =====================================================================

# ---------- Build ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .

# Base URL API (relatif — diproxy gateway ke silita_backend)
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ---------- Runtime (Nginx statis) ----------
FROM nginx:1.27-alpine AS runner
COPY docker/nginx-spa.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
