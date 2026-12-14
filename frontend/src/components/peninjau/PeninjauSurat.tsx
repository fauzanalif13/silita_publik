/* ============================================================================
   PeninjauSurat — "mengintip" isi surat tanpa meninggalkan formulir.
   ----------------------------------------------------------------------------
   MASALAH YANG DIPECAHKAN. Rekognisi otomatis mengisi sebagian besar kolom,
   tetapi tidak semuanya: ringkasan, catatan, disposisi, dan hal-hal yang memang
   tidak tercetak di surat tetap harus diketik petugas. Untuk melihatnya petugas
   harus MENINGGALKAN halaman registrasi — membuka berkas PDF di tab atau
   aplikasi lain, lalu bolak-balik. Di ponsel itu berarti berpindah aplikasi,
   dan formulir yang sedang diisi berisiko hilang.

   TIGA BENTUK, MENURUT TEMPAT PEMAKAIANNYA.

     • 'kolom'    — layar lebar, pada formulir registrasi. Peninjau adalah KOLOM
       NYATA di dalam tata letak halaman (grid dua kolom), bukan lapisan yang
       melayang di atasnya. Halamannya `sticky` sehingga tetap terlihat selagi
       formulir digulir. Ini bukan selera: sebagai lapisan `fixed`, tepi atas
       panel berhenti tepat di garis bawah topbar dan terlihat "terpotong" saat
       halaman digulir — sementara sebagai kolom, ia hidup di dalam area isi dan
       batas atasnya tidak pernah bersinggungan dengan topbar.

     • 'menempel' — ponsel, pada formulir registrasi. Kartu biasa di dalam
       halaman yang `sticky` di bawah topbar. Saat digulir ke bawah ia MENGUNCUP
       sendiri menjadi satu bilah tipis berisi nama berkas; diketuk, isinya
       terbuka lagi. Formulir tidak pernah tertutup. Penguncupan dideteksi satu
       IntersectionObserver atas satu elemen penanda — tanpa pendengar gulir,
       jadi tidak membebani penggulirannya.

     • 'lapisan'  — Buku Surat, yang memang tidak punya formulir: lembar dari
       bawah di ponsel, panel melayang di tepi kanan pada layar lebar.

   RUANG UNTUK ISI SURAT ADALAH YANG PALING BERHARGA DI SINI. Karena itu
   kepalanya ditekan menjadi SATU baris (tab, nama berkas, dan tombol aksi
   berbagi baris yang sama), dan kotak pencarian beserta pintasan labelnya
   DAPAT DILIPAT — terlipat secara bawaan. Dua hal itu saja mengembalikan ±90px
   tinggi kepada teks suratnya.

   PELAJARAN YANG MAHAL — KENAPA MODE 'lapisan' MEMAKAI `createPortal`. Lapisan
   `position: fixed` di aplikasi ini tidak boleh digambar dari dalam halaman:
   pembungkus `.page-enter` menganimasikan `transform`, dan selama animasi itu
   berstatus "mengisi", pembungkus tersebut menjadi containing block bagi
   keturunan `position: fixed` — lapisan yang seharusnya menempel pada LAYAR
   malah menempel pada KOTAK HALAMAN. Akarnya sudah diperbaiki di index.css
   (`fill-mode: backwards`); portal di sini adalah lapis kedua.
   ========================================================================== */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../icons';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useScrollLock } from '../../hooks/useScrollLock';
import {
  isPdf,
  LABEL_METODE,
  LEBAR_PENINJAU,
  PINTASAN_CARI,
  potongCocok,
  srcPdfBersih,
  type TargetIsi,
} from './peninjau';

/** Tinggi kartu menempel saat terbuka di ponsel. */
const TINGGI_MENEMPEL = 'h-[46vh]';

/**
 * Bayangan pembatas.
 *
 * Peninjau melayang di atas formulir yang tetap bergulir di belakangnya. Tanpa
 * batas yang jelas, kedua area itu terbaca sebagai satu bidang dan pengguna
 * tidak tahu mana yang sedang ia gulir. Bayangan lembut + garis tipis
 * setengah-transparan memberi kedalaman tanpa menjadi kotak yang berat.
 */
const BAYANGAN_PEMBATAS =
  'ring-1 ring-slate-900/5 dark:ring-white/10 ' +
  'shadow-[0_2px_4px_-2px_rgba(15,23,42,0.10),0_10px_24px_-8px_rgba(15,23,42,0.22)]';

interface PeninjauSuratProps {
  /**
   * 'kolom'    — kolom sticky di samping formulir (layar lebar).
   * 'menempel' — kartu sticky di dalam halaman (ponsel).
   * 'lapisan'  — lembar/panel melayang (Buku Surat).
   */
  mode?: 'kolom' | 'menempel' | 'lapisan';
  /** Dipakai mode 'lapisan'. Mode 'kolom'/'menempel' dikendalikan halaman. */
  terbuka?: boolean;
  onTutup: () => void;
  /** URL berkas surat (PDF atau gambar). Kosong = peninjau tidak digambar. */
  fileUrl?: string;
  fileName?: string;
  /** Teks hasil rekognisi. Kosong = tab Teks menampilkan keadaan kosong. */
  extractedText?: string;
  extractMethod?: string;
  /**
   * Kolom yang bisa diisi dari sorotan teks. Kosongkan untuk mode BACA SAJA
   * (mis. saat mengintip dari Buku Surat, yang memang tidak punya formulir).
   */
  targetIsi?: TargetIsi[];
  onIsi?: (key: string, nilai: string) => void;
}

export default function PeninjauSurat({
  mode = 'lapisan',
  terbuka = true,
  onTutup,
  fileUrl,
  fileName,
  extractedText,
  extractMethod,
  targetIsi,
  onIsi,
}: PeninjauSuratProps) {
  const layarLebar = useMediaQuery('(min-width: 1024px)');
  const menempel = mode === 'menempel';
  const kolom = mode === 'kolom';
  const lapisan = mode === 'lapisan';

  // Ponsel membuka tab Teks lebih dulu: di sanalah pekerjaan mencocokkan
  // sebenarnya terjadi, dan ia tidak bergantung pada kemampuan peramban
  // menggambar PDF di dalam halaman.
  const [tab, setTab] = useState<'berkas' | 'teks'>(() => (layarLebar ? 'berkas' : 'teks'));
  const [cariBuka, setCariBuka] = useState(false);
  const [cari, setCari] = useState('');
  const [sorotan, setSorotan] = useState('');
  const [zoomGambar, setZoomGambar] = useState(1);
  const [autoKuncup, setAutoKuncup] = useState(false);
  const [dipaksaBuka, setDipaksaBuka] = useState(false);
  const preRef = useRef<HTMLPreElement>(null);
  const penandaRef = useRef<HTMLDivElement>(null);

  // Gulir halaman dikunci HANYA untuk lembar ponsel. Kolom & kartu menempel
  // bukan lapisan modal: formulir di sebelahnya memang harus tetap bisa digulir
  // dan diisi selagi surat dibaca.
  useScrollLock(lapisan && terbuka && !layarLebar);

  const onTutupRef = useRef(onTutup);
  useEffect(() => {
    onTutupRef.current = onTutup;
  }, [onTutup]);

  useEffect(() => {
    if (!lapisan) return; // kolom & kartu menempel tidak ditutup dengan Esc
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onTutupRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lapisan]);

  /*
    Penguncupan otomatis di ponsel. Satu elemen penanda setinggi 1px diletakkan
    TEPAT DI ATAS kartu; begitu ia tergulir lewat batas atas layar, kartu
    menguncup. Memakai IntersectionObserver, bukan pendengar `scroll`: peramban
    menghitungnya sendiri, jauh lebih murah daripada memanggil React pada setiap
    piksel gulir — penggulirannya tetap mulus di ponsel kelas bawah.
  */
  useEffect(() => {
    if (!menempel || layarLebar) return;
    const el = penandaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const io = new IntersectionObserver(
      ([entri]) => {
        setAutoKuncup(!entri.isIntersecting);
        // Kembali ke puncak halaman = kembali ke keadaan awal.
        if (entri.isIntersecting) setDipaksaBuka(false);
      },
      { rootMargin: '-64px 0px 0px 0px', threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [menempel, layarLebar]);

  const adaTeks = Boolean(extractedText && extractedText.trim() !== '');
  const bisaIsi = Boolean(targetIsi && targetIsi.length > 0 && onIsi);
  const kuncup = menempel && autoKuncup && !dipaksaBuka;

  const potongan = useMemo(() => potongCocok(extractedText ?? '', cari), [extractedText, cari]);
  const jumlahCocok = potongan.filter((p) => p.cocok).length;

  /** Baca teks yang disorot — hanya bila sorotannya memang di dalam teks surat. */
  const bacaSorotan = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const pre = preRef.current;
    if (!pre || !sel.anchorNode || !pre.contains(sel.anchorNode)) return;
    const nilai = sel.toString().trim();
    if (nilai !== '') setSorotan(nilai);
  };

  const lepasSorotan = () => {
    setSorotan('');
    window.getSelection()?.removeAllRanges();
  };

  const isiKe = (t: TargetIsi) => {
    if (!onIsi) return;
    // Kolom satu baris: pergantian baris & spasi ganda dirapatkan, karena teks
    // hasil pdftotext/OCR penuh spasi perataan kolom.
    onIsi(t.key, t.multiline ? sorotan : sorotan.replace(/\s+/g, ' ').trim());
    lepasSorotan();
  };

  const salinSorotan = async () => {
    try {
      await navigator.clipboard.writeText(sorotan);
    } catch {
      /* Clipboard tidak tersedia (mis. non-HTTPS) — bukan galat fatal. */
    }
  };

  const gantiTab = (nilai: 'berkas' | 'teks') => {
    setTab(nilai);
    lepasSorotan();
  };

  // Mode yang tidak cocok dengan lebar layar saat ini tidak menggambar apa pun:
  // 'kolom' hanya untuk layar lebar, 'menempel' hanya untuk ponsel. Halaman
  // memasang keduanya sekaligus dan membiarkan lebar layar yang memilih.
  if (!fileUrl) return null;
  if (kolom && !layarLebar) return null;
  if (menempel && layarLebar) return null;

  const pdf = isPdf(fileUrl);

  // ------------------------------------------------------------ kepala satu baris ---

  /**
   * Kepala peninjau — SATU baris berisi tab, nama berkas, dan tombol aksi.
   *
   * Sebelumnya dua baris: judul + nama berkas di atas, deretan tab di bawahnya.
   * Keduanya menghabiskan ±90px yang jauh lebih berguna untuk isi suratnya.
   * Judul "Isi surat" dihapus karena tidak menjelaskan apa pun yang tidak sudah
   * terlihat; nama berkas dipertahankan tetapi menyusut menjadi keterangan
   * kecil yang terpotong rapi.
   */
  const kepala = (aksiKanan: React.ReactNode) => (
    <div className="flex shrink-0 items-center gap-1 border-b border-[var(--color-border)] px-2 py-1.5">
      <div className="flex shrink-0 rounded-lg bg-[var(--color-surface)] p-0.5" role="tablist" aria-label="Tampilan surat">
        {(
          [
            { nilai: 'berkas' as const, label: 'Berkas', ikon: 'file' as const },
            { nilai: 'teks' as const, label: 'Teks', ikon: 'search' as const },
          ]
        ).map((t) => (
          <button
            key={t.nilai}
            type="button"
            role="tab"
            aria-selected={tab === t.nilai}
            onClick={() => gantiTab(t.nilai)}
            className={`flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              tab === t.nilai
                ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-sm'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Icon name={t.ikon} className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      <span
        className="min-w-0 flex-1 truncate px-1 text-[11px] text-[var(--color-text-secondary)]"
        title={`${fileName || 'Berkas surat'}${extractMethod ? ` — ${LABEL_METODE[extractMethod] ?? extractMethod}` : ''}`}
      >
        {fileName || 'Berkas surat'}
      </span>

      {/* Pelipat kotak pencarian — hanya berguna di tab Teks. */}
      {tab === 'teks' && adaTeks && (
        <button
          type="button"
          onClick={() => setCariBuka((v) => !v)}
          aria-expanded={cariBuka}
          className={`shrink-0 cursor-pointer rounded-lg px-1.5 py-1.5 text-xs font-medium transition ${
            cariBuka || cari !== ''
              ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)]'
          }`}
          title={cariBuka ? 'Sembunyikan pencarian' : 'Cari & pintasan label'}
          aria-label={cariBuka ? 'Sembunyikan pencarian' : 'Tampilkan pencarian'}
        >
          <span className="inline-flex items-center gap-1">
            <Icon name="search" className="h-4 w-4" />
            {cari !== '' && <span className="tabular-nums">{jumlahCocok}</span>}
          </span>
        </button>
      )}

      <a
        href={fileUrl}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 rounded-lg p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
        title="Buka berkas di tab baru"
        aria-label="Buka berkas di tab baru"
      >
        <Icon name="link" className="h-4 w-4" />
      </a>
      {aksiKanan}
    </div>
  );

  const tombolAksi = (onClick: () => void, label: string) => (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)]"
      aria-label={label}
      title={label}
    >
      <Icon name="close" className="h-4 w-4" />
    </button>
  );

  // ------------------------------------------------------------------- isi ---

  const isiBerkas = (
    <div className="flex min-h-0 flex-1 flex-col">
      {pdf ? (
        <>
          {/* `#toolbar=0&navpanes=0&view=FitH`: menyembunyikan bilah alat abu-abu
              bawaan pembaca PDF peramban dan memuat halaman selebar panel.
              Itu hanya fragmen alamat — tidak mengubah permintaan ke server. */}
          <iframe
            src={srcPdfBersih(fileUrl)}
            title={`Berkas surat — ${fileName || 'PDF'}`}
            className="min-h-0 w-full flex-1 bg-[var(--color-surface)]"
          />
          <p className="shrink-0 border-t border-[var(--color-border)] px-3 py-1.5 text-[11px] leading-snug text-[var(--color-text-secondary)] lg:hidden">
            PDF tidak muncul? Sebagian peramban ponsel tidak dapat menampilkannya
            di dalam halaman — gunakan tab <b>Teks</b>, atau buka di tab baru
            lewat ikon tautan di atas.
          </p>
        </>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-auto bg-[var(--color-surface)] p-2">
            <img
              src={fileUrl}
              alt={`Berkas surat — ${fileName || 'gambar'}`}
              style={{ width: `${zoomGambar * 100}%` }}
              className="mx-auto h-auto max-w-none rounded-lg"
            />
          </div>
          {/* Foto surat sering perlu diperbesar untuk membaca nomor & NIP. */}
          <div className="flex shrink-0 items-center justify-center gap-1 border-t border-[var(--color-border)] px-3 py-1">
            {[1, 1.5, 2, 3].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomGambar(z)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${
                  zoomGambar === z
                    ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                }`}
              >
                {z === 1 ? 'Muat' : `${z}×`}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );

  const isiTeks = (
    <div className="flex min-h-0 flex-1 flex-col">
      {adaTeks ? (
        <>
          {/* Kotak pencarian & pintasan — TERLIPAT secara bawaan.
              Ketiga barisnya (kotak cari, deretan pintasan, kalimat petunjuk)
              memakan ±120px; isi surat jauh lebih butuh ruang itu. Dibuka lewat
              ikon cari di kepala, dan tetap terbuka selama dipakai. */}
          {cariBuka && (
            <div className="shrink-0 space-y-1.5 border-b border-[var(--color-border)] px-3 py-2">
              <div className="relative">
                <input
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari di isi surat…"
                  aria-label="Cari di isi surat"
                  autoFocus
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] py-1.5 pr-16 pl-8 text-sm text-[var(--color-text-primary)] outline-none focus:border-[var(--color-primary)]"
                />
                <Icon
                  name="search"
                  className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]"
                />
                {cari !== '' && (
                  <span className="absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-[var(--color-text-secondary)]">
                    {jumlahCocok} temuan
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {PINTASAN_CARI.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCari(cari === p ? '' : p)}
                    className={`cursor-pointer rounded-full border px-2 py-0.5 text-[11px] transition ${
                      cari === p
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                        : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              {bisaIsi && (
                <p className="text-[11px] leading-snug text-[var(--color-text-secondary)]">
                  Sorot teks di bawah, lalu pilih kolom yang ingin diisi — tidak
                  perlu mengetik ulang.
                </p>
              )}
            </div>
          )}

          <pre
            ref={preRef}
            onMouseUp={bacaSorotan}
            onTouchEnd={bacaSorotan}
            onKeyUp={bacaSorotan}
            className="min-h-0 flex-1 overflow-auto px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-[var(--color-text-primary)]"
          >
            {potongan.map((p, i) =>
              p.cocok ? (
                <mark key={i} className="rounded bg-amber-200 px-0.5 text-slate-900 dark:bg-amber-300">
                  {p.teks}
                </mark>
              ) : (
                <span key={i}>{p.teks}</span>
              ),
            )}
          </pre>

          {/* Bilah aksi sorotan — muncul hanya saat ada teks tersorot. */}
          {sorotan !== '' && (
            <div className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
              <p className="mb-1.5 line-clamp-2 text-[11px] text-[var(--color-text-secondary)]">
                Tersorot: <span className="text-[var(--color-text-primary)]">“{sorotan}”</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {bisaIsi &&
                  targetIsi?.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => isiKe(t)}
                      className="cursor-pointer rounded-lg bg-[var(--color-primary)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90"
                    >
                      → {t.label}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={salinSorotan}
                  className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                >
                  Salin
                </button>
                <button
                  type="button"
                  onClick={lepasSorotan}
                  className="cursor-pointer rounded-lg px-2.5 py-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
          <Icon name="file" className="h-8 w-8 text-[var(--color-text-secondary)]" />
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
            Isi surat belum terbaca
          </p>
          <p className="text-xs leading-snug text-[var(--color-text-secondary)]">
            Berkas ini dilampirkan tanpa rekognisi, atau isinya tidak dapat dibaca
            otomatis. Gunakan tab <b>Berkas</b> untuk membacanya langsung.
          </p>
        </div>
      )}
    </div>
  );

  const isi = tab === 'berkas' ? isiBerkas : isiTeks;

  // -------------------------------------------------- layar lebar: kolom ---

  if (kolom) {
    return (
      <div
        className={`flex h-full flex-col overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] ${BAYANGAN_PEMBATAS}`}
      >
        {kepala(tombolAksi(onTutup, 'Tutup peninjau'))}
        {isi}
      </div>
    );
  }

  // ------------------------------------------------------- ponsel: menempel ---

  if (menempel) {
    return (
      <>
        {/* Penanda penguncupan — 1px, tak terlihat, tidak memengaruhi tata letak. */}
        <div ref={penandaRef} aria-hidden="true" className="h-px" />

        <div className="sticky top-16 z-10">
          {kuncup ? (
            <button
              type="button"
              onClick={() => setDipaksaBuka(true)}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2.5 text-left ${BAYANGAN_PEMBATAS}`}
            >
              <Icon name="file" className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--color-text-primary)]">
                {fileName || 'Berkas surat'}
              </span>
              <span className="shrink-0 text-xs font-semibold text-[var(--color-primary)]">
                Lihat isi surat
              </span>
            </button>
          ) : (
            <div
              className={`flex ${TINGGI_MENEMPEL} flex-col overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] ${BAYANGAN_PEMBATAS}`}
            >
              {kepala(
                tombolAksi(() => {
                  setDipaksaBuka(false);
                  setAutoKuncup(true);
                }, 'Kuncupkan peninjau'),
              )}
              {isi}
            </div>
          )}
        </div>
      </>
    );
  }

  // ------------------------------------------------------------- melayang ---

  if (!terbuka) return null;

  // Portal ke <body>: lihat catatan "PELAJARAN YANG MAHAL" di kepala berkas.
  return createPortal(
    <>
      {/* Latar gelap HANYA di ponsel: di layar lebar panel bukan lapisan modal. */}
      <button
        type="button"
        aria-label="Tutup peninjau surat"
        onClick={onTutup}
        className="fixed inset-0 z-40 cursor-default bg-slate-900/40 lg:hidden"
      />

      <div
        role={layarLebar ? 'complementary' : 'dialog'}
        aria-modal={layarLebar ? undefined : true}
        aria-label="Peninjau isi surat"
        style={layarLebar ? { width: LEBAR_PENINJAU } : undefined}
        className={[
          'fixed z-50 flex flex-col border-[var(--color-border)] bg-[var(--color-background)]',
          'shadow-[0_-8px_32px_rgba(15,23,42,0.18)] lg:shadow-[-8px_0_32px_rgba(15,23,42,0.10)]',
          'inset-x-0 bottom-0 h-[82vh] rounded-t-2xl border-t pb-safe',
          'lg:inset-x-auto lg:top-16 lg:right-0 lg:bottom-0 lg:h-auto lg:rounded-none lg:border-t-0 lg:border-l',
        ].join(' ')}
      >
        {kepala(tombolAksi(onTutup, 'Tutup peninjau'))}
        {isi}
      </div>
    </>,
    document.body,
  );
}
