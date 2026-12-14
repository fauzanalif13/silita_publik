// ============================================================================
// EDITOR — DAFTAR PERINTAH (modular)
// ----------------------------------------------------------------------------
// Setiap tombol toolbar & pintasan papan ketik adalah satu objek `EditorCommand`
// di dalam array `EDITOR_COMMANDS`. Perintah bersifat MURNI: ia menerima isi
// teks + posisi kursor, lalu mengembalikan satu operasi penyuntingan (EditOp).
// Komponen editor yang menerapkannya.
//
// MENAMBAH TOMBOL BARU = tambahkan satu objek di array paling bawah. Tidak ada
// berkas lain yang perlu diubah (toolbar merender otomatis dari daftar ini).
// ============================================================================

/** Satu operasi penyuntingan pada textarea. */
export interface EditOp {
  /** Rentang karakter yang diganti. */
  from: number;
  to: number;
  /** Teks pengganti. */
  text: string;
  /** Seleksi setelah edit, RELATIF terhadap awal `text`. */
  selectStart?: number;
  selectEnd?: number;
}

export type CommandGroup = 'format' | 'block' | 'insert';

export interface EditorCommand {
  id: string;
  /** Nama tombol (tooltip). */
  label: string;
  /** Penjelasan singkat + contoh penulisan. */
  hint: string;
  /** Kunci ikon — dipetakan ke SVG di `icons.tsx`. */
  icon: string;
  /** Label teks ringkas bila ikon tidak tersedia (mis. "H1"). */
  text?: string;
  group: CommandGroup;
  /** Pintasan, mis. "mod+b" (mod = Ctrl di Windows, ⌘ di Mac). */
  shortcut?: string;
  /**
   * Menghitung operasi. `arg` diisi untuk perintah yang butuh masukan
   * tambahan (URL tautan, sumber gambar).
   */
  run: (value: string, start: number, end: number, arg?: string) => EditOp | null;
  /** Perintah yang memerlukan dialog masukan sebelum dijalankan. */
  prompt?: 'link' | 'image';
}

// --- Utilitas posisi baris --------------------------------------------------

/** Indeks awal baris yang memuat posisi `pos`. */
function lineStart(value: string, pos: number): number {
  return value.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
}

/** Indeks akhir baris (sebelum "\n") yang memuat posisi `pos`. */
function lineEnd(value: string, pos: number): number {
  const idx = value.indexOf('\n', pos);
  return idx === -1 ? value.length : idx;
}

/** Rentang seluruh baris yang tersentuh seleksi. */
function selectedLines(value: string, start: number, end: number) {
  const from = lineStart(value, start);
  const to = lineEnd(value, end);
  return { from, to, lines: value.slice(from, to).split('\n') };
}

// --- Pabrik perintah --------------------------------------------------------

/**
 * Membungkus/melepas penanda di sekeliling seleksi (tebal, miring, dst).
 * Bila belum ada teks terpilih, menyisipkan penanda dan menaruh kursor
 * di tengahnya dengan teks contoh yang langsung tersorot.
 */
function wrap(marker: string, placeholder: string) {
  return (value: string, start: number, end: number): EditOp => {
    const selected = value.slice(start, end);
    const len = marker.length;

    // Sudah terbungkus → lepas.
    const outside =
      value.slice(Math.max(0, start - len), start) === marker && value.slice(end, end + len) === marker;
    if (outside) {
      return { from: start - len, to: end + len, text: selected, selectStart: 0, selectEnd: selected.length };
    }
    if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length > len * 2) {
      const inner = selected.slice(len, -len);
      return { from: start, to: end, text: inner, selectStart: 0, selectEnd: inner.length };
    }

    const body = selected || placeholder;
    return {
      from: start,
      to: end,
      text: `${marker}${body}${marker}`,
      selectStart: len,
      selectEnd: len + body.length,
    };
  };
}

/**
 * Menambah/menghapus awalan pada tiap baris terpilih (judul, daftar, kutipan).
 * Menekan tombol yang sama dua kali akan mengembalikan baris ke paragraf biasa.
 * `numbered` membuat penomoran berurutan otomatis.
 */
function linePrefix(prefix: string, opts: { numbered?: boolean; exclusive?: RegExp } = {}) {
  const exclusive = opts.exclusive ?? /^(\s*)(#{1,6}\s+|[-*+]\s+|\d{1,3}[.)]\s+|>\s?)?/;
  return (value: string, start: number, end: number): EditOp => {
    const { from, to, lines } = selectedLines(value, start, end);
    const already = lines.every((l) => {
      const stripped = l.replace(/^\s*/, '');
      return opts.numbered ? /^\d{1,3}[.)]\s+/.test(stripped) : stripped.startsWith(prefix);
    });

    const next = lines.map((line, idx) => {
      const indent = /^\s*/.exec(line)?.[0] ?? '';
      const body = line.slice(indent.length).replace(exclusive, '');
      if (already) return `${indent}${body}`;
      const mark = opts.numbered ? `${idx + 1}. ` : prefix;
      return `${indent}${mark}${body}`;
    });

    const text = next.join('\n');
    return { from, to, text, selectStart: 0, selectEnd: text.length };
  };
}

/** Menyisipkan blok utuh pada baris baru setelah posisi kursor. */
function insertBlock(build: (selected: string) => { text: string; selectStart?: number; selectEnd?: number }) {
  return (value: string, start: number, end: number): EditOp => {
    const selected = value.slice(start, end);
    const { text, selectStart, selectEnd } = build(selected);

    // Pastikan blok berdiri sendiri: beri baris kosong sebelum/sesudah.
    const before = value.slice(0, start);
    const after = value.slice(end);
    const lead = before && !/\n\n$/.test(before) ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const trail = after && !/^\n\n/.test(after) ? (after.startsWith('\n') ? '\n' : '\n\n') : '';

    return {
      from: start,
      to: end,
      text: `${lead}${text}${trail}`,
      selectStart: lead.length + (selectStart ?? 0),
      selectEnd: lead.length + (selectEnd ?? text.length),
    };
  };
}

// --- Daftar perintah --------------------------------------------------------

export const EDITOR_COMMANDS: EditorCommand[] = [
  // — Format sebaris ————————————————————————————————
  {
    id: 'bold',
    label: 'Tebal',
    hint: 'Tulis *teks* untuk menebalkan.',
    icon: 'bold',
    group: 'format',
    shortcut: 'mod+b',
    run: wrap('*', 'teks tebal'),
  },
  {
    id: 'italic',
    label: 'Miring',
    hint: 'Tulis _teks_ untuk memiringkan.',
    icon: 'italic',
    group: 'format',
    shortcut: 'mod+i',
    run: wrap('_', 'teks miring'),
  },
  {
    id: 'strike',
    label: 'Coret',
    hint: 'Tulis ~teks~ untuk mencoret.',
    icon: 'strike',
    group: 'format',
    shortcut: 'mod+shift+x',
    run: wrap('~~', 'teks dicoret'),
  },
  {
    id: 'inlineCode',
    label: 'Kode',
    hint: 'Tulis `teks` untuk gaya kode/nomor surat.',
    icon: 'code',
    group: 'format',
    shortcut: 'mod+e',
    run: wrap('`', 'kode'),
  },

  // — Blok ————————————————————————————————————————
  {
    id: 'h1',
    label: 'Judul besar',
    hint: 'Awali baris dengan # untuk judul besar.',
    icon: 'text',
    text: 'H1',
    group: 'block',
    shortcut: 'mod+1',
    run: linePrefix('# '),
  },
  {
    id: 'h2',
    label: 'Judul sedang',
    hint: 'Awali baris dengan ## untuk sub-judul.',
    icon: 'text',
    text: 'H2',
    group: 'block',
    shortcut: 'mod+2',
    run: linePrefix('## '),
  },
  {
    id: 'h3',
    label: 'Judul kecil',
    hint: 'Awali baris dengan ### untuk judul kecil.',
    icon: 'text',
    text: 'H3',
    group: 'block',
    shortcut: 'mod+3',
    run: linePrefix('### '),
  },
  {
    id: 'bullet',
    label: 'Daftar berpoin',
    hint: 'Awali baris dengan "- " untuk butir.',
    icon: 'bullet',
    group: 'block',
    shortcut: 'mod+shift+8',
    run: linePrefix('- '),
  },
  {
    id: 'ordered',
    label: 'Daftar bernomor',
    hint: 'Awali baris dengan "1. " untuk penomoran.',
    icon: 'ordered',
    group: 'block',
    shortcut: 'mod+shift+7',
    run: linePrefix('1. ', { numbered: true }),
  },
  {
    id: 'quote',
    label: 'Kutipan',
    hint: 'Awali baris dengan "> " untuk kutipan.',
    icon: 'quote',
    group: 'block',
    shortcut: 'mod+shift+9',
    run: linePrefix('> '),
  },

  // — Sisipan ——————————————————————————————————————
  {
    id: 'link',
    label: 'Tautan',
    hint: 'Format: [label](https://alamat)',
    icon: 'link',
    group: 'insert',
    shortcut: 'mod+k',
    prompt: 'link',
    run: (value, start, end, arg) => {
      const selected = value.slice(start, end);
      const href = (arg ?? '').trim() || 'https://';
      const label = selected || 'teks tautan';
      return {
        from: start,
        to: end,
        text: `[${label}](${href})`,
        selectStart: selected ? label.length + 3 : 1,
        selectEnd: selected ? label.length + 3 + href.length : 1 + label.length,
      };
    },
  },
  {
    id: 'image',
    label: 'Sisipkan gambar',
    hint: 'Format: ![keterangan](alamat-gambar)',
    icon: 'image',
    group: 'insert',
    prompt: 'image',
    run: (value, start, end, arg) =>
      insertBlock((selected) => {
        const caption = selected || 'Keterangan gambar';
        const text = `![${caption}](${(arg ?? '').trim()})`;
        return { text, selectStart: 2, selectEnd: 2 + caption.length };
      })(value, start, end),
  },
  {
    id: 'callout',
    label: 'Kotak sorotan',
    hint: 'Format: > [!info] Judul — nada: info, sukses, perhatian, penting, catatan.',
    icon: 'callout',
    group: 'insert',
    run: (value, start, end) =>
      insertBlock((selected) => {
        const body = selected || 'Tulis isi sorotan di sini.';
        const text = `> [!info] Informasi\n> ${body.split('\n').join('\n> ')}`;
        return { text, selectStart: 11, selectEnd: 21 };
      })(value, start, end),
  },
  {
    id: 'table',
    label: 'Tabel',
    hint: 'Tabel pipe: | Kolom | Kolom |',
    icon: 'table',
    group: 'insert',
    run: (value, start, end) =>
      insertBlock(() => {
        const text = ['| Kolom 1 | Kolom 2 |', '| --- | --- |', '| Isi | Isi |', '| Isi | Isi |'].join('\n');
        return { text, selectStart: 2, selectEnd: 10 };
      })(value, start, end),
  },
  {
    id: 'divider',
    label: 'Garis pemisah',
    hint: 'Tulis --- pada baris sendiri.',
    icon: 'divider',
    group: 'insert',
    run: (value, start, end) => insertBlock(() => ({ text: '---' }))(value, start, end),
  },
];

/** Cari perintah yang cocok dengan kombinasi tombol yang ditekan. */
export function findCommandByShortcut(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): EditorCommand | undefined {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return undefined;
  const key = e.key.toLowerCase();
  return EDITOR_COMMANDS.find((cmd) => {
    if (!cmd.shortcut) return false;
    const parts = cmd.shortcut.split('+');
    const needShift = parts.includes('shift');
    if (needShift !== e.shiftKey) return false;
    return parts[parts.length - 1] === key;
  });
}

// --- Perilaku pintar saat mengetik -----------------------------------------

/**
 * Menekan Enter di dalam daftar akan meneruskan penanda ke baris berikutnya
 * (dan menghapusnya bila butir dibiarkan kosong) — seperti aplikasi catatan.
 * Mengembalikan null bila baris saat ini bukan bagian daftar/kutipan.
 */
export function continueListOnEnter(value: string, pos: number): EditOp | null {
  const from = lineStart(value, pos);
  const line = value.slice(from, pos);
  const m = /^(\s*)(?:([-*+])\s+|(\d{1,3})([.)])\s+|(>)\s?)(.*)$/.exec(line);
  if (!m) return null;

  const [, indent, bullet, num, numSep, quote, body] = m;

  // Butir kosong → keluar dari daftar.
  if (!body.trim()) {
    return { from, to: pos, text: '', selectStart: 0, selectEnd: 0 };
  }

  let marker = '';
  if (bullet) marker = `${bullet} `;
  else if (num) marker = `${Number(num) + 1}${numSep} `;
  else if (quote) marker = '> ';

  const text = `\n${indent}${marker}`;
  return { from: pos, to: pos, text, selectStart: text.length, selectEnd: text.length };
}

/** Tab / Shift+Tab menambah-kurangi indentasi baris terpilih. */
export function indentLines(value: string, start: number, end: number, outdent: boolean): EditOp {
  const { from, to, lines } = selectedLines(value, start, end);
  const next = lines.map((l) => (outdent ? l.replace(/^ {1,2}|^\t/, '') : `  ${l}`));
  const text = next.join('\n');
  return { from, to, text, selectStart: 0, selectEnd: text.length };
}
