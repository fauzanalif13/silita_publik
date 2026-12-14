/* =====================================================================
   Kontrak status PWA.
   ---------------------------------------------------------------------
   Tipe & objek Context dipisahkan dari komponen <PwaProvider> agar berkas
   provider hanya mengekspor komponen — syarat React Fast Refresh, dan
   sekaligus mencegah impor melingkar antara provider dan hook.
   ===================================================================== */

import { createContext } from 'react';

export interface PwaState {
  /** Browser siap menampilkan dialog pemasangan bawaan. */
  canInstall: boolean;
  /** Perangkat iOS — pemasangan hanya bisa lewat menu Bagikan. */
  isIos: boolean;
  /** Sedang berjalan sebagai aplikasi terpasang (bukan tab browser). */
  isInstalled: boolean;
  /** Ajakan pasang layak ditampilkan (belum terpasang & belum ditutup). */
  shouldPromote: boolean;
  /** Tampilkan dialog pemasangan; true bila pengguna menerima. */
  promptInstall: () => Promise<boolean>;
  /** Sembunyikan ajakan pasang selama 14 hari. */
  dismissInstall: () => void;
  /** Versi baru sudah terunduh dan menunggu. */
  updateReady: boolean;
  /** Aktifkan versi baru (halaman akan dimuat ulang). */
  applyUpdate: () => void;
  /** Status jaringan perangkat. */
  online: boolean;
  version: string;
}

export const PwaContext = createContext<PwaState | null>(null);
