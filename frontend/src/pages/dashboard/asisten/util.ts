// Util bersama halaman Asisten Notifikasi (bukan komponen).
import type { AsistenSumber } from '../../../types';

export function waktu(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function tanggal(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000) return '—';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Sisa hari menuju tanggal (negatif = lewat). */
export function sisaHari(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((d.getTime() - Date.now()) / 86_400_000);
}

export function relatif(iso?: string | null): string {
  if (!iso) return 'belum pernah';
  const d = new Date(iso);
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (Number.isNaN(s) || d.getFullYear() < 2000) return 'belum pernah';
  if (s < 60) return 'baru saja';
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

export function pesanGalat(e: unknown, fallback = 'Terjadi kesalahan'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export const SUMBER_LABEL: Record<AsistenSumber, string> = {
  srikandi: 'Surat masuk Srikandi',
  lontara: 'Aduan Lontara+',
  sistem: 'Pengingat sistem',
};
