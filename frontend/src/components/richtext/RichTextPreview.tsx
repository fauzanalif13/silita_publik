// ============================================================================
// PRATINJAU ARTIKEL
// ----------------------------------------------------------------------------
// Merender markdown menjadi tampilan yang sama persis dengan website publik.
//
// Soal keamanan: `toHtml` meng-escape SELURUH teks penulis dan hanya
// menghasilkan tag dari daftar putihnya sendiri, sehingga tidak ada jalur bagi
// markup berbahaya untuk masuk. Ini bukan HTML dari luar — ini keluaran
// renderer kita sendiri.
// ============================================================================

import { useMemo } from 'react';
import { parseMarkdown, toHtml } from '../../lib/richtext';

export default function RichTextPreview({
  value,
  className = '',
  empty = 'Pratinjau akan muncul di sini begitu Anda mulai menulis.',
}: {
  value: string;
  className?: string;
  empty?: string;
}) {
  const html = useMemo(() => toHtml(parseMarkdown(value)), [value]);

  if (!value.trim()) {
    return (
      <div className={`text-sm text-[var(--color-text-secondary)] italic ${className}`}>{empty}</div>
    );
  }

  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
