import { useContext } from 'react';
import { PwaContext, type PwaState } from './context';

/** Baca status PWA (pasang, pembaruan, luring) dari mana pun di aplikasi. */
export function usePwa(): PwaState {
  const ctx = useContext(PwaContext);
  if (!ctx) throw new Error('usePwa harus dipakai di dalam <PwaProvider>');
  return ctx;
}
