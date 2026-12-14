// ============================================================================
// useSettingDoc — pemuat & penyimpan satu dokumen pengaturan situs.
// ----------------------------------------------------------------------------
// MASALAH YANG DISELESAIKAN
//
// Setiap kunci pengaturan (`profil`, `kelurahan`, `faq`, …) disimpan sebagai
// SATU dokumen JSON utuh. Konsekuensinya: menyimpan berarti MENIMPA seluruh
// isinya. Dua kebiasaan lama membuat hal itu berbahaya:
//
//   1. `.catch(() => setState(kosong))` — SEMUA galat, termasuk 500 dan
//      jaringan putus, diperlakukan sama dengan "belum pernah disimpan".
//      Bila admin lalu menekan Simpan, dokumen yang sebenarnya masih utuh di
//      basis data tertimpa oleh keadaan kosong/bawaan. Delapan kelurahan bisa
//      lenyap permanen tanpa satu pun pesan galat.
//
//   2. Tidak ada deteksi bentrok. Dua admin membuka halaman yang sama, yang
//      menyimpan belakangan menghapus seluruh suntingan yang pertama.
//
// Pola perbaikannya sama persis di semua halaman, jadi ditulis sekali di sini
// alih-alih disalin ke 14 tempat.
// ============================================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type SettingEnvelope } from '../lib/api';
import type { ApiResponse } from '../types';

/** True bila galat berarti "dokumen belum pernah disimpan", bukan kegagalan. */
export function isNotFound(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

/** True bila galat berarti "sudah diubah orang lain sejak Anda memuat". */
export function isConflict(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409;
}

export interface UseSettingDocOptions<T> {
  /** Pemanggil API pembaca, mis. `settingsApi.getProfil`. */
  load: () => Promise<ApiResponse<SettingEnvelope<T>>>;
  /** Pemanggil API penyimpan, mis. `settingsApi.saveProfil`. */
  save: (value: T, since?: string) => Promise<ApiResponse<SettingEnvelope<T>>>;
  /** Nilai awal bila dokumen belum pernah disimpan (HTTP 404). */
  fallback: T;
  /** Lengkapi/rapikan data mentah dari API (mis. isi field baru dengan bawaan). */
  normalize?: (raw: T) => T;
  /** Penampil notifikasi — biasanya `showToast` dari `useToast`. */
  notify: (message: string, tone?: 'success' | 'error') => void;
  /** Sebutan dokumen untuk pesan, mis. "konten profil". */
  label: string;
}

export interface SettingDoc<T> {
  value: T;
  setValue: React.Dispatch<React.SetStateAction<T>>;
  loading: boolean;
  saving: boolean;
  /**
   * True bila pemuatan gagal karena server/jaringan (BUKAN 404). Selama true,
   * `persist` menolak menyimpan — inilah pengaman terhadap penimpaan dokumen
   * yang sebenarnya masih utuh di basis data.
   */
  loadFailed: boolean;
  /** True bila nilai berubah sejak terakhir dimuat/disimpan. */
  dirty: boolean;
  /** Muat ulang dari server (mis. setelah bentrok 409). */
  reload: () => void;
  /**
   * Simpan dokumen. Kirim `payload` bila perlu dibersihkan dulu (mis.
   * `cleanProfil(value)`); tanpa argumen, nilai state yang dipakai.
   * Mengembalikan true bila tersimpan.
   */
  persist: (payload?: T) => Promise<boolean>;
}

export function useSettingDoc<T>({
  load,
  save,
  fallback,
  normalize,
  notify,
  label,
}: UseSettingDocOptions<T>): SettingDoc<T> {
  const [value, setValue] = useState<T>(() => (normalize ? normalize(fallback) : fallback));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [dirty, setDirty] = useState(false);
  /** `updated_at` versi yang sedang dibuka — dasar deteksi bentrok. */
  const versionRef = useRef<string | undefined>(undefined);
  /** Nomor pemuatan; hasil pemuatan lama diabaikan agar tidak menimpa yang baru. */
  const runRef = useRef(0);

  // Fungsi API disimpan di ref supaya pemanggil bebas menuliskannya inline
  // (`load: () => settingsApi.getProfil()`) tanpa memicu pemuatan ulang tiap
  // render — jebakan klasik useEffect yang mudah terlewat.
  const apiRef = useRef({ load, save, normalize, notify, fallback, label });
  apiRef.current = { load, save, normalize, notify, fallback, label };

  const reload = useCallback(() => {
    const run = ++runRef.current;
    setLoading(true);
    apiRef.current
      .load()
      .then((res) => {
        if (run !== runRef.current) return;
        const raw = res.data?.value;
        const next = raw ?? apiRef.current.fallback;
        setValue(apiRef.current.normalize ? apiRef.current.normalize(next) : next);
        versionRef.current = res.data?.updated_at;
        setLoadFailed(false);
        setDirty(false);
      })
      .catch((err) => {
        if (run !== runRef.current) return;
        if (isNotFound(err)) {
          // Belum pernah disimpan — nilai bawaan sudah terpasang di state awal.
          versionRef.current = undefined;
          setLoadFailed(false);
          setDirty(false);
          return;
        }
        setLoadFailed(true);
        apiRef.current.notify(
          `Gagal memuat ${apiRef.current.label} — jangan menyimpan dulu.`,
          'error',
        );
      })
      .finally(() => {
        if (run === runRef.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    reload();
    // Batalkan hasil pemuatan bila komponen dilepas sebelum permintaan selesai.
    return () => {
      runRef.current++;
    };
  }, [reload]);

  const persist = useCallback(
    async (payload?: T): Promise<boolean> => {
      if (loadFailed) {
        apiRef.current.notify(
          `${cap(apiRef.current.label)} gagal dimuat. Muat ulang halaman sebelum menyimpan.`,
          'error',
        );
        return false;
      }
      setSaving(true);
      try {
        const res = await apiRef.current.save(payload ?? value, versionRef.current);
        // Segarkan penanda versi agar penyimpanan berikutnya tidak dianggap
        // bentrok dengan penyimpanan kita sendiri.
        versionRef.current = res.data?.updated_at ?? versionRef.current;
        if (payload) setValue(payload);
        setDirty(false);
        return true;
      } catch (err) {
        if (isConflict(err)) {
          apiRef.current.notify(
            err instanceof Error ? err.message : 'Data sudah diubah orang lain.',
            'error',
          );
          return false;
        }
        apiRef.current.notify(
          err instanceof Error ? err.message : `Gagal menyimpan ${apiRef.current.label}`,
          'error',
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [loadFailed, value],
  );

  /** Bungkus setValue agar setiap perubahan menandai dokumen "belum disimpan". */
  const setValueDirty = useCallback<React.Dispatch<React.SetStateAction<T>>>((next) => {
    setDirty(true);
    setValue(next);
  }, []);

  return { value, setValue: setValueDirty, loading, saving, loadFailed, dirty, reload, persist };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
