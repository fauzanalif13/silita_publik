// ============================================================================
// SidebarNav — komponen navigasi sidebar SILITA (modular, dipakai
// DashboardLayout). Prinsip UX:
//   1. TANPA hover-menu — semua submenu dibuka/ditutup dengan KLIK
//      (collapse & hide), sehingga konsisten di desktop maupun mobile.
//   2. Menu induk yang punya submenu TIDAK bernavigasi — halaman utamanya
//      dijadikan entri anak tersendiri (mis. Berita → "Kelola Berita").
//   2b. Submenu boleh BERTINGKAT (anak → cucu), mis. Arsip & Penyusutan →
//      Audit Kearsipan → Unit Pengolah. NavParent memanggil dirinya sendiri
//      untuk anak yang punya anak, jadi kedalamannya tidak dibatasi.
//   3. Setiap grup punya warna aksen sendiri (titik pada judul grup + garis
//      pada item aktif) agar Superadmin cepat mengenali jenis menu.
// ============================================================================

import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDownIcon } from '../icons';

/** Warna aksen per grup menu — kunci tema visual sidebar. */
export interface NavAccent {
  /** Titik kecil di samping judul grup, mis. "bg-sky-400". */
  dot: string;
  /** Garis vertikal pada item aktif, mis. "bg-sky-400". */
  bar: string;
  /** Warna teks judul grup saat terbuka, mis. "text-sky-300". */
  title: string;
}

export interface NavItem {
  to: string;
  label: string;
  /** Ikon opsional — sidebar utama SILITA tampil bersih tanpa emoji. */
  icon?: string;
  end?: boolean;
  /** Submenu — induk menjadi tombol collapse (bukan tautan). */
  children?: NavItem[];
}

export interface NavGroupDef {
  title: string;
  accent: NavAccent;
  items: NavItem[];
}

/** Palet aksen siap pakai per jenis menu. */
export const NAV_ACCENTS = {
  umum: { dot: 'bg-sky-400', bar: 'bg-sky-400', title: 'text-sky-300' },
  cms: { dot: 'bg-amber-400', bar: 'bg-amber-400', title: 'text-amber-300' },
  surat: { dot: 'bg-emerald-400', bar: 'bg-emerald-400', title: 'text-emerald-300' },
  admin: { dot: 'bg-rose-400', bar: 'bg-rose-400', title: 'text-rose-300' },
  super: { dot: 'bg-fuchsia-400', bar: 'bg-fuchsia-400', title: 'text-fuchsia-300' },
  about: { dot: 'bg-violet-400', bar: 'bg-violet-400', title: 'text-violet-300' },
} as const satisfies Record<string, NavAccent>;

/**
 * Apakah salah satu keturunan sebuah item merupakan rute yang sedang aktif?
 * Dipakai untuk menyorot induk dan membuka submenu secara otomatis — termasuk
 * saat rute aktif berada dua tingkat di bawahnya.
 */
function adaYangAktif(items: NavItem[] | undefined, pathname: string): boolean {
  return (
    items?.some(
      (i) =>
        pathname === i.to ||
        (!i.end && pathname.startsWith(`${i.to}/`)) ||
        adaYangAktif(i.children, pathname),
    ) ?? false
  );
}

/** Ikon chevron pembuka/penutup. */
function Chevron({ open }: { open: boolean }) {
  return (
    <ChevronDownIcon
      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
    />
  );
}

/** Tautan tunggal dengan garis aksen saat aktif. */
function NavLeaf({
  item,
  accent,
  onNavigate,
  child = false,
}: {
  item: NavItem;
  accent: NavAccent;
  onNavigate: () => void;
  child?: boolean;
}) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `relative flex items-center gap-3 rounded-xl pl-4 pr-3 ${
          child ? 'py-2' : 'py-2.5'
        } text-sm transition-colors duration-150 ${
          isActive
            ? 'bg-white/[0.09] font-semibold text-white'
            : 'font-medium text-white/65 hover:bg-white/[0.06] hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span
              className={`absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-full ${accent.bar}`}
            />
          )}
          {item.icon && <span className={child ? 'text-sm' : ''}>{item.icon}</span>}
          <span className="flex-1">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

/**
 * Item bersubmenu: induk = tombol collapse (klik untuk buka/tutup, tidak
 * bernavigasi). Otomatis terbuka & disorot bila salah satu anaknya aktif.
 */
function NavParent({
  item,
  accent,
  onNavigate,
  child = false,
}: {
  item: NavItem;
  accent: NavAccent;
  onNavigate: () => void;
  /** True bila induk ini sendiri merupakan submenu (tingkat kedua ke bawah). */
  child?: boolean;
}) {
  const location = useLocation();
  const childActive = adaYangAktif(item.children, location.pathname);
  const [open, setOpen] = useState(childActive);

  // Buka otomatis saat berpindah ke rute anak (mis. lewat tautan lain).
  useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`relative flex w-full cursor-pointer items-center gap-3 rounded-xl pl-4 pr-3 ${
          child ? 'py-2' : 'py-2.5'
        } text-sm transition-colors duration-150 ${
          childActive
            ? 'bg-white/[0.09] font-semibold text-white'
            : 'font-medium text-white/65 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        {childActive && (
          <span
            className={`absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-full ${accent.bar}`}
          />
        )}
        {item.icon && <span>{item.icon}</span>}
        <span className="flex-1 text-left">{item.label}</span>
        <Chevron open={open} />
      </button>

      <div
        className={`grid transition-all duration-200 ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <nav className="mt-1 ml-4 space-y-0.5 border-l border-white/[0.08] pl-2.5">
            {item.children!.map((c) =>
              c.children?.length ? (
                <NavParent key={c.to} item={c} accent={accent} onNavigate={onNavigate} child />
              ) : (
                <NavLeaf key={c.to} item={c} accent={accent} onNavigate={onNavigate} child />
              ),
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}

/**
 * Satu grup menu yang dapat dilipat dengan KLIK. Terbuka otomatis bila memuat
 * rute aktif; judul grup diberi titik aksen sesuai jenis menu.
 */
export function NavSection({
  group,
  onNavigate,
  defaultOpen = false,
}: {
  group: NavGroupDef;
  onNavigate: () => void;
  defaultOpen?: boolean;
}) {
  const location = useLocation();
  const containsActive = adaYangAktif(group.items, location.pathname);
  const [open, setOpen] = useState(containsActive || defaultOpen);

  useEffect(() => {
    if (containsActive) setOpen(true);
  }, [containsActive]);

  if (group.items.length === 0) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center gap-2 px-3 py-2 mt-3 first:mt-0 rounded-lg group cursor-pointer"
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${group.accent.dot}`} />
        <span
          className={`flex-1 text-left text-[10px] font-semibold uppercase tracking-[0.16em] transition-colors ${
            open ? group.accent.title : 'text-white/40'
          } group-hover:text-white/80`}
        >
          {group.title}
        </span>
        <span className="text-white/40">
          <Chevron open={open} />
        </span>
      </button>

      <div
        className={`grid transition-all duration-200 ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <nav className="space-y-0.5 pt-1">
            {group.items.map((item) =>
              item.children?.length ? (
                <NavParent key={item.to} item={item} accent={group.accent} onNavigate={onNavigate} />
              ) : (
                <NavLeaf key={item.to} item={item} accent={group.accent} onNavigate={onNavigate} />
              ),
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
