import type { ReactNode } from 'react';
import { Card } from '../../../components/ui';

/**
 * Pembungkus satu seksi form CMS: judul, keterangan, dan isinya.
 *
 * Halaman Profil kini mengelola tujuh seksi berbeda. Tanpa pembungkus bersama,
 * tiap seksi menulis ulang markup judul yang sama — dan cepat menjadi tidak
 * konsisten. `min-w-0` penting: mencegah isi seksi (input, teks panjang tanpa
 * spasi) memaksa kartu melebar melampaui layar ponsel.
 */
export default function SectionCard({
  title,
  description,
  anchorId,
  children,
}: {
  title: string;
  description?: string;
  anchorId?: string;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 overflow-hidden p-5 sm:p-6">
      <div id={anchorId} className="scroll-mt-24">
        <h2 className="font-bold break-words text-[var(--color-text-primary)]">{title}</h2>
        {description && (
          <p className="mt-1 text-xs break-words text-[var(--color-text-secondary)]">
            {description}
          </p>
        )}
      </div>
      <div className="mt-5 min-w-0 space-y-5">{children}</div>
    </Card>
  );
}
