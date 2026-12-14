// Tab Lontara+ — akun petugas, kecamatan, peta kolom, uji ambil data.
import { useState } from 'react';
import { Card, Field, PrimaryButton, SecondaryButton, Toggle, inputClass } from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import type { AsistenHasilPeriksa, AsistenOverview, LontaraKolom } from '../../../types';
import { Callout, KoneksiBadge, SectionTitle } from './shared';
import { pesanGalat, relatif } from './util';

const KOLOM_LABEL: Record<keyof LontaraKolom, string> = {
  id: 'Nomor tiket',
  judul: 'Judul',
  tag: 'Tag/kategori',
  skpd: 'SKPD',
  status: 'Status',
  prioritas: 'Prioritas',
  balasan: 'Balasan terakhir',
  tanggal: 'Tanggal dibuat',
  kecamatan: 'Kecamatan',
  kelurahan: 'Kelurahan',
};

export default function LontaraPanel({
  data,
  notify,
  onChanged,
}: {
  data: AsistenOverview;
  notify: (m: string, t?: 'success' | 'error') => void;
  onChanged: () => void;
}) {
  const s = data.setting;
  const parsedKolom = (() => {
    try {
      return s.lontara_kolom ? { ...data.lontara_kolom_bawaan, ...JSON.parse(s.lontara_kolom) } : data.lontara_kolom_bawaan;
    } catch {
      return data.lontara_kolom_bawaan;
    }
  })() as LontaraKolom;

  const [form, setForm] = useState({
    url: s.lontara_url || 'https://aduan-lontara.makassarkota.go.id',
    email: s.lontara_email,
    sandi: '',
    kecamatan: s.lontara_kecamatan || 'Tamalanrea',
  });
  const [sumber, setSumber] = useState<'tugas' | 'tiket'>(s.lontara_sumber || 'tugas');
  const [kolom, setKolom] = useState<LontaraKolom>(parsedKolom);
  const [lanjut, setLanjut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<AsistenHasilPeriksa | null>(null);
  const [lihatSandi, setLihatSandi] = useState(false);

  const simpan = async () => {
    if (!form.email.trim()) return notify('Isi email akun Lontara+', 'error');
    if (!data.lontara_sandi_tersimpan && !form.sandi) return notify('Isi kata sandi Lontara+', 'error');
    setBusy(true);
    setHasil(null);
    try {
      if (sumber !== s.lontara_sumber) await asistenApi.saveConfig({ lontara_sumber: sumber });
      const res = await asistenApi.lontaraSimpan({
        ...form,
        sandi: form.sandi || undefined,
        kolom: lanjut ? kolom : null,
      });
      setHasil(res.data ?? null);
      setForm((f) => ({ ...f, sandi: '' }));
      if (!s.lontara_aktif) await asistenApi.saveConfig({ lontara_aktif: true });
      notify('Lontara+ tersambung');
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
      const res = await asistenApi.lontaraPeriksa();
      setHasil(res.data ?? null);
      notify(res.data?.baru ? `${res.data.baru} aduan baru ditemukan` : 'Tidak ada aduan baru');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const putus = async () => {
    if (!window.confirm('Hapus kata sandi & sesi Lontara+ dari SILITA? Pemantauan aduan berhenti.')) return;
    try {
      await asistenApi.lontaraPutus();
      notify('Akun Lontara+ dihapus dari SILITA');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    }
  };

  const setAktif = async (v: boolean) => {
    try {
      await asistenApi.saveConfig({ lontara_aktif: v });
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-4">
        <Card className="p-5">
          <SectionTitle
            title="Akun petugas Lontara+"
            hint="Akun yang biasa dipakai membuka dashboard aduan (aduan-lontara.makassarkota.go.id/admin). Lontara+ tidak memakai captcha, jadi SILITA bisa login sendiri."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email akun">
              <input
                className={inputClass}
                type="email"
                autoComplete="off"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field
              label="Kata sandi"
              hint={data.lontara_sandi_tersimpan ? 'Tersimpan terenkripsi. Kosongkan bila tidak diganti.' : 'Disimpan terenkripsi.'}
            >
              <div className="flex gap-2">
                <input
                  className={inputClass}
                  type={lihatSandi ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={data.lontara_sandi_tersimpan ? '••••••••' : ''}
                  value={form.sandi}
                  onChange={(e) => setForm({ ...form, sandi: e.target.value })}
                />
                <SecondaryButton onClick={() => setLihatSandi((v) => !v)} title="Lihat/sembunyikan">
                  {lihatSandi ? 'Sembunyi' : 'Lihat'}
                </SecondaryButton>
              </div>
            </Field>
            <Field label="Kecamatan yang dipantau" hint="Setiap aduan dicek ulang kolom Kecamatan-nya; yang bukan kecamatan ini dilewati.">
              <input className={inputClass} value={form.kecamatan} onChange={(e) => setForm({ ...form, kecamatan: e.target.value })} />
            </Field>
          </div>

          <fieldset className="mt-4">
            <legend className="mb-1.5 text-sm font-medium">Aduan yang dipantau</legend>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
              {(
                [
                  ['tugas', 'Tugas Saya (disarankan)', 'Aduan yang ditugaskan ke akun kecamatan, persis seperti tabel “Tugas Saya” di Beranda Lontara+.'],
                  ['tiket', 'Semua tiket kecamatan', 'Semua tiket di menu Aduan Warga yang kolom kecamatannya cocok, termasuk yang belum ditugaskan.'],
                ] as const
              ).map(([v, label, hint]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={sumber === v}
                  onClick={() => setSumber(v)}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    sumber === v
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]'
                      : 'border-[var(--color-border)] hover:border-[var(--color-text-secondary)]'
                  }`}
                >
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">{hint}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <button type="button" className="mt-3 cursor-pointer text-sm text-[var(--color-primary)] underline" onClick={() => setLanjut((v) => !v)}>
            {lanjut ? 'Sembunyikan pengaturan lanjutan' : 'Pengaturan lanjutan (alamat & susunan kolom tabel tiket)'}
          </button>
          {lanjut && (
            <div className="mt-3 space-y-3 rounded-xl border border-[var(--color-border)] p-3">
              <Field label="Alamat dashboard Lontara+">
                <input className={inputClass} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
              </Field>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Nomor kolom tabel Tiket Aduan Warga (mulai 0). Ubah hanya bila Lontara+ mengganti susunan tabelnya dan hasil
                uji terlihat salah. Kolom nama, nomor HP, dan alamat pelapor sengaja tidak dipetakan.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(Object.keys(KOLOM_LABEL) as (keyof LontaraKolom)[]).map((k) => (
                  <Field key={k} label={KOLOM_LABEL[k]}>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      className={inputClass}
                      value={kolom[k]}
                      onChange={(e) => setKolom({ ...kolom, [k]: Number(e.target.value) })}
                    />
                  </Field>
                ))}
              </div>
              <SecondaryButton onClick={() => setKolom(data.lontara_kolom_bawaan)}>Kembalikan bawaan</SecondaryButton>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton onClick={simpan} disabled={busy}>
              {busy ? 'Menguji login…' : 'Simpan & uji'}
            </PrimaryButton>
          </div>
        </Card>

        {hasil && (
          <Card className="p-5">
            <SectionTitle
              title="Hasil pemeriksaan"
              hint={
                hasil.baseline
                  ? `Garis awal dicatat: ${hasil.total} aduan yang sudah ada tidak dikabarkan. Aduan & pembaruan setelah ini akan dikabarkan.`
                  : `${hasil.total} aduan dipantau · ${hasil.baru} baru · ${hasil.update ?? 0} pembaruan${hasil.diluar ? ` · ${hasil.diluar} di luar kecamatan dilewati` : ''}.`
              }
            />
            {(hasil.contoh ?? []).length === 0 ? (
              <Callout tone="warning">
                {sumber === 'tugas'
                  ? 'Tidak ada tugas aktif di “Tugas Saya” akun ini. Itu wajar bila semua aduan sudah selesai; aduan baru yang ditugaskan nanti akan dikabarkan.'
                  : `Tidak ada aduan untuk kecamatan "${form.kecamatan}" di daftar terbaru. Periksa ejaan kecamatan atau susunan kolom.`}
              </Callout>
            ) : (
              <ul className="space-y-2 text-sm">
                {(hasil.contoh ?? []).map((a, i) => (
                  <li key={i} className="rounded-xl bg-[var(--color-surface)] px-3 py-2">
                    <p className="font-medium">
                      #{String(a.id)} {String(a.judul ?? '')}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {[a.kelurahan ? `Kel. ${String(a.kelurahan)}` : '', String(a.status || ''), String(a.kategori || a.tanggal || '')].filter(Boolean).join(' · ') || 'Detail dibaca pada pemeriksaan berikutnya'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
              Cocokkan dengan tabel “Tugas Saya” di Lontara+. Foto aduan, balasan petugas, dan perubahan status dibaca dari halaman tiket.
            </p>
          </Card>
        )}
      </div>

      <div className="space-y-4">
        <Card className="p-5">
          <SectionTitle title="Status" right={<KoneksiBadge status={data.lontara_sandi_tersimpan ? s.lontara_status : 'mati'} />} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-[var(--color-text-secondary)]">Akun</dt>
            <dd className="break-all">{s.lontara_email || '—'}</dd>
            <dt className="text-[var(--color-text-secondary)]">Kecamatan</dt>
            <dd>{s.lontara_kecamatan || '—'}</dd>
            <dt className="text-[var(--color-text-secondary)]">Diperiksa</dt>
            <dd>{relatif(s.lontara_cek_at)}</dd>
            <dt className="text-[var(--color-text-secondary)]">Keterangan</dt>
            <dd className="break-words">{s.lontara_pesan || '—'}</dd>
          </dl>
          <div className="mt-4 space-y-3">
            <Toggle
              checked={s.lontara_aktif}
              onChange={setAktif}
              label="Pantau aduan Lontara+"
              hint={`Diperiksa tiap ${s.lontara_interval} menit selama asisten aktif (ubah di tab Pengiriman).`}
            />
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={periksa} disabled={busy || !data.lontara_sandi_tersimpan}>
                Periksa sekarang
              </SecondaryButton>
              {data.lontara_sandi_tersimpan && (
                <SecondaryButton onClick={putus} className="text-red-600 dark:text-red-300">
                  Hapus akun
                </SecondaryButton>
              )}
            </div>
          </div>
        </Card>
        <Callout tone="info" title="Data pribadi pelapor">
          Halaman tiket Lontara+ memuat nama, nomor HP, dan email pelapor. SILITA tidak membaca bagian itu dan tidak
          mengirimkannya ke WhatsApp maupun AI. Yang dikirim: judul, kategori, kelurahan, status, balasan petugas, dan foto
          aduan. Detail lengkap tetap dibuka lewat tautan tiket.
        </Callout>
      </div>
    </div>
  );
}
