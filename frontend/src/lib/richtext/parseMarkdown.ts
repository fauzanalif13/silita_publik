// ============================================================================
// RICH TEXT — PARSER BLOK
// ----------------------------------------------------------------------------
// Mengubah teks markdown menjadi AST (lihat types.ts).
//
// Blok yang didukung:
//     # Judul            → heading (1–4 tingkat)
//     paragraf biasa     → paragraph
//     - butir / 1. butir → list (boleh bersarang dengan indentasi 2 spasi)
//     > kutipan          → quote
//     > [!info] Judul    → callout (info | success | warning | danger | note)
//     ```kode```         → code
//     ---                → divider
//     | a | b |          → table
//     ![keterangan](url) → image (satu baris penuh)
//
// SIFAT PENTING — KOMPATIBEL MUNDUR:
// Berita lama yang ditulis sebagai teks polos tanpa penanda apa pun tetap
// terurai menjadi deretan paragraf persis seperti sebelumnya. Tidak ada
// migrasi basis data yang diperlukan.
//
// PENTING: file ini identik di SILITA dan website publik.
// ============================================================================

import type { BlockNode, CalloutTone, ListItem, TableAlign } from './types';
import { parseInline, safeUrl } from './parseInline';

// --- Pengenal baris ---------------------------------------------------------

const RE_HEADING = /^(#{1,6})\s*(.+?)\s*#*$/;
const RE_DIVIDER = /^\s*([-*_])\s*(?:\1\s*){2,}$/;
const RE_FENCE = /^\s*(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const RE_BULLET = /^(\s*)(?:[-*+•·‣▪]|–)\s+(.*)$/;
const RE_ORDERED = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
const RE_QUOTE = /^\s{0,3}>\s?(.*)$/;
const RE_CALLOUT = /^\[!(\w+)\]\s*(.*)$/;
const RE_IMAGE_LINE = /^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)+\|?\s*$/;

/** Alias nada callout agar toleran terhadap penulisan bebas. */
const TONE_ALIAS: Record<string, CalloutTone> = {
  info: 'info',
  informasi: 'info',
  tip: 'info',
  catatan: 'note',
  note: 'note',
  penting: 'warning',
  warning: 'warning',
  peringatan: 'warning',
  perhatian: 'warning',
  caution: 'warning',
  sukses: 'success',
  success: 'success',
  berhasil: 'success',
  tips: 'success',
  bahaya: 'danger',
  danger: 'danger',
  error: 'danger',
  penting_sekali: 'danger',
};

/** Judul bawaan tiap nada bila penulis tidak menuliskannya. */
export const CALLOUT_DEFAULT_TITLE: Record<CalloutTone, string> = {
  info: 'Informasi',
  success: 'Berhasil',
  warning: 'Perhatian',
  danger: 'Penting',
  note: 'Catatan',
};

function toTone(raw: string): CalloutTone {
  return TONE_ALIAS[raw.trim().toLowerCase()] ?? 'info';
}

/** Lebar indentasi sebuah baris (tab dihitung 4 spasi). */
function indentOf(line: string): number {
  const m = /^[\t ]*/.exec(line)?.[0] ?? '';
  return m.replace(/\t/g, '    ').length;
}

/** Apakah baris ini memulai blok baru? Dipakai untuk mengakhiri paragraf. */
function startsNewBlock(line: string): boolean {
  if (!line.trim()) return true;
  return (
    RE_HEADING.test(line) ||
    RE_DIVIDER.test(line) ||
    RE_FENCE.test(line) ||
    RE_BULLET.test(line) ||
    RE_ORDERED.test(line) ||
    RE_QUOTE.test(line) ||
    RE_IMAGE_LINE.test(line)
  );
}

// --- Parser utama -----------------------------------------------------------

/**
 * Mengurai markdown menjadi AST.
 * Selalu mengembalikan array (kosong bila masukan kosong) — tidak pernah null.
 */
export function parseMarkdown(source: string): BlockNode[] {
  if (!source) return [];
  const lines = source.replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
  return parseLines(lines);
}

function parseLines(lines: string[]): BlockNode[] {
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // — Baris kosong.
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // — Blok kode berpagar.
    const fence = RE_FENCE.exec(line);
    if (fence) {
      const marker = fence[1][0];
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !new RegExp(`^\\s*${marker}{3,}\\s*$`).test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // lewati pagar penutup
      blocks.push({ type: 'code', lang: fence[2] ?? '', value: body.join('\n') });
      continue;
    }

    // — Garis pemisah.
    if (RE_DIVIDER.test(line)) {
      blocks.push({ type: 'divider' });
      i += 1;
      continue;
    }

    // — Judul.
    const heading = RE_HEADING.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length, 4) as 1 | 2 | 3 | 4;
      blocks.push({ type: 'heading', level, children: parseInline(heading[2]) });
      i += 1;
      continue;
    }

    // — Gambar sisipan satu baris penuh.
    const image = RE_IMAGE_LINE.exec(line);
    if (image) {
      const src = safeUrl(image[2]);
      if (src) {
        blocks.push({ type: 'image', src, alt: image[1], caption: image[3] ?? image[1] });
        i += 1;
        continue;
      }
    }

    // — Kutipan / kotak sorotan.
    if (RE_QUOTE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) {
        inner.push(RE_QUOTE.exec(lines[i])![1]);
        i += 1;
      }
      // Baris pertama berupa "[!info] Judul" menjadikannya kotak sorotan.
      const marker = RE_CALLOUT.exec(inner[0] ?? '');
      if (marker) {
        const tone = toTone(marker[1]);
        const title = marker[2].trim() || CALLOUT_DEFAULT_TITLE[tone];
        blocks.push({ type: 'callout', tone, title, children: parseLines(inner.slice(1)) });
      } else {
        blocks.push({ type: 'quote', children: parseLines(inner) });
      }
      continue;
    }

    // — Tabel: baris berisi "|" yang diikuti baris pemisah.
    if (line.includes('|') && RE_TABLE_SEP.test(lines[i + 1] ?? '')) {
      const header = splitRow(line);
      const align = parseAlign(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push({
        type: 'table',
        align,
        header: header.map(parseInline),
        rows: rows.map((r) => r.map(parseInline)),
      });
      continue;
    }

    // — Daftar (berpoin / bernomor).
    if (RE_BULLET.test(line) || RE_ORDERED.test(line)) {
      const { block, next } = parseList(lines, i);
      blocks.push(block);
      i = next;
      continue;
    }

    // — Paragraf: kumpulkan sampai baris kosong atau awal blok lain.
    const para: string[] = [line.trim()];
    i += 1;
    while (i < lines.length && !startsNewBlock(lines[i])) {
      para.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', children: parseInline(para.join('\n')) });
  }

  return blocks;
}

// --- Daftar -----------------------------------------------------------------

/**
 * Mengurai satu daftar mulai dari baris `start`.
 * Butir dengan indentasi lebih dalam menjadi sub-daftar (rekursif).
 */
function parseList(lines: string[], start: number): { block: BlockNode; next: number } {
  const first = RE_ORDERED.exec(lines[start]) ?? RE_BULLET.exec(lines[start])!;
  const ordered = RE_ORDERED.test(lines[start]);
  const baseIndent = indentOf(lines[start]);
  const startNumber = ordered ? Number((first as RegExpExecArray)[2]) || 1 : 1;

  const items: ListItem[] = [];
  let i = start;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // Satu baris kosong di tengah daftar masih dianggap bagian daftar bila
      // baris berikutnya tetap butir dengan indentasi yang sama/lebih dalam.
      const next = lines[i + 1] ?? '';
      const stillList = (RE_BULLET.test(next) || RE_ORDERED.test(next)) && indentOf(next) >= baseIndent;
      if (!stillList) break;
      i += 1;
      continue;
    }

    const bullet = RE_BULLET.exec(line);
    const numbered = RE_ORDERED.exec(line);
    if (!bullet && !numbered) break;

    const indent = indentOf(line);
    if (indent < baseIndent) break;

    // Butir lebih dalam → sub-daftar milik butir terakhir.
    if (indent > baseIndent && items.length > 0) {
      const sub = parseList(lines, i);
      items[items.length - 1].children.push(sub.block);
      i = sub.next;
      continue;
    }

    // Tipe daftar berubah pada level yang sama → daftar baru.
    if (!!numbered !== ordered) break;

    const text = numbered ? numbered[3] : bullet![2];
    const children: BlockNode[] = [{ type: 'paragraph', children: parseInline(text) }];
    i += 1;

    // Baris lanjutan butir (indentasi lebih dalam, bukan butir baru).
    const cont: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !RE_BULLET.test(lines[i]) &&
      !RE_ORDERED.test(lines[i]) &&
      indentOf(lines[i]) > baseIndent
    ) {
      cont.push(lines[i].trim());
      i += 1;
    }
    if (cont.length) {
      const para = children[0] as Extract<BlockNode, { type: 'paragraph' }>;
      para.children = parseInline([text, ...cont].join('\n'));
    }

    items.push({ children });
  }

  return { block: { type: 'list', ordered, start: startNumber, items }, next: i };
}

// --- Tabel ------------------------------------------------------------------

/** Memecah "| a | b |" menjadi ["a", "b"], menghormati escape `\|`. */
function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let buf = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      buf += '|';
      i += 1;
      continue;
    }
    if (trimmed[i] === '|') {
      cells.push(buf.trim());
      buf = '';
      continue;
    }
    buf += trimmed[i];
  }
  cells.push(buf.trim());
  return cells;
}

/** Membaca perataan kolom dari baris pemisah (`:---`, `:---:`, `---:`). */
function parseAlign(line: string): TableAlign[] {
  return splitRow(line).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}
