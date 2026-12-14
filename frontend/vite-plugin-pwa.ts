/* =====================================================================
   silitaPwa() — plugin Vite kecil yang menghasilkan `dist/sw.js`.
   ---------------------------------------------------------------------
   Ditulis sendiri (bukan `vite-plugin-pwa`) karena server build SILITA
   dibatasi registry-nya; plugin ini nol dependensi dan seluruh perilakunya
   terlihat di satu berkas.

   Tugasnya sederhana:
     1. Baca template `src/pwa/service-worker.js`.
     2. Ganti `__SW_VERSION__` dengan versi aplikasi + hash isi bundel,
        sehingga setiap build menghasilkan service worker yang berbeda —
        itulah yang memicu browser memasang versi baru.
     3. Ganti `__SW_PRECACHE__` dengan daftar berkas cangkang: entri JS/CSS
        hasil build + berkas statis wajib. Potongan (chunk) rute yang dimuat
        malas TIDAK ikut di-precache; ia tersimpan sendiri saat pertama dibuka.
     4. Emit hasilnya sebagai `sw.js` di akar dist (scope '/').
   ===================================================================== */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

export interface SilitaPwaOptions {
  /** Versi yang tampil di log & nama cache — biasanya dari package.json. */
  version: string;
  /** Lokasi template service worker, relatif terhadap root proyek. */
  swTemplate?: string;
  /** Berkas statis di `public/` yang wajib tersedia saat offline. */
  extraPrecache?: string[];
}

export function silitaPwa(options: SilitaPwaOptions): Plugin {
  const {
    version,
    swTemplate = 'src/pwa/service-worker.js',
    extraPrecache = [],
  } = options;

  let root = process.cwd();

  return {
    name: 'silita-pwa',
    apply: 'build',

    configResolved(config) {
      root = config.root;
    },

    generateBundle(_options, bundle) {
      const template = readFileSync(resolve(root, swTemplate), 'utf-8');

      // Entri JS + seluruh CSS: inilah yang dibutuhkan agar aplikasi bisa
      // digambar sebelum rute apa pun dimuat.
      const shellAssets: string[] = [];
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'chunk' && chunk.isEntry) shellAssets.push(`/${fileName}`);
        else if (fileName.endsWith('.css')) shellAssets.push(`/${fileName}`);
      }

      const precache = [
        '/index.html',
        '/offline.html',
        '/manifest.webmanifest',
        ...extraPrecache,
        ...shellAssets,
      ].filter((v, i, a) => a.indexOf(v) === i);

      // Hash isi cangkang → SW ikut berubah setiap kali aplikasi berubah.
      const hash = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 8);

      const source = template
        .replace(/__SW_VERSION__/g, `${version}-${hash}`)
        .replace(/__SW_PRECACHE__/g, JSON.stringify(precache, null, 2));

      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
