// ============================================================================
// NotificationBell — lonceng notifikasi pada topbar dashboard.
// Menampilkan lencana jumlah belum dibaca (polling berkala + saat fokus tab),
// dan panel dropdown berisi daftar notifikasi. Klik item = tandai dibaca.
// ============================================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellIcon } from './icons';
import { notifApi } from '../lib/api';
import { type Notification } from '../types';
import NotifIcon from './NotifIcon';
import { ExternalLinkIcon } from './icons';

/** Interval polling jumlah belum dibaca (ms). */
const POLL_INTERVAL = 60_000;

/** Format tanggal-waktu ringkas Indonesia, mis. "12 Jul 2026 14.05". */
function formatWaktu(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Ref status buka agar polling tahu perlu menyegarkan daftar tanpa
  // memicu ulang efek (menghindari langganan interval berulang).
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const refreshCount = useCallback(() => {
    notifApi
      .unreadCount()
      .then((res) => setUnread(res.data?.count ?? 0))
      .catch(() => undefined); // diam saat jaringan bermasalah
  }, []);

  /**
   * Ambil daftar notifikasi & sinkronkan lencana. `silent` = tanpa spinner
   * (dipakai polling agar panel yang terbuka tetap segar tanpa berkedip).
   */
  const fetchList = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    notifApi
      .list()
      .then((res) => {
        const list = res.data ?? [];
        setItems(list);
        setUnread(list.filter((n) => !n.is_read).length);
      })
      .catch(() => {
        if (!silent) setItems([]);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  // Polling: selalu segarkan lencana; bila panel terbuka, segarkan juga
  // daftarnya (mis. notifikasi baru dari admin, atau nomor surat yang berubah).
  useEffect(() => {
    refreshCount();
    const tick = () => {
      refreshCount();
      if (openRef.current) fetchList(true);
    };
    const timer = setInterval(tick, POLL_INTERVAL);
    const onFocus = tick;
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshCount, fetchList]);

  // Tutup panel saat klik di luar.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const openPanel = () => {
    const next = !open;
    setOpen(next);
    // Saat dibuka, muat daftar terbaru (dengan spinner) sekaligus menyelaraskan
    // lencana — mencegah badge basi bila ada notifikasi baru sejak polling.
    if (next) fetchList();
  };

  const markRead = (n: Notification) => {
    if (n.is_read) return;
    // Optimistic update agar UI terasa responsif.
    setItems((prev) => prev.map((it) => (it.id === n.id ? { ...it, is_read: true } : it)));
    setUnread((u) => Math.max(0, u - 1));
    notifApi.markRead(n.id).catch(() => refreshCount());
  };

  const markAll = () => {
    setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
    setUnread(0);
    notifApi.markAllRead().catch(() => refreshCount());
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={openPanel}
        aria-label="Notifikasi"
        title="Notifikasi"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface)] active:scale-[0.97]"
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifikasi"
          className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.25rem)] z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] shadow-[var(--shadow-overlay)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96"
        >
          <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between gap-2">
            <p className="font-bold text-sm text-[var(--color-text-primary)]">Notifikasi</p>
            <div className="flex items-center gap-2">
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAll}
                  className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  Tandai semua dibaca
                </button>
              )}
              {/* Buka halaman penuh — riwayat lengkap termasuk notifikasi lama */}
              <Link
                to="/dashboard/notifikasi/semua"
                onClick={() => setOpen(false)}
                aria-label="Buka semua notifikasi (layar penuh)"
                title="Buka semua notifikasi (layar penuh)"
                className="w-7 h-7 rounded-lg border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)] transition"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="overflow-y-auto">
            {loading ? (
              <p className="px-4 py-6 text-sm text-[var(--color-text-secondary)] text-center">
                Memuat…
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--color-text-secondary)] text-center">
                Belum ada notifikasi.
              </p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => markRead(n)}
                  className={`w-full text-left px-4 py-3 border-b border-[var(--color-border)] last:border-b-0 transition cursor-pointer hover:bg-[var(--color-surface)] ${
                    n.is_read ? 'opacity-70' : 'bg-[var(--color-primary-subtle)]/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <NotifIcon category={n.category} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                          {n.title}
                        </p>
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full bg-[var(--color-primary)] shrink-0" />
                        )}
                      </div>
                      {n.body && (
                        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 line-clamp-3 whitespace-pre-line">
                          {n.body}
                        </p>
                      )}
                      <p className="text-[10px] text-[var(--color-text-secondary)] mt-1">
                        {formatWaktu(n.created_at)}
                        {n.created_by_name ? ` • ${n.created_by_name}` : ''}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
