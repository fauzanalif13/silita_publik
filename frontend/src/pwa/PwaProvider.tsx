/* =====================================================================
   PwaProvider — satu sumber kebenaran untuk status "aplikasi terpasang".
   ---------------------------------------------------------------------
   Menyediakan:
     • canInstall / promptInstall  → tombol pasang (Chrome, Edge, Android)
     • isIos / isInstalled          → iOS harus dipandu manual (Bagikan → Ke Layar Utama)
     • updateReady / applyUpdate    → ajakan muat ulang saat ada versi baru
     • online                       → indikator luring
   ===================================================================== */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PwaContext, type PwaState } from './context';
import { isIos, isStandalone, registerServiceWorker } from './register';

const DISMISS_KEY = 'silita_install_dismissed_at';
/** Setelah ditutup, ajakan pasang baru muncul lagi 14 hari kemudian. */
const DISMISS_DAYS = 14;

function dismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    return Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [dismissed, setDismissed] = useState(dismissedRecently);
  const [updateReady, setUpdateReady] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const applyRef = useRef<(() => void) | null>(null);

  const ios = useMemo(() => isIos(), []);

  // --- Service worker ---------------------------------------------------
  useEffect(() => {
    registerServiceWorker({
      onUpdateReady: (apply) => {
        applyRef.current = apply;
        setUpdateReady(true);
      },
    });
  }, []);

  // --- Sinyal pemasangan ------------------------------------------------
  useEffect(() => {
    const onBeforeInstall = (e: BeforeInstallPromptEvent) => {
      // Tahan dialog bawaan agar bisa dimunculkan dari tombol milik SILITA
      // pada saat yang tepat, bukan menimpa layar begitu halaman terbuka.
      e.preventDefault();
      setDeferred(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => setInstalled(isStandalone());
    mq?.addEventListener?.('change', onDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  // --- Status jaringan --------------------------------------------------
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'accepted') setInstalled(true);
    return outcome === 'accepted';
  }, [deferred]);

  const dismissInstall = useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* mode penyamaran — cukup sembunyikan untuk sesi ini */
    }
    setDismissed(true);
  }, []);

  const applyUpdate = useCallback(() => {
    setUpdateReady(false);
    applyRef.current?.();
  }, []);

  const value = useMemo<PwaState>(
    () => ({
      canInstall: Boolean(deferred),
      isIos: ios,
      isInstalled: installed,
      shouldPromote: !installed && !dismissed && (Boolean(deferred) || ios),
      promptInstall,
      dismissInstall,
      updateReady,
      applyUpdate,
      online,
      version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
    }),
    [deferred, ios, installed, dismissed, promptInstall, dismissInstall, updateReady, applyUpdate, online],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}
