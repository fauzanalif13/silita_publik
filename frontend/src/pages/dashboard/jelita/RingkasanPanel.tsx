import { useCallback, useEffect, useState } from 'react';
import {
  Card,
  EmptyState,
  Field,
  PrimaryButton,
  SecondaryButton,
  inputClass,
} from '../../../components/ui';
import { jelitaApi } from '../../../lib/api';
import type { JelitaOverview, WASession } from '../../../types';
import { Callout, relative, StatTile, WAStateBadge, waktu } from './shared';
import { SectionTitle, pesanGalat } from './shared';

export default function RingkasanPanel({
  data,
  reload,
  notify,
  onOpenChat,
  onTab,
}: {
  data: JelitaOverview;
  reload: () => Promise<void>;
  notify: (m: string, t?: 'success' | 'error') => void;
  onOpenChat: (chatID: string) => void;
  onTab: (tab: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const s = data.stats;

  const ubahAktif = async (aktif: boolean) => {
    setBusy(true);
    try {
      await jelitaApi.saveConfig({ aktif });
      notify(aktif ? 'JELITA diaktifkan.' : 'JELITA dinonaktifkan — pesan tetap dicatat.');
      await reload();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatTile label="Pesan masuk hari ini" value={s.masuk} />
        <StatTile label="Dibalas otomatis" value={s.otomatis + s.ai} hint={`${s.ai} lewat AI`} />
        <StatTile label="Diteruskan ke petugas" value={s.petugas} hint={`${s.butuh_petugas} chat menunggu`} />
        <StatTile label="Percakapan hari ini" value={s.chat_hari_ini} hint={`${s.total_chat} total tersimpan`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle
            title="Status bot"
            hint="Saat nonaktif, pesan warga tetap dicatat tetapi tidak dibalas."
            right={
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  data.setting.aktif
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {data.setting.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
            }
          />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--color-text-secondary)]">Mode jawaban</dt>
            <dd className="font-medium">
              {data.setting.mode === 'kb'
                ? 'Basis pengetahuan saja'
                : data.setting.mode === 'hibrida'
                  ? 'Basis pengetahuan + AI saat tidak paham'
                  : 'AI untuk pertanyaan bebas'}
            </dd>
            <dt className="text-[var(--color-text-secondary)]">Nama bot</dt>
            <dd>{data.setting.nama_bot}</dd>
            <dt className="text-[var(--color-text-secondary)]">Basis pengetahuan</dt>
            <dd>
              {data.kb.topik} topik · {data.kb.menu} menu · {data.kb.kelurahan} kelurahan
            </dd>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton onClick={() => void ubahAktif(true)} disabled={busy || data.setting.aktif}>
              Aktifkan
            </PrimaryButton>
            <SecondaryButton onClick={() => void ubahAktif(false)} disabled={busy || !data.setting.aktif}>
              Nonaktifkan
            </SecondaryButton>
            <SecondaryButton onClick={() => onTab('pengaturan')}>Pengaturan</SecondaryButton>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle
            title="Asisten AI"
            hint="Opsional. Tanpa kunci AI, JELITA tetap menjawab dari basis pengetahuan."
            right={<span className="text-xs font-semibold">{data.ai.ready ? 'Siap' : 'Belum siap'}</span>}
          />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--color-text-secondary)]">Penyedia</dt>
            <dd>{data.ai.active || data.ai.provider || '—'}</dd>
            <dt className="text-[var(--color-text-secondary)]">Model</dt>
            <dd className="break-words">{data.ai.model || '—'}</dd>
            <dt className="text-[var(--color-text-secondary)]">Kunci API</dt>
            <dd>{data.ai.has_key ? `Tersimpan ${data.ai.key_hint ?? ''}` : 'Belum diisi'}</dd>
          </dl>
          {data.ai.error && (
            <div className="mt-3">
              <Callout tone="error">{data.ai.error}</Callout>
            </div>
          )}
          <div className="mt-4">
            <SecondaryButton onClick={() => onTab('pengaturan')}>Atur AI & kunci API</SecondaryButton>
          </div>
        </Card>
      </div>

      <WACard data={data} reload={reload} notify={notify} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <SectionTitle
            title="Percakapan terbaru"
            hint="Klik untuk membuka riwayat & membalas sebagai petugas."
            right={
              <SecondaryButton onClick={() => onTab('percakapan')} className="min-h-[36px] px-3 py-1 text-xs">
                Semua
              </SecondaryButton>
            }
          />
          {data.chats.length === 0 ? (
            <EmptyState title="Belum ada percakapan" subtitle="Pesan warga akan muncul di sini setelah WhatsApp tersambung." />
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {data.chats.slice(0, 8).map((c) => (
                <li key={c.chat_id}>
                  <button
                    type="button"
                    onClick={() => onOpenChat(c.chat_id)}
                    className="flex w-full cursor-pointer items-start gap-3 py-2.5 text-left"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      {c.push_name ? c.push_name.slice(0, 1).toUpperCase() : 'W'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{c.push_name || `+${c.chat_id}`}</span>
                        <span className="shrink-0 text-[11px] text-[var(--color-text-secondary)]">
                          {relative(c.last_message_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[var(--color-text-secondary)]">
                        {c.last_message || '—'}
                      </span>
                    </span>
                    {c.butuh_petugas && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Menunggu petugas" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle title="Aktivitas terbaru" hint="Kesalahan pengiriman, AI, dan alih ke petugas." />
          {data.log.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">Belum ada aktivitas.</p>
          ) : (
            <ul className="space-y-2">
              {data.log.map((l) => (
                <li key={l.id} className="flex items-start gap-2 text-xs">
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      l.status === 'gagal' ? 'bg-red-500' : l.status === 'ok' ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[var(--color-text-primary)]">{l.ringkasan}</span>
                    <span className="text-[var(--color-text-secondary)]">
                      {l.jenis} · {waktu(l.waktu)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle
          title="Login dengan WhatsApp"
          hint={data.login_wa.catatan}
          right={
            <span className={`text-xs font-semibold ${data.login_wa.enabled ? 'text-emerald-600' : 'text-slate-500'}`}>
              {data.login_wa.enabled ? 'Aktif' : 'Nonaktif'}
            </span>
          }
        />
        <p className="text-sm text-[var(--color-text-secondary)]">
          Karyawan dapat masuk ke SILITA memakai kode 6 digit yang dikirim ke WhatsApp pada nomor
          yang tercatat di profil masing-masing. Atur di tab <b>Pengaturan</b>.
        </p>
      </Card>
    </div>
  );
}

function WACard({
  data,
  reload,
  notify,
}: {
  data: JelitaOverview;
  reload: () => Promise<void>;
  notify: (m: string, t?: 'success' | 'error') => void;
}) {
  const [st, setSt] = useState<WASession | undefined>(data.wa.status?.session);
  const [err, setErr] = useState(data.wa.error ?? '');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'qr' | 'kode'>('kode');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [enabled, setEnabled] = useState(data.wa.enabled);

  const refresh = useCallback(async () => {
    try {
      const res = await jelitaApi.waStatus();
      setEnabled(Boolean(res.data?.enabled));
      setSt(res.data?.status?.session);
      setErr('');
    } catch (e) {
      setErr(pesanGalat(e));
    }
  }, []);

  useEffect(() => {
    setEnabled(data.wa.enabled);
  }, [data.wa.enabled]);

  const waiting = st?.state === 'starting' || st?.state === 'qr' || st?.state === 'connecting';
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => void refresh(), waiting ? 2500 : 20000);
    return () => window.clearInterval(id);
  }, [enabled, waiting, refresh]);

  if (!enabled) {
    return (
      <Card className="p-5">
        <SectionTitle title="Nomor WhatsApp JELITA" />
        <Callout tone="warning">
          Gateway WhatsApp belum terpasang. Isi <code>WA_URL</code> dan <code>WA_SECRET</code> di{' '}
          <code>infra/.env</code>, lalu deploy ulang (<code>COMPOSE_PROFILES=wa</code>).
        </Callout>
      </Card>
    );
  }

  const connect = async () => {
    setBusy(true);
    try {
      await jelitaApi.waConnect();
      await refresh();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const pair = async () => {
    setBusy(true);
    try {
      const res = await jelitaApi.waPair(phone);
      setCode(res.data?.code ?? '');
      await refresh();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    if (!window.confirm('Putuskan nomor WhatsApp JELITA? Bot berhenti sampai ditautkan lagi.')) return;
    setBusy(true);
    try {
      await jelitaApi.waLogout();
      await refresh();
      await reload();
      notify('WhatsApp diputus.');
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <SectionTitle
        title="Nomor WhatsApp JELITA"
        hint="Nomor ini membalas warga dan mengirim kode login. Gunakan nomor khusus layanan."
        right={<WAStateBadge state={st?.state} />}
      />
      {err && (
        <div className="mb-3">
          <Callout tone="error">{err}</Callout>
        </div>
      )}
      {st?.state === 'connected' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-[var(--color-text-secondary)]">Nomor</dt>
            <dd className="font-semibold">+{st.phone}</dd>
            {st.name && (
              <>
                <dt className="text-[var(--color-text-secondary)]">Nama</dt>
                <dd>{st.name}</dd>
              </>
            )}
            <dt className="text-[var(--color-text-secondary)]">Tersambung</dt>
            <dd>{st.since ? `${waktu(st.since)} (${relative(st.since)})` : '—'}</dd>
          </dl>
          <SecondaryButton onClick={() => void logout()} disabled={busy}>
            Putuskan
          </SecondaryButton>
        </div>
      ) : (
        <div className="space-y-3">
          {st?.lastError && <Callout tone="warning">{st.lastError}</Callout>}
          <div className="flex gap-1 rounded-xl bg-[var(--color-surface)] p-1">
            {(
              [
                ['kode', 'Kode pairing'],
                ['qr', 'Pindai QR'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium ${
                  mode === m
                    ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-sm'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'kode' ? (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Field label="Nomor WhatsApp JELITA">
                <input
                  className={inputClass}
                  inputMode="tel"
                  placeholder="0812 3456 7890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              <div className="flex items-end">
                <PrimaryButton onClick={() => void pair()} disabled={busy || !phone.trim()}>
                  {busy ? 'Meminta…' : 'Minta kode'}
                </PrimaryButton>
              </div>
              {code && (
                <div className="sm:col-span-2 rounded-xl border border-[var(--color-border)] p-3 text-center">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Masukkan kode ini di WhatsApp › Perangkat tertaut › Tautkan dengan nomor telepon
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold tracking-[0.25em]">
                    {code.slice(0, 4)}-{code.slice(4)}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <PrimaryButton onClick={() => void connect()} disabled={busy || waiting}>
                {waiting ? 'Menyiapkan…' : 'Tampilkan QR'}
              </PrimaryButton>
              {st?.qr && st.state === 'qr' && (
                <img src={st.qr} alt="QR WhatsApp" width={220} height={220} className="h-52 w-52 rounded-xl bg-white p-2" />
              )}
            </div>
          )}
          <p className="text-xs text-[var(--color-text-secondary)]">
            Disarankan memakai tab <b>Kode pairing</b>: QR berganti setiap ±20 detik sehingga mudah
            gagal bila dipindai terlambat.
          </p>
        </div>
      )}
    </Card>
  );
}
