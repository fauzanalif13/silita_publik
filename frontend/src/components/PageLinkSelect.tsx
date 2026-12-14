import { useState } from 'react';
import { Field, inputClass } from './ui';

/** Halaman publik yang dikenal — dipakai sebagai pilihan tautan di seluruh CMS. */
export const SITE_PAGES: { label: string; value: string }[] = [
  { label: 'Beranda', value: '/' },
  { label: 'Profil', value: '/profil' },
  { label: 'Berita', value: '/berita' },
  { label: 'Layanan', value: '/layanan' },
  { label: 'Kontak', value: '/kontak' },
];

const CUSTOM = '__custom__';

interface PageLinkSelectProps {
  label: string;
  value: string;
  onChange: (href: string) => void;
  hint?: string;
}

/**
 * Pemilih tautan tujuan berbentuk dropdown — admin memilih halaman, bukan
 * mengetik path teknis. Ada opsi "Tautan khusus" untuk kasus lanjutan (mis.
 * tautan ke bagian tertentu suatu halaman, atau tautan eksternal). Dipakai
 * bersama oleh tombol Beranda (hero, CTA) dan tautan Footer.
 */
export default function PageLinkSelect({ label, value, onChange, hint }: PageLinkSelectProps) {
  const isKnownPage = SITE_PAGES.some((p) => p.value === value);
  const [customMode, setCustomMode] = useState(value !== '' && !isKnownPage);

  return (
    <Field label={label} hint={hint}>
      <div className="space-y-2">
        <select
          className={inputClass}
          value={customMode ? CUSTOM : value}
          onChange={(e) => {
            if (e.target.value === CUSTOM) {
              setCustomMode(true);
            } else {
              setCustomMode(false);
              onChange(e.target.value);
            }
          }}
        >
          <option value="">— Pilih halaman —</option>
          {SITE_PAGES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
          <option value={CUSTOM}>Tautan khusus…</option>
        </select>
        {customMode && (
          <input
            className={`${inputClass} text-xs`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="mis. /layanan#ktp-baru atau https://…"
          />
        )}
      </div>
    </Field>
  );
}
