import { useEffect, useRef, useState } from 'react';
import { arsipApi } from '../lib/api';
import { inputClass } from './ui';
import type { ArsipKlasifikasi } from '../types';

interface Props {
  value: string; // kode terpilih, mis. "000.5.1"
  onChange: (kode: string, label?: string) => void;
  placeholder?: string;
}

/**
 * Picker kode klasifikasi arsip (SE Setda Makassar 2026 — 2.967 kode).
 * Pencarian server-side dengan debounce; hasil tampil sebagai dropdown.
 */
export default function KlasifikasiPicker({ value, onChange, placeholder }: Props) {
  const [q, setQ] = useState(value);
  const [results, setResults] = useState<ArsipKlasifikasi[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Sinkron nilai eksternal (mis. saat load edit).
  useEffect(() => setQ(value), [value]);

  // Debounce pencarian.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setLoading(true);
      arsipApi
        .listKlasifikasi({ q: q || undefined, limit: 30 })
        .then((r) => setResults(r.data ?? []))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q, open]);

  // Tutup dropdown saat klik di luar.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div ref={boxRef} className="relative">
      <input
        className={inputClass}
        value={q}
        placeholder={placeholder ?? 'Cari kode / nama klasifikasi… (mis. 000.5 atau "undangan")'}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          onChange(e.target.value.trim());
        }}
      />
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
          {loading ? (
            <p className="px-3 py-2 text-xs text-[var(--color-text-secondary)]">Mencari…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[var(--color-text-secondary)]">
              Tidak ditemukan — ketik kode manual atau tambah kode di halaman Arsip.
            </p>
          ) : (
            results.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => {
                  onChange(k.kode, k.label);
                  setQ(k.kode);
                  setOpen(false);
                }}
                className="block w-full text-left px-3 py-2 text-sm hover:bg-[var(--color-primary-subtle)] cursor-pointer"
              >
                <span className="font-semibold text-[var(--color-primary)]">{k.kode}</span>{' '}
                <span className="text-[var(--color-text-secondary)]">{k.label.length > 90 ? k.label.slice(0, 90) + '…' : k.label}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
