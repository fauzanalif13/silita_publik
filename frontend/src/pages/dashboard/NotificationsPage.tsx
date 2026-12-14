// ============================================================================
// Halaman "Semua Notifikasi" — tampilan penuh riwayat notifikasi pengguna.
// Dibuka dari ikon layar penuh pada panel lonceng. Berbeda dengan panel yang
// ringkas, halaman ini memuat notifikasi lama dengan paginasi, filter
// kategori & status baca, serta isi lengkap tanpa terpotong.
// Tersedia untuk SEMUA pengguna (setiap pegawai menerima notifikasi).
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { notifApi } from '../../lib/api';
import { Card, EmptyState, Loading, SecondaryButton } from '../../components/ui';
import { NOTIF_CATEGORIES, type NotifCategory, type Notification } from '../../types';
import NotifIcon from '../../components/NotifIcon';
import { CheckIcon } from '../../components/icons';

const PAGE_SIZE = 20;

/** Format tanggal-waktu lengkap Indonesia, mis. "Minggu, 12 Juli 2026 14.05". */
function formatWaktu(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function categoryMeta(category: string) {
  return NOTIF_CATEGORIES.find((c) => c.value === category);
}

type ReadFilter = 'all' | 'unread' | 'read';

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<NotifCategory | 'all'>('all');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');

  const load = useCallback((p: number) => {
    setLoading(true);
    notifApi
      .list({ page: p, limit: PAGE_SIZE })
      .then((res) => {
        setItems(res.data ?? []);
        setTotal(res.total ?? res.data?.length ?? 0);
        setPage(p);
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(1);
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Filter kategori & status baca diterapkan pada halaman aktif.
  const visible = items.filter(
    (n) =>
      (category === 'all' || n.category === category) &&
      (readFilter === 'all' || (readFilter === 'unread' ? !n.is_read : n.is_read)),
  );

  const markRead = (n: Notification) => {
    if (n.is_read) return;
    setItems((prev) => prev.map((it) => (it.id === n.id ? { ...it, is_read: true } : it)));
    notifApi.markRead(n.id).catch(() => load(page));
  };

  const markAll = () => {
    setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
    notifApi.markAllRead().catch(() => load(page));
  };

  const hasUnread = items.some((n) => !n.is_read);

  const filterBtn = (active: boolean) =>
    `px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
      active
        ? 'bg-[var(--color-primary)] text-white border-transparent'
        : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
    }`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
            Semua Notifikasi
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Riwayat lengkap notifikasi Anda — termasuk notifikasi lama.
          </p>
        </div>
        {hasUnread && (
          <SecondaryButton onClick={markAll} className="!px-4 !py-2 text-sm">
            <CheckIcon className="mr-1 inline-block h-4 w-4 align-[-3px]" />Tandai semua dibaca
          </SecondaryButton>
        )}
      </div>

      {/* Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setCategory('all')} className={filterBtn(category === 'all')}>
          Semua kategori
        </button>
        {NOTIF_CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setCategory(c.value)}
            className={filterBtn(category === c.value)}
          >
            {c.icon} {c.label}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-[var(--color-border)]" aria-hidden />
        {(
          [
            { value: 'all', label: 'Semua' },
            { value: 'unread', label: 'Belum dibaca' },
            { value: 'read', label: 'Sudah dibaca' },
          ] as { value: ReadFilter; label: string }[]
        ).map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setReadFilter(f.value)}
            className={filterBtn(readFilter === f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Daftar */}
      {loading ? (
        <Loading label="Memuat notifikasi…" />
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            title="Tidak ada notifikasi"
            subtitle={
              items.length > 0
                ? 'Tidak ada notifikasi yang cocok dengan filter di halaman ini.'
                : 'Notifikasi yang dikirim ke Anda akan tampil di sini.'
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => {
            const meta = categoryMeta(n.category);
            return (
              <Card
                key={n.id}
                className={`p-4 sm:p-5 transition ${
                  n.is_read ? '' : 'ring-1 ring-[var(--color-primary)]/30'
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <NotifIcon category={n.category} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-[var(--color-text-primary)]">{n.title}</p>
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                        {meta?.label ?? n.category}
                      </span>
                      {!n.is_read && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-300">
                          Baru
                        </span>
                      )}
                    </div>
                    {n.body && (
                      <p className="text-sm text-[var(--color-text-secondary)] mt-1.5 whitespace-pre-line leading-relaxed">
                        {n.body}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--color-text-secondary)] mt-2">
                      {formatWaktu(n.created_at)}
                      {n.created_by_name ? ` • dari ${n.created_by_name}` : ''}
                    </p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(n)}
                      className="shrink-0 text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Paginasi */}
      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-[var(--color-text-secondary)]">
            Halaman {page} dari {totalPages} • {total} notifikasi
          </p>
          <div className="flex gap-2">
            <SecondaryButton
              disabled={page <= 1}
              onClick={() => load(page - 1)}
              className="!px-3 !py-1.5 text-xs"
            >
              ← Lebih baru
            </SecondaryButton>
            <SecondaryButton
              disabled={page >= totalPages}
              onClick={() => load(page + 1)}
              className="!px-3 !py-1.5 text-xs"
            >
              Lebih lama →
            </SecondaryButton>
          </div>
        </div>
      )}
    </div>
  );
}
