// ============================================================================
// Beranda dashboard — rangkuman lintas-peran untuk pengguna yang login.
// Setiap pegawai (superadmin s/d staff) melihat ringkasan informasi penting
// dari SELURUH tanggung jawab yang dipegangnya:
//   - Semua pegawai : notifikasi belum dibaca, jadwal KGB, agenda terdekat.
//   - Admin Website : statistik konten CMS + berita terbaru.
//   - Admin Surat   : jumlah surat terdaftar.
//   - Superadmin    : + jumlah pengguna SILITA.
// Setiap kartu menaut langsung ke menu terkait. Data dimuat paralel dan tiap
// sumber gagal secara independen (kartu lain tetap tampil).
// ============================================================================

import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { activityApi, dashboardApi, kepegawaianApi, notifApi, suratApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Badge, Card, Loading } from '../../components/ui';
import { InstallCard } from '../../components/pwa/PwaUI';
import NotifIcon from '../../components/NotifIcon';
import { Icon, type IconName } from '../../components/icons';
import {
  ROLE_LABELS,
  type Activity,
  type DashboardStats,
  type KGBSchedule,
  type Notification,
} from '../../types';

/** Pintasan fitur pada blok "Jelajahi Fitur". */
interface Shortcut {
  label: string;
  desc: string;
  /** NAMA ikon dari set SILITA — bukan emoji (lihat components/icons.tsx). */
  icon: IconName;
  to: string;
  badge?: string;
}

/** Kartu ringkasan dengan angka + tautan menu terkait. */
interface SummaryCard {
  label: string;
  value: string | number;
  /** NAMA ikon dari set SILITA — bukan emoji (lihat components/icons.tsx). */
  icon: IconName;
  to: string;
  /** Keterangan kecil di bawah nilai (opsional). */
  note?: string;
  /** Sorot kartu (mis. ada yang perlu ditindak). */
  highlight?: boolean;
}

function formatTanggal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Senin s/d Minggu untuk pekan yang memuat `d`. */
function weekRange(d: Date): { monday: Date; sunday: Date } {
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { monday, sunday };
}

/** "Sen 13" dari ISO. */
function labelHariTgl(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return `${HARI_PANJANG[d.getDay()].slice(0, 3)} ${d.getDate()}`;
}

/** Jam ringkas "09.00" dari "09:00". */
function jamRingkas(a: Activity): string {
  if (a.all_day || !a.start_time) return 'Seharian';
  return a.start_time.replace(':', '.');
}

/** Apakah agenda `a` berlangsung pada tanggal `iso` (termasuk rentang). */
function terjadiPada(a: Activity, iso: string): boolean {
  if (a.start_date === iso) return true;
  return !!a.end_date && a.start_date <= iso && iso <= a.end_date;
}

export default function DashboardHome() {
  const { user, canManageContent, canManageSurat, isSuperadmin } = useAuth();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [kgb, setKgb] = useState<KGBSchedule | null>(null);
  const [agenda, setAgenda] = useState<Activity[]>([]);
  const [weekAgenda, setWeekAgenda] = useState<Activity[]>([]);
  const [suratTotal, setSuratTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { monday, sunday } = weekRange(new Date());
    const jobs: Promise<unknown>[] = [
      // Agenda pekan berjalan (Senin–Minggu) untuk kartu "Hari Ini & Pekan Ini".
      activityApi
        .list({ from: isoOf(monday), to: isoOf(sunday) })
        .then((res) => setWeekAgenda(res.data ?? []))
        .catch(() => setWeekAgenda([])),
      // Semua pegawai
      notifApi
        .list()
        .then((res) => setNotifs(res.data ?? []))
        .catch(() => setNotifs([])),
      kepegawaianApi
        .myKGB()
        .then((res) => setKgb(res.data?.schedule ?? null))
        .catch(() => setKgb(null)),
      (() => {
        const today = new Date();
        const until = new Date();
        until.setDate(until.getDate() + 30);
        const iso = (d: Date) => d.toISOString().slice(0, 10);
        return activityApi
          .list({ from: iso(today), to: iso(until) })
          .then((res) => setAgenda(res.data ?? []))
          .catch(() => setAgenda([]));
      })(),
    ];
    // Statistik CMS (juga memuat jumlah pengguna untuk Superadmin)
    if (canManageContent || isSuperadmin) {
      jobs.push(
        dashboardApi
          .stats()
          .then((res) => setStats(res.data ?? null))
          .catch(() => setStats(null)),
      );
    }
    // Persuratan — cukup total dari paginasi
    if (canManageSurat) {
      jobs.push(
        suratApi
          .list({ limit: 1 })
          .then((res) => setSuratTotal(res.total ?? null))
          .catch(() => setSuratTotal(null)),
      );
    }
    Promise.allSettled(jobs).finally(() => setLoading(false));
  }, [canManageContent, canManageSurat, isSuperadmin]);

  const unread = notifs.filter((n) => !n.is_read).length;
  const latestNotifs = notifs.slice(0, 5);
  const upcoming = agenda.slice(0, 5);

  // Kegiatan hari ini & pekan ini (rangkuman pribadi di puncak dashboard).
  const todayIso = isoOf(new Date());
  const sortByStart = (a: Activity, b: Activity) =>
    a.start_date === b.start_date
      ? (a.start_time ?? '').localeCompare(b.start_time ?? '')
      : a.start_date.localeCompare(b.start_date);
  const todayActs = weekAgenda.filter((a) => terjadiPada(a, todayIso)).sort(sortByStart);
  const weekActs = [...weekAgenda].sort(sortByStart);

  // ----- Susun kartu ringkasan sesuai seluruh peran pengguna -----
  const cards: SummaryCard[] = [
    {
      label: 'Notifikasi Belum Dibaca',
      value: unread,
      icon: 'bell',
      to: '/dashboard/notifikasi/semua',
      note: unread > 0 ? 'Ada informasi menunggu' : 'Semua sudah dibaca',
      highlight: unread > 0,
    },
    {
      label: 'KGB Berikutnya',
      value: kgb ? formatTanggal(kgb.next_date) : '—',
      icon: 'wallet',
      to: '/dashboard/kepegawaian/kgb',
      note: kgb
        ? kgb.overdue
          ? 'Terlewat — segera urus'
          : `${kgb.days_until} hari lagi${kgb.estimated ? ' (estimasi)' : ''}`
        : 'Data belum tersedia',
      highlight: kgb?.overdue ?? false,
    },
    {
      label: 'Agenda 30 Hari ke Depan',
      value: agenda.length,
      icon: 'calendar',
      to: '/dashboard/kalender',
      note: upcoming[0] ? `Terdekat: ${upcoming[0].title}` : 'Belum ada agenda',
    },
  ];
  if (canManageContent && stats) {
    cards.push(
      {
        label: 'Berita (Terbit / Draft)',
        value: `${stats.news_published} / ${stats.news_draft}`,
        icon: 'newspaper',
        to: '/dashboard/berita',
        note: `${stats.news_total} total berita`,
        highlight: stats.news_draft > 0,
      },
      {
        label: 'Anggota Organisasi',
        value: stats.org_total,
        icon: 'users',
        to: '/dashboard/organisasi',
      },
      {
        label: 'Jenis Layanan',
        value: stats.service_total,
        icon: 'clipboard',
        to: '/dashboard/layanan',
      },
    );
  }
  if (canManageSurat && suratTotal !== null) {
    cards.push({
      label: 'Surat Terdaftar',
      value: suratTotal,
      icon: 'mail',
      to: '/dashboard/nomor-surat',
    });
  }
  if (isSuperadmin && stats) {
    cards.push({
      label: 'Pengguna SILITA',
      value: stats.user_total,
      icon: 'key',
      to: '/dashboard/pengguna',
    });
  }

  // ----- Pintasan fitur (menonjolkan fitur terbaru sesuai peran) -----
  const shortcuts: Shortcut[] = [
    { label: 'Eviden Hadir Acara', desc: 'Foto bukti hadir ber-watermark langsung dari kamera HP.', icon: 'camera', to: '/dashboard/eviden-hadir', badge: 'Baru' },
    { label: 'Kalender & Briefing', desc: 'Agenda pekanan/harian + briefing siap-kirim WhatsApp.', icon: 'calendar', to: '/dashboard/kalender' },
    { label: 'Ambil Cuti', desc: 'Ajukan cuti & pantau sisa hak cuti Anda.', icon: 'umbrella', to: '/dashboard/cuti' },
    { label: 'Kepegawaian & KGB', desc: 'Data pegawai & jadwal kenaikan gaji berkala.', icon: 'briefcase', to: '/dashboard/kepegawaian' },
    { label: 'Dokumen Kantor', desc: 'Arsip SK, MoU, blanko & nota dinas dengan versi.', icon: 'folder', to: '/dashboard/dokumen-kantor', badge: 'Baru' },
    ...(canManageSurat
      ? ([{ label: 'Buku Surat & Arsip', desc: 'Surat masuk & keluar dalam satu daftar, plus daur hidup arsip.', icon: 'archive', to: '/dashboard/nomor-surat' }] as Shortcut[])
      : []),
    ...(canManageContent
      ? ([{ label: 'CMS Website', desc: 'Kelola beranda, berita, & layanan situs publik.', icon: 'globe', to: '/dashboard/beranda' }] as Shortcut[])
      : []),
    ...(isSuperadmin
      ? ([{ label: 'Atur Watermark', desc: 'Template watermark foto absensi kegiatan.', icon: 'signature', to: '/dashboard/atur-watermark', badge: 'Baru' }] as Shortcut[])
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Ajakan memasang aplikasi — hanya muncul bila memang belum terpasang
          dan belum ditutup pengguna (lihat PwaProvider.shouldPromote). */}
      <InstallCard />

      {/* Sapaan + seluruh peran yang dipegang */}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
          Halo, {user?.name?.split(' ')[0]}
        </h1>
        <div className="flex items-center gap-2 flex-wrap mt-2">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Rangkuman tanggung jawab Anda:
          </p>
          {(user?.roles ?? []).map((r) => (
            <span
              key={r}
              className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
            >
              {ROLE_LABELS[r]}
            </span>
          ))}
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <>
          {/* Rangkuman pribadi: kegiatan hari ini & pekan ini */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TaskPanel
              title="Hari Ini"
              subtitle={`${HARI_PANJANG[new Date().getDay()]}, ${new Date().getDate()} ${
                BULAN_PENDEK[new Date().getMonth()]
              } ${new Date().getFullYear()}`}
              count={todayActs.length}
              to="/dashboard/kalender"
            >
              {todayActs.length === 0 ? (
                <PanelEmpty text="Tidak ada kegiatan terjadwal hari ini." />
              ) : (
                <ul className="space-y-2">
                  {todayActs.slice(0, 5).map((a) => (
                    <li key={a.id} className="flex items-baseline gap-3">
                      <span className="text-xs font-semibold text-[var(--color-primary)] tabular-nums w-14 shrink-0">
                        {jamRingkas(a)}
                      </span>
                      <span className="text-sm text-[var(--color-text-primary)] min-w-0">
                        <span className="block truncate">{a.title}</span>
                        {a.location && (
                          <span className="text-xs text-[var(--color-text-secondary)]">{a.location}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </TaskPanel>

            <TaskPanel
              title="Pekan Ini"
              subtitle="Senin – Minggu"
              count={weekActs.length}
              to="/dashboard/kalender"
            >
              {weekActs.length === 0 ? (
                <PanelEmpty text="Belum ada kegiatan pekan ini." />
              ) : (
                <ul className="space-y-2">
                  {weekActs.slice(0, 5).map((a) => (
                    <li key={a.id} className="flex items-baseline gap-3">
                      <span
                        className={`text-xs font-semibold tabular-nums w-14 shrink-0 ${
                          a.start_date === todayIso
                            ? 'text-[var(--color-primary)]'
                            : 'text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {labelHariTgl(a.start_date)}
                      </span>
                      <span className="text-sm text-[var(--color-text-primary)] truncate">{a.title}</span>
                    </li>
                  ))}
                  {weekActs.length > 5 && (
                    <li className="text-xs text-[var(--color-text-secondary)] pl-[4.25rem]">
                      +{weekActs.length - 5} kegiatan lainnya
                    </li>
                  )}
                </ul>
              )}
            </TaskPanel>
          </div>

          {/* Kartu ringkasan lintas-peran */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {cards.map((c) => (
              <Link key={c.label} to={c.to}>
                <Card
                  className={`p-4 card-hover h-full ${
                    c.highlight ? 'ring-1 ring-[var(--color-primary)]/40' : ''
                  }`}
                >
                  <div className="mb-2 grid h-9 w-9 place-items-center rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                    <Icon name={c.icon} className="h-[18px] w-[18px]" />
                  </div>
                  <p className="text-xl font-extrabold text-[var(--color-primary)] leading-tight">
                    {c.value}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-secondary)] font-medium mt-0.5">
                    {c.label}
                  </p>
                  {c.note && (
                    <p className="text-[10px] text-[var(--color-text-secondary)] mt-1 truncate">
                      {c.note}
                    </p>
                  )}
                </Card>
              </Link>
            ))}
          </div>

          {/* Jelajahi Fitur — pintasan ke fitur (menonjolkan yang terbaru) */}
          <div>
            <h2 className="font-bold text-[var(--color-text-primary)] mb-3">Jelajahi Fitur</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {shortcuts.map((s) => (
                <Link key={s.to} to={s.to}>
                  <Card className="p-4 card-hover h-full flex items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                      <Icon name={s.icon} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-[var(--color-text-primary)]">{s.label}</p>
                        {s.badge && (
                          <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-[var(--color-secondary)] text-[var(--color-primary-dark)]">
                            {s.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{s.desc}</p>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Notifikasi terbaru — semua pegawai */}
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-[var(--color-text-primary)]">Notifikasi Terbaru</h2>
                <Link
                  to="/dashboard/notifikasi/semua"
                  className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                >
                  Lihat semua →
                </Link>
              </div>
              {latestNotifs.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)]">Belum ada notifikasi.</p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {latestNotifs.map((n) => (
                    <li key={n.id} className="py-2.5 flex items-start gap-3">
                      <NotifIcon category={n.category} />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm truncate ${
                            n.is_read
                              ? 'text-[var(--color-text-secondary)]'
                              : 'font-semibold text-[var(--color-text-primary)]'
                          }`}
                        >
                          {n.title}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                          {formatTanggal(n.created_at)}
                        </p>
                      </div>
                      {!n.is_read && (
                        <span className="w-2 h-2 mt-1.5 rounded-full bg-[var(--color-primary)] shrink-0" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Agenda terdekat — semua pegawai */}
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-[var(--color-text-primary)]">Agenda Terdekat</h2>
                <Link
                  to="/dashboard/kalender"
                  className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                >
                  Buka kalender →
                </Link>
              </div>
              {upcoming.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Tidak ada agenda dalam 30 hari ke depan.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {upcoming.map((a) => (
                    <li key={a.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                          {a.title}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                          {formatTanggal(a.start_date)}
                          {a.end_date && a.end_date !== a.start_date
                            ? ` – ${formatTanggal(a.end_date)}`
                            : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Berita terbaru — khusus pengelola konten */}
          {canManageContent && stats && (
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-[var(--color-text-primary)]">Berita Terbaru</h2>
                <Link
                  to="/dashboard/berita"
                  className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                >
                  Kelola berita →
                </Link>
              </div>
              {stats.latest_news.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)]">Belum ada berita.</p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {stats.latest_news.map((n) => (
                    <li key={n.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                          {n.title}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 capitalize">
                          {n.category} · {formatTanggal(n.published_at)}
                        </p>
                      </div>
                      <Badge tone={n.is_published ? 'success' : 'warning'}>
                        {n.is_published ? 'Terbit' : 'Draft'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}

/** Panel ringkasan kegiatan (Hari Ini / Pekan Ini) dengan jumlah & tautan kalender. */
function TaskPanel({
  title,
  subtitle,
  count,
  to,
  children,
}: {
  title: string;
  subtitle: string;
  count: number;
  to: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-[var(--color-text-primary)]">{title}</h2>
            <span className="text-xs font-semibold text-[var(--color-primary)] bg-[var(--color-primary-subtle)] rounded-full px-2 py-0.5">
              {count}
            </span>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{subtitle}</p>
        </div>
        <Link to={to} className="text-sm font-medium text-[var(--color-primary)] hover:underline shrink-0">
          Kalender →
        </Link>
      </div>
      {children}
    </Card>
  );
}

function PanelEmpty({ text }: { text: string }) {
  return <p className="text-sm text-[var(--color-text-secondary)] py-2">{text}</p>;
}
