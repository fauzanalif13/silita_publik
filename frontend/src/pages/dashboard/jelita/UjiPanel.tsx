import { useRef, useState } from 'react';
import { Card, Field, PrimaryButton, SecondaryButton, inputClass } from '../../../components/ui';
import { jelitaApi } from '../../../lib/api';
import type { JelitaResult, JelitaSimState } from '../../../types';
import { Callout, SectionTitle, WAText, pesanGalat } from './shared';

const CONTOH = [
  'syarat ktp hilang',
  'alamat kelurahan bira',
  'jam buka kantor',
  'menu',
  '1',
  'sktm',
  'makasih kak',
  'admin',
];

type Baris = { text: string; hasil: JelitaResult };

export default function UjiPanel({
  notify,
}: {
  notify: (m: string, t?: 'success' | 'error') => void;
}) {
  const [text, setText] = useState('');
  const [baris, setBaris] = useState<Baris[]>([]);
  const [state, setState] = useState<JelitaSimState | undefined>(undefined);
  const [petugas, setPetugas] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const kirim = async (pesan = text) => {
    const t = pesan.trim();
    if (!t) return;
    setBusy(true);
    setErr('');
    try {
      const res = await jelitaApi.simulate(t, state, 'Uji Dashboard', petugas ? 'petugas' : 'bot');
      const hasil = res.data?.hasil;
      if (!hasil) throw new Error('Respons uji kosong');
      setBaris((b) => [...b, { text: t, hasil }]);
      setState(res.data?.state);
      setText('');
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal menguji pesan'));
      notify(pesanGalat(e, 'Gagal menguji pesan'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setBaris([]);
    setState(undefined);
    setErr('');
    setText('');
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <Card className="flex min-h-[520px] flex-col p-0">
        <div className="border-b border-[var(--color-border)] p-4">
          <SectionTitle
            title="Uji percakapan"
            hint="Simulasi memakai basis pengetahuan yang sama, tanpa mengirim WhatsApp. Status percakapan disimpan selama pengujian."
            right={
              <SecondaryButton onClick={reset} className="min-h-[36px] px-3 py-1 text-xs">
                Mulai ulang
              </SecondaryButton>
            }
          />
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-[#efeae2] p-3 dark:bg-[#0b141a]">
          {baris.length === 0 && (
            <div className="flex h-full items-center justify-center">
              <p className="max-w-xs text-center text-sm text-[var(--color-text-secondary)]">
                Ketik pesan seperti yang akan dikirim warga. JELITA akan menampilkan balasan yang
                akan dikirim.
              </p>
            </div>
          )}
          {baris.map((b, i) => (
            <div key={i} className="space-y-1.5">
              <div className="flex justify-end">
                <div className="max-w-[85%]">
                  <WAText text={b.text} out />
                </div>
              </div>
              {b.hasil.bubbles.length === 0 ? (
                <p className="text-center text-[11px] italic text-[var(--color-text-secondary)]">
                  (JELITA memilih diam — {b.hasil.action}: {b.hasil.intent})
                </p>
              ) : (
                b.hasil.bubbles.map((x, j) => (
                  <div key={j} className="flex justify-start">
                    <div className="max-w-[85%]">
                      <WAText text={x} />
                    </div>
                  </div>
                ))
              )}
              <p className="text-center text-[10px] text-[var(--color-text-secondary)]">
                aksi: <b>{b.hasil.action}</b> · niat: <b>{b.hasil.intent}</b>
                {b.hasil.debug.kandidat_topik?.length
                  ? ` · kandidat: ${b.hasil.debug.kandidat_topik
                      .slice(0, 3)
                      .map((c) => `${c.ke} (${c.skor.toFixed(1)})`)
                      .join(', ')}`
                  : ''}
              </p>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <div className="border-t border-[var(--color-border)] p-3">
          {err && <p className="mb-2 text-xs text-red-600 dark:text-red-400">{err}</p>}
          <div className="flex items-end gap-2">
            <textarea
              className={`${inputClass} min-h-[56px] resize-y`}
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Tulis pesan warga… (Ctrl+Enter untuk mengirim)"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void kirim();
              }}
            />
            <PrimaryButton onClick={() => void kirim()} disabled={busy || !text.trim()}>
              {busy ? '…' : 'Uji'}
            </PrimaryButton>
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={petugas}
              onChange={(e) => setPetugas(e.target.checked)}
            />
            Simulasi percakapan sedang ditangani petugas (bot diam sampai /start-bot)
          </label>
        </div>
      </Card>

      <div className="space-y-4">
        <Card className="p-5">
          <SectionTitle title="Contoh cepat" hint="Klik untuk menguji skenario umum." />
          <div className="flex flex-wrap gap-2">
            {CONTOH.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => void kirim(c)}
                disabled={busy}
                className="cursor-pointer rounded-full border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium transition hover:border-amber-400 hover:text-amber-700 disabled:opacity-60 dark:hover:text-amber-300"
              >
                {c}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Cara membaca hasil" />
          <ul className="space-y-2 text-sm text-[var(--color-text-secondary)]">
            <li>
              <b>balas</b> — JELITA mengirim gelembung di atas.
            </li>
            <li>
              <b>teruskan_admin</b> — percakapan dialihkan ke petugas; bot diam sampai{' '}
              <code>/start-bot</code>.
            </li>
            <li>
              <b>aktifkan_bot</b> — bot kembali membalas setelah perintah <code>/start-bot</code>.
            </li>
            <li>
              <b>diam</b> — sengaja tidak membalas (spam, media berulang, atau mode petugas).
            </li>
          </ul>
          <div className="mt-3">
            <Callout tone="info">
              Pengujian ini hanya memakai mesin basis pengetahuan. Untuk menguji AI, gunakan tombol
              <b> Uji koneksi</b> di tab Pengaturan.
            </Callout>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Tips menambah topik" />
          <p className="text-sm text-[var(--color-text-secondary)]">
            Tambahkan frasa yang benar-benar diketik warga — termasuk salah ketik yang sering muncul.
            Frasa yang lebih panjang mendapat skor lebih tinggi, sehingga “ktp hilang” mengalahkan
            “ktp” pada menu.
          </p>
          <div className="mt-3">
            <Field label="Contoh kata kunci yang baik">
              <div className="rounded-xl bg-[var(--color-surface)] px-3 py-2 font-mono text-xs leading-relaxed">
                ktp hilang
                <br />
                kehilangan ktp
                <br />
                dompet hilang
                <br />
                ktp saya hilang
              </div>
            </Field>
          </div>
        </Card>
      </div>
    </div>
  );
}
