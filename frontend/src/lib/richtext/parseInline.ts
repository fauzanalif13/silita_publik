// ============================================================================
// RICH TEXT — PARSER SEBARIS (inline)
// ----------------------------------------------------------------------------
// Mengubah satu potong teks menjadi daftar InlineNode: tebal, miring, coret,
// kode, dan tautan.
//
// ATURAN PENANDA (sengaja mengikuti kebiasaan WhatsApp & keluaran AI, karena
// itu yang paling sering di-tempel admin):
//
//     *tebal*    atau  **tebal**   → tebal
//     _miring_   atau  __miring__  → miring
//     ~coret~    atau  ~~coret~~   → coret
//     `kode`                        → kode sebaris
//     [label](https://…)            → tautan
//     https://…                     → tautan otomatis
//     \*                            → tanda bintang harfiah (di-escape)
//
// Catatan: pada markdown "asli" satu bintang berarti MIRING. Di sini sengaja
// dibuat TEBAL sesuai permintaan redaksi & kebiasaan WhatsApp; gunakan garis
// bawah untuk miring.
//
// PENTING: file ini identik di SILITA dan website publik.
// ============================================================================

import type { InlineNode } from './types';

/** Karakter yang bisa dinetralkan dengan garis miring terbalik. */
const ESCAPABLE = '\\`*_~[]()#>|-+!.';

/** Skema URL yang boleh dijadikan tautan. Selain ini diabaikan (anti-XSS). */
const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/|#)/i;

/**
 * Membersihkan URL. Mengembalikan string kosong bila skema tidak aman
 * (mis. `javascript:` atau `data:`), sehingga renderer menolak membuat tautan.
 */
export function safeUrl(raw: string): string {
  const url = raw.trim().replace(/^<|>$/g, '');
  if (!url) return '';
  // Normalisasi "www.example.com" → "https://www.example.com"
  if (/^www\./i.test(url)) return `https://${url}`;
  return SAFE_URL.test(url) ? url : '';
}

/**
 * Mencari penutup penanda `delim` mulai dari indeks `from`.
 * Mengembalikan -1 bila tidak ketemu. Penutup yang di-escape dilewati.
 */
function findClosing(src: string, from: number, delim: string): number {
  let i = from;
  while (i < src.length) {
    if (src[i] === '\\') {
      i += 2;
      continue;
    }
    if (src.startsWith(delim, i)) {
      // Penanda penutup tidak boleh didahului spasi ("*a *" bukan penekanan)
      // dan isinya tidak boleh kosong.
      if (i > from && !/\s/.test(src[i - 1])) return i;
      // Lanjut mencari kemungkinan penutup berikutnya.
      i += delim.length;
      continue;
    }
    i += 1;
  }
  return -1;
}

/** Mencocokkan `[label](url)` pada posisi `i`. */
function matchLink(src: string, i: number): { text: string; href: string; end: number } | null {
  if (src[i] !== '[') return null;
  let depth = 1;
  let j = i + 1;
  while (j < src.length && depth > 0) {
    if (src[j] === '\\') {
      j += 2;
      continue;
    }
    if (src[j] === '[') depth += 1;
    else if (src[j] === ']') depth -= 1;
    j += 1;
  }
  if (depth !== 0 || src[j] !== '(') return null;
  const close = src.indexOf(')', j);
  if (close === -1) return null;
  const href = safeUrl(src.slice(j + 1, close));
  if (!href) return null;
  return { text: src.slice(i + 1, j - 1), href, end: close + 1 };
}

/** URL telanjang di tengah kalimat. */
const BARE_URL = /^(https?:\/\/[^\s<>()[\]]+|www\.[^\s<>()[\]]+)/i;

/**
 * Mengurai satu potong teks menjadi daftar node sebaris.
 * Baris tunggal (`\n`) menjadi node `break`.
 */
export function parseInline(src: string): InlineNode[] {
  const out: InlineNode[] = [];
  let buf = '';

  const flush = () => {
    if (buf) {
      out.push({ type: 'text', value: buf });
      buf = '';
    }
  };

  let i = 0;
  while (i < src.length) {
    const ch = src[i];

    // — Karakter di-escape: ambil apa adanya.
    if (ch === '\\' && ESCAPABLE.includes(src[i + 1] ?? '')) {
      buf += src[i + 1];
      i += 2;
      continue;
    }

    // — Ganti baris paksa.
    if (ch === '\n') {
      flush();
      out.push({ type: 'break' });
      i += 1;
      continue;
    }

    // — Kode sebaris.
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: 'code', value: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // — Tautan eksplisit.
    if (ch === '[') {
      const link = matchLink(src, i);
      if (link) {
        flush();
        out.push({ type: 'link', href: link.href, children: parseInline(link.text) });
        i = link.end;
        continue;
      }
    }

    // — URL telanjang (hanya di awal kata).
    if ((ch === 'h' || ch === 'w') && (i === 0 || /[\s(]/.test(src[i - 1]))) {
      const m = BARE_URL.exec(src.slice(i));
      if (m) {
        // Buang tanda baca penutup kalimat agar tidak ikut jadi tautan.
        const raw = m[0].replace(/[.,;:!?]+$/, '');
        const href = safeUrl(raw);
        if (href) {
          flush();
          out.push({ type: 'link', href, children: [{ type: 'text', value: raw }] });
          i += raw.length;
          continue;
        }
      }
    }

    // — Penekanan berpasangan. Urutan penting: penanda ganda dicek lebih dulu.
    const emphasis: Array<{ delim: string; node: 'strong' | 'em' | 'strike' }> = [
      { delim: '**', node: 'strong' },
      { delim: '__', node: 'em' },
      { delim: '~~', node: 'strike' },
      { delim: '*', node: 'strong' }, // gaya WhatsApp/AI → tebal
      { delim: '_', node: 'em' },
      { delim: '~', node: 'strike' },
    ];

    let matched = false;
    for (const { delim, node } of emphasis) {
      if (!src.startsWith(delim, i)) continue;
      // Penanda pembuka tidak boleh langsung diikuti spasi ("* a" itu daftar).
      if (/\s/.test(src[i + delim.length] ?? ' ')) continue;
      // Garis bawah di tengah kata (nama_file) bukan penekanan.
      if (delim.startsWith('_') && /[\p{L}\p{N}]/u.test(src[i - 1] ?? ' ')) continue;
      const end = findClosing(src, i + delim.length, delim);
      if (end === -1) continue;
      flush();
      out.push({ type: node, children: parseInline(src.slice(i + delim.length, end)) } as InlineNode);
      i = end + delim.length;
      matched = true;
      break;
    }
    if (matched) continue;

    buf += ch;
    i += 1;
  }

  flush();
  return out;
}

/** Mengambil teks polos dari sekumpulan node — dipakai untuk ringkasan & alt. */
export function inlineToPlainText(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
          return n.value;
        case 'code':
          return n.value;
        case 'break':
          return ' ';
        default:
          return inlineToPlainText(n.children);
      }
    })
    .join('');
}
