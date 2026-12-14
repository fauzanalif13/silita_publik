/* ============================================================================
   PEMINDAI LUAPAN MENDATAR
   ----------------------------------------------------------------------------
   Aturan tata letak SILITA: HALAMAN tidak boleh bisa digeser ke samping;
   yang boleh hanyalah KOMPONEN tertentu di dalam wadah `table-scroll`
   (grid kalender, tabel persuratan, bilah tab).

   Masalahnya, pelanggaran aturan itu tidak menimbulkan galat apa pun — ia
   hanya "terasa aneh" saat dibuka di ponsel: navigasi bawah tampak meleset,
   kartu terpotong, halaman bergeser sendiri saat digulir. Modul ini mengubah
   gejala tersebut menjadi temuan yang bisa dibaca: satu fungsi yang mengukur
   halaman apa adanya lewat `getBoundingClientRect`, lalu menunjuk elemen mana
   yang melewati tepi layar.

   Dipakai dua tempat:
     • halaman QA UI Kit — tombol "Pindai halaman ini";
     • DashboardLayout saat mode pengembangan — peringatan otomatis di konsol
       setiap kali berpindah rute.
   ========================================================================== */

export interface Pelanggar {
  /** Petunjuk singkat elemen: `div.card-hover` */
  selector: string;
  /** Selisih piksel elemen melewati tepi kanan layar. */
  lewat: number;
  lebar: number;
  /** Cuplikan teks di dalamnya — untuk menemukannya di layar. */
  teks: string;
}

export interface LaporanLuapan {
  /** Lebar viewport saat pemindaian. */
  lebarLayar: number;
  /** Lebar total dokumen — lebih besar dari layar berarti halaman meluap. */
  lebarDokumen: number;
  /** Halaman benar-benar bisa digeser mendatar (inilah yang dilarang). */
  halamanMeluap: boolean;
  /** Elemen yang melewati tepi layar, diurutkan dari yang paling parah. */
  pelanggar: Pelanggar[];
  /** Jumlah wadah gulir komponen yang sah — ini TIDAK dianggap pelanggaran. */
  wadahGulirSah: number;
}

/**
 * Apakah elemen ini sudah "dikurung" oleh salah satu induknya?
 *
 * Elemen yang meluap TIDAK selalu jadi masalah: begitu ada induk yang memotong
 * atau menggulir isinya (`overflow` selain `visible`), kelebihan itu berhenti
 * di situ dan tidak pernah sampai menggeser halaman. Dua contoh yang paling
 * sering muncul di SILITA: tabel lebar di dalam wadah `table-scroll`, dan
 * lingkaran kabur dekoratif pada halaman masuk yang memang sengaja
 * ditempatkan separuh di luar bingkainya.
 *
 * Tanpa pemeriksaan ini, laporan dipenuhi temuan semu — dan laporan yang
 * berisik adalah laporan yang berhenti dibaca orang.
 */
function terkurungInduk(el: Element, batas: Element): boolean {
  for (let p = el.parentElement; p && p !== batas && p !== document.body; p = p.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(p);
    if (overflowX !== 'visible' || overflowY !== 'visible') return true;
  }
  return false;
}

/**
 * Wadah isi halaman — batas pengukuran.
 *
 * `<main>` dasbor memakai `overflow-x: clip` sebagai penahan terakhir supaya
 * luapan tidak pernah menjadi area yang bisa digeser di ponsel. Tanpa batas
 * ini, penahan tersebut membuat SELURUH elemen dianggap "sudah terkurung" dan
 * laporan selalu kosong — persis saat ia paling dibutuhkan. Karena itu
 * pengukuran dilakukan terhadap lebar wadah ini, dan penelusuran induk berhenti
 * di sini.
 */
function wadahIsi(): Element {
  return document.querySelector('main') ?? document.body;
}

/** Nama ringkas sebuah elemen untuk ditampilkan di laporan. */
function namaElemen(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const kelas = (el.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join('.');
  return kelas ? `${tag}.${kelas}` : tag;
}

/**
 * Ukur halaman yang sedang tampil.
 *
 * `toleransi` 1px disengaja: pembulatan sub-piksel pada layar ber-DPR pecahan
 * (mis. Android 2.75×) rutin menghasilkan selisih 0,5px yang tidak kasat mata.
 */
export function auditOverflow(toleransi = 1): LaporanLuapan {
  const doc = document.documentElement;
  const batas = wadahIsi();
  const kotakBatas = batas.getBoundingClientRect();
  // Tepi kanan area isi — inilah garis yang tidak boleh dilewati elemen.
  const tepiKanan = kotakBatas.right;
  const tepiKiri = kotakBatas.left;
  const lebarLayar = doc.clientWidth;
  const pelanggar: Pelanggar[] = [];
  let wadahGulirSah = 0;

  for (const el of Array.from(batas.querySelectorAll<HTMLElement>('*'))) {
    // Wadah gulir komponen memang BOLEH memuat isi yang lebih lebar dari
    // layar — itu justru tujuannya. Isi di dalamnya ikut dilewati.
    if (el.classList.contains('table-scroll')) {
      wadahGulirSah += 1;
      continue;
    }
    if (terkurungInduk(el, batas)) continue;

    const gaya = getComputedStyle(el);
    // Lapisan melayang (modal, toast, laci) diposisikan terhadap LAYAR, bukan
    // halaman, sehingga tidak pernah bisa membuat halaman bergeser.
    if (gaya.position === 'fixed') continue;
    if (gaya.display === 'none' || gaya.visibility === 'hidden') continue;

    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;

    const lewat = Math.round(Math.max(r.right - tepiKanan, tepiKiri - r.left));
    if (lewat > toleransi) {
      pelanggar.push({
        selector: namaElemen(el),
        lewat,
        lebar: Math.round(r.width),
        teks: (el.textContent ?? '').trim().slice(0, 60),
      });
    }
  }

  // Induk yang meluap hampir selalu ikut terbawa anaknya. Urutkan dari yang
  // paling parah dan cukup ambil sepuluh — sisanya biasanya gejala yang sama.
  pelanggar.sort((a, b) => b.lewat - a.lewat);

  return {
    lebarLayar,
    lebarDokumen: doc.scrollWidth,
    halamanMeluap: doc.scrollWidth > lebarLayar + toleransi,
    pelanggar: pelanggar.slice(0, 10),
    wadahGulirSah,
  };
}
