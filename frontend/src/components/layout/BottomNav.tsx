/* =====================================================================
   BottomNav — navigasi bawah khusus ponsel.
   ---------------------------------------------------------------------
   ALASAN KEBERADAANNYA: setelah SILITA dipasang sebagai aplikasi, tidak ada
   lagi bilah alamat maupun tombol kembali peramban. Satu-satunya jalan
   berpindah halaman dulu adalah tombol ☰ di pojok kiri ATAS — sudut yang
   paling sulit dijangkau jempol pada ponsel layar besar.

   Empat tujuan yang paling sering dibuka kini berada di tepi bawah, tempat
   jempol beristirahat. Menu lengkap tetap bisa dibuka lewat tombol ☰ di
   topbar — sengaja TIDAK diduplikasi di sini agar bar ini genap 4 item
   (rapi & konsisten di semua halaman). Di layar ≥1024px komponen ini tidak
   digambar sama sekali (sidebar sudah permanen).
   ===================================================================== */

import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { BellIcon, CalendarIcon, HomeIcon, MailIcon } from '../icons';

const itemClass =
  'flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 pt-1.5 pb-1 text-[10.5px] font-semibold transition cursor-pointer';

export default function BottomNav() {
  const navRef = useRef<HTMLElement>(null);

  /*
    MENJAGA BILAH INI TETAP PRESISI SAAT HALAMAN TER-ZOOM.

    `position: fixed` menempel pada viewport TATA LETAK, bukan pada bagian
    layar yang benar-benar terlihat. Selama halaman tidak diperbesar keduanya
    sama persis, sehingga bilah ini duduk rapi di tepi bawah. Namun sekali
    pengguna mencubit layar — sering tanpa sengaja, saat menggeser kalender
    atau tabel yang lebar — viewport yang terlihat menjadi lebih kecil dan bisa
    digeser ke mana-mana, sementara bilah ini tetap menempel pada viewport tata
    letak yang lama. Akibatnya persis seperti yang terlihat di ponsel: menu
    "Beranda" terpotong di tepi kiri, jarak antaritem terlihat meleset, dan
    bila digeser cukup jauh bilahnya lenyap sama sekali dari layar.

    `visualViewport` melaporkan bagian layar yang benar-benar dilihat pengguna.
    Selama tidak ada zoom, tidak ada satu pun gaya yang disentuh (`scale` 1 dan
    tanpa geseran) — perilaku bawaan dibiarkan apa adanya. Begitu ter-zoom,
    bilah dipindahkan ke tepi bawah area yang terlihat dengan lebar yang sama,
    sehingga ia tetap utuh dan sejajar seperti di halaman mana pun.

    Peramban tanpa `visualViewport` (jarang, dan hanya di desktop lawas) cukup
    memakai perilaku bawaannya.
  */
  useEffect(() => {
    const vv = window.visualViewport;
    const el = navRef.current;
    if (!vv || !el) return;

    let frame = 0;
    const sinkronkan = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const terZoom = vv.scale > 1.01 || vv.offsetLeft > 0.5 || vv.offsetTop > 0.5;
        if (!terZoom) {
          // Kembalikan ke posisi bawaan CSS.
          el.style.left = '';
          el.style.right = '';
          el.style.width = '';
          el.style.bottom = '';
          return;
        }
        // Jarak dari dasar viewport tata letak ke dasar area yang terlihat.
        const dariBawah = document.documentElement.clientHeight - (vv.offsetTop + vv.height);
        el.style.left = `${vv.offsetLeft}px`;
        el.style.right = 'auto';
        el.style.width = `${vv.width}px`;
        el.style.bottom = `${Math.max(0, dariBawah)}px`;
      });
    };

    sinkronkan();
    vv.addEventListener('resize', sinkronkan);
    vv.addEventListener('scroll', sinkronkan);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', sinkronkan);
      vv.removeEventListener('scroll', sinkronkan);
    };
  }, []);

  const links = [
    { to: '/dashboard', label: 'Beranda', Icon: HomeIcon, end: true },
    // Buku Surat — satu tujuan untuk SEMUA peran. Di dalamnya surat keluar
    // terbuka bagi siapa pun, sementara surat masuk muncul sebagai tab
    // tambahan bagi pemegang hak Kearsipan.
    { to: '/dashboard/nomor-surat', label: 'Surat', Icon: MailIcon, end: false },
    { to: '/dashboard/kalender', label: 'Kalender', Icon: CalendarIcon, end: false },
    { to: '/dashboard/notifikasi/semua', label: 'Notifikasi', Icon: BellIcon, end: false },
  ];

  return (
    <nav
      ref={navRef}
      aria-label="Navigasi cepat"
      /*
        LATAR SENGAJA PEKAT, TANPA `backdrop-blur`.

        Versi sebelumnya memakai latar 95% + `backdrop-blur-md`. Blur pada
        elemen `position: fixed` memaksa Chrome menggambar lapisan tersendiri
        yang isinya harus disusun ulang setiap kali halaman bergulir — dan pada
        sejumlah ponsel Android lapisan itu sesekali GAGAL tergambar, sehingga
        bilah bawah "hilang sendiri" lalu muncul lagi setelah disentuh. Halaman
        Kalender paling sering memunculkannya karena isinya paling padat.

        Warna pekat menghilangkan lapisan blur itu sekaligus membuat label tetap
        terbaca di atas grid kalender yang berwarna-warni. `translateZ(0)`
        mengunci bilah ini pada lapisannya sendiri supaya tidak ikut digambar
        ulang bersama isi halaman.
      */
      style={{ transform: 'translateZ(0)' }}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-border)] bg-[var(--color-background)] pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_3px_-1px_rgb(30_42_140/0.08)] lg:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch gap-0.5 px-2 py-1">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              `${itemClass} ${
                isActive
                  ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                  : 'text-[var(--color-text-secondary)] active:bg-[var(--color-surface)]'
              }`
            }
          >
            <l.Icon className="h-[22px] w-[22px]" />
            <span className="leading-none">{l.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
