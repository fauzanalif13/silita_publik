import { useCallback, useEffect, useState } from 'react';
import { commentsApi, ApiError } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { Card, EmptyState, Loading, PrimaryButton, SecondaryButton, inputClass } from '../../components/ui';
import type { Comment } from '../../types';

/** Format tanggal ISO ke format Indonesia ringkas. */
function fmt(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Moderasi komentar warga: balas (memicu email) & hapus. */
export default function CommentsPage() {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyFor, setReplyFor] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast, showToast } = useToast();

  const load = useCallback(() => {
    setLoading(true);
    commentsApi
      .list()
      .then((res) => setComments(res.data ?? []))
      .catch(() => showToast('Gagal memuat komentar', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openReply = (c: Comment) => {
    setReplyFor(c.id);
    setReplyText(c.admin_reply ?? '');
  };

  const sendReply = async (c: Comment) => {
    if (!replyText.trim()) return;
    setBusy(true);
    try {
      await commentsApi.reply(c.id, replyText.trim());
      showToast('Balasan terkirim — notifikasi email dikirim ke pengirim');
      setReplyFor(null);
      setReplyText('');
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengirim balasan', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Comment) => {
    if (!window.confirm(`Hapus komentar dari "${c.name}"?`)) return;
    try {
      await commentsApi.remove(c.id);
      showToast('Komentar dihapus');
      load();
    } catch {
      showToast('Gagal menghapus komentar', 'error');
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Komentar Warga</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Komentar pada berita website publik. Membalas komentar akan mengirim notifikasi email ke pengirim.
        </p>
      </div>

      {loading ? (
        <Card><Loading /></Card>
      ) : comments.length === 0 ? (
        <Card><EmptyState title="Belum ada komentar" subtitle="Komentar warga pada berita akan muncul di sini." /></Card>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => (
            <Card key={c.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--color-text-primary)]">
                    {c.name} <span className="text-xs font-normal text-[var(--color-text-secondary)]">· {c.email}</span>
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    berita: {c.news_slug} · {fmt(c.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => remove(c)}
                  className="shrink-0 text-xs font-medium text-red-600 dark:text-red-300 hover:underline cursor-pointer"
                >
                  Hapus
                </button>
              </div>
              <p className="mt-2 text-sm text-[var(--color-text-primary)]">{c.message}</p>

              {c.admin_reply && replyFor !== c.id && (
                <div className="mt-3 ml-3 pl-3 border-l-2 border-[var(--color-secondary)]">
                  <p className="text-xs font-bold text-[var(--color-secondary-dark)]">
                    Balasan {c.replied_by ? `(${c.replied_by})` : ''} {c.reply_notified ? '· email terkirim' : ''}
                  </p>
                  <p className="text-sm text-[var(--color-text-secondary)]">{c.admin_reply}</p>
                </div>
              )}

              {replyFor === c.id ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    className={`${inputClass} min-h-20`}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Tulis balasan…"
                  />
                  <div className="flex gap-2">
                    <PrimaryButton type="button" onClick={() => sendReply(c)} disabled={busy}>
                      {busy ? 'Mengirim…' : 'Kirim Balasan'}
                    </PrimaryButton>
                    <SecondaryButton type="button" onClick={() => setReplyFor(null)}>
                      Batal
                    </SecondaryButton>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openReply(c)}
                  className="mt-3 text-sm font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  {c.admin_reply ? 'Ubah balasan' : 'Balas'}
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
