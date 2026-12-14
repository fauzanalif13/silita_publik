// ============================================================================
// EDITOR TEKS KAYA (Markdown) — dipakai untuk isi berita
// ----------------------------------------------------------------------------
// Ciri utama:
//   • Toolbar lengkap (tebal, miring, judul, daftar, kutipan, tautan, gambar,
//     kotak sorotan, tabel, garis) — dibangkitkan otomatis dari commands.ts.
//   • Pintasan papan ketik: Ctrl/⌘+B, I, K, E, 1/2/3, Shift+7/8/9.
//   • Enter melanjutkan daftar; Tab menambah indentasi.
//   • TEMPEL PINTAR: menempel dari ChatGPT/Claude/Gemini, Word, atau halaman
//     web otomatis dirapikan jadi markdown (judul, tebal, daftar, tabel tetap
//     utuh). Ada tombol "Urungkan perapian" bila hasilnya tidak diinginkan.
//   • Tiga mode tampilan: Tulis / Terbagi / Pratinjau, plus layar penuh.
//   • Undo/redo bawaan peramban tetap berfungsi (memakai execCommand).
//
// Komponen ini SENGAJA bebas dependensi eksternal dan tidak terikat pada
// berita — bisa dipakai ulang untuk pengumuman, halaman statis, dsb.
// ============================================================================

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { countWords, htmlToMarkdown, normalizeMarkdown, readingMinutes } from '../../lib/richtext';
import {
  EDITOR_COMMANDS,
  continueListOnEnter,
  findCommandByShortcut,
  indentLines,
  type EditOp,
  type EditorCommand,
} from './commands';
import { ICONS } from './icons';
import RichTextPreview from './RichTextPreview';
import { Modal, PrimaryButton, SecondaryButton, inputClass } from '../ui';

type ViewMode = 'write' | 'split' | 'preview';

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Tinggi minimum area tulis (kelas Tailwind). */
  minHeight?: string;
  /** Galeri gambar berita — muncul sebagai pilihan cepat saat menyisipkan gambar. */
  images?: string[];
  /** Sembunyikan bilah bantuan penulisan. */
  hideHelp?: boolean;
  id?: string;
  required?: boolean;
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'Tulis isi berita di sini…',
  minHeight = 'min-h-[22rem]',
  images = [],
  hideHelp = false,
  id,
  required,
}: RichTextEditorProps) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState<ViewMode>('write');
  const [fullscreen, setFullscreen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  /** Perintah yang sedang menunggu masukan (tautan / gambar). */
  const [pending, setPending] = useState<EditorCommand | null>(null);
  const [promptValue, setPromptValue] = useState('');

  /** Info tempelan terakhir yang dirapikan — untuk tombol "Urungkan perapian". */
  const [lastPaste, setLastPaste] = useState<{ from: number; cleaned: string; raw: string } | null>(null);

  const words = useMemo(() => countWords(value), [value]);
  const minutes = useMemo(() => readingMinutes(value), [value]);

  // --- Penerapan operasi penyuntingan ---------------------------------------
  // Memakai execCommand('insertText') agar riwayat Undo/Redo bawaan peramban
  // tetap utuh — ini yang membuat Ctrl+Z terasa normal bagi penulis.
  const applyOp = useCallback(
    (op: EditOp) => {
      const el = taRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(op.from, op.to);

      let inserted = false;
      try {
        inserted = document.execCommand('insertText', false, op.text);
      } catch {
        inserted = false;
      }
      if (!inserted) {
        el.value = `${el.value.slice(0, op.from)}${op.text}${el.value.slice(op.to)}`;
      }

      const selStart = op.from + (op.selectStart ?? op.text.length);
      const selEnd = op.from + (op.selectEnd ?? op.selectStart ?? op.text.length);
      el.setSelectionRange(selStart, selEnd);
      onChange(el.value);
    },
    [onChange],
  );

  /** Menjalankan sebuah perintah toolbar/pintasan. */
  const runCommand = useCallback(
    (cmd: EditorCommand, arg?: string) => {
      const el = taRef.current;
      if (!el) return;
      if (cmd.prompt && arg === undefined) {
        setPromptValue(cmd.prompt === 'image' ? (images[0] ?? '') : 'https://');
        setPending(cmd);
        return;
      }
      const op = cmd.run(el.value, el.selectionStart, el.selectionEnd, arg);
      if (op) applyOp(op);
    },
    [applyOp, images],
  );

  // --- Papan ketik ----------------------------------------------------------
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;

    const cmd = findCommandByShortcut(e);
    if (cmd) {
      e.preventDefault();
      runCommand(cmd);
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      applyOp(indentLines(el.value, el.selectionStart, el.selectionEnd, e.shiftKey));
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey && el.selectionStart === el.selectionEnd) {
      const op = continueListOnEnter(el.value, el.selectionStart);
      if (op) {
        e.preventDefault();
        applyOp(op);
      }
    }
  };

  // --- Tempel pintar --------------------------------------------------------
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    if (!html && !plain) return;

    // Tempelan pendek satu baris dibiarkan apa adanya (mis. menyalin nama).
    const isSimple = !html && !plain.includes('\n');
    if (isSimple) return;

    const cleaned = html ? htmlToMarkdown(html) : normalizeMarkdown(plain);
    if (!cleaned) return;

    e.preventDefault();
    const from = el.selectionStart;
    applyOp({ from, to: el.selectionEnd, text: cleaned, selectStart: cleaned.length });

    // Tawarkan pengembalian hanya bila hasilnya memang berbeda dari aslinya.
    if (cleaned !== plain.trim()) setLastPaste({ from, cleaned, raw: plain });
  };

  const undoCleanup = () => {
    if (!lastPaste) return;
    applyOp({
      from: lastPaste.from,
      to: lastPaste.from + lastPaste.cleaned.length,
      text: lastPaste.raw,
      selectStart: lastPaste.raw.length,
    });
    setLastPaste(null);
  };

  // Sembunyikan pemberitahuan tempelan setelah beberapa detik.
  useEffect(() => {
    if (!lastPaste) return;
    const t = window.setTimeout(() => setLastPaste(null), 12000);
    return () => window.clearTimeout(t);
  }, [lastPaste]);

  // Escape keluar dari layar penuh.
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === 'Escape' && !pending) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [fullscreen, pending]);

  // --- Bagian tampilan ------------------------------------------------------
  const groups: Array<EditorCommand[]> = useMemo(() => {
    const byGroup = { format: [], block: [], insert: [] } as Record<string, EditorCommand[]>;
    EDITOR_COMMANDS.forEach((c) => byGroup[c.group].push(c));
    return [byGroup.format, byGroup.block, byGroup.insert];
  }, []);

  const toolbarBtn =
    'inline-flex items-center justify-center h-8 min-w-8 px-1.5 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-primary-subtle)] hover:text-[var(--color-primary)] active:scale-95 transition cursor-pointer';

  const viewBtn = (mode: ViewMode, icon: string, label: string) => (
    <button
      key={mode}
      type="button"
      onClick={() => setView(mode)}
      title={label}
      aria-pressed={view === mode}
      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
        view === mode
          ? 'bg-[var(--color-primary)] text-white shadow-sm'
          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)]'
      }`}
    >
      {ICONS[icon]}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );

  const editor = (
    <div
      className={`rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] overflow-hidden ${
        fullscreen ? 'flex flex-col h-full' : ''
      }`}
    >
      {/* ── Toolbar ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1 px-2 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        {groups.map((group, gi) => (
          <div key={gi} className="flex items-center gap-0.5">
            {gi > 0 && <span className="w-px h-5 bg-[var(--color-border)] mx-1" />}
            {group.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => runCommand(cmd)}
                title={`${cmd.label}${cmd.shortcut ? ` (${prettyShortcut(cmd.shortcut)})` : ''} — ${cmd.hint}`}
                aria-label={cmd.label}
                className={toolbarBtn}
              >
                {cmd.text ? (
                  <span className="text-xs font-bold tracking-tight">{cmd.text}</span>
                ) : (
                  ICONS[cmd.icon]
                )}
              </button>
            ))}
          </div>
        ))}

        <div className="ml-auto flex items-center gap-1">
          {!hideHelp && (
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              title="Panduan penulisan"
              aria-label="Panduan penulisan"
              className={toolbarBtn}
            >
              {ICONS.help}
            </button>
          )}
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            title={fullscreen ? 'Keluar layar penuh (Esc)' : 'Layar penuh'}
            aria-label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            className={toolbarBtn}
          >
            {fullscreen ? ICONS.collapse : ICONS.expand}
          </button>
          <span className="w-px h-5 bg-[var(--color-border)] mx-1" />
          <div className="flex items-center gap-0.5 rounded-lg bg-[var(--color-background)] p-0.5 border border-[var(--color-border)]">
            {viewBtn('write', 'pencil', 'Tulis')}
            {viewBtn('split', 'split', 'Terbagi')}
            {viewBtn('preview', 'eye', 'Pratinjau')}
          </div>
        </div>
      </div>

      {/* ── Panduan singkat ─────────────────────────────────────────── */}
      {showHelp && !hideHelp && <HelpPanel onClose={() => setShowHelp(false)} />}

      {/* ── Pemberitahuan tempelan dirapikan ────────────────────────── */}
      {lastPaste && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-emerald-50 dark:bg-emerald-500/12 border-b border-emerald-200 dark:border-emerald-400/25 text-xs text-emerald-800 dark:text-emerald-200">
          <span className="font-medium">Tempelan dirapikan otomatis</span>
          <span className="text-emerald-700/80">
            judul, tebal, daftar, dan tabel dikenali sebagai format.
          </span>
          <button
            type="button"
            onClick={undoCleanup}
            className="ml-auto font-semibold underline underline-offset-2 hover:text-emerald-900 cursor-pointer"
          >
            Urungkan perapian
          </button>
        </div>
      )}

      {/* ── Area tulis & pratinjau ──────────────────────────────────── */}
      <div className={`grid ${view === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'} ${fullscreen ? 'flex-1 min-h-0' : ''}`}>
        {view !== 'preview' && (
          <textarea
            id={id}
            ref={taRef}
            value={value}
            required={required}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder={placeholder}
            spellCheck
            className={`w-full resize-y bg-transparent px-4 py-4 text-[0.95rem] leading-[1.8] text-[var(--color-text-primary)] outline-none font-mono placeholder:font-sans placeholder:text-[var(--color-text-secondary)] ${
              fullscreen ? 'h-full resize-none' : minHeight
            } ${view === 'split' ? 'lg:border-r border-[var(--color-border)]' : ''}`}
          />
        )}

        {view !== 'write' && (
          <div className={`px-5 py-4 overflow-y-auto bg-[var(--color-background)] ${fullscreen ? 'h-full' : minHeight}`}>
            <RichTextPreview value={value} />
          </div>
        )}
      </div>

      {/* ── Status bawah ───────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-secondary)]">
        <span>{words.toLocaleString('id-ID')} kata</span>
        <span>±{minutes} menit baca</span>
        <span className="hidden sm:inline">{value.length.toLocaleString('id-ID')} karakter</span>
        <span className="ml-auto hidden md:inline">
          Tempel langsung dari ChatGPT/Word — format ikut terbawa.
        </span>
      </div>
    </div>
  );

  return (
    <>
      {fullscreen ? (
        <div className="fixed inset-0 z-40 bg-[var(--color-surface)] p-3 sm:p-6 flex flex-col">
          <div className="mx-auto w-full max-w-6xl flex-1 min-h-0 flex flex-col">{editor}</div>
        </div>
      ) : (
        editor
      )}

      {/* Dialog masukan untuk tautan / gambar */}
      <Modal
        open={!!pending}
        title={pending?.id === 'image' ? 'Sisipkan gambar' : 'Sisipkan tautan'}
        onClose={() => setPending(null)}
      >
        <div className="space-y-4">
          {pending?.id === 'image' && images.length > 0 && (
            <div>
              <p className="text-sm font-medium mb-2">Pilih dari galeri berita</p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {images.map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setPromptValue(src)}
                    className={`relative aspect-square rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                      promptValue === src
                        ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary-subtle)]'
                        : 'border-[var(--color-border)] hover:border-[var(--color-secondary)]'
                    }`}
                  >
                    <img src={src} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="block">
            <span className="block text-sm font-medium mb-1">
              {pending?.id === 'image' ? 'Alamat gambar' : 'Alamat tautan'}
            </span>
            <input
              autoFocus
              className={inputClass}
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (pending) runCommand(pending, promptValue);
                  setPending(null);
                }
              }}
              placeholder="https://…"
            />
            <span className="block text-xs text-[var(--color-text-secondary)] mt-1">{pending?.hint}</span>
          </label>

          <div className="flex items-center gap-3">
            <PrimaryButton
              type="button"
              onClick={() => {
                if (pending) runCommand(pending, promptValue);
                setPending(null);
              }}
            >
              Sisipkan
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setPending(null)}>
              Batal
            </SecondaryButton>
          </div>
        </div>
      </Modal>
    </>
  );
}

// --- Bantuan ----------------------------------------------------------------

const HELP_ROWS: Array<[string, string]> = [
  ['# Judul besar', 'Judul bagian (## dan ### untuk tingkat di bawahnya)'],
  ['*tebal*', 'Menebalkan teks — sama seperti WhatsApp'],
  ['_miring_', 'Memiringkan teks'],
  ['~coret~', 'Mencoret teks'],
  ['`kode`', 'Gaya kode — cocok untuk nomor surat'],
  ['- butir', 'Daftar berpoin (beri 2 spasi di depan untuk sub-butir)'],
  ['1. butir', 'Daftar bernomor'],
  ['> kutipan', 'Kutipan'],
  ['> [!info] Judul', 'Kotak sorotan — nada: info, sukses, perhatian, penting, catatan'],
  ['[label](https://…)', 'Tautan'],
  ['![keterangan](url)', 'Gambar sisipan beserta keterangannya'],
  ['| A | B |', 'Tabel (baris kedua: | --- | --- |)'],
  ['---', 'Garis pemisah'],
];

function HelpPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="px-4 py-3 bg-[var(--color-primary-subtle)]/40 border-b border-[var(--color-border)]">
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
          Anda bisa mengetik penanda berikut, atau cukup memakai tombol di atas. Menempel langsung dari
          ChatGPT/Claude/Gemini, Google Docs, atau Word juga otomatis dikenali formatnya.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] cursor-pointer shrink-0"
        >
          Tutup
        </button>
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {HELP_ROWS.map(([syntax, desc]) => (
          <div key={syntax} className="flex items-baseline gap-2 text-xs">
            <code className="shrink-0 font-mono px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-primary)]">
              {syntax}
            </code>
            <span className="text-[var(--color-text-secondary)]">{desc}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** "mod+shift+x" → "Ctrl+Shift+X" (atau "⌘" di Mac). */
function prettyShortcut(shortcut: string): string {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');
  return shortcut
    .split('+')
    .map((p) => (p === 'mod' ? (isMac ? '⌘' : 'Ctrl') : p.charAt(0).toUpperCase() + p.slice(1)))
    .join('+');
}
