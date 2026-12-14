/// <reference types="vite/client" />

/** Versi aplikasi, disuntik saat build dari package.json (lihat vite.config.ts). */
declare const __APP_VERSION__: string;

/**
 * Event khusus Chromium yang muncul saat aplikasi memenuhi syarat pemasangan.
 * Belum ada di lib DOM standar, jadi dideklarasikan di sini.
 */
interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
  appinstalled: Event;
}
