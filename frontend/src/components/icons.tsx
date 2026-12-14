/* ============================================================================
   Ikon SILITA — satu keluarga garis, nol dependensi.
   ----------------------------------------------------------------------------
   ALASAN: kerangka aplikasi sebelumnya memakai emoji (☰ 🔔 ⚙️ 🚪 🌙 📭 ▲▼).
   Emoji digambar oleh FONT SISTEM, sehingga bentuk, warna, dan beratnya
   berbeda-beda di Android, iOS, Windows, dan macOS — pada perangkat tertentu
   ⚙️ tampil biru mengkilap, di perangkat lain abu-abu datar. Antarmuka yang
   sama karena itu terlihat berbeda di tiap meja kerja, dan tidak pernah bisa
   mengikuti warna teks di sekitarnya.

   Ikon di bawah adalah SVG sebaris: mewarisi `currentColor`, tajam di layar
   mana pun, dan ikut terkompresi bersama bundel (± 6 KB untuk seluruh set) —
   tanpa menambah satu pun paket baru.

   ATURAN MENGGAMBAR (patuhi saat menambah ikon baru, ini yang menjaga
   seluruh antarmuka terasa satu tangan):
     • kanvas 24×24, isi gambar di dalam kotak aman 3–21;
     • hanya garis (`fill: none`), tebal 1.75, ujung & sudut membulat;
     • tanpa warna sendiri — selalu `currentColor`, diwarnai oleh induknya;
     • bentuk sesedikit mungkin: siluet yang terbaca pada ukuran 16px.

   Pemakaian langsung:      <BellIcon className="h-5 w-5" />
   Pemakaian lewat nama:    <Icon name="bell" className="h-5 w-5" />
                            (untuk data — lihat ICONS di bawah)
   ========================================================================== */

import type { ComponentType, ReactNode } from 'react';

export interface IconProps {
  className?: string;
  /** Ikon yang berdiri sendiri (tanpa teks) wajib diberi label. */
  title?: string;
}

function Svg({ className = 'h-5 w-5', title, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {children}
    </svg>
  );
}

/* --- Navigasi & kerangka ------------------------------------------------- */

export const MenuIcon = (p: IconProps) => (
  <Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p}><path d="m9 6 6 6-6 6" /></Svg>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Svg {...p}><path d="m15 6-6 6 6 6" /></Svg>
);

export const ChevronUpIcon = (p: IconProps) => (
  <Svg {...p}><path d="m6 15 6-6 6 6" /></Svg>
);

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5.5 9.5V20a1 1 0 0 0 1 1H10v-5h4v5h3.5a1 1 0 0 0 1-1V9.5" />
  </Svg>
);

export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" />
  </Svg>
);

export const LogoutIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
    <path d="m15.5 16 4-4-4-4M19 12H9" />
  </Svg>
);

export const ExternalLinkIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4h6v6" /><path d="M20 4 10 14" />
    <path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
  </Svg>
);

export const SunIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
);

export const MoonIcon = (p: IconProps) => (
  <Svg {...p}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></Svg>
);

/* --- Komunikasi ---------------------------------------------------------- */

export const BellIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6" />
    <path d="M10.5 20a2 2 0 0 0 3 0" />
  </Svg>
);

export const MailIcon = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6 8.5-6" /></Svg>
);

export const SendIcon = (p: IconProps) => (
  <Svg {...p}><path d="M21 3 11.5 12.5" /><path d="M21 3 14.6 21l-3.1-7.5L4 10.4Z" /></Svg>
);

export const InboxIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 13h4l1.5 3h7L17 13h4" />
    <path d="M5.5 5h13l2.5 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z" />
  </Svg>
);

export const MegaphoneIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 10.5v3A1.5 1.5 0 0 0 5 15h2l8 4V5L7 9H5a1.5 1.5 0 0 0-1.5 1.5Z" />
    <path d="M18.5 9.5a3.5 3.5 0 0 1 0 5" />
    <path d="M7 15v4h3" />
  </Svg>
);

/* --- Waktu & tempat ------------------------------------------------------ */

export const CalendarIcon = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></Svg>
);

export const ClockIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" /></Svg>
);

export const MapPinIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
    <circle cx="12" cy="10" r="2.5" />
  </Svg>
);

export const UmbrellaIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5h-17A8.5 8.5 0 0 1 12 3.5Z" />
    <path d="M12 12v5.8a2.2 2.2 0 0 0 4.4 0" />
  </Svg>
);

export const GlobeIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.3 9.5h17.4M3.3 14.5h17.4" />
    <path d="M12 3c2.3 2.5 3.4 5.6 3.4 9s-1.1 6.5-3.4 9c-2.3-2.5-3.4-5.6-3.4-9S9.7 5.5 12 3Z" />
  </Svg>
);

/* --- Orang --------------------------------------------------------------- */

export const UserIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></Svg>
);

export const UsersIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9.5" cy="8" r="3.3" />
    <path d="M3.5 20a6 6 0 0 1 12 0" />
    <path d="M16.3 5.2a3.3 3.3 0 0 1 0 5.6" />
    <path d="M17.6 14.4A5.6 5.6 0 0 1 20.8 19" />
  </Svg>
);

export const UserCheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9.5" cy="8" r="3.3" />
    <path d="M3.5 20a6 6 0 0 1 9.6-4.3" />
    <path d="m15.4 18.2 1.9 1.9 3.4-3.8" />
  </Svg>
);

export const BriefcaseIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="7.5" width="18" height="12" rx="2" />
    <path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5" />
    <path d="M3 12.5h18" />
  </Svg>
);

export const IdCardIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="11" r="2.2" />
    <path d="M5.9 16.1a3.6 3.6 0 0 1 6.2 0" />
    <path d="M15 10h3.5M15 13.5h3.5" />
  </Svg>
);

export const AwardIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="9" r="5" />
    <path d="m8.8 13.3-1 7.2 4.2-2.3 4.2 2.3-1-7.2" />
  </Svg>
);

/* --- Berkas & arsip ------------------------------------------------------ */

export const FileIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V7Z" />
    <path d="M14 3v4h4" />
  </Svg>
);

export const FileTextIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V7Z" />
    <path d="M14 3v4h4" />
    <path d="M9 12.5h6M9 16h4" />
  </Svg>
);

export const FolderIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2.3 2.5h8.5A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18Z" />
  </Svg>
);

export const ArchiveIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="4.5" rx="1.2" />
    <path d="M5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5" />
    <path d="M10 12.5h4" />
  </Svg>
);

export const BoxIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m12 3 8.5 4.6v8.8L12 21l-8.5-4.6V7.6Z" />
    <path d="m3.5 7.6 8.5 4.6 8.5-4.6M12 12.2V21" />
  </Svg>
);

export const ReceiptIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5.5 3.5h13v17l-2.2-1.5-2.2 1.5-2.1-1.5-2.2 1.5-2.1-1.5-2.2 1.5Z" />
    <path d="M8.5 8.5h7M8.5 12.5h4.5" />
  </Svg>
);

export const ClipboardIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.5 5H7.5A1.5 1.5 0 0 0 6 6.5v13A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 16.5 5h-2" />
    <rect x="9" y="3" width="6" height="3.6" rx="1.2" />
    <path d="M9 12h6M9 16h4" />
  </Svg>
);

export const NewspaperIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5H16v13.5A1.5 1.5 0 0 0 17.5 20h-12A1.5 1.5 0 0 1 4 18.5Z" />
    <path d="M16 9h2.5A1.5 1.5 0 0 1 20 10.5v8a1.5 1.5 0 0 1-1.5 1.5" />
    <path d="M7 8.5h6M7 12h6M7 15.5h4" />
  </Svg>
);

export const PaperclipIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18.5 11.6 12 18.1a4.1 4.1 0 0 1-5.8-5.8l7.5-7.5a2.8 2.8 0 0 1 4 4l-7.5 7.5a1.5 1.5 0 0 1-2.1-2.1l6.6-6.6" />
  </Svg>
);

export const LinkIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.3 13.7a4.2 4.2 0 0 0 6 0l2.4-2.4a4.2 4.2 0 0 0-6-6l-1.3 1.3" />
    <path d="M13.7 10.3a4.2 4.2 0 0 0-6 0l-2.4 2.4a4.2 4.2 0 0 0 6 6l1.3-1.3" />
  </Svg>
);

export const TagIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 10.6V4.9a1.4 1.4 0 0 1 1.4-1.4h5.7a1.4 1.4 0 0 1 1 .4l8 8a1.4 1.4 0 0 1 0 2l-5.7 5.7a1.4 1.4 0 0 1-2 0l-8-8a1.4 1.4 0 0 1-.4-1Z" />
    <path d="M7.6 7.6h.01" />
  </Svg>
);

export const PinIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8.5 3.5h7L14.4 9.6l2.6 2.4v1.5H7v-1.5l2.6-2.4Z" />
    <path d="M12 13.5V21" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16" />
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
    <path d="m6.5 7 .9 12.1A1.5 1.5 0 0 0 8.9 20.5h6.2a1.5 1.5 0 0 0 1.5-1.4L17.5 7" />
    <path d="M10.5 11v5.5M13.5 11v5.5" />
  </Svg>
);

export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></Svg>
);

export const ShareIosIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v13" /><path d="m8 7 4-4 4 4" />
    <path d="M6 12H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
  </Svg>
);

/* --- Media --------------------------------------------------------------- */

export const ImageIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="8.5" cy="10" r="1.6" />
    <path d="m4 17.5 5-4.4 4.2 3.7 2.6-2.1 4.2 3.5" />
  </Svg>
);

export const VideoIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="6" width="12.5" height="12" rx="2" />
    <path d="m16.6 10.6 4.4-2.7v8.2l-4.4-2.7Z" />
  </Svg>
);

export const CameraIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8.5h2.8l1.4-2.4h7.6l1.4 2.4H20A1.5 1.5 0 0 1 21.5 10v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z" />
    <circle cx="12" cy="13.6" r="3.4" />
  </Svg>
);

/* --- Status & umpan balik ------------------------------------------------ */

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7" /></Svg>
);

export const CheckCircleIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.8 2.8L16 9.6" /></Svg>
);

export const XCircleIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></Svg>
);

export const AlertTriangleIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.3 4.4 2.9 17.2A2 2 0 0 0 4.6 20.2h14.8a2 2 0 0 0 1.7-3L13.7 4.4a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9.5v4" /><path d="M12 16.9h.01" />
  </Svg>
);

export const InfoIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11.2v5" /><path d="M12 7.7h.01" /></Svg>
);

export const LightbulbIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3a6 6 0 0 0-3.4 10.9c.6.5.9 1.1 1 1.6h4.8c.1-.5.4-1.1 1-1.6A6 6 0 0 0 12 3Z" />
    <path d="M9.6 18h4.8M10.6 20.7h2.8" />
  </Svg>
);

export const SparklesIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m10.5 3.5 1.7 4.3 4.3 1.7-4.3 1.7-1.7 4.3-1.7-4.3L4.5 9.5l4.3-1.7Z" />
    <path d="m17.8 14.6.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z" />
  </Svg>
);

export const LockIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4.5" y="10" width="15" height="10.5" rx="2" />
    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
  </Svg>
);

export const KeyIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="8" cy="15.5" r="3.5" />
    <path d="m10.6 13 8-8M17 6.6l2 2M14.6 9l1.8 1.8" />
  </Svg>
);

export const ShieldIcon = (p: IconProps) => (
  <Svg {...p}><path d="M12 3.2 19 6v6c0 4.5-2.9 7.6-7 9-4.1-1.4-7-4.5-7-9V6Z" /></Svg>
);

export const WifiOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m3 3 18 18" />
    <path d="M2.8 9.3a15 15 0 0 1 4.6-2.9M11.2 5.1a15 15 0 0 1 10 4.2" />
    <path d="M6.2 13a9.4 9.4 0 0 1 2.6-1.7M15 11.4a9.4 9.4 0 0 1 2.8 1.6" />
    <path d="M9.6 16.5a4.5 4.5 0 0 1 4.8 0" />
    <path d="M12 20h.01" />
  </Svg>
);

export const RefreshIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 12a8 8 0 1 1-2.4-5.7" />
    <path d="M20.2 3.8v4.7h-4.7" />
  </Svg>
);

export const EyeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3.2" />
  </Svg>
);

export const EyeOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.2 4" />
    <path d="M6.3 7.9A17.2 17.2 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 4-.9" />
    <path d="M9.8 9.9a3.2 3.2 0 0 0 4.4 4.4" />
    <path d="m3 3 18 18" />
  </Svg>
);

export const SearchIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
);

export const StarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m12 4 2.6 5.2 5.8.9-4.2 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.2-4 5.8-.9Z" />
  </Svg>
);

export const PlusSquareIcon = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" /></Svg>
);

/* --- Alat & kerja -------------------------------------------------------- */

export const PencilIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20.2h4l10.4-10.4a2.6 2.6 0 0 0-3.7-3.7L4.4 16.5Z" />
    <path d="m13.8 6.6 3.7 3.7" />
  </Svg>
);

export const SignatureIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 16.5c2.8-5.6 4.7-8.4 5.8-8.4 1.4 0 .6 4-.7 6.1-.8 1.3 1.8-1.8 3.2-1.8 1.3 0 .7 1.9 2 1.9 1 0 2-.7 3-1.8" />
    <path d="M4 20.5h16" />
  </Svg>
);

export const WalletIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h13.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5Z" />
    <path d="M3.5 8.5V6.8A1.5 1.5 0 0 1 5 5.3h10.5" />
    <path d="M16.2 13h.01" />
  </Svg>
);

export const BoltIcon = (p: IconProps) => (
  <Svg {...p}><path d="M13.2 3 5.6 13.6h5.8l-.6 7.4 7.6-10.6h-5.8Z" /></Svg>
);

export const WrenchIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15.6 3.4a5.2 5.2 0 0 0-5.9 6.7l-6.1 6.1a2.1 2.1 0 0 0 3 3l6.1-6.1a5.2 5.2 0 0 0 6.7-5.9l-3 3-2.7-.8-.8-2.7Z" />
  </Svg>
);

export const LayersIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m12 3 8.5 4.4L12 11.8 3.5 7.4Z" />
    <path d="m3.8 12 8.2 4.3 8.2-4.3" />
    <path d="m3.8 16.4 8.2 4.3 8.2-4.3" />
  </Svg>
);

export const PuzzleIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.2 4.6a1.9 1.9 0 0 1 3.6 0v1.5h2.7a1 1 0 0 1 1 1v2.7h1.5a1.9 1.9 0 0 1 0 3.6h-1.5v2.7a1 1 0 0 1-1 1h-2.7v-1.5a1.9 1.9 0 0 0-3.6 0v1.5H7.5a1 1 0 0 1-1-1v-2.7H5a1.9 1.9 0 0 1 0-3.6h1.5V7.1a1 1 0 0 1 1-1h2.7Z" />
  </Svg>
);

export const BuildingIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20.5V7.2L12 3.5l8 3.7v13.3" />
    <path d="M3 20.5h18" />
    <path d="M9.8 20.5V16h4.4v4.5" />
    <path d="M9 9.8h.01M12 9.8h.01M15 9.8h.01M9 13h.01M15 13h.01" />
  </Svg>
);

/* ============================================================================
   REGISTRI NAMA → IKON
   ----------------------------------------------------------------------------
   File DATA (types/misc.ts, panduanData.ts, daftar pintasan Beranda) tidak
   boleh mengimpor komponen React: ia hanya menyebut NAMA ikon, dan komponen
   yang menampilkannya memanggil <Icon name={...} />. Nama inilah pengganti
   emoji yang dulu ditempel di dalam data.

   Registri ini juga yang dibaca halaman QA UI Kit untuk menggambar galeri
   ikon — menambah ikon baru otomatis muncul di sana.
   ========================================================================== */

/* Berkas ini memang berisi komponen DAN data pendampingnya (registri di bawah).
   Memisahkan registri ke berkas lain justru menimbulkan impor melingkar —
   registri butuh komponennya, komponen <Icon> butuh registrinya. Yang hilang
   hanyalah Fast Refresh untuk berkas ikon saat pengembangan. */
// eslint-disable-next-line react-refresh/only-export-components
export const ICONS = {
  alert: AlertTriangleIcon,
  archive: ArchiveIcon,
  award: AwardIcon,
  bell: BellIcon,
  bolt: BoltIcon,
  box: BoxIcon,
  briefcase: BriefcaseIcon,
  building: BuildingIcon,
  calendar: CalendarIcon,
  camera: CameraIcon,
  check: CheckIcon,
  'check-circle': CheckCircleIcon,
  clipboard: ClipboardIcon,
  clock: ClockIcon,
  close: CloseIcon,
  download: DownloadIcon,
  eye: EyeIcon,
  'eye-off': EyeOffIcon,
  'external-link': ExternalLinkIcon,
  file: FileIcon,
  'file-text': FileTextIcon,
  folder: FolderIcon,
  globe: GlobeIcon,
  home: HomeIcon,
  'id-card': IdCardIcon,
  image: ImageIcon,
  inbox: InboxIcon,
  info: InfoIcon,
  key: KeyIcon,
  layers: LayersIcon,
  lightbulb: LightbulbIcon,
  link: LinkIcon,
  lock: LockIcon,
  logout: LogoutIcon,
  mail: MailIcon,
  'map-pin': MapPinIcon,
  megaphone: MegaphoneIcon,
  menu: MenuIcon,
  moon: MoonIcon,
  newspaper: NewspaperIcon,
  paperclip: PaperclipIcon,
  pencil: PencilIcon,
  pin: PinIcon,
  'plus-square': PlusSquareIcon,
  puzzle: PuzzleIcon,
  receipt: ReceiptIcon,
  refresh: RefreshIcon,
  search: SearchIcon,
  send: SendIcon,
  settings: SettingsIcon,
  'share-ios': ShareIosIcon,
  shield: ShieldIcon,
  signature: SignatureIcon,
  sparkles: SparklesIcon,
  star: StarIcon,
  tag: TagIcon,
  sun: SunIcon,
  trash: TrashIcon,
  umbrella: UmbrellaIcon,
  user: UserIcon,
  'user-check': UserCheckIcon,
  users: UsersIcon,
  video: VideoIcon,
  wallet: WalletIcon,
  'wifi-off': WifiOffIcon,
  wrench: WrenchIcon,
  'x-circle': XCircleIcon,
} satisfies Record<string, ComponentType<IconProps>>;

export type IconName = keyof typeof ICONS;

/** Daftar nama ikon — dipakai galeri QA UI Kit. */
// eslint-disable-next-line react-refresh/only-export-components
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/**
 * Menggambar ikon berdasarkan namanya. Dipakai saat ikon datang dari DATA
 * (kategori notifikasi, pintasan beranda) alih-alih ditulis langsung di JSX.
 * Nama yang tidak dikenal jatuh ke ikon info, bukan kotak kosong.
 */
export function Icon({
  name,
  className,
  title,
}: IconProps & { name: IconName | (string & {}) }) {
  const Cmp = (ICONS as Record<string, ComponentType<IconProps>>)[name] ?? InfoIcon;
  return <Cmp className={className} title={title} />;
}
