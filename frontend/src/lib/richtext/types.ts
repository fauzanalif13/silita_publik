// ============================================================================
// RICH TEXT — TIPE DATA (AST)
// ----------------------------------------------------------------------------
// Modul ini mendefinisikan "bentuk antara" (Abstract Syntax Tree) hasil parsing
// tulisan berita. Alurnya:
//
//     Markdown (disimpan di DB)  →  parseMarkdown()  →  AST  →  renderer
//                                                              ├─ toHtml()      (pratinjau SILITA)
//                                                              └─ <ArticleBody> (website publik, JSX)
//
// Kenapa lewat AST dan bukan langsung string HTML?
//   1. AMAN — teks pengguna tidak pernah "menjadi" HTML tanpa di-escape dulu.
//      Tidak ada jalan bagi <script> milik penulis untuk lolos ke halaman.
//   2. MODULAR — mempercantik tampilan = mengganti renderer saja, parser dan
//      data yang tersimpan tidak perlu diubah sama sekali.
//   3. PORTABEL — file ini identik di SILITA (admin) dan website publik,
//      sehingga pratinjau admin dijamin sama dengan hasil terbit.
//
// PENTING: bila mengubah file ini, salin juga perubahannya ke
//   tamalanreakec_web/frontend/src/lib/richtext/types.ts
// ============================================================================

/** Nada warna untuk blok sorotan (callout). */
export type CalloutTone = 'info' | 'success' | 'warning' | 'danger' | 'note';

/** Perataan kolom tabel. */
export type TableAlign = 'left' | 'center' | 'right';

// ---------------------------------------------------------------------------
// Node sebaris (inline) — isi dari sebuah paragraf/judul/sel tabel.
// ---------------------------------------------------------------------------

export type InlineNode =
  /** Teks polos. `value` SELALU teks mentah (belum di-escape). */
  | { type: 'text'; value: string }
  /** Tebal — ditulis `*teks*` (gaya WhatsApp/AI) atau `**teks**`. */
  | { type: 'strong'; children: InlineNode[] }
  /** Miring — ditulis `_teks_`. */
  | { type: 'em'; children: InlineNode[] }
  /** Coret — ditulis `~teks~` atau `~~teks~~`. */
  | { type: 'strike'; children: InlineNode[] }
  /** Kode sebaris — ditulis `` `teks` ``. */
  | { type: 'code'; value: string }
  /** Tautan — `[label](url)` atau URL telanjang. */
  | { type: 'link'; href: string; children: InlineNode[] }
  /** Ganti baris paksa (baris tunggal di dalam satu paragraf). */
  | { type: 'break' };

// ---------------------------------------------------------------------------
// Node blok — potongan besar penyusun artikel.
// ---------------------------------------------------------------------------

export interface ListItem {
  /** Isi butir; boleh mengandung sub-daftar (blok `list` bersarang). */
  children: BlockNode[];
}

export type BlockNode =
  /** Judul bagian. `level` 1–4 mengikuti jumlah `#` yang ditulis penulis. */
  | { type: 'heading'; level: 1 | 2 | 3 | 4; children: InlineNode[] }
  /** Paragraf biasa. */
  | { type: 'paragraph'; children: InlineNode[] }
  /** Daftar berurutan (1. 2. 3.) atau berpoin (-). */
  | { type: 'list'; ordered: boolean; start: number; items: ListItem[] }
  /** Kutipan `>`. */
  | { type: 'quote'; children: BlockNode[] }
  /** Kotak sorotan berwarna — `> [!info] Judul opsional`. */
  | { type: 'callout'; tone: CalloutTone; title: string; children: BlockNode[] }
  /** Blok kode berpagar ```. */
  | { type: 'code'; lang: string; value: string }
  /** Garis pemisah `---`. */
  | { type: 'divider' }
  /** Tabel pipe markdown. */
  | {
      type: 'table';
      align: TableAlign[];
      header: InlineNode[][];
      rows: InlineNode[][][];
    }
  /** Gambar sisipan dengan keterangan — `![keterangan](url)` satu baris penuh. */
  | { type: 'image'; src: string; alt: string; caption: string };

