// ============================================================================
// RICH TEXT — RENDERER HTML (untuk PRATINJAU di SILITA)
// ----------------------------------------------------------------------------
// AST → string HTML. Seluruh teks penulis di-escape, dan hanya tag/kelas dari
// daftar putih di bawah yang bisa dihasilkan. Karena itu keluarannya aman
// dipasang lewat dangerouslySetInnerHTML.
//
// Kelas Tailwind di sini SENGAJA dibuat semirip mungkin dengan komponen
// <ArticleBody> di website publik, supaya "apa yang admin lihat = apa yang
// warga lihat".
//
// MEMPERCANTIK TAMPILAN: cukup ubah objek `theme` di bawah — parser, editor,
// dan data tersimpan tidak perlu disentuh.
// ============================================================================

import type { BlockNode, CalloutTone, InlineNode, TableAlign } from './types';

/**
 * Kelas perataan ditulis lengkap (bukan `text-${align}`) karena Tailwind
 * memindai kode sebagai teks — kelas yang dirangkai saat runtime tidak ikut
 * dibangkitkan ke CSS akhir.
 */
const ALIGN_CLASS: Record<TableAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

/** Escape HTML — satu-satunya gerbang teks penulis menuju markup. */
function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Tingkat judul markdown → tag HTML. `#` menjadi h2 karena h1 dipakai judul berita. */
const HEADING_TAG: Record<number, string> = { 1: 'h2', 2: 'h3', 3: 'h4', 4: 'h5' };

/** Satu-satunya tempat gaya visual didefinisikan. */
export const theme = {
  root: 'rt-content text-[var(--color-text-primary)] leading-[1.85]',
  heading: {
    1: 'text-2xl sm:text-3xl font-extrabold text-[var(--color-primary)] tracking-tight mt-10 mb-4 scroll-mt-24',
    2: 'text-xl sm:text-2xl font-bold text-[var(--color-primary)] tracking-tight mt-8 mb-3 scroll-mt-24',
    3: 'text-lg sm:text-xl font-bold text-[var(--color-text-primary)] mt-6 mb-2 scroll-mt-24',
    4: 'text-base font-bold uppercase tracking-wide text-[var(--color-text-secondary)] mt-6 mb-2 scroll-mt-24',
  } as Record<number, string>,
  paragraph: 'my-5 text-[1.0625rem] leading-[1.85]',
  strong: 'font-bold text-[var(--color-text-primary)]',
  em: 'italic',
  strike: 'line-through opacity-70',
  code: 'px-1.5 py-0.5 rounded-md bg-[var(--color-surface-alt)] border border-[var(--color-border)] font-mono text-[0.9em]',
  link: 'font-medium text-[var(--color-primary)] underline decoration-[var(--color-secondary)] decoration-2 underline-offset-2 hover:text-[var(--color-secondary-dark)] transition-colors',
  ul: 'my-5 space-y-2 list-disc pl-6 marker:text-[var(--color-secondary)]',
  ol: 'my-5 space-y-2 list-decimal pl-6 marker:font-semibold marker:text-[var(--color-primary)]',
  li: 'pl-1 leading-[1.8]',
  quote:
    'my-6 border-l-4 border-[var(--color-secondary)] bg-[var(--color-secondary-subtle)]/40 rounded-r-xl px-5 py-3 italic text-[var(--color-text-primary)]/90',
  codeBlock:
    'my-6 overflow-x-auto rounded-xl bg-slate-900 text-slate-100 p-4 text-sm font-mono leading-relaxed',
  divider: 'my-10 border-0 h-px bg-gradient-to-r from-transparent via-[var(--color-border)] to-transparent',
  tableWrap: 'my-6 overflow-x-auto rounded-xl border border-[var(--color-border)]',
  table: 'w-full text-sm border-collapse',
  th: 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-semibold px-4 py-2.5 border-b border-[var(--color-border)]',
  td: 'px-4 py-2.5 border-b border-[var(--color-border)] align-top',
  figure: 'my-8',
  img: 'w-full rounded-2xl border border-[var(--color-border)] shadow-sm',
  figcaption: 'mt-2 text-center text-sm text-[var(--color-text-secondary)] italic',
};

/** Palet kotak sorotan. Tambah/ubah nada cukup di sini. */
export const calloutTheme: Record<CalloutTone, { box: string; title: string; icon: string }> = {
  info: {
    box: 'border-blue-200 bg-blue-50/70',
    title: 'text-blue-800',
    icon: 'M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z',
  },
  success: {
    box: 'border-emerald-200 bg-emerald-50/70',
    title: 'text-emerald-800',
    icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  warning: {
    box: 'border-amber-200 bg-amber-50/70',
    title: 'text-amber-800',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z',
  },
  danger: {
    box: 'border-red-200 bg-red-50/70',
    title: 'text-red-800',
    icon: 'M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z',
  },
  note: {
    box: 'border-slate-200 bg-slate-50',
    title: 'text-slate-700',
    icon: 'M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z',
  },
};

// --- Inline -----------------------------------------------------------------

function inlineToHtml(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
          return esc(n.value);
        case 'strong':
          return `<strong class="${theme.strong}">${inlineToHtml(n.children)}</strong>`;
        case 'em':
          return `<em class="${theme.em}">${inlineToHtml(n.children)}</em>`;
        case 'strike':
          return `<s class="${theme.strike}">${inlineToHtml(n.children)}</s>`;
        case 'code':
          return `<code class="${theme.code}">${esc(n.value)}</code>`;
        case 'link':
          return `<a class="${theme.link}" href="${esc(n.href)}" target="_blank" rel="noopener noreferrer nofollow">${inlineToHtml(n.children)}</a>`;
        case 'break':
          return '<br />';
        default:
          return '';
      }
    })
    .join('');
}

// --- Blok -------------------------------------------------------------------

function blockToHtml(block: BlockNode): string {
  switch (block.type) {
    case 'heading': {
      const tag = HEADING_TAG[block.level] ?? 'h4';
      return `<${tag} class="${theme.heading[block.level]}">${inlineToHtml(block.children)}</${tag}>`;
    }

    case 'paragraph': {
      const html = inlineToHtml(block.children);
      return html ? `<p class="${theme.paragraph}">${html}</p>` : '';
    }

    case 'list': {
      const items = block.items
        .map((it) => `<li class="${theme.li}">${blocksToHtml(it.children, true)}</li>`)
        .join('');
      return block.ordered
        ? `<ol class="${theme.ol}" start="${block.start}">${items}</ol>`
        : `<ul class="${theme.ul}">${items}</ul>`;
    }

    case 'quote':
      return `<blockquote class="${theme.quote}">${blocksToHtml(block.children, true)}</blockquote>`;

    case 'callout': {
      const t = calloutTheme[block.tone];
      return `<div class="my-6 rounded-2xl border px-5 py-4 ${t.box}">
        <div class="flex items-center gap-2 mb-1.5 font-bold ${t.title}">
          <svg class="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="${t.icon}" /></svg>
          <span>${esc(block.title)}</span>
        </div>
        <div class="text-sm leading-relaxed text-[var(--color-text-primary)]/90">${blocksToHtml(block.children, true)}</div>
      </div>`;
    }

    case 'code':
      return `<pre class="${theme.codeBlock}"><code>${esc(block.value)}</code></pre>`;

    case 'divider':
      return `<hr class="${theme.divider}" />`;

    case 'table': {
      const align = (i: number) => ALIGN_CLASS[block.align[i] ?? 'left'];
      const head = block.header
        .map((c, i) => `<th class="${theme.th} ${align(i)}">${inlineToHtml(c)}</th>`)
        .join('');
      const body = block.rows
        .map(
          (row) =>
            `<tr class="odd:bg-[var(--color-background)] even:bg-[var(--color-surface)]">${row
              .map((c, i) => `<td class="${theme.td} ${align(i)}">${inlineToHtml(c)}</td>`)
              .join('')}</tr>`,
        )
        .join('');
      return `<div class="${theme.tableWrap}"><table class="${theme.table}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    }

    case 'image': {
      const caption = block.caption
        ? `<figcaption class="${theme.figcaption}">${esc(block.caption)}</figcaption>`
        : '';
      return `<figure class="${theme.figure}"><img class="${theme.img}" src="${esc(block.src)}" alt="${esc(block.alt)}" loading="lazy" />${caption}</figure>`;
    }

    default:
      return '';
  }
}

/** `tight` = paragraf pertama tanpa margin (dipakai di dalam butir daftar). */
function blocksToHtml(blocks: BlockNode[], tight = false): string {
  const html = blocks.map(blockToHtml).join('');
  return tight ? html.replace(`class="${theme.paragraph}"`, 'class="my-0 leading-[1.8]"') : html;
}

/** AST → HTML lengkap. */
export function toHtml(blocks: BlockNode[]): string {
  return `<div class="${theme.root}">${blocksToHtml(blocks)}</div>`;
}
