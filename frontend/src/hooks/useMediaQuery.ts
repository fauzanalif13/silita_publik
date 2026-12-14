import { useEffect, useState } from 'react';

/**
 * Ikuti sebuah media query dari React.
 *
 * Dipakai untuk keputusan yang TIDAK bisa diselesaikan CSS saja — misalnya
 * apakah laci navigasi yang tersembunyi di luar layar perlu dikeluarkan dari
 * urutan Tab (`inert`). CSS bisa menyembunyikannya secara visual, tetapi
 * tombol di dalamnya tetap bisa dicapai papan ketik bila tidak di-inert-kan.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.(query).matches,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return Boolean(matches);
}
