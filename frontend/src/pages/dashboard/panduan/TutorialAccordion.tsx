// ============================================================================
// TutorialAccordion — daftar tutorial fitur yang bisa dibuka/tutup satu per
// satu (accordion), lengkap dengan langkah pakai & dasar hukum/rujukannya.
// Dipakai bersama oleh seluruh sub-halaman "Panduan & Dasar Hukum".
// ============================================================================

import { useState } from 'react';
import { Card } from '../../../components/ui';
import type { Tutorial } from './panduanData';

export default function TutorialAccordion({
  tutorials,
  startOpen = 0,
}: {
  tutorials: Tutorial[];
  /** Index tutorial yang terbuka saat halaman dimuat (null = semua tertutup). */
  startOpen?: number | null;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(startOpen);

  return (
    <div className="space-y-4">
      {tutorials.map((t, idx) => (
        <Card key={t.title} className="overflow-hidden">
          <button
            className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[var(--color-surface)] transition"
            onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="shrink-0 w-7 h-7 rounded-full gradient-accent text-white text-xs font-bold flex items-center justify-center">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="font-bold text-[var(--color-text-primary)]">{t.title}</p>
                <p className="text-xs text-[var(--color-text-secondary)] truncate">Menu: {t.menu}</p>
              </div>
            </div>
            <span className="text-[var(--color-text-secondary)] shrink-0">{openIdx === idx ? '▲' : '▼'}</span>
          </button>

          {openIdx === idx && (
            <div className="border-t border-[var(--color-border)] px-5 py-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
                  Cara pakai
                </p>
                <ol className="space-y-3">
                  {t.steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-bold flex items-center justify-center mt-0.5">
                        {i + 1}
                      </span>
                      <span className="text-sm text-[var(--color-text-primary)] leading-relaxed">{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
                  Dasar hukum / rujukan
                </p>
                <ul className="space-y-2.5">
                  {t.dasarHukum.map((d) => (
                    <li key={d.label} className="text-sm leading-relaxed">
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--color-primary)] hover:underline"
                      >
                        {d.label} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
