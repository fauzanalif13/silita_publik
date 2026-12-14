import { useEffect } from 'react';

/**
 * Kunci gulir halaman selama sebuah lapisan (modal, sidebar ponsel) terbuka.
 *
 * MASALAH YANG DIPECAHKAN: tanpa ini, menggulir di dalam modal akan "menembus"
 * ke halaman di belakangnya begitu isi modal habis — di iOS bahkan halaman
 * belakang ikut bergeser dan posisinya hilang saat modal ditutup. Posisi gulir
 * disimpan lalu dikembalikan persis seperti semula.
 *
 * Beberapa lapisan bisa terbuka bersamaan (modal di atas sidebar), jadi
 * penguncian dihitung dengan pencacah — halaman baru dilepas saat lapisan
 * terakhir tertutup.
 */
let lockCount = 0;
let savedScrollY = 0;

export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;

    if (lockCount === 0) {
      savedScrollY = window.scrollY;
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.position = 'fixed';
      document.body.style.width = '100%';
      document.body.classList.add('scroll-locked');
    }
    lockCount += 1;

    return () => {
      lockCount -= 1;
      if (lockCount === 0) {
        document.body.classList.remove('scroll-locked');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.width = '';
        window.scrollTo(0, savedScrollY);
      }
    };
  }, [active]);
}
