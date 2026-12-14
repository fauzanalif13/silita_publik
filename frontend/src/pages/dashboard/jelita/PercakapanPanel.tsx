import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Card,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  inputClass,
} from '../../../components/ui';
import { jelitaApi } from '../../../lib/api';
import type { JelitaChat, JelitaChatSummary, JelitaMessage } from '../../../types';
import {
  ModeBadge,
  WAText,
  avatarInisial,
  pesanGalat,
  relative,
  waktu,
} from './shared';

export default function PercakapanPanel({
  initialChatID,
  notify,
}: {
  initialChatID?: string;
  notify: (m: string, t?: 'success' | 'error') => void;
}) {
  const [chats, setChats] = useState<JelitaChatSummary[]>([]);
  const [selected, setSelected] = useState(initialChatID ?? '');
  const [chat, setChat] = useState<JelitaChat | null>(null);
  const [messages, setMessages] = useState<JelitaMessage[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cari, setCari] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadChats = useCallback(async () => {
    try {
      const res = await jelitaApi.chats(80);
      setChats(res.data?.chats ?? []);
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal memuat percakapan'));
    }
  }, []);

  const loadDetail = useCallback(async (chatID: string) => {
    if (!chatID) return;
    try {
      const res = await jelitaApi.conversation(chatID, 300);
      setChat(res.data?.chat ?? null);
      setMessages(res.data?.messages ?? []);
      setErr('');
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal memuat riwayat'));
    }
  }, []);

  useEffect(() => {
    void loadChats();
    const id = window.setInterval(() => void loadChats(), 20_000);
    return () => window.clearInterval(id);
  }, [loadChats]);

  useEffect(() => {
    if (initialChatID) setSelected(initialChatID);
  }, [initialChatID]);

  useEffect(() => {
    if (!selected) return;
    void loadDetail(selected);
    const id = window.setInterval(() => void loadDetail(selected), 10_000);
    return () => window.clearInterval(id);
  }, [selected, loadDetail]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const ubahMode = async (mode: 'bot' | 'petugas') => {
    if (!selected) return;
    setBusy(true);
    try {
      await jelitaApi.setMode(selected, mode);
      notify(mode === 'petugas' ? 'Percakapan diambil alih petugas.' : 'JELITA kembali membalas otomatis.');
      await loadDetail(selected);
      await loadChats();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const kirim = async () => {
    if (!selected || !text.trim()) return;
    setBusy(true);
    try {
      await jelitaApi.send(selected, text.trim());
      setText('');
      notify('Pesan terkirim.');
      await loadDetail(selected);
      await loadChats();
    } catch (e) {
      notify(pesanGalat(e, 'Pesan gagal dikirim'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const filtered = chats.filter((c) => {
    const q = cari.trim().toLowerCase();
    if (!q) return true;
    return (c.push_name || '').toLowerCase().includes(q) || c.chat_id.includes(q) || (c.phone || '').includes(q);
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
      <Card className="flex max-h-[72vh] min-h-[420px] flex-col p-0">
        <div className="border-b border-[var(--color-border)] p-3">
          <input
            className={inputClass}
            placeholder="Cari nama atau nomor…"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-4">
              <EmptyState title="Belum ada percakapan" subtitle="Pesan masuk dari WhatsApp akan tampil di sini." />
            </div>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {filtered.map((c) => (
                <li key={c.chat_id}>
                  <button
                    type="button"
                    onClick={() => setSelected(c.chat_id)}
                    className={`flex w-full cursor-pointer items-start gap-3 px-3 py-3 text-left transition ${
                      selected === c.chat_id ? 'bg-amber-50 dark:bg-amber-500/10' : 'hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {avatarInisial(c.push_name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{c.push_name || `+${c.chat_id}`}</span>
                        <span className="shrink-0 text-[10px] text-[var(--color-text-secondary)]">
                          {relative(c.last_message_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[var(--color-text-secondary)]">
                        {c.last_message || '—'}
                      </span>
                      <span className="mt-1 flex items-center gap-1.5">
                        {c.butuh_petugas ? (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            petugas
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            JELITA
                          </span>
                        )}
                        <span className="text-[10px] text-[var(--color-text-secondary)]">
                          {c.masuk} masuk · {c.keluar} keluar
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card className="flex min-h-[420px] flex-col p-0">
        {!selected ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState title="Pilih percakapan" subtitle="Riwayat pesan dan balasan petugas tampil di sini." />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{chat?.push_name || `+${selected}`}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  +{chat?.phone || selected}
                  {chat?.last_message_at ? ` · terakhir ${waktu(chat.last_message_at)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {chat && <ModeBadge mode={chat.mode} />}
                {chat?.mode === 'petugas' ? (
                  <SecondaryButton onClick={() => void ubahMode('bot')} disabled={busy}>
                    Kembalikan ke JELITA
                  </SecondaryButton>
                ) : (
                  <SecondaryButton onClick={() => void ubahMode('petugas')} disabled={busy}>
                    Ambil alih
                  </SecondaryButton>
                )}
              </div>
            </div>

            {err && <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300">{err}</p>}

            <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] p-3 dark:bg-[#0b141a]">
              {messages.length === 0 && (
                <p className="py-8 text-center text-sm text-[var(--color-text-secondary)]">Belum ada pesan.</p>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.direction === 'out' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] ${m.direction === 'out' ? 'items-end' : 'items-start'}`}>
                    <WAText text={m.text} out={m.direction === 'out'} />
                    <p className={`mt-0.5 text-[10px] text-[var(--color-text-secondary)] ${m.direction === 'out' ? 'text-right' : ''}`}>
                      {waktu(m.created_at)} · {m.direction === 'in' ? 'warga' : m.sumber === 'ai' ? 'AI' : m.sumber === 'petugas' ? 'petugas' : 'JELITA'}
                      {m.intent && m.direction === 'in' ? ` · ${m.intent}` : ''}
                    </p>
                    {m.error && <p className="text-[10px] text-red-600 dark:text-red-400">{m.error}</p>}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--color-border)] p-3">
              <div className="flex items-end gap-2">
                <textarea
                  className={`${inputClass} min-h-[56px] resize-y`}
                  rows={2}
                  placeholder={
                    chat?.mode === 'petugas'
                      ? 'Tulis balasan petugas… (percakapan dalam mode petugas)'
                      : 'Tulis balasan petugas… mengirim akan mengalihkan percakapan ke petugas'
                  }
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void kirim();
                  }}
                />
                <PrimaryButton onClick={() => void kirim()} disabled={busy || !text.trim()}>
                  {busy ? 'Mengirim…' : 'Kirim'}
                </PrimaryButton>
              </div>
              <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                Ctrl+Enter untuk mengirim. Balasan manual otomatis mengalihkan percakapan ke petugas.
              </p>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
