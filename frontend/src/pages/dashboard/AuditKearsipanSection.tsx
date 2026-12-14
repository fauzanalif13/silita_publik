// ============================================================================
// Penjelasan interaktif Audit Sistem Kearsipan Internal (ASKI) pada halaman
// Panduan & Dasar Hukum.
//
// Sasarannya adalah pegawai yang BARU PERTAMA KALI membuka menu Audit
// Kearsipan dan belum pernah mengisi formulir ASKI. Karena itu urutannya
// mengikuti pertanyaan yang muncul di kepala mereka: apa ini, siapa yang
// dinilai, apa yang dinilai, bagaimana nilainya dihitung, mana yang dibaca
// sistem, lalu apa yang harus saya lakukan.
//
// Konten statis (tanpa API) agar selalu tersedia sebagai rujukan.
// ============================================================================

import { useState } from 'react';
import { Badge, Card } from '../../components/ui';
import { Icon, type IconName } from '../../components/icons';

/** Tangga level 0–4 → skor, sesuai "REFERENSI NILAI DAN LEVEL" formulir. */
const TANGGA_LEVEL = [
  { level: 0, skor: 0, nama: 'Belum dilaksanakan', contoh: 'Kegiatan belum pernah dikerjakan sama sekali.' },
  { level: 1, skor: 20, nama: 'Direncanakan / diusulkan', contoh: 'Sudah direncanakan atau diusulkan, belum dikerjakan.' },
  { level: 2, skor: 50, nama: 'Sebagian dilaksanakan', contoh: 'Sebagian kecil sampai separuh sudah dikerjakan.' },
  { level: 3, skor: 70, nama: 'Sebagian besar dilaksanakan', contoh: 'Sebagian besar sudah dikerjakan, masih ada yang tertinggal.' },
  { level: 4, skor: 100, nama: 'Dilaksanakan seluruhnya', contoh: 'Seluruhnya dikerjakan sesuai ketentuan.' },
] as const;

/** Tangga predikat hasil pengawasan kearsipan. */
const TANGGA_PREDIKAT = [
  { batas: '> 90', kode: 'AA', nama: 'Sangat Memuaskan', tone: 'success' as const },
  { batas: '> 80', kode: 'A', nama: 'Memuaskan', tone: 'success' as const },
  { batas: '> 70', kode: 'BB', nama: 'Sangat Baik', tone: 'info' as const },
  { batas: '> 60', kode: 'B', nama: 'Baik', tone: 'info' as const },
  { batas: '> 50', kode: 'CC', nama: 'Cukup', tone: 'warning' as const },
  { batas: '> 30', kode: 'C', nama: 'Kurang', tone: 'warning' as const },
  { batas: '≥ 0', kode: 'D', nama: 'Sangat Kurang', tone: 'error' as const },
];

/** Struktur & bobot instrumen per objek pengawasan. */
const STRUKTUR = {
  up: {
    label: 'Unit Pengolah',
    siapa:
      'Bidang/Seksi/Subbagian yang MENCIPTAKAN arsip — di Kecamatan Tamalanrea: Seksi Pemerintahan, Seksi Ketenteraman & Ketertiban Umum, Seksi Ekonomi & Pembangunan, Seksi Kesejahteraan Sosial, serta Subbagian pada Sekretariat.',
    butir: 28,
    aspek: [
      {
        kode: '1',
        nama: 'Pengelolaan Arsip Dinamis',
        bobot: '70%',
        sub: [
          { kode: '1.1', nama: 'Penciptaan', bobot: '20%', butir: 7 },
          { kode: '1.2', nama: 'Penggunaan Arsip', bobot: '20%', butir: 2 },
          { kode: '1.3', nama: 'Pemeliharaan', bobot: '35%', butir: 11 },
          { kode: '1.4', nama: 'Penyusutan', bobot: '25%', butir: 3 },
        ],
      },
      {
        kode: '2',
        nama: 'Sumber Daya Kearsipan',
        bobot: '30%',
        sub: [
          { kode: '2.1', nama: 'Sumber Daya Manusia Kearsipan', bobot: '50%', butir: 3 },
          { kode: '2.2', nama: 'Sarana & Prasarana Kearsipan', bobot: '50%', butir: 2 },
        ],
      },
    ],
  },
  uk: {
    label: 'Unit Kearsipan',
    siapa:
      'Unit yang MENYIMPAN & MENYUSUTKAN arsip inaktif (records center) — di Kecamatan Tamalanrea dijalankan Subbagian Umum & Kepegawaian pada Sekretariat Kecamatan, berkedudukan sebagai Unit Kearsipan II perangkat daerah.',
    butir: 19,
    aspek: [
      {
        kode: '1',
        nama: 'Pengelolaan Arsip Dinamis',
        bobot: '60%',
        sub: [
          { kode: '1.1', nama: 'Pengendalian Naskah Dinas', bobot: '10%', butir: 2 },
          { kode: '1.2', nama: 'Penggunaan', bobot: '25%', butir: 1 },
          { kode: '1.3', nama: 'Pemeliharaan', bobot: '35%', butir: 6 },
          { kode: '1.4', nama: 'Penyusutan', bobot: '30%', butir: 4 },
        ],
      },
      {
        kode: '2',
        nama: 'Sumber Daya Kearsipan',
        bobot: '40%',
        sub: [
          { kode: '2.1', nama: 'Sumber Daya Manusia Kearsipan', bobot: '50%', butir: 4 },
          { kode: '2.2', nama: 'Sarana & Prasarana Kearsipan', bobot: '50%', butir: 2 },
        ],
      },
    ],
  },
} as const;

type UnitKey = keyof typeof STRUKTUR;

/** Apa yang dibaca sendiri oleh SILITA, dan apa yang tetap manual. */
const OTOMATIS = [
  'Kelengkapan 10 sampel naskah dinas keluar terbaru (nomor, kode klasifikasi, hal, tujuan, tanggal, berkas tersimpan)',
  'Persentase naskah dinas keluar yang terbit lengkap dengan berkasnya',
  'Persentase naskah dinas masuk yang sudah ditindaklanjuti (didisposisikan)',
  'Kegiatan pengendalian naskah masuk & keluar yang terekam (penerimaan, pencatatan, pengarahan, penyampaian / penggandaan, pengiriman, penyimpanan)',
  'Persentase pemberkasan arsip aktif — arsip yang sudah punya kode klasifikasi',
  'Penerapan SKKAAD — arsip yang sudah diberi klasifikasi keamanan & akses',
  'Arsip yang MASIH berada dalam retensi sesuai JRA (aktif maupun inaktif)',
  'Penataan arsip inaktif — nomor boks & lokasi simpan yang sudah terisi',
  'Kelengkapan metadata daftar arsip inaktif',
  'Alih media arsip berpotensi permanen yang berkas digitalnya sudah tersimpan',
  'Intensitas pemindahan, pemusnahan, dan penyerahan arsip pada kurun waktu penilaian — termasuk apakah Berita Acaranya ada',
];

const MANUAL = [
  'Verifikasi Tanda Tangan Elektronik (TTE) melalui aplikasi Panter/BeSign atau verifikasi PDF Komdigi',
  'Kesesuaian struktur & format naskah dinas (kepala, batang tubuh, kaki, jenis & ukuran huruf, logo, tembusan)',
  'Kondisi ruang penyimpanan arsip serta kesesuaian sarana simpan (filing cabinet, boks, roll o’pack, suhu & kelembapan)',
  'Penyimpanan arsip kartografi, kearsitekturan, dan media baru (foto/video)',
  'Pengelolaan arsip vital (daftar, pelindungan, dan penyelamatan)',
  'Ketersediaan & sertifikasi arsiparis serta kompetensi teknis pengelola arsip',
];

/** Langkah kerja dari membuat dokumen sampai laporan siap kirim. */
const LANGKAH = [
  {
    judul: 'Buat dokumen audit lewat tombol "+ Audit Baru"',
    isi: 'Modal singkat hanya menanyakan empat hal: nama unit, tahun pengawasan, masa audit, dan lingkup data. Sisa DATA UMUM dilengkapi belakangan di tab Data Umum — tidak perlu sekali duduk. Satu unit hanya boleh punya satu dokumen per tahun pengawasan.',
  },
  {
    judul: 'Tetapkan lingkup data (khusus Unit Pengolah)',
    isi: 'Pilih Bagian/Seksi yang dinilai, agar rekognisi otomatis hanya membaca surat unit tersebut. Tanpa lingkup, angkanya diambil dari seluruh surat kecamatan — benar untuk Unit Kearsipan, tetapi keliru untuk menilai satu seksi.',
  },
  {
    judul: 'Jawab Pernyataan Awal (khusus Unit Pengolah)',
    isi: 'Tiga sakelar ini menentukan butir mana yang berlaku dan bobot mana yang dipakai — persis rumus pada lembar Rekapitulasi formulir resmi. Mematikan "masih mengelola arsip konvensional" menggugurkan seluruh Bagian Konvensional dan mengalihkan bobot ke skema sepenuhnya elektronik.',
  },
  {
    judul: 'Periksa saran rekognisi otomatis',
    isi: 'Sebelum Anda menilai, SILITA sudah membaca datanya sendiri dan menyarankan level. Buka "Lihat angka pendukung" untuk memeriksa dasar hitungnya, lalu klik "Pakai saran ini" bila setuju — atau pilih level lain bila hasil verifikasi lapangan berbeda.',
  },
  {
    judul: 'Jawab butir berprasyarat lebih dulu',
    isi: 'Butir seperti "Terdapat arsip vital di unit pengolah" dijawab YA/TIDAK. Bila TIDAK, butir dikeluarkan dari nilai DAN dari nilai standar — nilai unit tidak ikut turun karena hal yang bukan kewajibannya.',
  },
  {
    judul: 'Lampirkan bukti dukung — berkas, tautan, atau catatan',
    isi: 'Berkas yang diunggah dibaca dengan pipeline rekognisi yang sama dengan registrasi surat, sehingga nomor, tanggal, dan hal terisi sendiri; bila nomornya cocok dengan surat yang sudah terdaftar, bukti otomatis tertaut ke arsipnya. Bukti yang berupa map berisi banyak berkas cukup dilampirkan sebagai TAUTAN (mis. Google Drive), dan bukti fisik cukup ditunjuk lewat CATATAN.',
  },
  {
    judul: 'Isi kondisi faktual, catatan, & rekomendasi',
    isi: 'Ketiga kolom ini yang nanti mengisi lembar Risalah Hasil Audit Sementara. Kolom kondisi faktual otomatis terisi ringkasan rekognisi bila Anda memakai saran sistem — tetap dapat disunting.',
  },
  {
    judul: 'Tinggalkan kapan saja — draft tersimpan sendiri',
    isi: 'Setiap perubahan tersimpan otomatis beberapa saat setelah Anda berhenti mengetik; bilah di atas daftar butir menunjukkan waktu penyimpanan terakhir, dan tombol "Simpan Draft" tersedia bila ingin memastikan sendiri. Nilai akhir yang masih rendah biasanya hanya berarti masih banyak butir kosong — panel "butir belum terisi" menunjukkan sisanya, dan setiap barisnya dapat diklik untuk langsung membuka butir yang dimaksud.',
  },
  {
    judul: 'Tetapkan & unduh laporan',
    isi: 'Setelah seluruh butir terjawab, klik "Tetapkan" untuk mengunci dokumen, lalu "Ekspor Excel" untuk laporan lima lembar yang siap dikirim ke tim pengawas. Audit yang terkunci masih dapat dibuka kembali menjadi draft bila ada perbaikan.',
  },
];

/** Daftar berpoin ringkas dengan ikon status. */
function Poin({ items, ikon }: { items: readonly string[]; ikon: IconName }) {
  return (
    <ul className="space-y-2">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-2 text-sm leading-relaxed">
          <span className="mt-0.5 shrink-0 text-[var(--color-primary)]" aria-hidden>
            <Icon name={ikon} className="h-4 w-4" />
          </span>
          <span className="text-[var(--color-text-primary)]">{t}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AuditKearsipanSection() {
  const [unit, setUnit] = useState<UnitKey>('up');
  const s = STRUKTUR[unit];

  return (
    <Card className="p-6">
      <h2 className="font-bold text-[var(--color-text-primary)]">
        Audit Kearsipan (ASKI) — cara membaca &amp; mengisinya
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
        <b>Audit Sistem Kearsipan Internal (ASKI)</b> adalah instrumen resmi ANRI untuk menilai
        sendiri mutu penyelenggaraan kearsipan sebuah unit, sebelum dinilai pengawas eksternal.
        Hasilnya berupa angka 0–100 dan predikat AA sampai D. Menu Audit Kearsipan di SILITA
        memuat formulir itu apa adanya — yang berbeda hanya satu hal: sebagian besar butirnya
        sudah bisa dihitung sendiri dari data persuratan &amp; kearsipan yang setiap hari Anda
        masukkan ke SILITA.
      </p>

      {/* Pemilih objek pengawasan */}
      <div className="mt-5 flex flex-wrap gap-2">
        {(Object.keys(STRUKTUR) as UnitKey[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setUnit(k)}
            className={`cursor-pointer rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
              unit === k
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
            }`}
          >
            {STRUKTUR[k].label}
            <span className="ml-2 text-xs font-medium opacity-80">{STRUKTUR[k].butir} butir</span>
          </button>
        ))}
      </div>

      <p className="mt-3 rounded-xl bg-[var(--color-surface)] p-3 text-sm leading-relaxed text-[var(--color-text-primary)]">
        <b>Siapa yang dinilai:</b> {s.siapa}
      </p>

      {/* Struktur & bobot */}
      <h3 className="mt-6 text-sm font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
        Struktur penilaian &amp; bobotnya
      </h3>
      <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
        Butir dikelompokkan berjenjang: <b>Aspek → Sub-Aspek → Bagian (Elektronik/Konvensional) →
        Butir Pernyataan</b>. Setiap jenjang punya bobotnya sendiri, sehingga satu butir pada
        sub-aspek berbobot besar lebih menentukan daripada butir pada sub-aspek kecil.
      </p>
      <div className="mt-3 table-scroll">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
              <th className="py-2 pr-3 font-semibold">Aspek / Sub-Aspek</th>
              <th className="py-2 px-3 text-right font-semibold">Bobot</th>
              <th className="py-2 pl-3 text-right font-semibold">Jumlah Butir</th>
            </tr>
          </thead>
          <tbody>
            {s.aspek.map((a) => (
              <tr key={a.kode} className="border-b border-[var(--color-border)] last:border-0">
                <td colSpan={3} className="py-0">
                  <div className="flex items-center justify-between py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-primary)]">
                    <span>
                      {a.kode}. Aspek {a.nama}
                    </span>
                    <span className="text-[var(--color-primary)]">bobot aspek {a.bobot}</span>
                  </div>
                  <table className="w-full">
                    <tbody>
                      {a.sub.map((sub) => (
                        <tr key={sub.kode}>
                          <td className="py-1.5 pr-3 text-[var(--color-text-primary)]">
                            <span className="text-[var(--color-text-secondary)]">{sub.kode}.</span>{' '}
                            {sub.nama}
                          </td>
                          <td className="w-20 py-1.5 px-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                            {sub.bobot}
                          </td>
                          <td className="w-24 py-1.5 pl-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                            {sub.butir}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tangga level & predikat */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
            Level jawaban → skor
          </h3>
          <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
            Setiap butir punya lima pilihan a–e. Urutannya tetap: <b>a = level 0</b> sampai{' '}
            <b>e = level 4</b>. Skornya tidak linier — melompat dari 20 ke 50 ke 70 — sehingga
            beranjak dari "baru direncanakan" ke "sebagian dilaksanakan" memberi lompatan nilai
            terbesar.
          </p>
          <ul className="mt-3 space-y-1.5">
            {TANGGA_LEVEL.map((l) => (
              <li
                key={l.level}
                className="flex items-start gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2"
              >
                <span className="shrink-0 rounded-md bg-[var(--color-surface-alt)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--color-text-primary)]">
                  {String.fromCharCode(97 + l.level)} · L{l.level}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[var(--color-text-primary)]">
                    {l.nama} — skor {l.skor}
                  </span>
                  <span className="block text-xs text-[var(--color-text-secondary)]">{l.contoh}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
            Nilai akhir → predikat
          </h3>
          <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
            Nilai akhir dihitung bertingkat, sama persis dengan lembar Rekapitulasi formulir resmi:
          </p>
          <div className="mt-2 space-y-1.5 rounded-xl bg-[var(--color-surface)] p-3 font-mono text-xs leading-relaxed text-[var(--color-text-primary)]">
            <p>nilai standar = 100 × jumlah butir yang berlaku</p>
            <p>nilai sub-aspek = (nilai ÷ nilai standar) × bobot sub-aspek × 100</p>
            <p>nilai aspek = jumlah seluruh nilai sub-aspeknya</p>
            <p>nilai akhir = Σ (nilai aspek × bobot aspek)</p>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Contoh: sub-aspek dengan 4 butir berlaku punya nilai standar 400. Bila jawabannya
            100 + 70 + 50 + 0 = 220 dan bobotnya 35%, maka nilai sub-aspeknya
            (220 ÷ 400) × 0,35 × 100 = <b>19,25</b>.
          </p>
          <ul className="mt-3 space-y-1.5">
            {TANGGA_PREDIKAT.map((p) => (
              <li key={p.kode} className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-right font-mono text-xs tabular-nums text-[var(--color-text-secondary)]">
                  {p.batas}
                </span>
                <Badge tone={p.tone}>
                  {p.kode} — {p.nama}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Butir yang gugur */}
      <div className="mt-6 rounded-xl border border-dashed border-[var(--color-border)] p-4">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
          Kapan sebuah butir tidak ikut dinilai?
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Butir yang gugur dikeluarkan dari nilai <b>DAN</b> dari nilai standar — jadi nilai unit
          tidak turun karena hal yang memang bukan kewajibannya. Ada empat sebab:
        </p>
        <ol className="mt-2 space-y-1.5 text-sm text-[var(--color-text-primary)]">
          <li>
            <b>1.</b> Formulir resmi memberinya tanda "-" (mis. butir penyusutan pada Bagian
            Elektronik Unit Pengolah) — ditampilkan sebagai bahan telaah, tetapi tidak dinilai.
          </li>
          <li>
            <b>2.</b> Bagiannya dimatikan Pernyataan Awal (mis. seluruh butir konvensional gugur
            bila unit sudah bebas arsip konvensional).
          </li>
          <li>
            <b>3.</b> Prasyaratnya dijawab TIDAK (mis. unit tidak memiliki arsip vital).
          </li>
          <li>
            <b>4.</b> Butirnya bersyarat pada jawaban butir lain (mis. butir kompetensi pengelola
            arsip hanya dinilai bila unit menyatakan tidak memiliki arsiparis).
          </li>
        </ol>
      </div>

      {/* Otomatis vs manual */}
      <h3 className="mt-6 text-sm font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
        Yang dibaca SILITA sendiri, dan yang tetap harus Anda periksa
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
        Rekognisi otomatis bersifat <b>saran, bukan penetapan</b>. Butir yang tidak punya jejak
        digital sengaja TIDAK ditebak sistem — ditandai "Verifikasi manual" agar jelas bahwa butir
        itu memang harus dinilai lewat pemeriksaan lapangan dan bukti dukung.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border)] p-4">
          <p className="mb-2.5 text-sm font-bold text-emerald-700 dark:text-emerald-300">
            Dihitung otomatis dari data SILITA
          </p>
          <Poin items={OTOMATIS} ikon="check-circle" />
        </div>
        <div className="rounded-xl border border-[var(--color-border)] p-4">
          <p className="mb-2.5 text-sm font-bold text-amber-700 dark:text-amber-300">
            Tetap dinilai manual (verifikasi lapangan)
          </p>
          <Poin items={MANUAL} ikon="search" />
        </div>
      </div>

      {/* Langkah kerja */}
      <h3 className="mt-6 text-sm font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
        Langkah kerja, dari dokumen kosong sampai laporan siap kirim
      </h3>
      <ol className="mt-3 space-y-2.5">
        {LANGKAH.map((l, i) => (
          <li key={l.judul} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-subtle)] text-xs font-bold text-[var(--color-primary)]">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--color-text-primary)]">
                {l.judul}
              </span>
              <span className="block text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {l.isi}
              </span>
            </span>
          </li>
        ))}
      </ol>

      <p className="mt-4 rounded-xl bg-[var(--color-surface)] p-3 text-sm leading-relaxed text-[var(--color-text-primary)]">
        <b>Bingung di tengah pengisian?</b> Menu Audit Kearsipan punya tombol <b>?</b> di kanan
        atas untuk ringkasan cara pakai, dan tanda <b>?</b> kecil pada setiap butir yang
        menjelaskan apa yang diperiksa serta bukti dukung apa yang diminta.
      </p>

      <p className="mt-5 border-t border-[var(--color-border)] pt-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
        Instrumen mengikuti <b>Formulir ASKI Pemerintah Daerah 2025</b> (ANRI) beserta seluruh
        definisi operasional &amp; dasar hukum per butir, yang dapat dibuka langsung pada tiap
        kartu butir di menu Audit Kearsipan.
      </p>
    </Card>
  );
}
