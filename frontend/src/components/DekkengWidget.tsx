/**
 * Widget asisten Dekkeng AI (Vite + React 19).
 * Salin ke: frontend/src/components/DekkengWidget.tsx
 *
 * - Dimuat hanya bila VITE_DEKKENG_API diisi, jadi aman dipasang lebih dulu.
 * - Widget ikut siklus hidup komponen: pasang di rute publik saja, dan ia hilang
 *   saat petugas masuk ke dashboard.
 * - Dirender lewat portal ke <body> agar tombol mengambang tidak terpotong
 *   oleh layout yang memakai transform/overflow.
 */
import { createElement, useEffect } from 'react';
import { createPortal } from 'react-dom';

const API = (import.meta.env.VITE_DEKKENG_API as string | undefined)?.replace(/\/$/, '');

let loading: Promise<void> | undefined;
function loadWidget(api: string) {
  if (customElements.get('dekkeng-widget')) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${api}/widget.js`;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = undefined; reject(new Error('Widget Dekkeng gagal dimuat')); };
    document.head.appendChild(s);
  });
  return loading;
}

type Props = { site?: string; label?: string; position?: 'right' | 'left' };

export default function DekkengWidget({ site = 'silita', label = 'Tanya Dekkeng', position = 'right' }: Props) {
  useEffect(() => {
    if (API) loadWidget(API).catch((e) => console.warn(e.message));
  }, []);
  if (!API) return null;
  return createPortal(createElement('dekkeng-widget', { site, api: API, label, position }), document.body);
}
