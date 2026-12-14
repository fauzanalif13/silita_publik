import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { silitaPwa } from './vite-plugin-pwa'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version: string;
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    // PWA: menghasilkan dist/sw.js (lihat vite-plugin-pwa.ts).
    silitaPwa({
      version: pkg.version,
      extraPrecache: [
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/icons/icon-maskable-192.png',
        '/icons/icon-maskable-512.png',
        '/icons/apple-touch-icon.png',
        '/favicon.svg',
        '/logo-kct.svg',
      ],
    }),
  ],
  define: {
    // Dipakai halaman "Akun Saya"/banner pembaruan untuk menampilkan versi.
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    proxy: {
      // Saat dev, teruskan /api ke backend SILITA (Go, port 8081)
      '/api': {
        target: 'http://localhost:8081',
        changeOrigin: true,
      },
    },
  },
})
