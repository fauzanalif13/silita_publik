// ============================================================================
// RICH TEXT — NORMALISASI TEMPELAN (paste) DARI AI / WORD / WEB
// ----------------------------------------------------------------------------
// Tujuan: apa pun yang di-tempel admin ke editor langsung menjadi markdown yang
// rapi, tanpa perlu dibersihkan manual.
//
// Dua jalur:
//   1. htmlToMarkdown()      — dipakai bila papan klip membawa `text/html`
//      (menyalin dari jawaban ChatGPT/Claude/Gemini yang SUDAH ter-render,
//      dari Google Docs, Word, atau halaman web). Ini kasus paling umum dan
//      hasilnya paling akurat karena strukturnya masih utuh.
//   2. normalizeMarkdown()   — dipakai bila papan klip hanya `text/plain`
//      (menyalin blok kode/markdown mentah dari AI). Membereskan poin "•",
//      "#Judul" tanpa spasi, baris kosong berlebih, spasi tak-putus, dll.
//
// Keduanya tidak pernah menghasilkan HTML mentah — hanya markdown, yang lalu
// diurai parser dan di-escape saat dirender. Aman dari XSS by design.
//
// PENTING: file ini identik di SILITA dan website publik.
// ============================================================================

/** Karakter "sampah" yang sering ikut saat menyalin dari Word/web. */
const INVISIBLE = /[​-‍⁠﻿]/g;

/**
 * Membereskan teks polos hasil tempelan menjadi markdown yang rapi.
 * Aman dipanggil berulang kali (idempotent) — tidak merusak markdown yang
 * sudah benar.
 */
export function normalizeMarkdown(input: string): string {
  if (!input) return '';

  let text = input
    .replace(/\r\n?/g, '\n')
    .replace(INVISIBLE, '')
    .replace(/ /g, ' ') // spasi tak-putus → spasi biasa
    .replace(/\t/g, '    ');

  const lines = text.split('\n').map((raw) => {
    let line = raw.replace(/\s+$/, '');

    // Poin ala Word/AI: •, ·, ‣, ▪, –, — di awal baris → "- "
    line = line.replace(/^(\s*)[•·‣▪◦]\s*/, '$1- ');
    line = line.replace(/^(\s*)[–—]\s+/, '$1- ');

    // "#Judul" tanpa spasi → "# Judul" (kebiasaan penulisan cepat).
    line = line.replace(/^(\s*)(#{1,6})(?=\S)/, '$1$2 ');

    // "1.Judul" tanpa spasi → "1. Judul".
    line = line.replace(/^(\s*)(\d{1,3})[.)](?=\S)/, '$1$2. ');

    // ">Kutipan" tanpa spasi → "> Kutipan".
    line = line.replace(/^(\s*)>(?=\S)/, '$1> ');

    // Garis pemisah beragam gaya → "---".
    if (/^\s*(?:[-*_—–]\s*){3,}$/.test(line)) line = '---';

    // Judul bergaya "**Judul**" sendirian di satu baris → biarkan; parser
    // sudah menampilkannya tebal. Tidak dipaksa jadi heading agar penulis
    // tetap memegang kendali.
    return line;
  });

  text = lines.join('\n');

  // Tanda kutip pintar dari Word → tanda kutip lurus (opsional, memudahkan
  // pencarian dan konsisten di semua peramban).
  text = text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"');

  // Rapatkan lebih dari satu baris kosong berturut-turut menjadi satu.
  text = text.replace(/\n{3,}/g, '\n\n');

  return text.trim();
}

// ---------------------------------------------------------------------------
// HTML → Markdown
// ---------------------------------------------------------------------------

/** Escape karakter markdown agar teks harfiah tidak berubah makna. */
function escapeMd(text: string): string {
  return text.replace(/([\\`*_~[\]])/g, '\\$1');
}

/** Membaca URL dari atribut, menolak skema berbahaya. */
function attrUrl(el: Element, name: string): string {
  const raw = (el.getAttribute(name) ?? '').trim();
  return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(raw) ? raw : '';
}

/**
 * Mengubah cuplikan HTML papan klip menjadi markdown.
 *
 * Hanya berjalan di peramban (memakai DOMParser). Elemen yang tidak dikenal
 * ditelusuri isinya saja; `<script>`, `<style>`, dan sejenisnya dibuang total.
 */
export function htmlToMarkdown(html: string): string {
  if (typeof window === 'undefined' || !html.trim()) return '';

  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,iframe,object,embed,svg,head').forEach((el) => el.remove());

  const md = walkChildren(doc.body).replace(/\n{3,}/g, '\n\n').trim();
  return normalizeMarkdown(md);
}

function walkChildren(node: Node, ctx: WalkCtx = {}): string {
  let out = '';
  node.childNodes.forEach((child) => {
    out += walk(child, ctx);
  });
  return out;
}

interface WalkCtx {
  /** Indentasi untuk daftar bersarang. */
  indent?: string;
  /** Sedang berada di dalam sel tabel — cegah baris baru. */
  inTable?: boolean;
}

const BLOCK_TAGS = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'DIV', 'FIGCAPTION', 'FIGURE', 'FOOTER',
  'HEADER', 'MAIN', 'NAV', 'SECTION', 'DL', 'DD', 'DT',
]);

function walk(node: Node, ctx: WalkCtx): string {
  // — Teks.
  if (node.nodeType === 3) {
    const text = (node.textContent ?? '').replace(/\s+/g, ' ');
    return escapeMd(text);
  }
  if (node.nodeType !== 1) return '';

  const el = node as Element;
  const tag = el.tagName.toUpperCase();

  switch (tag) {
    case 'BR':
      return ctx.inTable ? ' ' : '\n';

    case 'HR':
      return '\n\n---\n\n';

    case 'H1':
    case 'H2':
    case 'H3':
    case 'H4':
    case 'H5':
    case 'H6': {
      const level = Math.min(Number(tag[1]), 4);
      const text = walkChildren(el, ctx).trim().replace(/\n+/g, ' ');
      return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : '';
    }

    case 'P': {
      const text = walkChildren(el, ctx).trim();
      return text ? `\n\n${text}\n\n` : '';
    }

    case 'STRONG':
    case 'B': {
      const text = walkChildren(el, ctx).trim();
      return text ? `**${text}**` : '';
    }

    case 'EM':
    case 'I': {
      const text = walkChildren(el, ctx).trim();
      return text ? `_${text}_` : '';
    }

    case 'S':
    case 'DEL':
    case 'STRIKE': {
      const text = walkChildren(el, ctx).trim();
      return text ? `~~${text}~~` : '';
    }

    case 'CODE': {
      // <code> di dalam <pre> ditangani oleh cabang PRE.
      if (el.parentElement?.tagName === 'PRE') return el.textContent ?? '';
      const text = (el.textContent ?? '').trim();
      return text ? `\`${text}\`` : '';
    }

    case 'PRE': {
      const text = (el.textContent ?? '').replace(/\n+$/, '');
      const lang = /language-([\w+-]+)/.exec(el.querySelector('code')?.className ?? '')?.[1] ?? '';
      return `\n\n\`\`\`${lang}\n${text}\n\`\`\`\n\n`;
    }

    case 'A': {
      const href = attrUrl(el, 'href');
      const text = walkChildren(el, ctx).trim();
      if (!text) return '';
      return href ? `[${text}](${href})` : text;
    }

    case 'IMG': {
      const src = attrUrl(el, 'src');
      if (!src) return '';
      const alt = (el.getAttribute('alt') ?? '').replace(/[[\]]/g, '');
      return `\n\n![${alt}](${src})\n\n`;
    }

    case 'BLOCKQUOTE': {
      const inner = walkChildren(el, ctx).trim();
      if (!inner) return '';
      const quoted = inner.split('\n').map((l) => `> ${l}`.trimEnd()).join('\n');
      return `\n\n${quoted}\n\n`;
    }

    case 'UL':
    case 'OL': {
      const ordered = tag === 'OL';
      const indent = ctx.indent ?? '';
      const items = Array.from(el.children).filter((c) => c.tagName === 'LI');
      const lines = items.map((li, idx) => {
        const marker = ordered ? `${idx + 1}. ` : '- ';
        const body = walkChildren(li, { ...ctx, indent: `${indent}  ` }).trim();
        const [head, ...rest] = body.split('\n');
        const tail = rest.filter(Boolean).map((l) => (l.startsWith(' ') ? l : `${indent}  ${l}`));
        return [`${indent}${marker}${head}`, ...tail].join('\n');
      });
      const block = lines.join('\n');
      return indent ? `\n${block}\n` : `\n\n${block}\n\n`;
    }

    case 'TABLE': {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (!rows.length) return '';
      const cellsOf = (tr: Element) =>
        Array.from(tr.querySelectorAll('th,td')).map((c) =>
          walkChildren(c, { ...ctx, inTable: true }).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim(),
        );
      const header = cellsOf(rows[0]);
      const body = rows.slice(1).map(cellsOf).filter((r) => r.some(Boolean));
      const sep = header.map(() => '---');
      const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
      return `\n\n${[line(header), line(sep), ...body.map(line)].join('\n')}\n\n`;
    }

    default:
      if (BLOCK_TAGS.has(tag)) {
        const inner = walkChildren(el, ctx).trim();
        return inner ? `\n\n${inner}\n\n` : '';
      }
      return walkChildren(el, ctx);
  }
}
