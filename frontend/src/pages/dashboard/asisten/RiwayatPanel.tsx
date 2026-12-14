// Tab Riwayat — log aktivitas asisten & kabar terakhir.
import { useEffect, useState } from 'react';
import { Badge, Card, EmptyState, Loading, SecondaryButton, inputClass } from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import type { AsistenKabar, AsistenLog } from '../../../types';
import { SectionTitle } from './shared';
import { SUMBER_LABEL, waktu } from './util';

const TONE = { ok: 'success', gagal: 'error', info: 'neutral' } as const;

export default function RiwayatPanel() {
  const [sumber, setSumber] = useState('');
  const [logs, setLogs] = useState<AsistenLog[] | null>(null);
  const [items, setItems] = useState<AsistenKabar[]>([]);

  const [versi, setVersi] = useState(0);
  const load = () => setVersi((v) => v + 1);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([asistenApi.log(sumber), asistenApi.kabar(sumber === 'sistem' ? '' : sumber)]).then(([l, i]) => {
      if (!alive) return;
      setLogs(l.status === 'fulfilled' ? (l.value.data ?? []) : []);
      setItems(i.status === 'fulfilled' ? (i.value.data ?? []) : []);
    });
    return () => {
      alive = false;
    };
  }, [sumber, versi]);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <Card className="p-5">
        <SectionTitle
          title="Log aktivitas"
          right={
            <div className="flex gap-2">
              <select className={`${inputClass} w-auto`} value={sumber} onChange={(e) => setSumber(e.target.value)} aria-label="Saring sumber">
                <option value="">Semua</option>
                <option value="srikandi">Srikandi</option>
                <option value="lontara">Lontara+</option>
                <option value="sistem">Sistem</option>
              </select>
              <SecondaryButton onClick={load}>↻</SecondaryButton>
            </div>
          }
        />
        {logs === null ? (
          <Loading />
        ) : logs.length === 0 ? (
          <EmptyState title="Belum ada aktivitas" />
        ) : (
          <ul className="divide-y divide-[var(--color-border)] text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex gap-3 py-2">
                <span className="w-28 shrink-0 text-xs text-[var(--color-text-secondary)]">{waktu(l.waktu)}</span>
                <span className="min-w-0 flex-1 break-words">{l.ringkasan}</span>
                <span className="shrink-0">
                  <Badge tone={TONE[l.status] ?? 'neutral'}>{l.sumber}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-5">
        <SectionTitle title="Kabar terakhir" hint="Surat baru, aduan baru, dan pembaruan aduan yang ditemukan asisten (tidak termasuk garis awal)." />
        {items.length === 0 ? (
          <EmptyState title="Belum ada kabar baru" />
        ) : (
          <ul className="space-y-2 text-sm">
            {items.map((it) => (
              <li key={it.id} className="rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <p className="break-words font-medium">
                  {it.jenis === 'update' && <span className="mr-1.5 text-xs font-semibold text-[var(--color-primary)]">PEMBARUAN</span>}
                  {it.sumber === 'lontara' ? `#${it.ref_id} ` : ''}
                  {it.judul}
                </p>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  {SUMBER_LABEL[it.sumber]} · {waktu(it.dibuat_at)} · {it.terkirim ? `terkirim ${waktu(it.kirim_at)}` : 'menunggu dikirim'}
                </p>
                {it.catatan && <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">{it.catatan}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
