// ============================================================================
// BagianSeksiSelect — dropdown Bagian/Seksi MODULAR. Satu komponen dipakai di
// semua tempat yang butuh pilihan Bagian/Seksi (Disposisi Surat Masuk & Unit
// Pengelola Surat Keluar) agar konten/opsi seragam.
// ============================================================================

import { inputClass } from './ui';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Opsi Bagian/Seksi (mis. dari useDisposisiOptions().bagianSeksiList). */
  options: string[];
  disabled?: boolean;
  placeholder?: string;
}

export default function BagianSeksiSelect({
  value,
  onChange,
  options,
  disabled,
  placeholder = '— Pilih Bagian/Seksi —',
}: Props) {
  return (
    <select
      className={inputClass}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}
