/* ============================================================================
   UI KIT — halaman uji komponen SILITA.
   ----------------------------------------------------------------------------
   UNTUK APA HALAMAN INI ADA: komponen SILITA dipakai di puluhan halaman, tapi
   tidak ada satu tempat pun untuk MELIHAT semuanya sekaligus. Akibatnya cacat
   kecil baru ketahuan setelah dipakai — kolom isian yang meluap saat teksnya
   panjang, tombol yang ikonnya tidak sejajar, warna yang hilang di mode gelap.

   Buka halaman ini dari ponsel lalu dari komputer: semua komponen tampil
   bersama seluruh keadaannya (kosong, terisi, galat, nonaktif, teks panjang),
   sehingga yang rusak langsung kelihatan tanpa perlu menelusuri menu.

   Isinya:
     1. Pemindai luapan   — menguji aturan "halaman tak boleh geser samping".
     2. Lebar & tema      — memastikan tampilan ponsel & desktop satu gaya.
     3. Kolom isian       — seluruh keadaan, termasuk teks yang kepanjangan.
     4. Tombol & lencana  — semua nada dan ukuran.
     5. Gulir komponen    — yang boleh digeser vs yang membungkus ke baris baru.
     6. Galeri ikon       — seluruh set, dengan pencarian.
     7. Warna & huruf     — token yang dipakai di seluruh aplikasi.
   ========================================================================== */

import { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  IconButton,
  Loading,
  Modal,
  PrimaryButton,
  ScrollX,
  SecondaryButton,
  Toast,
  Toggle,
  inputClass,
} from '../../components/ui';
import { ICON_NAMES, Icon, CheckIcon, SearchIcon, TrashIcon, type IconName } from '../../components/icons';
import { auditOverflow, type LaporanLuapan } from '../../lib/overflowAudit';

const TEKS_PANJANG =
  'Keputusan Camat Tamalanrea Nomor 000.5.1/1234/KEC-TMLR/IX/2026 tentang Penetapan Tim Pelaksana Kegiatan';
const KATA_PANJANG = 'Pertanggungjawaban-Penyelenggaraan-Pemerintahan-Kecamatan-2026';

/** Judul seksi — dipakai berulang di halaman ini saja. */
function Seksi({
  no,
  judul,
  catatan,
  children,
}: {
  no: number;
  judul: string;
  catatan: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 font-bold text-[var(--color-text-primary)]">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[var(--color-primary-subtle)] text-[11px] font-bold text-[var(--color-primary)]">
            {no}
          </span>
          {judul}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{catatan}</p>
      </div>
      {children}
    </section>
  );
}

/** Label kecil di atas setiap contoh keadaan komponen. */
function Contoh({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
        {label}
      </p>
      {children}
    </div>
  );
}

export default function UiKitPage() {
  const [laporan, setLaporan] = useState<LaporanLuapan | null>(null);
  const [isi, setIsi] = useState('Undangan Rapat Koordinasi Triwulan III');
  const [aktif, setAktif] = useState(true);
  const [modal, setModal] = useState(false);
  const [toast, setToast] = useState<'success' | 'error' | null>(null);
  const [cariIkon, setCariIkon] = useState('');
  const [lebar, setLebar] = useState(() => window.innerWidth);
  const [gelap, setGelap] = useState(() => document.documentElement.classList.contains('dark'));

  // Lebar & tema diikuti terus-menerus: halaman ini justru dipakai sambil
  // mengubah ukuran jendela atau memutar ponsel.
  useEffect(() => {
    const onResize = () => setLebar(window.innerWidth);
    window.addEventListener('resize', onResize);
    const pengamat = new MutationObserver(() =>
      setGelap(document.documentElement.classList.contains('dark')),
    );
    pengamat.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.removeEventListener('resize', onResize);
      pengamat.disconnect();
    };
  }, []);

  // Pemindaian pertama ditunda satu putaran agar seluruh komponen di halaman
  // ini sudah tergambar sebelum diukur.
  useEffect(() => {
    const id = window.setTimeout(() => setLaporan(auditOverflow()), 300);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const titik =
    lebar >= 1024 ? 'lg — desktop (sidebar permanen)'
    : lebar >= 640 ? 'sm — tablet'
    : 'ponsel (navigasi bawah tampil)';

  const ikon = useMemo(
    () => ICON_NAMES.filter((n) => n.includes(cariIkon.trim().toLowerCase())),
    [cariIkon],
  );

  return (
    <div className="space-y-8">
      {toast && <Toast message={toast === 'success' ? 'Tersimpan.' : 'Gagal menyimpan.'} tone={toast} />}

      <div>
        <h1 className="text-[1.375rem] font-bold leading-tight tracking-[-0.01em] text-[var(--color-text-primary)] sm:text-2xl">
          UI Kit — Uji Komponen
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Semua komponen SILITA beserta keadaannya dalam satu halaman. Buka dari ponsel lalu dari
          komputer — bila ada yang tampil beda gaya atau meluap, ketahuan di sini.
        </p>
      </div>

      {/* ---------------------------------------------------------------- 1 */}
      <Seksi
        no={1}
        judul="Pemindai luapan mendatar"
        catatan="Halaman tidak boleh bisa digeser ke samping. Komponen lebar (kalender, tabel) boleh — asal gulirnya milik komponen itu sendiri."
      >
        <Card className="p-4 sm:p-5">
          {laporan === null ? (
            <Loading label="Memindai halaman…" />
          ) : (
            <div className="space-y-4">
              <div
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  laporan.halamanMeluap
                    ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-300'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                }`}
              >
                <Icon
                  name={laporan.halamanMeluap ? 'alert' : 'check-circle'}
                  className="mt-0.5 h-5 w-5 shrink-0"
                />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">
                    {laporan.halamanMeluap
                      ? 'Halaman ini MELUAP ke samping'
                      : 'Halaman ini tidak bisa digeser ke samping'}
                  </p>
                  <p className="mt-0.5 break-words">
                    Lebar layar {laporan.lebarLayar}px · lebar dokumen {laporan.lebarDokumen}px ·{' '}
                    {laporan.wadahGulirSah} wadah gulir komponen (sah). Elemen diukur terhadap tepi
                    area isi halaman.
                  </p>
                </div>
              </div>

              {laporan.pelanggar.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    Elemen yang melewati tepi area isi
                  </p>
                  <ul className="space-y-1.5">
                    {laporan.pelanggar.map((p, i) => (
                      <li
                        key={`${p.selector}-${i}`}
                        className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs"
                      >
                        <span className="font-mono break-all text-[var(--color-text-primary)]">
                          {p.selector}
                        </span>
                        <span className="ml-2 text-[var(--color-text-secondary)]">
                          lewat {p.lewat}px · lebar {p.lebar}px
                        </span>
                        {p.teks && (
                          <span className="mt-0.5 block break-words text-[var(--color-text-secondary)]">
                            “{p.teks}”
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <SecondaryButton onClick={() => setLaporan(auditOverflow())}>
                <Icon name="refresh" className="h-4 w-4" /> Pindai ulang
              </SecondaryButton>
            </div>
          )}
        </Card>
      </Seksi>

      {/* ---------------------------------------------------------------- 2 */}
      <Seksi
        no={2}
        judul="Lebar layar & tema"
        catatan="Gaya yang sama harus berlaku di ponsel maupun desktop, terang maupun gelap. Ubah ukuran jendela atau tekan tombol tema di topbar — angka di bawah ikut berubah."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              Lebar viewport
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--color-primary)]">
              {lebar}px
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              Titik henti aktif
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)]">{titik}</p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              Tema
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
              <Icon name={gelap ? 'moon' : 'sun'} className="h-4 w-4" />
              {gelap ? 'Gelap' : 'Terang'}
            </p>
          </Card>
        </div>
      </Seksi>

      {/* ---------------------------------------------------------------- 3 */}
      <Seksi
        no={3}
        judul="Kolom isian"
        catatan="Keadaan yang paling sering memunculkan cacat: teks kepanjangan, satu kata tanpa spasi, dan kolom tanggal yang lebar bawaannya besar."
      >
        <Card className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Contoh label="Kosong">
            <Field label="Nomor surat" hint="Terisi otomatis saat disimpan">
              <input className={inputClass} placeholder="000.5.1/…" />
            </Field>
          </Contoh>
          <Contoh label="Terisi (dapat diketik)">
            <Field label="Perihal">
              <input className={inputClass} value={isi} onChange={(e) => setIsi(e.target.value)} />
            </Field>
          </Contoh>
          <Contoh label="Isi kepanjangan">
            <Field label="Perihal">
              <input className={inputClass} defaultValue={TEKS_PANJANG} />
            </Field>
          </Contoh>
          <Contoh label="Satu kata tanpa spasi">
            <Field label="Berkas">
              <input className={inputClass} defaultValue={KATA_PANJANG} />
            </Field>
          </Contoh>
          <Contoh label="Galat">
            <Field label="Tanggal surat">
              <input
                className={`${inputClass} border-red-400 focus:border-red-400 focus:ring-red-100 dark:focus:ring-red-400/20`}
                defaultValue="32/13/2026"
                aria-invalid
              />
              <span className="mt-1 block text-xs text-red-600 dark:text-red-300">
                Tanggal tidak valid.
              </span>
            </Field>
          </Contoh>
          <Contoh label="Nonaktif">
            <Field label="Dibuat oleh">
              <input className={inputClass} defaultValue="Sistem" disabled />
            </Field>
          </Contoh>
          <Contoh label="Tanggal & pilihan">
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" className={`${inputClass} w-auto`} />
              <select className={`${inputClass} w-auto`} defaultValue="">
                <option value="">Semua status</option>
                <option value="aktif">Aktif</option>
                <option value="inaktif">Inaktif</option>
              </select>
            </div>
          </Contoh>
          <Contoh label="Area teks">
            <Field label="Keterangan">
              <textarea className={inputClass} rows={3} defaultValue={TEKS_PANJANG} />
            </Field>
          </Contoh>
          <Contoh label="Sakelar">
            <div className="space-y-2">
              <Toggle checked={aktif} onChange={setAktif} label="Tampilkan di website publik" hint="Bisa dimatikan tanpa menghapus isinya." />
              <Toggle checked={!aktif} onChange={(v) => setAktif(!v)} label="Sembunyikan sementara" boxed />
            </div>
          </Contoh>
          <Contoh label="Kosong (tanpa data)">
            <EmptyState title="Belum ada surat" subtitle="Registrasi surat pertama lewat tombol di atas." />
          </Contoh>
        </Card>
      </Seksi>

      {/* ---------------------------------------------------------------- 4 */}
      <Seksi
        no={4}
        judul="Tombol, lencana & lapisan"
        catatan="Ikon di dalam tombol harus sejajar dengan teksnya pada semua ukuran. Modal menjadi lembar-bawah di ponsel."
      >
        <Card className="space-y-4 p-4 sm:p-5">
          <Contoh label="Tombol">
            <div className="flex flex-wrap items-center gap-2">
              <PrimaryButton>Simpan</PrimaryButton>
              <PrimaryButton>
                <CheckIcon className="h-4 w-4" /> Simpan &amp; tutup
              </PrimaryButton>
              <PrimaryButton disabled>Nonaktif</PrimaryButton>
              <SecondaryButton>Batal</SecondaryButton>
              <SecondaryButton>
                <TrashIcon className="h-4 w-4" /> Hapus
              </SecondaryButton>
              <IconButton aria-label="Cari">
                <SearchIcon className="h-5 w-5" />
              </IconButton>
            </div>
          </Contoh>
          <Contoh label="Lencana">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">Selesai</Badge>
              <Badge tone="warning">Menunggu</Badge>
              <Badge tone="info">Informasi</Badge>
              <Badge tone="error">Ditolak</Badge>
              <Badge tone="neutral">Draft</Badge>
            </div>
          </Contoh>
          <Contoh label="Lapisan">
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton onClick={() => setModal(true)}>Buka modal</SecondaryButton>
              <SecondaryButton onClick={() => setToast('success')}>Toast berhasil</SecondaryButton>
              <SecondaryButton onClick={() => setToast('error')}>Toast gagal</SecondaryButton>
            </div>
          </Contoh>
        </Card>
      </Seksi>

      {/* ---------------------------------------------------------------- 5 */}
      <Seksi
        no={5}
        judul="Gulir komponen vs membungkus baris"
        catatan="Deretan tombol & chip MEMBUNGKUS ke baris berikutnya. Hanya isi yang tidak boleh dipatahkan barisnya — tabel & kalender — yang digeser mendatar, lengkap dengan bayangan penanda di tepinya."
      >
        <div className="space-y-3">
          <Card className="p-4 sm:p-5">
            <p className="mb-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Membungkus ke baris baru (disukai)
            </p>
            <div className="flex flex-wrap gap-2">
              {['Semua', 'Aktif', 'Inaktif', 'Usul Musnah', 'Usul Serah', 'Dimusnahkan', 'Diserahkan'].map(
                (t) => (
                  <span
                    key={t}
                    className="rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    {t}
                  </span>
                ),
              )}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <p className="mb-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Digeser mendatar (hanya bila memang perlu)
            </p>
            <ScrollX label="Contoh tabel — dapat digeser ke samping">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-left text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
                    <th className="px-3 py-2">Nomor</th>
                    <th className="px-3 py-2">Perihal</th>
                    <th className="px-3 py-2">Asal</th>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3].map((i) => (
                    <tr key={i} className="border-b border-[var(--color-border)]">
                      <td className="px-3 py-2 whitespace-nowrap">000.5.1/{100 + i}/IX/2026</td>
                      <td className="px-3 py-2">{TEKS_PANJANG}</td>
                      <td className="px-3 py-2 whitespace-nowrap">Dinas Kearsipan</td>
                      <td className="px-3 py-2 whitespace-nowrap">11 Sep 2026</td>
                      <td className="px-3 py-2">
                        <Badge tone="success">Aktif</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollX>
          </Card>
        </div>
      </Seksi>

      {/* ---------------------------------------------------------------- 6 */}
      <Seksi
        no={6}
        judul={`Galeri ikon (${ICON_NAMES.length})`}
        catatan="Satu keluarga garis: kanvas 24×24, tebal 1,75, mewarisi warna teks induknya. Tidak ada emoji lagi di antarmuka — bentuknya dulu berbeda-beda di tiap sistem operasi."
      >
        <Card className="space-y-4 p-4 sm:p-5">
          <input
            className={inputClass}
            value={cariIkon}
            onChange={(e) => setCariIkon(e.target.value)}
            placeholder="Cari ikon… (mis. surat, kalender, lock)"
            aria-label="Cari ikon"
          />
          {ikon.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--color-text-secondary)]">
              Tidak ada ikon bernama “{cariIkon}”.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
              {ikon.map((n) => (
                <li
                  key={n}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl border border-[var(--color-border)] px-1 py-3"
                >
                  <Icon name={n as IconName} className="h-6 w-6 text-[var(--color-text-primary)]" />
                  <Icon name={n as IconName} className="h-4 w-4 text-[var(--color-text-secondary)]" />
                  <span className="w-full truncate text-center text-[10px] text-[var(--color-text-secondary)]">
                    {n}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Seksi>

      {/* ---------------------------------------------------------------- 7 */}
      <Seksi
        no={7}
        judul="Warna & huruf"
        catatan="Seluruh komponen memakai variabel ini — mengubahnya di index.css mengubah seluruh aplikasi sekaligus, termasuk mode gelap."
      >
        <Card className="space-y-4 p-4 sm:p-5">
          <Contoh label="Warna">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Primary', 'var(--color-primary)'],
                ['Primary subtle', 'var(--color-primary-subtle)'],
                ['Secondary', 'var(--color-secondary)'],
                ['Surface', 'var(--color-surface)'],
                ['Background', 'var(--color-background)'],
                ['Border', 'var(--color-border)'],
                ['Teks utama', 'var(--color-text-primary)'],
                ['Teks sekunder', 'var(--color-text-secondary)'],
              ].map(([nama, nilai]) => (
                <div key={nama} className="min-w-0 rounded-xl border border-[var(--color-border)] p-2">
                  <div className="h-9 w-full rounded-lg border border-[var(--color-border)]" style={{ background: nilai }} />
                  <p className="mt-1.5 truncate text-[11px] font-medium text-[var(--color-text-primary)]">{nama}</p>
                  <p className="truncate text-[10px] text-[var(--color-text-secondary)]">{nilai}</p>
                </div>
              ))}
            </div>
          </Contoh>
          <Contoh label="Huruf">
            <div className="space-y-1">
              <p className="text-2xl font-bold tracking-[-0.01em] text-[var(--color-text-primary)]">
                Judul halaman — 24px bold
              </p>
              <p className="font-bold text-[var(--color-text-primary)]">Judul seksi — 16px bold</p>
              <p className="text-sm text-[var(--color-text-primary)]">
                Teks isi — 14px. Angka pada tabel memakai lebar seragam: 0123456789.
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">Keterangan — 12px sekunder</p>
            </div>
          </Contoh>
        </Card>
      </Seksi>

      <Modal open={modal} title="Contoh modal" onClose={() => setModal(false)}>
        <div className="space-y-3">
          <p className="text-sm text-[var(--color-text-primary)]">
            Di ponsel modal naik dari bawah sebagai lembar (bottom sheet); di layar lebar ia kotak di
            tengah. Fokus papan ketik terkunci di dalamnya dan Esc menutup.
          </p>
          <Field label="Catatan">
            <input className={inputClass} placeholder="Ketik sesuatu…" />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <SecondaryButton onClick={() => setModal(false)}>Batal</SecondaryButton>
            <PrimaryButton onClick={() => setModal(false)}>Simpan</PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
