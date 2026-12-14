// Tab Srikandi — sambungkan sesi (bookmarklet), jadwal MFA & ganti sandi.
import { useEffect, useRef, useState } from 'react';
import { Badge, Card, Field, PrimaryButton, SecondaryButton, Toggle, inputClass } from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import { SRIKANDI_BOOKMARKLET, SRIKANDI_CONSOLE_SNIPPET } from '../../../lib/srikandiBookmarklet';
import type { AsistenHasilPeriksa, AsistenOverview } from '../../../types';
import { Callout, KoneksiBadge, SectionTitle } from './shared';
import { pesanGalat, relatif, sisaHari, tanggal, waktu } from './util';

function Hitung({ label, iso, warnAt }: { label: string; iso: string | null; warnAt: number }) {
  const d = sisaHari(iso);
  const tone = d === null ? 'neutral' : d < 0 ? 'error' : d <= warnAt ? 'warning' : 'success';
  const text = d === null ? 'Belum diatur' : d < 0 ? `Lewat ${-d} hari` : d === 0 ? 'Hari ini' : `${d} hari lagi`;
  return (
    <div className="rounded-xl border border-[var(--color-border)] px-3.5 py-3">
      <p className="text-xs text-[var(--color-text-secondary)]">{label}</p>
      <p className="mt-0.5 text-sm font-semibold">{tanggal(iso)}</p>
      <div className="mt-1">
        <Badge tone={tone}>{text}</Badge>
      </div>
    </div>
  );
}

export default function SrikandiPanel({
  data,
  notify,
  onChanged,
}: {
  data: AsistenOverview;
  notify: (m: string, t?: 'success' | 'error') => void;
  onChanged: () => void;
}) {
  const s = data.setting;
  const [kode, setKode] = useState('');
  const [akun, setAkun] = useState(s.srikandi_akun);
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<AsistenHasilPeriksa | null>(null);
  const [showConsole, setShowConsole] = useState(false);
  const [jadwal, setJadwal] = useState({
    password_at: s.srikandi_password_at ? s.srikandi_password_at.slice(0, 10) : '',
    password_hari: s.srikandi_password_hari || 90,
    mfa_hari: s.srikandi_mfa_hari || 30,
  });
  const bmRef = useRef<HTMLAnchorElement>(null);

  // React memblokir href "javascript:" — dipasang langsung lewat DOM.
  useEffect(() => {
    bmRef.current?.setAttribute('href', SRIKANDI_BOOKMARKLET);
  }, []);

  const sambung = async () => {
    if (!kode.trim()) return notify('Tempel kode sambung dari halaman Srikandi', 'error');
    setBusy(true);
    setHasil(null);
    try {
      const res = await asistenApi.srikandiSambung(kode, akun);
      setHasil(res.data ?? null);
      setKode('');
      notify('Srikandi tersambung');
      if (!s.srikandi_aktif) await asistenApi.saveConfig({ srikandi_aktif: true });
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const periksa = async () => {
    setBusy(true);
    try {
      const res = await asistenApi.srikandiPeriksa();
      setHasil(res.data ?? null);
      notify(res.data?.baru ? `${res.data.baru} naskah baru ditemukan` : 'Tidak ada naskah baru');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const putus = async () => {
    if (!window.confirm('Hapus sesi Srikandi dari SILITA? Pemantauan surat masuk berhenti.')) return;
    try {
      await asistenApi.srikandiPutus();
      notify('Sesi Srikandi dihapus');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    }
  };

  const simpanJadwal = async (
    extra: { srikandi_aktif?: boolean; srikandi_auto_daftar?: boolean } = {},
  ) => {
    try {
      await asistenApi.saveConfig({
        srikandi_password_at: jadwal.password_at,
        srikandi_password_hari: Number(jadwal.password_hari),
        srikandi_mfa_hari: Number(jadwal.mfa_hari),
        ...extra,
      });
      notify('Pengaturan Srikandi tersimpan');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    }
  };

  const salinConsole = async () => {
    try {
      await navigator.clipboard.writeText(SRIKANDI_CONSOLE_SNIPPET);
      notify('Skrip disalin');
    } catch {
      setShowConsole(true);
    }
  };

  const perlu = s.srikandi_status === 'perlu_sambung' || !data.srikandi_tersambung;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-4">
        <Card className="p-5">
          <SectionTitle
            title={perlu ? 'Sambungkan Srikandi' : 'Sambungkan ulang Srikandi'}
            hint="Lakukan saat pertama kali, setiap 30 hari (autentikasi ulang), dan setelah mengganti kata sandi. Cukup 1 menit dari komputer."
          />
          <ol className="space-y-3 text-sm">
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-surface)] text-xs font-bold">1</span>
              <div className="min-w-0">
                <p className="font-medium">Pasang bookmark (sekali saja)</p>
                <p className="text-[var(--color-text-secondary)]">
                  Seret tombol ini ke bilah bookmark peramban (Chrome/Edge di komputer):
                </p>
                <a
                  ref={bmRef}
                  onClick={(e) => {
                    e.preventDefault();
                    notify('Seret tombol ini ke bilah bookmark, jangan diklik di sini', 'error');
                  }}
                  className="mt-2 inline-flex cursor-grab items-center gap-2 rounded-xl border-2 border-dashed border-teal-500 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 dark:bg-teal-500/10 dark:text-teal-200"
                  draggable
                >
                  ⇢ Sambungkan Srikandi ke SILITA
                </a>
                <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
                  Bilah bookmark tidak terlihat? Tekan Ctrl+Shift+B (Mac: ⌘+Shift+B).{' '}
                  <button type="button" className="cursor-pointer underline" onClick={salinConsole}>
                    Alternatif: salin skrip untuk Console
                  </button>
                </p>
                {showConsole && (
                  <textarea
                    readOnly
                    className={`${inputClass} mt-2 h-24 font-mono text-xs`}
                    value={SRIKANDI_CONSOLE_SNIPPET}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-surface)] text-xs font-bold">2</span>
              <div>
                <p className="font-medium">Login Srikandi seperti biasa</p>
                <p className="text-[var(--color-text-secondary)]">
                  Buka{' '}
                  <a className="underline" href="https://srikandi.arsip.go.id" target="_blank" rel="noreferrer">
                    srikandi.arsip.go.id
                  </a>
                  , isi captcha dan kode autentikator sendiri.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-surface)] text-xs font-bold">3</span>
              <div>
                <p className="font-medium">Klik bookmark, lalu buka Naskah Masuk › Naskah Dinas Masuk</p>
                <p className="text-[var(--color-text-secondary)]">
                  Kotak "Kode sambung SILITA siap" muncul di pojok kanan bawah. Tekan Salin kode.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-surface)] text-xs font-bold">4</span>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-medium">Tempel di sini</p>
                <textarea
                  className={`${inputClass} h-20 font-mono text-xs`}
                  placeholder="SLTSK1.…"
                  value={kode}
                  onChange={(e) => setKode(e.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                />
                <Field label="Label akun (opsional)" hint="Mis. nama operator pemilik akun Srikandi ini.">
                  <input className={inputClass} value={akun} maxLength={120} onChange={(e) => setAkun(e.target.value)} />
                </Field>
                <PrimaryButton onClick={sambung} disabled={busy}>
                  {busy ? 'Memeriksa…' : 'Sambungkan'}
                </PrimaryButton>
              </div>
            </li>
          </ol>
          <div className="mt-4">
            <Callout tone="info">
              SILITA tidak menyimpan kata sandi Srikandi dan tidak mengisi captcha. Yang disimpan hanya sesi login
              (terenkripsi), yang diperpanjang otomatis sampai Srikandi meminta autentikasi ulang. Sesi di peramban Anda
              tetap bisa dipakai seperti biasa; bila terputus, cukup ulangi langkah 2–4.
            </Callout>
          </div>
        </Card>

        {hasil && (
          <Card className="p-5">
            <SectionTitle
              title="Hasil pemeriksaan"
              hint={
                hasil.baseline
                  ? `Garis awal dicatat: ${hasil.total} naskah yang sudah ada tidak dikabarkan. Naskah yang masuk setelah ini akan dikabarkan.`
                  : `${hasil.total} naskah terbaca, ${hasil.baru} baru.`
              }
            />
            <ul className="space-y-2 text-sm">
              {(hasil.contoh ?? []).map((n, i) => (
                <li key={i} className="rounded-xl bg-[var(--color-surface)] px-3 py-2">
                  <p className="font-medium">{String(n.hal ?? '')}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {String(n.instansi || n.pengirim || '')} · {String(n.nomor ?? '')}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <div className="space-y-4">
        <Card className="p-5">
          <SectionTitle title="Status" right={<KoneksiBadge status={data.srikandi_tersambung ? s.srikandi_status : 'mati'} />} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--color-text-secondary)]">Akun</dt>
            <dd>{s.srikandi_akun || '—'}</dd>
            <dt className="text-[var(--color-text-secondary)]">Disambungkan</dt>
            <dd>{waktu(s.srikandi_tersambung_at)}</dd>
            <dt className="text-[var(--color-text-secondary)]">Diperiksa</dt>
            <dd>{relatif(s.srikandi_cek_at)}</dd>
            <dt className="text-[var(--color-text-secondary)]">Keterangan</dt>
            <dd className="break-words">{s.srikandi_pesan || '—'}</dd>
          </dl>
          <div className="mt-4 space-y-3">
            <Toggle
              checked={s.srikandi_aktif}
              onChange={(v) => simpanJadwal({ srikandi_aktif: v })}
              label="Pantau surat masuk Srikandi"
              hint={`Diperiksa tiap ${s.srikandi_interval} menit selama asisten aktif (ubah di tab Pengiriman).`}
            />
            <Toggle
              checked={s.srikandi_auto_daftar}
              onChange={(v) => simpanJadwal({ srikandi_auto_daftar: v })}
              label="Daftarkan otomatis ke Buku Surat & Kalender"
              hint="Setiap naskah baru didaftarkan sebagai surat terverifikasi, PDF aslinya disimpan, dan agendanya masuk Kalender Kegiatan bila tanggal acara terbaca."
            />
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={periksa} disabled={busy || !data.srikandi_tersambung}>
                Periksa sekarang
              </SecondaryButton>
              {data.srikandi_tersambung && (
                <SecondaryButton onClick={putus} className="text-red-600 dark:text-red-300">
                  Hapus sesi
                </SecondaryButton>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle
            title="Jadwal keamanan akun"
            hint="Srikandi meminta autentikasi ulang berkala dan penggantian kata sandi. SILITA mengingatkan lewat WhatsApp (penerima ‘Pengingat sistem’)."
          />
          <div className="grid grid-cols-2 gap-2">
            <Hitung label="Autentikasi ulang (MFA)" iso={data.jatuh_tempo?.mfa ?? null} warnAt={3} />
            <Hitung label="Wajib ganti kata sandi" iso={data.jatuh_tempo?.sandi ?? null} warnAt={7} />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Kata sandi terakhir diganti" hint="Isi setiap selesai mengganti kata sandi.">
              <input
                type="date"
                className={inputClass}
                value={jadwal.password_at}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setJadwal({ ...jadwal, password_at: e.target.value })}
              />
            </Field>
            <Field label="Masa berlaku kata sandi (hari)">
              <input
                type="number"
                min={1}
                max={365}
                className={inputClass}
                value={jadwal.password_hari}
                onChange={(e) => setJadwal({ ...jadwal, password_hari: Number(e.target.value) })}
              />
            </Field>
            <Field label="Autentikasi ulang tiap (hari)" hint="Dihitung dari waktu terakhir disambungkan.">
              <input
                type="number"
                min={1}
                max={365}
                className={inputClass}
                value={jadwal.mfa_hari}
                onChange={(e) => setJadwal({ ...jadwal, mfa_hari: Number(e.target.value) })}
              />
            </Field>
          </div>
          <div className="mt-3">
            <PrimaryButton onClick={() => simpanJadwal()}>Simpan jadwal</PrimaryButton>
          </div>
        </Card>
      </div>
    </div>
  );
}
