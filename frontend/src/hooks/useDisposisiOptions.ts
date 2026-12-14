// ============================================================================
// useDisposisiOptions — sumber data MODULAR untuk pohon penempatan pegawai
// (Unit Kerja → Bagian/Seksi → Staf). Dipakai bersama oleh Disposisi Surat
// Masuk dan Unit Pengelola Surat Keluar, sehingga daftar Bagian/Seksi selalu
// konsisten dan mengikuti data kepegawaian (work_unit) yang sama.
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { suratApi } from '../lib/api';
import type { DisposisiOptions, DisposisiUker } from '../types';

export function useDisposisiOptions() {
  const [disposisi, setDisposisi] = useState<DisposisiOptions | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    suratApi
      .disposisiOptions()
      .then((r) => { if (active) setDisposisi(r.data ?? { ukers: [] }); })
      .catch(() => { if (active) setDisposisi({ ukers: [] }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const ukers: DisposisiUker[] = disposisi?.ukers ?? [];

  // Daftar Bagian/Seksi datar & unik lintas seluruh unit kerja (tersortir).
  const bagianSeksiList = useMemo(
    () =>
      Array.from(new Set(ukers.flatMap((u) => u.seksi.map((s) => s.nama)))).sort(
        (a, b) => a.localeCompare(b, 'id'),
      ),
    [ukers],
  );

  return { disposisi, ukers, bagianSeksiList, loading };
}
