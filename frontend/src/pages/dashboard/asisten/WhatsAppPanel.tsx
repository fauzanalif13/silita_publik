// Tab WhatsApp — tautkan nomor asisten (QR atau kode pairing), pantau antrean.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, Field, PrimaryButton, SecondaryButton, inputClass } from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import type { WAStatus } from '../../../types';
import { Callout, SectionTitle, WABadge } from './shared';
import { pesanGalat, relatif, waktu } from './util';

const MENUNGGU = new Set(['starting', 'qr', 'connecting']);

export default function WhatsAppPanel({
  enabled,
  initial,
  initialError,
  notify,
  onChanged,
}: {
  enabled: boolean;
  initial?: WAStatus;
  initialError?: string;
  notify: (m: string, t?: 'success' | 'error') => void;
  onChanged: () => void;
}) {
  const [st, setSt] = useState<WAStatus | undefined>(initial);
  const [err, setErr] = useState(initialError ?? '');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'qr' | 'kode'>('qr');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const prevState = useRef(initial?.session.state);

  const refresh = useCallback(async () => {
    try {
      const res = await asistenApi.waStatus();
      if (res.data) {
        setSt(res.data);
        setErr('');
        if (prevState.current !== 'connected' && res.data.session.state === 'connected') {
          notify('WhatsApp tersambung');
          setCode('');
          onChanged();
        }
        prevState.current = res.data.session.state;
      }
    } catch (e) {
      setErr(pesanGalat(e));
    }
  }, [notify, onChanged]);

  const state = st?.session.state ?? 'off';
  const waiting = MENUNGGU.has(state);

  // Selama menunggu QR/penautan: perbarui tiap 2,5 detik; selain itu tiap 20 detik.
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(refresh, waiting ? 2500 : 20000);
    return () => window.clearInterval(id);
  }, [enabled, waiting, refresh]);

  if (!enabled) {
    return (
      <Card className="p-5">
        <SectionTitle title="WhatsApp belum dipasang di server" />
        <Callout tone="warning">
          Layanan <code>silita_wa</code> belum terhubung ke backend. Isi <code>WA_URL</code> dan{' '}
          <code>WA_SECRET</code> di <code>infra/.env</code>, lalu jalankan ulang Docker Compose
          (lihat DEPLOY.md bagian Asisten Notifikasi).
        </Callout>
      </Card>
    );
  }

  const connect = async () => {
    setBusy(true);
    try {
      await asistenApi.waConnect();
      await refresh();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const pair = async () => {
    if (!phone.trim()) return notify('Isi nomor WhatsApp yang akan ditautkan', 'error');
    setBusy(true);
    try {
      const res = await asistenApi.waPair(phone);
      setCode(res.data?.code ?? '');
      await refresh();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    if (!window.confirm('Putuskan WhatsApp asisten? Kabar otomatis berhenti sampai ditautkan lagi.')) return;
    setBusy(true);
    try {
      await asistenApi.waLogout();
      await refresh();
      onChanged();
      notify('WhatsApp diputus');
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const s = st?.session;
  const q = st?.queue;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card className="p-5">
        <SectionTitle
          title="Nomor WhatsApp asisten"
          hint="Pakai nomor terpisah (bukan nomor pribadi utama). Nomor ini yang mengirim kabar ke grup & pribadi."
          right={<WABadge state={state} />}
        />
        {err && (
          <div className="mb-3">
            <Callout tone="error">{err}</Callout>
          </div>
        )}

        {state === 'connected' && s ? (
          <div className="space-y-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-[var(--color-text-secondary)]">Nomor</dt>
              <dd className="font-medium">+{s.phone}</dd>
              {s.name && (
                <>
                  <dt className="text-[var(--color-text-secondary)]">Nama</dt>
                  <dd>{s.name}</dd>
                </>
              )}
              <dt className="text-[var(--color-text-secondary)]">Tersambung</dt>
              <dd>{s.since ? `${waktu(s.since)} (${relatif(s.since)})` : '—'}</dd>
              <dt className="text-[var(--color-text-secondary)]">Perangkat</dt>
              <dd>{s.device}</dd>
            </dl>
            <SecondaryButton onClick={logout} disabled={busy}>
              Putuskan WhatsApp
            </SecondaryButton>
          </div>
        ) : (
          <div className="space-y-4">
            {s?.lastError && <Callout tone="warning">{s.lastError}</Callout>}
            <div className="flex gap-1 rounded-xl bg-[var(--color-surface)] p-1" role="tablist" aria-label="Cara menautkan">
              {(
                [
                  ['qr', 'Pindai QR'],
                  ['kode', 'Kode pairing'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    mode === m
                      ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-[var(--shadow-card)]'
                      : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === 'qr' ? (
              <div className="space-y-3">
                <ol className="ml-4 list-decimal space-y-1 text-sm text-[var(--color-text-secondary)]">
                  <li>Di ponsel nomor asisten: WhatsApp › Perangkat tertaut › Tautkan perangkat.</li>
                  <li>Tekan tombol di bawah, lalu pindai QR yang muncul.</li>
                </ol>
                {s?.qr && state === 'qr' ? (
                  <div className="flex flex-col items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white p-4">
                    <img src={s.qr} alt="QR WhatsApp" width={240} height={240} className="h-60 w-60" />
                    <p className="text-xs text-gray-600">QR berganti otomatis sampai dipindai.</p>
                  </div>
                ) : (
                  <PrimaryButton onClick={connect} disabled={busy || waiting}>
                    {waiting ? 'Menyiapkan…' : 'Tampilkan QR'}
                  </PrimaryButton>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <ol className="ml-4 list-decimal space-y-1 text-sm text-[var(--color-text-secondary)]">
                  <li>Isi nomor WhatsApp asisten, tekan Minta kode.</li>
                  <li>Di ponsel: Perangkat tertaut › Tautkan perangkat › Tautkan dengan nomor telepon.</li>
                  <li>Masukkan kode 8 karakter yang tampil di sini.</li>
                </ol>
                <Field label="Nomor WhatsApp asisten">
                  <input
                    className={inputClass}
                    inputMode="tel"
                    placeholder="0812 3456 7890"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </Field>
                {code ? (
                  <div className="rounded-xl border border-[var(--color-border)] p-4 text-center">
                    <p className="text-xs text-[var(--color-text-secondary)]">Kode pairing</p>
                    <p className="mt-1 font-mono text-3xl font-bold tracking-[0.25em] text-[var(--color-text-primary)]">
                      {code.slice(0, 4)}-{code.slice(4)}
                    </p>
                  </div>
                ) : (
                  <PrimaryButton onClick={pair} disabled={busy}>
                    {busy ? 'Meminta kode…' : 'Minta kode'}
                  </PrimaryButton>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <SectionTitle
          title="Antrean kirim"
          hint="Pesan dikirim satu per satu dengan jeda acak agar nomor tidak ditandai spam."
          right={
            <SecondaryButton onClick={refresh} className="min-h-[36px] px-3 py-1 text-xs">
              Muat ulang
            </SecondaryButton>
          }
        />
        {q ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Menunggu', q.pending],
                ['Terkirim', q.sent],
                ['Gagal', q.failed],
                ['1 jam terakhir', `${q.lastHour}/${q.perHour}`],
              ].map(([label, v]) => (
                <div key={label} className="rounded-xl bg-[var(--color-surface)] px-3 py-2">
                  <p className="text-xs text-[var(--color-text-secondary)]">{label}</p>
                  <p className="text-lg font-semibold">{v}</p>
                </div>
              ))}
            </div>
            {q.lastError && (
              <p className="mt-2 text-xs text-[var(--color-text-secondary)]">Galat terakhir: {q.lastError}</p>
            )}
            <ul className="mt-3 divide-y divide-[var(--color-border)] text-sm">
              {(q.recent ?? []).slice(0, 8).map((r, i) => (
                <li key={i} className="flex items-start justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-medium">{r.to}</span>
                    {r.error && <span className="block text-xs text-red-600 dark:text-red-300">{r.error}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-[var(--color-text-secondary)]">
                    {r.ok ? '✓' : '✗'} {relatif(r.at)}
                  </span>
                </li>
              ))}
              {(!q.recent || q.recent.length === 0) && (
                <li className="py-2 text-[var(--color-text-secondary)]">Belum ada kiriman sejak layanan dinyalakan.</li>
              )}
            </ul>
          </>
        ) : (
          <p className="text-sm text-[var(--color-text-secondary)]">Status antrean belum terbaca.</p>
        )}
      </Card>
    </div>
  );
}
