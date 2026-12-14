// ============================================================================
// Satu cara memasukkan gambar ke CMS — dipakai semua field media.
//
// Menyatukan empat jalur yang diharapkan admin dari aplikasi modern:
//   • tombol pilih berkas (bisa banyak sekaligus)
//   • tombol pilih folder (termasuk subfolder)
//   • seret & lepas berkas atau folder ke area field
//   • tempel tangkapan layar dari papan klip (Ctrl/Cmd + V)
//
// Hook ini hanya mengurus PEMASUKAN berkas; apa yang terjadi setelahnya
// (crop, unggah, simpan) diserahkan ke `onFiles`. Pemisahan itu yang membuat
// komponen galeri berita dan slide hero beranda bisa memakainya tanpa saling
// menyalin kode.
// ============================================================================

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { DragEvent, ClipboardEvent, ReactNode } from 'react';
import { ACCEPT_IMAGE } from '../lib/imageOutput';
import { imagesFromClipboard, imagesFromDataTransfer, imagesFromFileList } from '../lib/imageBatch';

export interface MediaIntakeOptions {
  /** Dipanggil dengan daftar gambar yang sudah tersaring & terurut. */
  onFiles: (files: File[]) => void;
  /** Matikan seluruh jalur masukan (mis. selagi mengunggah atau kuota penuh). */
  disabled?: boolean;
}

export interface MediaIntake {
  /** Sebar ke elemen pembungkus agar menerima seret-lepas & tempel. */
  dropzoneProps: {
    onDragEnter: (e: DragEvent) => void;
    onDragOver: (e: DragEvent) => void;
    onDragLeave: (e: DragEvent) => void;
    onDrop: (e: DragEvent) => void;
    onPaste: (e: ClipboardEvent) => void;
    tabIndex: number;
  };
  /** True saat berkas sedang melayang di atas area — untuk sorotan visual. */
  dragging: boolean;
  openFiles: () => void;
  openFolder: () => void;
  /** Elemen <input> tersembunyi; wajib dirender di dalam komponen. */
  inputs: ReactNode;
}

export function useMediaIntake({ onFiles, disabled = false }: MediaIntakeOptions): MediaIntake {
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0); // dragenter/leave beruntun dari elemen anak
  const inputId = useId();

  // `webkitdirectory` bukan atribut React yang dikenal; disetel lewat properti
  // DOM agar tidak memicu galat tipe maupun peringatan atribut tak dikenal.
  useEffect(() => {
    const el = folderRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  const emit = useCallback(
    (files: File[]) => {
      if (files.length > 0) onFiles(files);
    },
    [onFiles],
  );

  const onDragEnter = useCallback(
    (e: DragEvent) => {
      if (disabled) return;
      // Abaikan seretan teks/elemen halaman — hanya berkas yang relevan.
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      depth.current++;
      setDragging(true);
    },
    [disabled],
  );

  const onDragOver = useCallback(
    (e: DragEvent) => {
      if (disabled) return;
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    [disabled],
  );

  const onDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  }, []);

  const onDrop = useCallback(
    (e: DragEvent) => {
      depth.current = 0;
      setDragging(false);
      if (disabled) return;
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      // Salin referensi: DataTransfer tidak valid lagi setelah await.
      const dt = e.dataTransfer;
      void imagesFromDataTransfer(dt).then(emit);
    },
    [disabled, emit],
  );

  const onPaste = useCallback(
    (e: ClipboardEvent) => {
      if (disabled) return;
      const files = imagesFromClipboard(e.clipboardData);
      if (files.length === 0) return;
      e.preventDefault();
      emit(files);
    },
    [disabled, emit],
  );

  const handlePick = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = imagesFromFileList(e.target.files);
      e.target.value = ''; // izinkan memilih berkas/folder yang sama lagi
      emit(files);
    },
    [emit],
  );

  const inputs = (
    <>
      <input
        id={`${inputId}-files`}
        ref={fileRef}
        type="file"
        accept={ACCEPT_IMAGE}
        multiple
        className="hidden"
        onChange={handlePick}
      />
      <input
        id={`${inputId}-folder`}
        ref={folderRef}
        type="file"
        multiple
        className="hidden"
        onChange={handlePick}
      />
    </>
  );

  return {
    dropzoneProps: { onDragEnter, onDragOver, onDragLeave, onDrop, onPaste, tabIndex: -1 },
    // Diturunkan, bukan disimpan: bila field dinonaktifkan di tengah seretan
    // (mis. unggahan lain baru dimulai), sorotan langsung padam tanpa perlu
    // efek yang memanggil setState — sumber render berantai.
    dragging: dragging && !disabled,
    openFiles: () => fileRef.current?.click(),
    openFolder: () => folderRef.current?.click(),
    inputs,
  };
}
