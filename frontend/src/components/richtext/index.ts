// ============================================================================
// KOMPONEN TEKS KAYA — PINTU MASUK
// ----------------------------------------------------------------------------
//     import { RichTextEditor, RichTextPreview } from '../components/richtext';
//
// Peta berkas:
//   RichTextEditor.tsx  — editor + toolbar + pratinjau + tempel pintar
//   RichTextPreview.tsx — hanya pratinjau (bisa dipakai terpisah)
//   commands.ts         — daftar tombol/pintasan (tambah tombol baru di sini)
//   icons.tsx           — ikon toolbar
// ============================================================================

export { default as RichTextEditor } from './RichTextEditor';
export type { RichTextEditorProps } from './RichTextEditor';
export { default as RichTextPreview } from './RichTextPreview';
export { EDITOR_COMMANDS } from './commands';
export type { EditorCommand, EditOp, CommandGroup } from './commands';
export { ICONS } from './icons';
