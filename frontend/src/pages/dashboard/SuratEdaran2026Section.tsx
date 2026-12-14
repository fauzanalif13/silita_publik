// ============================================================================
// SuratEdaran2026Section — penjelasan interaktif SE Setda Kota Makassar
// No. 000.5.1/1/DK/I/2026 tentang Kode Klasifikasi Arsip & Penomoran Naskah
// Dinas. Dibuat mudah dipahami: 10 kelompok klasifikasi utama yang bisa diklik,
// pembedahan format penomoran resmi, serta lampiran PDF yang tertaut ke
// dashboard. Konten statis (tanpa API) agar selalu tersedia sebagai rujukan.
// ============================================================================

import { useState } from 'react';
import { Card } from '../../components/ui';

/** Tautan PDF lampiran (disimpan di /public → tersaji dari root dashboard). */
const SE_PDF_URL = '/surat-edaran-klasifikasi-penomoran-2026.pdf';

interface KlasifikasiGroup {
  kode: string;
  nama: string;
  ringkas: string;
  contoh: string[];
  color: string;
}

// 10 kelompok pokok kode klasifikasi (Lampiran A SE 2026, mengacu Permendagri
// 83/2022). Deskripsi disederhanakan untuk konteks kecamatan/kelurahan.
const GROUPS: KlasifikasiGroup[] = [
  { kode: '000', nama: 'Umum', color: '#64748B',
    ringkas: 'Ketatausahaan, kerumahtanggaan, perlengkapan, hukum, organisasi, humas, dan kearsipan.',
    contoh: ['000.1 Ketatausahaan & Kerumahtanggaan', '000.5 Hukum', '045 Kearsipan'] },
  { kode: '100', nama: 'Pemerintahan', color: '#2563EB',
    ringkas: 'Pemerintahan umum, otonomi daerah, kecamatan & kelurahan, pertanahan, kependudukan, kerja sama.',
    contoh: ['Penyelenggaraan pemerintahan kecamatan', 'Administrasi kependudukan', 'Batas wilayah'] },
  { kode: '200', nama: 'Politik', color: '#7C3AED',
    ringkas: 'Kepartaian, organisasi kemasyarakatan, pemilu/pilkada, dan hubungan luar negeri.',
    contoh: ['Pemilu & Pilkada', 'Ormas & LSM', 'Kegiatan politik'] },
  { kode: '300', nama: 'Keamanan & Ketertiban', color: '#DC2626',
    ringkas: 'Ketenteraman, ketertiban umum, perlindungan masyarakat (Linmas), dan penanggulangan bencana.',
    contoh: ['Ketertiban umum (Satpol PP)', 'Linmas', 'Kebencanaan'] },
  { kode: '400', nama: 'Kesejahteraan Rakyat', color: '#059669',
    ringkas: 'Pendidikan, kesehatan, sosial, pemberdayaan masyarakat, pemuda-olahraga, dan keagamaan.',
    contoh: ['Bantuan sosial', 'Posyandu & kesehatan', 'Pemberdayaan masyarakat'] },
  { kode: '500', nama: 'Perekonomian', color: '#D97706',
    ringkas: 'Perdagangan, koperasi & UMKM, pertanian, pariwisata, dan penanaman modal.',
    contoh: ['UMKM & koperasi', 'Perizinan usaha', 'Pariwisata'] },
  { kode: '600', nama: 'Pekerjaan Umum & Ketenagaan', color: '#0891B2',
    ringkas: 'Infrastruktur: jalan, drainase, permukiman, pengairan, dan energi/ketenagalistrikan.',
    contoh: ['Perbaikan jalan & drainase', 'Permukiman', 'Penerangan jalan'] },
  { kode: '700', nama: 'Pengawasan', color: '#BE185D',
    ringkas: 'Pengawasan & pemeriksaan (Inspektorat), pengaduan masyarakat, serta tindak lanjutnya.',
    contoh: ['Pengaduan masyarakat', 'Hasil pemeriksaan', 'Tindak lanjut LHP'] },
  { kode: '800', nama: 'Kepegawaian', color: '#4F46E5',
    ringkas: 'Pengadaan, mutasi, kepangkatan, KGB, cuti, disiplin, pensiun, dan diklat pegawai.',
    contoh: ['Kenaikan Gaji Berkala (KGB)', 'Cuti pegawai', 'Kenaikan pangkat'] },
  { kode: '900', nama: 'Keuangan', color: '#16A34A',
    ringkas: 'Anggaran, pendapatan, perbendaharaan, akuntansi, dan aset/Barang Milik Daerah.',
    contoh: ['Anggaran (APBD)', 'Perbendaharaan', 'Aset / BMD'] },
];

// Segmen format penomoran resmi (contoh: 000.5.1/12/KCT/VII/2026).
const NOMOR_SEGMENTS: { value: string; label: string; desc: string }[] = [
  { value: '000.5.1', label: 'Kode Klasifikasi', desc: 'Kode arsip dari Lampiran SE 2026 sesuai isi/pokok naskah.' },
  { value: '12', label: 'Nomor Urut', desc: 'Nomor urut naskah keluar pada buku agenda (per tahun berjalan).' },
  { value: 'KCT', label: 'Singkatan Unit', desc: 'Kode unit kerja — KCT = Kecamatan Tamalanrea.' },
  { value: 'VII', label: 'Bulan (Romawi)', desc: 'Bulan penerbitan dalam angka Romawi (VII = Juli).' },
  { value: '2026', label: 'Tahun', desc: 'Tahun penerbitan naskah dinas.' },
];

export default function SuratEdaran2026Section() {
  const [active, setActive] = useState<KlasifikasiGroup>(GROUPS[0]);
  const [seg, setSeg] = useState<number | null>(null);

  return (
    <Card className="p-6 space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white gradient-accent px-2 py-0.5 rounded">
            Regulasi Kunci
          </span>
          <h2 className="font-bold text-[var(--color-text-primary)]">
            Surat Edaran Klasifikasi &amp; Penomoran 2026
          </h2>
        </div>
        <p className="text-sm text-[var(--color-text-secondary)] mt-2 leading-relaxed">
          <b>SE Setda Kota Makassar No. 000.5.1/1/DK/I/2026</b> menyeragamkan dua hal di seluruh
          perangkat daerah, termasuk Kecamatan Tamalanrea: <b>(1) kode klasifikasi arsip</b> — “alamat”
          setiap surat berdasarkan isinya, dan <b>(2) format penomoran naskah dinas</b>. Tujuannya satu:
          arsip mudah ditemukan kembali dan penomoran surat seragam. SILITA sudah menanamkan seluruh
          kode ini pada picker klasifikasi & Buku Nomor Surat.
        </p>
      </div>

      {/* Bagian 1 — 10 kelompok klasifikasi interaktif */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
          Bagian 1 · Kode Klasifikasi Arsip (klik untuk melihat)
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {GROUPS.map((g) => {
            const on = active.kode === g.kode;
            return (
              <button
                key={g.kode}
                type="button"
                onClick={() => setActive(g)}
                className={`rounded-xl border px-2 py-2.5 text-center transition cursor-pointer ${
                  on
                    ? 'border-transparent text-white shadow'
                    : 'border-[var(--color-border)] hover:border-[var(--color-primary)] text-[var(--color-text-primary)]'
                }`}
                style={on ? { backgroundColor: g.color } : undefined}
              >
                <span className="block text-base font-extrabold leading-none">{g.kode}</span>
                <span className={`block text-[11px] mt-1 leading-tight ${on ? 'text-white/90' : 'text-[var(--color-text-secondary)]'}`}>
                  {g.nama}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 rounded-xl border-2 p-4" style={{ borderColor: active.color }}>
          <div className="flex items-center gap-2">
            <span className="text-white text-sm font-extrabold px-2 py-0.5 rounded" style={{ backgroundColor: active.color }}>
              {active.kode}
            </span>
            <span className="font-bold text-[var(--color-text-primary)]">{active.nama}</span>
          </div>
          <p className="text-sm text-[var(--color-text-primary)] mt-2 leading-relaxed">{active.ringkas}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            {active.contoh.map((c) => (
              <span key={c} className="text-[11px] rounded-full bg-[var(--color-surface)] text-[var(--color-text-secondary)] px-2.5 py-1">
                {c}
              </span>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-[var(--color-text-secondary)] mt-2">
          Setiap kelompok bercabang hingga sub-kode rinci (mis. <code>000.1.5</code> Rapat Pimpinan).
          Total ± 2.900 kode tersedia di picker klasifikasi saat registrasi surat.
        </p>
      </div>

      {/* Bagian 2 — pembedahan format penomoran */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
          Bagian 2 · Format Penomoran Naskah Dinas (arahkan ke tiap bagian)
        </p>
        <div className="flex flex-wrap items-stretch gap-1.5">
          {NOMOR_SEGMENTS.map((s, i) => (
            <div key={s.label} className="flex items-center gap-1.5">
              <button
                type="button"
                onMouseEnter={() => setSeg(i)}
                onFocus={() => setSeg(i)}
                onClick={() => setSeg(i)}
                className={`rounded-lg px-3 py-2 font-mono text-sm font-bold transition cursor-pointer ${
                  seg === i
                    ? 'gradient-accent text-white shadow'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-primary-subtle)]'
                }`}
              >
                {s.value}
              </button>
              {i < NOMOR_SEGMENTS.length - 1 && (
                <span className="text-[var(--color-text-secondary)] font-bold">/</span>
              )}
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-[var(--color-surface)] p-3 min-h-[52px]">
          {seg === null ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              Contoh lengkap: <span className="font-mono font-semibold text-[var(--color-text-primary)]">000.5.1/12/KCT/VII/2026</span>.
              Arahkan kursor ke tiap bagian untuk penjelasannya.
            </p>
          ) : (
            <p className="text-sm text-[var(--color-text-primary)]">
              <b className="font-mono">{NOMOR_SEGMENTS[seg].value}</b> — <b>{NOMOR_SEGMENTS[seg].label}</b>:{' '}
              {NOMOR_SEGMENTS[seg].desc}
            </p>
          )}
        </div>
        <p className="text-[11px] text-[var(--color-text-secondary)] mt-2">
          Di SILITA, format ini tersusun otomatis di menu <b>Registrasi Surat Keluar</b> — Anda cukup
          memilih kode klasifikasi & jenis naskah, nomor terbit mengikuti aturan SE 2026.
        </p>
      </div>

      {/* Bagian 3 — lampiran PDF tertaut dashboard */}
      <div className="rounded-xl border border-[var(--color-border)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--color-text-primary)]">Lampiran resmi (PDF)</p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Naskah lengkap SE 2026 beserta seluruh daftar kode klasifikasi.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={SE_PDF_URL}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold text-[var(--color-primary)] hover:underline"
            >
              Buka di tab baru ↗
            </a>
            <a
              href={SE_PDF_URL}
              download
              className="text-sm font-semibold border border-[var(--color-border)] rounded-lg px-3 py-1.5 hover:bg-[var(--color-surface)] text-[var(--color-text-primary)]"
            >
              ⬇ Unduh
            </a>
          </div>
        </div>
      </div>
    </Card>
  );
}
