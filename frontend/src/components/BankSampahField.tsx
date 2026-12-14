import { useMemo, useState } from 'react';
import {
  KELURAHAN_SLUGS,
  groupBankSampah,
  newBankSampahId,
} from '../lib/bankSampah';
import { regionLabel, type BankSampahUnit } from '../types';
import { SecondaryButton, inputClass } from './ui';

interface BankSampahFieldProps {
  /** Seluruh titik BSU (semua kelurahan) dalam satu larik. */
  value: BankSampahUnit[];
  onChange: (units: BankSampahUnit[]) => void;
  hint?: string;
}

/** Kolom teks ringkas di dalam kartu titik BSU. */
function MiniField({
  label,
  value,
  onChange,
  placeholder,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)] mb-1">
        {label}
      </span>
      <input
        className={inputClass}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/**
 * Kartu penyuntingan SATU titik BSU.
 *
 * Nama selalu terlihat; detail (alamat, pengelola, kontak, koordinat) disembunyikan
 * di balik "Detail" agar daftar 50+ titik tetap bisa dibaca sekilas.
 */
function UnitRow({
  unit,
  index,
  total,
  onPatch,
  onRemove,
  onMove,
}: {
  unit: BankSampahUnit;
  index: number;
  total: number;
  onPatch: (patch: Partial<BankSampahUnit>) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const [open, setOpen] = useState(false);
  // Menandai detail yang sudah terisi, supaya admin tahu kartu mana yang masih
  // kosong tanpa harus membuka satu per satu.
  const filled = [
    unit.address,
    unit.rt || unit.rw,
    unit.manager,
    unit.phone,
    unit.map_lat || unit.map_url,
  ].filter((v) => (v ?? '').trim() !== '').length;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 space-y-3">
      <div className="flex items-center gap-2">
        <span className="w-6 shrink-0 text-center text-xs font-semibold text-[var(--color-text-secondary)]">
          {index + 1}
        </span>
        <input
          className={`${inputClass} flex-1`}
          value={unit.name}
          placeholder="mis. Bank Sampah Sehati"
          onChange={(e) => onPatch({ name: e.target.value })}
        />
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label="Naikkan urutan"
            className="rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label="Turunkan urutan"
            className="rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            Detail {filled > 0 && <span className="text-[var(--color-primary)]">({filled})</span>}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-red-300 hover:text-red-600 cursor-pointer"
          >
            Hapus
          </button>
        </div>
      </div>

      {open && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[var(--color-border)] pt-3">
          <MiniField
            label="Alamat"
            value={unit.address ?? ''}
            onChange={(address) => onPatch({ address })}
            placeholder="mis. Jl. Perintis Kemerdekaan KM 10"
            className="sm:col-span-2"
          />
          <MiniField
            label="RT"
            value={unit.rt ?? ''}
            onChange={(rt) => onPatch({ rt })}
            placeholder="mis. 001"
          />
          <MiniField
            label="RW"
            value={unit.rw ?? ''}
            onChange={(rw) => onPatch({ rw })}
            placeholder="mis. 005"
          />
          <MiniField
            label="Pengelola"
            value={unit.manager ?? ''}
            onChange={(manager) => onPatch({ manager })}
            placeholder="Nama koordinator BSU"
          />
          <MiniField
            label="Telepon / WhatsApp"
            value={unit.phone ?? ''}
            onChange={(phone) => onPatch({ phone })}
            placeholder="mis. 0812xxxxxxx"
          />
          <MiniField
            label="Latitude"
            value={unit.map_lat ?? ''}
            onChange={(map_lat) => onPatch({ map_lat })}
            placeholder="-5.1350"
          />
          <MiniField
            label="Longitude"
            value={unit.map_lng ?? ''}
            onChange={(map_lng) => onPatch({ map_lng })}
            placeholder="119.4900"
          />
          <MiniField
            label="Tautan Google Maps (opsional)"
            value={unit.map_url ?? ''}
            onChange={(map_url) => onPatch({ map_url })}
            placeholder="https://maps.app.goo.gl/…"
            className="sm:col-span-2"
          />
          <p className="sm:col-span-2 text-[11px] text-[var(--color-text-secondary)]">
            Tombol “Lihat di Maps” di website memakai tautan kustom bila diisi, jika tidak
            memakai koordinat, lalu alamat. Bila ketiganya kosong, tombol disembunyikan.
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Editor CRUD direktori Bank Sampah Unit (BSU) — dipakai BankSampahCard
 * (submenu Berita → Bank Sampah).
 *
 * Titik dikelompokkan per kelurahan (slug NEWS_REGIONS) dan tiap kelompok bisa
 * dibuka-tutup, karena jumlah totalnya puluhan. Penambahan titik selalu terjadi
 * di dalam satu kelurahan sehingga admin tidak bisa lupa mengisi kolom
 * kelurahan — sumber kesalahan data paling umum pada versi sebelumnya.
 *
 * Seluruh perubahan bersifat lokal (state form induk); baru tersimpan saat
 * tombol simpan pada kartu induknya ditekan.
 */
export default function BankSampahField({ value, onChange, hint }: BankSampahFieldProps) {
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  const groups = useMemo(() => groupBankSampah(value), [value]);
  // Kelurahan yang belum punya satu titik pun tetap harus bisa diisi, jadi
  // seluruh slug resmi ditampilkan — bukan hanya yang sudah ada isinya.
  const rows = useMemo(
    () =>
      KELURAHAN_SLUGS.map((slug) => ({
        slug,
        label: regionLabel(slug),
        units: value.filter((u) => u.kelurahan === slug),
      })).concat(groups.filter((g) => g.slug === '')),
    [value, groups],
  );

  const toggleGroup = (slug: string) =>
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });

  /** Tulis ulang seluruh larik dari satu kelompok kelurahan yang berubah. */
  const replaceGroup = (slug: string, units: BankSampahUnit[]) =>
    onChange([...value.filter((u) => u.kelurahan !== slug), ...units]);

  const addUnit = (slug: string) => {
    onChange([...value, { id: newBankSampahId(value), name: '', kelurahan: slug }]);
    setOpenGroups((prev) => new Set(prev).add(slug));
  };

  return (
    <div className="block">
      <div className="flex items-center justify-between mb-1">
        <span className="block text-sm font-medium text-[var(--color-text-primary)]">
          Titik bank sampah
          <span className="ml-2 rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)] align-middle">
            {value.length} titik
          </span>
        </span>
        <button
          type="button"
          onClick={() =>
            setOpenGroups((prev) =>
              prev.size ? new Set() : new Set(rows.map((r) => r.slug)),
            )
          }
          className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          {openGroups.size ? 'Tutup semua' : 'Buka semua'}
        </button>
      </div>

      <div className="space-y-2">
        {rows.map((group) => {
          const open = openGroups.has(group.slug);
          return (
            <div
              key={group.slug || 'tanpa-kelurahan'}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.slug)}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--color-background)] transition cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                    {group.label}
                  </span>
                  <span className="shrink-0 rounded-md bg-[var(--color-background)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)]">
                    {group.units.length}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-[var(--color-text-secondary)]">
                  {open ? '▲' : '▼'}
                </span>
              </button>

              {open && (
                <div className="border-t border-[var(--color-border)] p-3 space-y-2">
                  {group.units.length === 0 && (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Belum ada titik pada kelurahan ini.
                    </p>
                  )}

                  {group.units.map((unit, i) => (
                    <UnitRow
                      key={unit.id}
                      unit={unit}
                      index={i}
                      total={group.units.length}
                      onPatch={(patch) =>
                        replaceGroup(
                          group.slug,
                          group.units.map((u, idx) => (idx === i ? { ...u, ...patch } : u)),
                        )
                      }
                      onRemove={() =>
                        replaceGroup(
                          group.slug,
                          group.units.filter((_, idx) => idx !== i),
                        )
                      }
                      onMove={(dir) => {
                        const target = i + dir;
                        if (target < 0 || target >= group.units.length) return;
                        const next = [...group.units];
                        [next[i], next[target]] = [next[target], next[i]];
                        replaceGroup(group.slug, next);
                      }}
                    />
                  ))}

                  {/* Titik "Belum berkelurahan" hanya bisa dipindahkan/dihapus,
                      bukan ditambah — kelurahannya tidak dikenali sistem. */}
                  {group.slug !== '' && (
                    <SecondaryButton
                      type="button"
                      onClick={() => addUnit(group.slug)}
                      className="w-full !py-1.5 text-sm"
                    >
                      + Tambah titik di {group.label}
                    </SecondaryButton>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {hint && <span className="block text-xs text-[var(--color-text-secondary)] mt-2">{hint}</span>}
    </div>
  );
}
