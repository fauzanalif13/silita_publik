// ============================================================================
// "Apa itu SILITA?" — halaman perkenalan sistem + daftar fitur yang SUDAH
// tersedia, agar pegawai memahami cakupan dan apa saja yang bisa dipakai.
// ============================================================================

import { Badge, Card } from '../../components/ui';

interface DeliveredFeature {
  title: string;
  description: string;
  access: string;
}

const DELIVERED: DeliveredFeature[] = [
  {
    title: 'CMS Website Publik Tamalanrea',
    description:
      'Kelola beranda, berita (+galeri & komentar warga), profil/visi-misi, struktur organisasi, katalog layanan, standar pelayanan, maklumat, kontak, dan footer — perubahan langsung tampil di website publik.',
    access: 'Superadmin & Admin Website',
  },
  {
    title: 'Persuratan Digital + Rekognisi Otomatis',
    description:
      'Unggah PDF surat masuk → sistem membaca nomor, perihal, asal instansi, tanggal, & acara secara otomatis (tanpa AI), menyarankan kategori, serta disposisi berjenjang unit kerja → seksi → staf.',
    access: 'Superadmin & Admin Surat',
  },
  {
    title: 'Buku Nomor Surat',
    description:
      'Seluruh staf mengambil nomor surat keluar secara mandiri — langsung tercatat, ber-indeks per tahun, dengan klasifikasi arsip lengkap, input manual, dan sisipan huruf bila nomor perlu digunakan ulang.',
    access: 'Semua pegawai (kelola: Superadmin & Admin Surat)',
  },
  {
    title: 'Kalender Kegiatan Kecamatan',
    description:
      'Agenda rapat/kegiatan/kunjungan dengan kategori berwarna, hari libur nasional, ulang tahun pegawai otomatis dari data kepegawaian, briefing harian/pekanan siap dibagikan, serta usulan agenda dari semua pegawai.',
    access: 'Semua pegawai (kelola: Superadmin & Admin Surat)',
  },
  {
    title: 'Kepegawaian: Data Pegawai & KGB',
    description:
      'Setiap pegawai melihat data kepegawaiannya sendiri (NIP, golongan, TMT, jabatan, dsb.) dan jadwal Kenaikan Gaji Berkala yang dihitung otomatis (siklus 2 tahun, PNS & PPPK) — lengkap dengan syarat & dasar hukum.',
    access: 'Semua pegawai (monitoring: Superadmin & Admin Kepegawaian)',
  },
  {
    title: 'Cuti Online',
    description:
      'Pengajuan cuti dari dashboard, review berjenjang oleh Admin Kepegawaian, dengan pencatatan status & saldo cuti.',
    access: 'Semua pegawai (review: Superadmin & Admin Kepegawaian)',
  },
  {
    title: 'Notifikasi Internal',
    description:
      'Lonceng notifikasi di setiap akun. Superadmin & Admin Kepegawaian dapat mengirim pengumuman ke semua pegawai, pemegang role tertentu, atau pegawai terpilih — dengan penanda sudah/belum dibaca.',
    access: 'Semua pegawai (kirim: Superadmin & Admin Kepegawaian)',
  },
  {
    title: 'Manajemen Pengguna Multi-Role',
    description:
      'Akun pegawai se-Kecamatan Tamalanrea dengan profil kepegawaian lengkap hasil impor, multi-role additive (staff, atasan, admin website/surat/kepegawaian), reset kata sandi, & proteksi akun sistem.',
    access: 'Superadmin',
  },
];

export default function AboutPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Apa itu SILITA?</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-3xl leading-relaxed">
          SILITA (Sistem Informasi Internal Lingkup Tamalanrea) adalah aplikasi kerja internal Kecamatan
          Tamalanrea yang menyatukan pengelolaan website publik, persuratan, kalender kegiatan, kepegawaian,
          cuti, dan notifikasi dalam satu tempat. Tujuannya sederhana: memindahkan pekerjaan yang selama ini
          manual ke alur digital yang rapi, cepat, dan dapat ditelusuri — sehingga setiap pegawai punya
          ruang kerja dan rangkuman informasinya sendiri.
        </p>
      </div>

      <Card className="p-5 bg-[var(--color-primary-subtle)] border-[var(--color-primary-light)]">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          <Stat label="Modul aktif" value="8" />
          <Stat label="Website publik" value="Terhubung" />
          <Stat label="Data kepegawaian" value="Terintegrasi" />
          <Stat label="Akses" value="Multi-role" />
        </div>
      </Card>

      <div>
        <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-3">Sudah tersedia</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {DELIVERED.map((f) => (
            <Card key={f.title} className="p-5">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-[var(--color-text-primary)]">{f.title}</p>
                <Badge tone="success">Aktif</Badge>
              </div>
              <p className="text-sm text-[var(--color-text-secondary)] mt-1.5 leading-relaxed">
                {f.description}
              </p>
              <p className="text-[11px] text-[var(--color-text-secondary)] mt-2">Akses: {f.access}</p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-lg font-extrabold text-[var(--color-primary)]">{value}</p>
      <p className="text-[11px] text-[var(--color-text-secondary)] font-medium mt-0.5">{label}</p>
    </div>
  );
}
