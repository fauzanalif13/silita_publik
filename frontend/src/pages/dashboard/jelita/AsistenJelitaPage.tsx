import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import { Badge, Card, Loading, SecondaryButton } from '../../../components/ui';
import { useToast } from '../../../hooks/useToast';
import { jelitaApi } from '../../../lib/api';
import type { JelitaOverview } from '../../../types';
import PengetahuanPanel from './PengetahuanPanel';
import PengaturanPanel from './PengaturanPanel';
import PercakapanPanel from './PercakapanPanel';
import RingkasanPanel from './RingkasanPanel';
import UjiPanel from './UjiPanel';
import { Callout, WAStateBadge, pesanGalat } from './shared';

const TABS = [
  ['ringkasan', 'Ringkasan'],
  ['percakapan', 'Percakapan'],
  ['pengetahuan', 'Pengetahuan'],
  ['pengaturan', 'Pengaturan'],
  ['uji', 'Uji Coba'],
] as const;
type Tab = (typeof TABS)[number][0];

export default function AsistenJelitaPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'ringkasan') as Tab;
  const setTab = (t: Tab) => setParams(t === 'ringkasan' ? {} : { tab: t }, { replace: true });

  const [data, setData] = useState<JelitaOverview | null>(null);
  const [err, setErr] = useState('');
  const [chatTarget, setChatTarget] = useState('');
  const { toast, showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await jelitaApi.overview();
      setData(res.data ?? null);
      setErr('');
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal memuat Asisten JELITA'));
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 45_000);
    return () => window.clearInterval(id);
  }, [load]);

  const bukaChat = (chatID: string) => {
    setChatTarget(chatID);
    setTab('percakapan');
  };

  if (!data) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Asisten JELITA"
          description="Bot WhatsApp layanan publik Kecamatan Tamalanrea — konfigurasi, percakapan, dan pengujian."
        />
        {err ? (
          <Callout tone="error">
            {err}{' '}
            <button type="button" onClick={() => void load()} className="cursor-pointer font-semibold underline">
              Coba lagi
            </button>
          </Callout>
        ) : (
          <Card className="p-6">
            <Loading label="Memuat Asisten JELITA…" />
          </Card>
        )}
      </div>
    );
  }

  const sesi = data.wa.status?.session;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Asisten JELITA"
        description="Bot WhatsApp layanan publik — pengganti alur n8n. Atur jawaban, kunci AI, dan ambil alih percakapan dari sini."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={data.setting.aktif ? 'success' : 'neutral'}>
              {data.setting.aktif ? 'Bot aktif' : 'Bot nonaktif'}
            </Badge>
            <WAStateBadge state={sesi?.state} />
            <SecondaryButton onClick={() => void load()}>Muat ulang</SecondaryButton>
          </div>
        }
      />

      {err && <Callout tone="error">{err}</Callout>}

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`shrink-0 cursor-pointer rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              tab === k
                ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-sm'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            {label}
            {k === 'percakapan' && data.stats.butuh_petugas > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {data.stats.butuh_petugas}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'ringkasan' && (
        <RingkasanPanel
          data={data}
          reload={load}
          notify={showToast}
          onOpenChat={bukaChat}
          onTab={(t) => setTab(t as Tab)}
        />
      )}
      {tab === 'percakapan' && <PercakapanPanel initialChatID={chatTarget} notify={showToast} />}
      {tab === 'pengetahuan' && <PengetahuanPanel notify={showToast} />}
      {tab === 'pengaturan' && <PengaturanPanel data={data} reload={load} notify={showToast} />}
      {tab === 'uji' && <UjiPanel notify={showToast} />}

      {toast}
    </div>
  );
}
