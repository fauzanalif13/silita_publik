import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'silita_theme';

/** Baca preferensi tema tersimpan, jatuh ke preferensi sistem bila belum ada. */
export function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Warna bilah status saat SILITA dipasang sebagai aplikasi.
 * Disamakan dengan warna topbar dasbor agar bilah status ponsel menyatu
 * dengan halaman, bukan menjadi garis putih di atas topbar gelap.
 */
const THEME_COLOR: Record<Theme, string> = {
  light: '#FFFFFF',
  dark: '#0F172A',
};

/** Terapkan tema ke <html> (menamb/menghapus class `dark`). */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLOR[theme];
}

/**
 * Hook tema terang/gelap untuk dashboard SILITA. Menyimpan preferensi di
 * localStorage dan menyinkronkan class `dark` pada <html>.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);

  return { theme, setTheme, toggle };
}
