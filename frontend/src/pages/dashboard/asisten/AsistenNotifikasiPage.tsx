// ============================================================================
// Asisten Notifikasi — SILITA memantau surat masuk Srikandi & aduan Lontara+,
// merangkumnya, lalu mengirim kabar WhatsApp ke grup & nomor pribadi.
// Halaman ini = pusat konfigurasinya (Superadmin & Admin Surat).
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import { Card, Loading, PrimaryButton, SecondaryButton } from '../../../components/ui';
import { useToast } from '../../../hooks/useToast';
import { asistenApi } from '../../../lib/api';
import type { AsistenHasilPeriksa, AsistenOverview } from '../../../types';
import LontaraPanel from './LontaraPanel';
import PenerimaPanel from './PenerimaPanel';
import PesanPanel from './PesanPanel';
import RiwayatPanel from './RiwayatPanel';
import SrikandiPanel from './SrikandiPanel';
import TemplatePanel from './TemplatePanel';
import WhatsAppPanel from './WhatsAppPanel';
import { Callout, KoneksiBadge, WABadge } from './shared';
import { pesanGalat, relatif } from './util';

const TABS = [
  ['ringkasan', 'Ringkasan'],
  ['whatsapp', 'WhatsApp'],
  ['penerima', 'Penerima'],
  ['srikandi', 'Srikandi'],
  ['lontara', 'Lontara+'],
  ['pengiriman', 'Pengiriman'],
  ['template', 'Template Pesan'],
  ['riwayat', 'Riwayat'],
] as const;
type Tab = (typeof TABS)[number][0];

export default function AsistenNotifikasiPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'ringkasan') as Tab;
  const setTab = (t: Tab) => setParams(t === 'ringkasan' ? {} : { tab: t }, { replace: true });

  const [data, setData] = useState<AsistenOverview | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasilUji, setHasilUji] = useState<string[] | null>(null);
  const { toast, showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await asistenApi.overview();
      setData(res.data ?? null);
      setErr('');
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal memuat Asisten Notifikasi'));
    }
  }, []);

  // Muat awal + segarkan tiap menit (status koneksi & kabar tertunda).
  useEffect(() => {
    let alive = true;
    const run = () =>
      asistenApi
        .overview()
        .then((res) => {
          if (!alive) return;
          setData(res.data ?? null);
          setErr('');
        })
        .catch((e) => alive && setErr(pesanGalat(e, 'Gagal memuat Asisten Notifikasi')));
    run();
    const id = window.setInterval(run, 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  // Tiga keadaan yang dibedakan dengan jelas:
  //   aktif=false            → Nonaktif (tidak memeriksa, tidak mengirim)
  //   aktif=true, dijeda=true → Dijeda (memeriksa, pengiriman ditahan)
  //   aktif=true, dijeda=false→ Aktif (memeriksa & mengirim otomatis)
  const ubahStatus = async (v: { aktif: boolean; dijeda: boolean }, pesan: string) => {
    setBusy(true);
    try {
      await asistenApi.saveConfig(v);
      showToast(pesan);
      await load();
    } catch (e) {
      showToast(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const mulai = () =>
    ubahStatus({ aktif: true, dijeda: false }, 'Asisten diaktifkan — kabar akan dikirim otomatis.');
  const jeda = () =>
    ubahStatus({ aktif: true, dijeda: true }, 'Asisten dijeda — pemeriksaan tetap jalan, pengiriman ditahan.');
  const hentikan = () => {
    if (
      !window.confirm(
        'Hentikan asisten? Pemeriksaan surat/aduan dan pengiriman kabar berhenti sampai kamu menekan Mulai lagi.',
      )
    )
      return;
    void ubahStatus({ aktif: false, dijeda: false }, 'Asisten dihentikan.');
  };

  // Uji jalur lengkap tanpa menunggu jadwal: periksa sumber saat ini juga,
  // lalu kirim kabar tertunda ke penerima aktif. Pesan yang terkirim sungguhan.
  const ujiSekarang = async () => {
    if (!data) return;
    if (
      !window.confirm(
        'Uji asisten sekarang?\n\nSILITA akan memeriksa Srikandi/Lontara+ saat ini juga, lalu mengirim kabar yang tertunda ke penerima aktif lewat WhatsApp. Pesan ini sungguhan, bukan pratinjau.',
      )
    )
      return;
    setBusy(true);
    setHasilUji(null);
    const baris: string[] = [];
    const ringkas = (label: string, h: AsistenHasilPeriksa) =>
      baris.push(
        `${label}: ${h.total} diperiksa, ${h.baru} baru${h.update ? `, ${h.update} pembaruan` : ''}${
          h.galat ? ` — ${h.galat}` : ''
        }`,
      );
    try {
      if (data.srikandi_tersambung && data.setting.srikandi_aktif) {
        try {
          const h = (await asistenApi.srikandiPeriksa()).data;
          if (h) ringkas('Srikandi', h);
        } catch (e) {
          baris.push(`Srikandi gagal: ${pesanGalat(e)}`);
        }
      } else {
        baris.push('Srikandi: belum disambungkan atau belum diaktifkan');
      }
      if (data.lontara_sandi_tersimpan && data.setting.lontara_aktif) {
        try {
          const h = (await asistenApi.lontaraPeriksa()).data;
          if (h) ringkas('Lontara+', h);
        } catch (e) {
          baris.push(`Lontara+ gagal: ${pesanGalat(e)}`);
        }
      } else {
        baris.push('Lontara+: belum disambungkan atau belum diaktifkan');
      }
      try {
        const n = (await asistenApi.kirim()).data?.terkirim ?? 0;
        baris.push(
          n > 0
            ? `WhatsApp: ${n} kabar dikirim sekarang`
            : 'WhatsApp: tidak ada kabar baru untuk dikirim',
        );
      } catch (e) {
        baris.push(`Pengiriman WhatsApp gagal: ${pesanGalat(e)}`);
      }
      setHasilUji(baris);
      showToast('Uji asisten selesai — lihat hasilnya di Ringkasan');
    } finally {
      setBusy(false);
      await load();
    }
  };

  const kirim = async () => {
    setBusy(true);
    try {
      const res = await asistenApi.kirim();
      showToast(res.message);
      await load();
    } catch (e) {
      showToast(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Asisten Notifikasi" />
        {err ? <Callout tone="error">{err}</Callout> : <Loading />}
      </div>
    );
  }

  const s = data.setting;
  const waState = data.wa.status?.session.state;
  const waOk = waState === 'connected';
  const tertunda = (data.tertunda?.srikandi ?? 0) + (data.tertunda?.lontara ?? 0);

  // Status dibaca langsung dari setting agar tidak ada teks yang menebak-nebak.
  const statusAsisten = !s.aktif
    ? { label: 'Nonaktif', ket: 'Tidak memeriksa sumber dan tidak mengirim kabar.', tone: 'gray' as const }
    : s.dijeda
      ? { label: 'Dijeda', ket: 'Pemeriksaan tetap berjalan; pengiriman kabar ditahan.', tone: 'amber' as const }
      : { label: 'Aktif', ket: 'Memeriksa sumber dan mengirim kabar otomatis.', tone: 'green' as const };
  const statusKelas = {
    green: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    amber: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    gray: 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]',
  }[statusAsisten.tone];
  const statusDot = { green: 'bg-emerald-500', amber: 'bg-amber-500', gray: 'bg-slate-400' }[statusAsisten.tone];

  const langkah = [
    { done: waOk, label: 'Tautkan nomor WhatsApp asisten', tab: 'whatsapp' as Tab },
    { done: (data.penerima ?? []).some((p) => p.aktif), label: 'Tambah penerima (grup & pribadi)', tab: 'penerima' as Tab },
    { done: data.srikandi_tersambung && s.srikandi_aktif, label: 'Sambungkan Srikandi', tab: 'srikandi' as Tab },
    { done: data.lontara_sandi_tersimpan && s.lontara_aktif, label: 'Sambungkan Lontara+', tab: 'lontara' as Tab },
    { done: true, label: 'Atur cara kirim & template pesan (opsional)', tab: 'pengiriman' as Tab },
    { done: s.aktif && !s.dijeda, label: 'Aktifkan asisten', tab: 'ringkasan' as Tab },
  ];
  const selesai = langkah.filter((l) => l.done).length;

  return (
    <div className="space-y-4">
      {toast}
      <PageHeader
        title="Asisten Notifikasi"
        description="Kabar otomatis lewat WhatsApp saat ada surat masuk baru di Srikandi atau aduan baru di Lontara+."
        actions={
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <span
              className={`inline-flex items-center gap-2 self-start rounded-full border px-3 py-1 text-xs font-semibold sm:self-end ${statusKelas}`}
              title={statusAsisten.ket}
            >
              <span className={`h-2 w-2 rounded-full ${statusDot}`} aria-hidden="true" />
              Asisten {statusAsisten.label}
            </span>
            <div className="flex flex-wrap gap-2">
              <PrimaryButton
                type="button"
                onClick={mulai}
                disabled={busy || (s.aktif && !s.dijeda)}
                title="Mulai memeriksa sumber dan mengirim kabar otomatis"
              >
                Mulai
              </PrimaryButton>
              <SecondaryButton
                type="button"
                onClick={jeda}
                disabled={busy || !s.aktif || s.dijeda}
                title="Tahan pengiriman kabar; pemeriksaan sumber tetap berjalan"
              >
                Jeda
              </SecondaryButton>
              <SecondaryButton
                type="button"
                onClick={hentikan}
                disabled={busy || !s.aktif}
                className="text-red-600 dark:text-red-300"
                title="Hentikan pemeriksaan dan pengiriman sampai dimulai lagi"
              >
                Hentikan
              </SecondaryButton>
            </div>
          </div>
        }
      />

      <div className="-mx-1 overflow-x-auto px-1">
        <div className="flex w-max gap-1 rounded-xl bg-[var(--color-surface)] p-1" role="tablist" aria-label="Bagian Asisten Notifikasi">
          {TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                tab === k
                  ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'ringkasan' && (
        <div className="space-y-4">
          {!s.aktif && (
            <Callout tone="warning" title="Asisten nonaktif">
              Tidak ada pemeriksaan surat/aduan dan tidak ada kabar WhatsApp sampai kamu menekan{' '}
              <strong>Mulai</strong> di kanan atas.
            </Callout>
          )}
          {s.aktif && s.dijeda && (
            <Callout tone="warning" title="Asisten dijeda">
              Pemeriksaan sumber tetap berjalan dan kabar baru tetap dicatat, tetapi pengiriman WhatsApp
              ditahan. Tekan <strong>Mulai</strong> untuk melanjutkan pengiriman.
            </Callout>
          )}
          {s.aktif && !s.dijeda && (
            <Callout tone="success" title="Asisten aktif">
              Surat masuk Srikandi dan aduan Lontara+ diperiksa otomatis, lalu kabar dikirim ke WhatsApp
              sesuai pengaturanmu.
            </Callout>
          )}
          {hasilUji && (
            <Callout
              tone={hasilUji.some((b) => b.toLowerCase().includes('gagal')) ? 'warning' : 'success'}
              title="Hasil uji"
            >
              <ul className="list-disc space-y-1 pl-4">
                {hasilUji.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </Callout>
          )}
          {(data.pengingat ?? []).map((p) => (
            <Callout key={p} tone="warning">
              {p}
            </Callout>
          ))}

          <div className="grid gap-3 md:grid-cols-3">
            {[
              {
                t: 'whatsapp' as Tab,
                title: 'WhatsApp',
                badge: data.wa.enabled ? <WABadge state={waState} /> : <KoneksiBadge status="mati" />,
                sub: waOk ? `+${data.wa.status?.session.phone}` : data.wa.error || 'Belum ditautkan',
              },
              {
                t: 'srikandi' as Tab,
                title: 'Srikandi',
                badge: <KoneksiBadge status={data.srikandi_tersambung ? s.srikandi_status : 'mati'} />,
                sub: data.srikandi_tersambung ? `Diperiksa ${relatif(s.srikandi_cek_at)}` : 'Belum disambungkan',
              },
              {
                t: 'lontara' as Tab,
                title: 'Lontara+',
                badge: <KoneksiBadge status={data.lontara_sandi_tersimpan ? s.lontara_status : 'mati'} />,
                sub: data.lontara_sandi_tersimpan ? `Diperiksa ${relatif(s.lontara_cek_at)}` : 'Belum disambungkan',
              },
            ].map((c) => (
              <button key={c.t} type="button" onClick={() => setTab(c.t)} className="cursor-pointer text-left">
                <Card className="h-full p-4 transition hover:border-[var(--color-primary)]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{c.title}</p>
                    {c.badge}
                  </div>
                  <p className="mt-1 truncate text-sm text-[var(--color-text-secondary)]">{c.sub}</p>
                </Card>
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold">Langkah penyiapan</h2>
                <span className="text-sm text-[var(--color-text-secondary)]">
                  {selesai}/{langkah.length}
                </span>
              </div>
              <ol className="space-y-2">
                {langkah.map((l, i) => (
                  <li key={l.label}>
                    <button
                      type="button"
                      onClick={() => setTab(l.tab)}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-[var(--color-surface)]"
                    >
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                          l.done ? 'bg-emerald-500 text-white' : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {l.done ? '✓' : i + 1}
                      </span>
                      <span className={l.done ? 'text-[var(--color-text-secondary)] line-through' : 'font-medium'}>{l.label}</span>
                    </button>
                  </li>
                ))}
              </ol>

              <div className="mt-4 border-t border-[var(--color-border)] pt-3">
                <PrimaryButton
                  type="button"
                  onClick={ujiSekarang}
                  disabled={busy || !waOk}
                  className="w-full"
                  title="Periksa sumber saat ini juga lalu kirim kabar tertunda — tanpa menunggu jadwal"
                >
                  Uji sekarang
                </PrimaryButton>
                <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                  Memeriksa Srikandi/Lontara+ saat ini juga, lalu mengirim kabar tertunda ke penerima
                  aktif. Tanpa menunggu jadwal; pesan yang terkirim sungguhan. Tombol aktif setelah
                  WhatsApp tersambung.
                </p>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-base font-semibold">Kabar tertunda</h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                {tertunda === 0
                  ? 'Tidak ada. Semua kabar sudah dikirim.'
                  : `${tertunda} kabar menunggu (${data.tertunda?.srikandi ?? 0} surat, ${data.tertunda?.lontara ?? 0} aduan).`}
                {data.jam_tenang_sekarang && ` Sedang jam tenang (${s.jam_tenang_mulai}–${s.jam_tenang_selesai} WITA).`}
              </p>
              {(data.tertunda_items ?? []).length > 0 && (
                <ul className="mt-3 space-y-2">
                  {(data.tertunda_items ?? []).map((k) => (
                    <li key={k.id} className="rounded-xl border border-[var(--color-border)] p-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-text-secondary)]">
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-semibold ${
                            k.sumber === 'srikandi'
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                          }`}
                        >
                          {k.sumber === 'srikandi' ? 'Srikandi' : 'Lontara+'}
                        </span>
                        <span>{relatif(k.dibuat_at)}</span>
                        {k.jenis === 'update' && <span>· pembaruan</span>}
                      </div>
                      <p className="mt-1 text-sm font-medium">{k.judul}</p>
                      {k.tautan && (
                        <a
                          href={k.tautan}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs font-semibold text-[var(--color-primary)] hover:underline"
                        >
                          {k.sumber === 'srikandi' ? 'Lihat surat' : 'Buka di Lontara+'} →
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <PrimaryButton onClick={kirim} disabled={busy || tertunda === 0 || !waOk}>
                  Kirim sekarang
                </PrimaryButton>
                <SecondaryButton onClick={load}>Muat ulang</SecondaryButton>
              </div>
              <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
                Kabar yang tertunda lebih dari 3 hari (mis. WhatsApp terputus) dibuang agar grup tidak menerima tumpukan
                kabar basi.
              </p>
            </Card>
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <WhatsAppPanel enabled={data.wa.enabled} initial={data.wa.status} initialError={data.wa.error} notify={showToast} onChanged={load} />
      )}
      {tab === 'penerima' && <PenerimaPanel list={data.penerima ?? []} waConnected={waOk} notify={showToast} onChanged={load} />}
      {tab === 'srikandi' && <SrikandiPanel data={data} notify={showToast} onChanged={load} />}
      {tab === 'lontara' && <LontaraPanel data={data} notify={showToast} onChanged={load} />}
      {tab === 'pengiriman' && <PesanPanel data={data} notify={showToast} onChanged={load} />}
      {tab === 'template' && <TemplatePanel data={data} notify={showToast} onChanged={load} />}
      {tab === 'riwayat' && <RiwayatPanel />}
    </div>
  );
}
