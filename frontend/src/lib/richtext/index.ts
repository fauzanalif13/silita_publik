// ============================================================================
// RICH TEXT — PINTU MASUK MODUL
// ----------------------------------------------------------------------------
// Semua fitur teks kaya untuk penulisan berita berkumpul di sini. Cukup:
//
//     import { parseMarkdown, toHtml, normalizeMarkdown } from '../lib/richtext';
//
// Peta berkas:
//   types.ts        — bentuk data (AST)
//   parseInline.ts  — penanda sebaris: *tebal*, _miring_, `kode`, [tautan]()
//   parseMarkdown.ts— penanda blok: # judul, daftar, kutipan, tabel, sorotan
//   normalize.ts    — pembersih tempelan dari AI/Word/web (teks & HTML)
//   toHtml.ts       — AST → HTML bergaya (pratinjau admin)
//   summarize.ts    — AST → teks polos (ringkasan otomatis, hitung kata)
// ============================================================================

export * from './types';
export { parseInline, inlineToPlainText, safeUrl } from './parseInline';
export { parseMarkdown, CALLOUT_DEFAULT_TITLE } from './parseMarkdown';
export { normalizeMarkdown, htmlToMarkdown } from './normalize';
export { toHtml, theme, calloutTheme } from './toHtml';
export { toPlainText, countWords, readingMinutes, buildSummary } from './summarize';
