// ============================================================================
// RICH TEXT — TURUNAN TEKS POLOS
// ----------------------------------------------------------------------------
// Dipakai untuk: hitung kata di editor, estimasi waktu baca, dan tombol
// "Buat ringkasan otomatis" pada form berita.
//
// PENTING: file ini identik di SILITA dan website publik.
// ============================================================================

import type { BlockNode } from './types';
import { inlineToPlainText } from './parseInline';
import { parseMarkdown } from './parseMarkdown';

/** AST → teks polos, satu blok per baris. */
export function toPlainText(blocks: BlockNode[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
        case 'paragraph':
          return inlineToPlainText(b.children);
        case 'list':
          return b.items.map((it) => toPlainText(it.children)).join('\n');
        case 'quote':
        case 'callout':
          return toPlainText(b.children);
        case 'code':
          return b.value;
        case 'table':
          return [b.header, ...b.rows]
            .map((row) => row.map(inlineToPlainText).join(' '))
            .join('\n');
        case 'image':
          return b.caption;
        default:
          return '';
      }
    })
    .filter(Boolean)
    .join('\n');
}

/** Jumlah kata pada markdown (penanda tidak ikut dihitung). */
export function countWords(markdown: string): number {
  const text = toPlainText(parseMarkdown(markdown)).trim();
  return text ? text.split(/\s+/).length : 0;
}

/** Perkiraan waktu baca dalam menit (≈200 kata/menit). */
export function readingMinutes(markdown: string): number {
  return Math.max(1, Math.round(countWords(markdown) / 200));
}

/**
 * Ringkasan otomatis: mengambil paragraf berarti pertama dan memotongnya di
 * batas kata terdekat sebelum `maxChars`.
 */
export function buildSummary(markdown: string, maxChars = 200): string {
  const blocks = parseMarkdown(markdown);
  const first = blocks.find((b) => b.type === 'paragraph');
  const source = first ? inlineToPlainText(first.children) : toPlainText(blocks);
  const text = source.replace(/\s+/g, ' ').trim();
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 60 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:]$/, '')}…`;
}
