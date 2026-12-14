// ============================================================================
// EDITOR — IKON TOOLBAR
// ----------------------------------------------------------------------------
// Peta `kunci ikon → elemen SVG`. Perintah di commands.ts hanya menyebut
// kuncinya, sehingga logika dan tampilan tetap terpisah.
// Menambah ikon baru cukup di sini.
// ============================================================================

import type { ReactNode } from 'react';

const stroke = {
  fill: 'none',
  viewBox: '0 0 24 24',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className: 'w-[18px] h-[18px]',
  'aria-hidden': true,
};

export const ICONS: Record<string, ReactNode> = {
  bold: (
    <svg {...stroke}>
      <path d="M6.5 4.5h6a3.5 3.5 0 010 7h-6zM6.5 11.5h7a4 4 0 010 8h-7z" />
    </svg>
  ),
  italic: (
    <svg {...stroke}>
      <path d="M14.5 4.5h-5M14.5 19.5h-5M14.5 4.5L9.5 19.5" />
    </svg>
  ),
  strike: (
    <svg {...stroke}>
      <path d="M4 12h16M16.5 7.5C15.7 5.9 14 5 12 5c-2.5 0-4.5 1.3-4.5 3.3 0 1.4.9 2.4 2.5 3.1M7.5 16c.8 1.8 2.4 3 4.7 3 2.6 0 4.6-1.2 4.6-3.3 0-1-.4-1.8-1.2-2.4" />
    </svg>
  ),
  code: (
    <svg {...stroke}>
      <path d="M9 8l-5 4 5 4M15 8l5 4-5 4" />
    </svg>
  ),
  text: null, // memakai label teks (H1/H2/H3)
  bullet: (
    <svg {...stroke}>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <circle cx="4.75" cy="6.5" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="4.75" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="4.75" cy="17.5" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  ),
  ordered: (
    <svg {...stroke}>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <path d="M4 4.6l1.2-.6v3.2M3.5 10.7c0-.6.5-1 1.1-1 .6 0 1.1.4 1.1 1 0 1-2.2 1.4-2.2 2.5h2.3M3.6 15.6c.2-.4.6-.6 1.1-.6.6 0 1.1.4 1.1.9s-.4.9-1 .9c.7 0 1.1.4 1.1 1 0 .6-.5 1-1.2 1-.5 0-.9-.2-1.1-.6" strokeWidth={1.4} />
    </svg>
  ),
  quote: (
    <svg {...stroke}>
      <path d="M9.5 6.5C7 7.5 5.5 9.5 5.5 12v5.5h5V12h-3c0-1.8.8-3 2.6-3.8zM19 6.5c-2.5 1-4 3-4 5.5v5.5h5V12h-3c0-1.8.8-3 2.6-3.8z" />
    </svg>
  ),
  link: (
    <svg {...stroke}>
      <path d="M13.2 10.8a4 4 0 010 5.7l-2.1 2.1a4 4 0 11-5.7-5.7l1.1-1.1M10.8 13.2a4 4 0 010-5.7l2.1-2.1a4 4 0 115.7 5.7l-1.1 1.1" />
    </svg>
  ),
  image: (
    <svg {...stroke}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 16.5l4.5-4 3.5 3 3-2.5 4.5 4" />
    </svg>
  ),
  callout: (
    <svg {...stroke}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11.2v5M12 8.2h.01" />
    </svg>
  ),
  table: (
    <svg {...stroke}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M3.5 9.8h17M9.8 9.8V19M15 9.8V19" />
    </svg>
  ),
  divider: (
    <svg {...stroke}>
      <path d="M4 12h16M6 7h12M6 17h12" strokeOpacity={0.45} />
      <path d="M4 12h16" />
    </svg>
  ),
  eye: (
    <svg {...stroke}>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  ),
  split: (
    <svg {...stroke}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M12 5v14" />
    </svg>
  ),
  pencil: (
    <svg {...stroke}>
      <path d="M16.9 4.5l2.6 2.6-9.5 9.5-3.5.9.9-3.5z" />
      <path d="M4 20h16" strokeOpacity={0.4} />
    </svg>
  ),
  help: (
    <svg {...stroke}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.8 9.6a2.2 2.2 0 114.2 1c-.5.9-1.9 1.2-1.9 2.6M12 16.4h.01" />
    </svg>
  ),
  expand: (
    <svg {...stroke}>
      <path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15" />
    </svg>
  ),
  collapse: (
    <svg {...stroke}>
      <path d="M4.5 9H9V4.5M19.5 9H15V4.5M4.5 15H9v4.5M19.5 15H15v4.5" />
    </svg>
  ),
};
