// ============================================================================
// Roadmap SILITA — usulan pengembangan tahap berikutnya (bahan diskusi &
// prioritas). Dipindahkan dari halaman "Fitur Mendatang"; berfokus pada modul
// kepegawaian (mengacu praktik SIMPEG BKPSDMD Kota Makassar & layanan BKN).
// ============================================================================

import { useState } from 'react';
import { Badge, Card } from '../../components/ui';
import { ChevronDownIcon } from '../../components/icons';
import { CheckIcon, Icon, type IconName } from '../../components/icons';

interface FeatureSuggestion {
  title: string;
  target: string;
  problem: string;
  steps: string[];
  priority: 'tinggi' | 'sedang' | 'nanti';
  /** Sedang dikerjakan — tampil dengan badge khusus. */
  inProgress?: boolean;
  /**
   * Tingkat kemudahan pengembangan (seberapa "possible" dikerjakan sendiri):
   * 'mudah' = memakai ulang fondasi yang sudah ada; 'sedang' = perlu modul baru
   * skala menengah; 'berat' = butuh integrasi eksternal / modul besar.
   */
  feasibility?: 'mudah' | 'sedang' | 'berat';
}

/** Modul yang SUDAH tersedia & berjalan di SILITA (per Juli 2026). */
const SUDAH_ADA: string[] = [
  'Persuratan: registrasi surat masuk (manual/rekognisi PDF), disposisi berjenjang, kategori cerdas',
  'Surat keluar & Buku Nomor Surat (format SE 2026) — terindeks otomatis ke Kearsipan',
  'Kearsipan total: klasifikasi, retensi/JRA, penyusutan Aktif→Inaktif→Musnah/Serah + ekspor Excel baku',
  'Dokumen Kantor non-surat (SK, MoU, nota dinas) dengan hak akses per role & versi',
  'Kalender Kegiatan + Penugasan otomatis dari surat + Briefing harian/mingguan',
  'Kepegawaian: data pegawai, KGB, Cuti online (ajukan + review), Eviden Hadir Acara',
  'Pengingat Kenaikan Pangkat (KP) & Pensiun (BUP) otomatis dari data pegawai (UU 20/2023, Perban BKN 4/2025)',
  'Notifikasi internal (target semua/role/pengguna) + lonceng realtime',
  'Website publik: berita, layanan, profil, komentar warga, footer, watermark',
];

const SUGGESTIONS: FeatureSuggestion[] = [
  {
    title: 'Statistik & Rekap Dashboard',
    target: 'Superadmin, Camat & Admin Persuratan',
    problem:
      'Data surat, arsip, kegiatan, dan kepegawaian sudah tersimpan, tapi belum ada ringkasan angka/grafik untuk pengambilan keputusan cepat.',
    steps: [
      'Kartu ringkasan di Beranda: jumlah surat masuk/keluar per bulan, arsip per status (aktif/inaktif/usul/musnah), kegiatan bulan ini.',
      'Grafik tren sederhana (memakai data yang SUDAH ada di database — tanpa sumber baru).',
      'Filter rentang tanggal & ekspor ringkasan ke Excel/PDF.',
    ],
    priority: 'tinggi',
    feasibility: 'mudah',
  },
  {
    title: 'Kartu & Rekap Cuti (PDF/Excel)',
    target: 'Admin Kepegawaian & pegawai',
    problem:
      'Cuti online sudah berjalan, namun rekap tahunan & kartu cuti per pegawai masih disusun manual saat dibutuhkan.',
    steps: [
      'Generate Kartu Cuti digital per pegawai dari data cuti yang sudah tersimpan.',
      'Rekap cuti seluruh pegawai per bulan/tahun, siap ekspor Excel.',
      'Reuse pola ekspor Excel (excelize) & tanda tangan "Mengetahui" yang sudah ada di Kearsipan.',
    ],
    priority: 'tinggi',
    feasibility: 'mudah',
  },
  {
    title: 'Pencarian Global Surat & Arsip',
    target: 'Semua role persuratan',
    problem:
      'Mencari surat/arsip lama masih per-halaman. Belum ada satu kotak pencarian lintas nomor, perihal, kode klasifikasi, dan asal instansi.',
    steps: [
      'Kotak pencarian tunggal di header persuratan → cari ke semua field surat/arsip yang sudah terindeks.',
      'Hasil menampilkan status arsip + tautan langsung ke detail.',
      'Memakai indeks database yang sudah ada; tidak perlu infrastruktur baru.',
    ],
    priority: 'sedang',
    feasibility: 'mudah',
  },
  {
    title: 'Notifikasi otomatis KP & Pensiun (lanjutan)',
    target: 'Admin Kepegawaian & pegawai',
    problem:
      'Pengingat KP & Pensiun sudah tampil di dashboard, namun belum mendorong notifikasi otomatis menjelang jatuh tempo.',
    steps: [
      'SUDAH ADA: perkiraan periode KP dari TMT Golongan (siklus 4 tahun) & perhitungan BUP dari tanggal lahir + jenis jabatan (UU 20/2023, Perban BKN 4/2025).',
      'SUDAH ADA: monitoring pegawai yang KP jatuh tempo / pensiun ≤ 2 tahun lagi.',
      'BERIKUTNYA: kirim notifikasi internal otomatis 6 bulan sebelum jadwal, beserta ceklis berkas usul (memakai menu Notifikasi yang sudah berjalan).',
    ],
    priority: 'sedang',
    feasibility: 'mudah',
  },
  {
    title: 'Dokumen Kepegawaian Digital (e-Dosir)',
    target: 'Semua pegawai & Admin Kepegawaian',
    problem:
      'SK CPNS/PNS, SK pangkat, SK jabatan, SK KGB, ijazah, & SKP tersimpan terpisah — saat butuh usul KP/KGB/pensiun, berkas dicari ulang.',
    steps: [
      'Setiap pegawai memiliki folder dosir digital: unggah SK & dokumen per kategori.',
      'Admin Kepegawaian memverifikasi kelengkapan; sistem menampilkan ceklis dokumen yang kurang.',
      'Saat usul KGB/KP, berkas tinggal diunduh satu paket ZIP.',
    ],
    priority: 'tinggi',
    feasibility: 'sedang',
  },
  {
    title: 'Laporan Kinerja Harian/Bulanan (e-Lapor Internal)',
    target: 'Staff → Atasan',
    problem:
      'Rekap kinerja bulanan disusun ulang dari catatan manual setiap akhir bulan — memakan waktu dan rawan tidak lengkap.',
    steps: [
      'Staf mengisi laporan singkat harian: kegiatan, output, kendala (± 2 menit).',
      'Kasi/Kasubag mereview dan memberi catatan atau approve.',
      'Sistem merekap otomatis menjadi laporan bulanan per seksi (bisa diekspor PDF/Excel).',
      'Camat melihat ringkasan kinerja seluruh seksi dalam satu dashboard.',
    ],
    priority: 'sedang',
    feasibility: 'sedang',
  },
  {
    title: 'Daftar Urut Kepangkatan (DUK) Otomatis',
    target: 'Admin Kepegawaian',
    problem:
      'DUK tahunan disusun manual di Excel dari data yang sama dengan SILITA — pekerjaan ganda.',
    steps: [
      'Sistem menyusun DUK otomatis dari data pegawai: golongan → TMT → masa kerja → usia.',
      'Filter per unit kerja (kecamatan/kelurahan) dan ekspor PDF/Excel siap tanda tangan.',
      'Berubah otomatis setiap ada pembaruan data pegawai.',
    ],
    priority: 'sedang',
    feasibility: 'mudah',
  },
  {
    title: 'Arsip Dokumen Kantor Digital (e-Arsip Kearsipan Total)',
    target: 'Superadmin & Admin Persuratan (lalu semua role)',
    problem:
      'Persuratan baru mencatat surat masuk — belum mengelola daur hidup arsip: klasifikasi resmi, retensi (JRA), keamanan/akses, arsip inaktif, sampai pemusnahan/penyerahan dengan berita acara. Dasar: UU 43/2009, PP 28/2012, Permendagri 20/2024 & 83/2022, SE Setda Makassar No. 000.5.1/1/DK/I/2026.',
    steps: [
      'Fase 1 — Registrasi & klasifikasi (SELESAI): kode klasifikasi arsip resmi (2.967 kode SE 2026), indeks, klasifikasi keamanan, retensi aktif–inaktif, nasib akhir, dan default kearsipan per kategori (autofill).',
      'Fase 1 — Penyusutan (SELESAI): alur Aktif → Inaktif → Usul Musnah/Serah → Dimusnahkan/Diserahkan dengan Berita Acara wajib, audit log, dan pengingat jatuh tempo retensi (JRA).',
      'Fase 1 — Daftar baku (SELESAI): ekspor Excel Daftar Berkas, Usul Pindah, Usul Musnah/Serah, Pemusnahan, dan Penyerahan sesuai format resmi.',
      'Fase 2a — Surat keluar (SELESAI): Registrasi Surat Keluar otomatis terindeks di Kearsipan (nomor SE 2026 ↔ arsip, sinkron dua arah); pohon Disposisi diperbaiki dengan derivasi penempatan pegawai otomatis; menu Panduan + dasar hukum.',
      'Fase 3b — Audit Kearsipan / ASKI (SELESAI): instrumen resmi Formulir ASKI PEMDA 2025 untuk Unit Pengolah (28 butir) & Unit Kearsipan (19 butir), lengkap dengan mesin penilaian (level 0–4 → skor, bobot sub-aspek & aspek, predikat AA–D), rekognisi otomatis butir dari data persuratan & kearsipan SILITA, lampiran bukti dukung berrekognisi, dan laporan Excel lima lembar (Ringkasan, Data Umum, Lembar Kerja, Risalah, Rekapitulasi).',
      'Fase 2b — Berkas & isi berkas: pengelompokan beberapa surat dalam satu berkas fisik (Daftar Isi Berkas) + nomor item arsip. (BERIKUTNYA)',
      'Fase 3 — Dokumen Kantor non-surat (SELESAI): menu "Dokumen Kantor" untuk SK, MoU, blanko, & nota dinas dengan folder kategori, hak akses per role (kosong = semua), pratinjau/unduh berkas, dan riwayat versi dokumen (unggah versi baru menaikkan nomor versi).',
      'Fase 4 — Generator Berita Acara otomatis (PDF/Word), lampiran berkas surat keluar, & penyelarasan SRIKANDI (ANRI). (BESAR — direncanakan sebagai modul tersendiri.)',
      'Evaluasi berkala: kelengkapan metadata arsip lama (backfill), pelatihan admin persuratan, dan audit kesesuaian JRA dengan Dinas Kearsipan Kota Makassar.',
    ],
    priority: 'tinggi',
    inProgress: true,
  },
  {
    title: 'Analitik Website Publik',
    target: 'Admin Website',
    problem:
      'Belum ada data berita mana yang paling dibaca warga dan layanan apa yang paling dicari.',
    steps: [
      'Website publik mengirim data kunjungan (halaman, berita, layanan) ke SILITA.',
      'Admin Website melihat grafik: berita terpopuler, tren kunjungan, jam ramai.',
      'Insight dipakai untuk menentukan konten yang perlu dibuat berikutnya.',
    ],
    priority: 'nanti',
    feasibility: 'sedang',
  },
  {
    title: 'Integrasi Notifikasi WhatsApp',
    target: 'Semua role',
    problem: 'Pegawai tidak selalu membuka SILITA, tapi WhatsApp selalu dibuka.',
    steps: [
      'SILITA terhubung ke WhatsApp Business API resmi kecamatan.',
      'Kejadian penting (notifikasi internal, jadwal KGB, disposisi baru, agenda besok) diteruskan otomatis ke WA pegawai terkait.',
      'Setiap pesan menyertakan tautan langsung ke halaman terkait di SILITA.',
    ],
    priority: 'nanti',
    feasibility: 'berat',
  },
];

const PRIORITY_TONE = { tinggi: 'error', sedang: 'warning', nanti: 'neutral' } as const;
const PRIORITY_LABEL = { tinggi: 'Prioritas tinggi', sedang: 'Prioritas sedang', nanti: 'Jangka panjang' };
const PRIORITY_DOT = { tinggi: '#EF4444', sedang: '#F5A623', nanti: '#94A3B8' };

const FEASIBILITY_TONE = { mudah: 'success', sedang: 'warning', berat: 'neutral' } as const;
const FEASIBILITY_LABEL: Record<'mudah' | 'sedang' | 'berat', { ikon: IconName; teks: string }> = {
  mudah: { ikon: 'bolt', teks: 'Mudah dikembangkan' },
  sedang: { ikon: 'wrench', teks: 'Kompleksitas sedang' },
  berat: { ikon: 'layers', teks: 'Skala besar' },
};
// Urutan tampil: yang paling "possible" dikerjakan sendiri (mudah) di atas.
const FEASIBILITY_RANK = { mudah: 0, sedang: 1, berat: 2 };

export default function RoadmapPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  // Surface fitur paling feasible lebih dulu (mudah → sedang → berat), lalu
  // pertahankan urutan asli untuk yang setara.
  const ordered = SUGGESTIONS.map((f, i) => ({ f, i })).sort((a, b) => {
    const ra = FEASIBILITY_RANK[a.f.feasibility ?? 'sedang'];
    const rb = FEASIBILITY_RANK[b.f.feasibility ?? 'sedang'];
    return ra === rb ? a.i - b.i : ra - rb;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Roadmap SILITA</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-2xl">
          Usulan pengembangan tahap berikutnya sebagai bahan diskusi & prioritas. Kartu diurutkan dari
          yang <b>paling mudah &amp; paling mungkin dikembangkan sendiri</b> (memakai ulang fondasi yang
          sudah ada) menuju yang berskala besar. Klik kartu untuk melihat alurnya.
        </p>
      </div>

      {/* Sudah tersedia — apa saja yang SUDAH berjalan di SILITA */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-emerald-500 px-2 py-0.5 rounded">
            Sudah Tersedia
          </span>
          <h2 className="font-bold text-[var(--color-text-primary)]">Fitur yang sudah berjalan</h2>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
          {SUDAH_ADA.map((s) => (
            <li key={s} className="flex items-start gap-2 text-sm text-[var(--color-text-primary)]">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span className="leading-snug">{s}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div>
        <h2 className="text-lg font-extrabold text-[var(--color-text-primary)] mb-1">
          Usulan berikutnya (diurutkan dari yang paling feasible)
        </h2>
      </div>

      <div className="space-y-4">
        {ordered.map(({ f, i: idx }) => (
          <Card key={f.title} className="overflow-hidden">
            {/*
              TATA LETAK KEPALA KARTU.

              Versi sebelumnya menaruh judul di kiri dan tiga lencana di kanan
              dalam SATU baris, dengan kelompok lencana ber-`shrink-0`. Lencana
              itu bisa selebar ±300px dan menolak menyusut, sehingga pada layar
              ponsel kolom judul terjepit sampai nyaris nol lebar — dan karena
              `overflow-wrap: break-word` berlaku global, judulnya pecah SATU
              HURUF PER BARIS alias tampak vertikal.

              Sekarang lencana berada di barisnya sendiri di ponsel dan baru
              bergeser ke kanan mulai lebar sm, dan tidak ada satu pun bagian
              yang `shrink-0` selain titik prioritas & chevron (yang memang
              hanya beberapa piksel).
            */}
            <button
              type="button"
              aria-expanded={openIdx === idx}
              className="flex w-full cursor-pointer items-start gap-3 px-4 py-4 text-left transition hover:bg-[var(--color-surface)] sm:px-5"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
            >
              <span
                className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: PRIORITY_DOT[f.priority] }}
              />

              <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="min-w-0">
                  <span className="block font-semibold break-words text-[var(--color-text-primary)]">
                    {f.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-[var(--color-text-secondary)]">
                    Untuk: {f.target}
                  </span>
                </span>

                <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                  {f.inProgress && <Badge tone="success">Sedang dikerjakan</Badge>}
                  {f.feasibility && (
                    <Badge tone={FEASIBILITY_TONE[f.feasibility]}>
                      <Icon name={FEASIBILITY_LABEL[f.feasibility].ikon} className="mr-1 h-3 w-3" />
                      {FEASIBILITY_LABEL[f.feasibility].teks}
                    </Badge>
                  )}
                  <Badge tone={PRIORITY_TONE[f.priority]}>{PRIORITY_LABEL[f.priority]}</Badge>
                </span>
              </span>

              <ChevronDownIcon
                className={`mt-1 h-4 w-4 shrink-0 text-[var(--color-text-secondary)] transition-transform duration-200 ${
                  openIdx === idx ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openIdx === idx && (
              <div className="grid grid-cols-1 gap-6 border-t border-[var(--color-border)] px-4 py-5 sm:px-5 lg:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2">
                    Masalah yang diselesaikan
                  </p>
                  <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">{f.problem}</p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
                    Alur pemakaian
                  </p>
                  <ol className="space-y-3">
                    {f.steps.map((s, i) => {
                      /* Butir yang sudah berjalan diberi centang, bukan nomor:
                         status "SELESAI / SUDAH ADA" jadi terbaca sekilas tanpa
                         perlu menempelkan emoji di dalam kalimatnya. */
                      const selesai = /SUDAH ADA|\(SELESAI\)/.test(s);
                      return (
                        <li key={i} className="flex items-start gap-3">
                          <span
                            className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${
                              selesai ? 'bg-emerald-500' : 'gradient-accent'
                            }`}
                          >
                            {selesai ? <CheckIcon className="h-3.5 w-3.5" /> : i + 1}
                          </span>
                          <span className="text-sm leading-relaxed text-[var(--color-text-primary)]">{s}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
