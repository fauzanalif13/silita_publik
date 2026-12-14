import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Card,
  Field,
  PrimaryButton,
  SecondaryButton,
  Toggle,
  inputClass,
} from '../../../components/ui';
import { jelitaApi } from '../../../lib/api';
import type { JelitaConfigPayload, JelitaOverview, JelitaProvider } from '../../../types';
import { Callout, HARI, SectionTitle, parseJamBuka, pesanGalat } from './shared';

type Form = {
  aktif: boolean;
  mode: 'kb' | 'hibrida' | 'ai';
  nama_bot: string;
  panggilan: string;
  website: string;
  portal: string;
  email: string;
  instagram: string;
  alamat_kantor: string;
  peta_kantor: string;
  jam_layanan_teks: string;
  menu_berlaku_menit: number;
  tawaran_petugas_menit: number;
  sapa_ulang_setelah_jam: number;
  batas_pesan_per_menit: number;
  jeda_info_media_menit: number;
  login_wa_aktif: boolean;
};

function dariSetting(data: JelitaOverview): Form {
  const s = data.setting;
  return {
    aktif: s.aktif,
    mode: s.mode,
    nama_bot: s.nama_bot,
    panggilan: s.panggilan,
    website: s.website,
    portal: s.portal,
    email: s.email,
    instagram: s.instagram,
    alamat_kantor: s.alamat_kantor,
    peta_kantor: s.peta_kantor,
    jam_layanan_teks: s.jam_layanan_teks,
    menu_berlaku_menit: s.menu_berlaku_menit,
    tawaran_petugas_menit: s.tawaran_petugas_menit,
    sapa_ulang_setelah_jam: s.sapa_ulang_setelah_jam,
    batas_pesan_per_menit: s.batas_pesan_per_menit,
    jeda_info_media_menit: s.jeda_info_media_menit,
    login_wa_aktif: s.login_wa_aktif,
  };
}

export default function PengaturanPanel({
  data,
  reload,
  notify,
}: {
  data: JelitaOverview;
  reload: () => Promise<void>;
  notify: (m: string, t?: 'success' | 'error') => void;
}) {
  const [form, setForm] = useState<Form>(() => dariSetting(data));
  const [jam, setJam] = useState<Record<string, string[]>>(() => parseJamBuka(data.setting.jam_buka));
  const [busy, setBusy] = useState(false);

  // Jangan timpa isian yang sedang disunting saat halaman menyegarkan data
  // setiap 45 detik. Reset hanya bila konfigurasi benar-benar berubah.
  const versi = data.setting.updated_at;
  const versiRef = useRef(versi);
  useEffect(() => {
    if (versiRef.current === versi) return;
    versiRef.current = versi;
    setForm(dariSetting(data));
    setJam(parseJamBuka(data.setting.jam_buka));
  }, [versi, data]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const simpan = async () => {
    setBusy(true);
    try {
      const jamBersih: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(jam)) {
        if (v[0]?.trim() && v[1]?.trim()) jamBersih[k] = [v[0].trim(), v[1].trim()];
      }
      const payload: JelitaConfigPayload = {
        ...form,
        nama_bot: form.nama_bot.trim(),
        panggilan: form.panggilan.trim(),
        website: form.website.trim(),
        portal: form.portal.trim(),
        email: form.email.trim(),
        instagram: form.instagram.trim(),
        alamat_kantor: form.alamat_kantor.trim(),
        peta_kantor: form.peta_kantor.trim(),
        jam_layanan_teks: form.jam_layanan_teks,
        jam_buka: jamBersih,
      };
      await jelitaApi.saveConfig(payload);
      notify('Pengaturan JELITA tersimpan.');
      await reload();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <SectionTitle title="Identitas & perilaku bot" hint="Placeholder {{PANGGIL}}, {{STATUS_KANTOR}}, dan kontak di bawah otomatis dipakai di jawaban." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama bot">
            <input className={inputClass} value={form.nama_bot} onChange={(e) => set('nama_bot', e.target.value)} />
          </Field>
          <Field label="Sapaan ke warga">
            <input className={inputClass} value={form.panggilan} onChange={(e) => set('panggilan', e.target.value)} placeholder="Kak" />
          </Field>
          <Field label="Mode jawaban" hint="Hibrida: jawaban pasti dari basis pengetahuan, AI hanya saat tidak paham.">
            <select className={inputClass} value={form.mode} onChange={(e) => set('mode', e.target.value as Form['mode'])}>
              <option value="kb">Basis pengetahuan saja</option>
              <option value="hibrida">Basis pengetahuan + AI (disarankan)</option>
              <option value="ai">AI untuk pertanyaan bebas</option>
            </select>
          </Field>
          <Field label="Batas pesan per menit" hint="Anti-spam. Lebih dari ini, JELITA diam sejenak.">
            <input
              type="number"
              className={inputClass}
              value={form.batas_pesan_per_menit}
              onChange={(e) => set('batas_pesan_per_menit', Number(e.target.value))}
              min={1}
              max={30}
            />
          </Field>
          <Field label="Website">
            <input className={inputClass} value={form.website} onChange={(e) => set('website', e.target.value)} />
          </Field>
          <Field label="Portal layanan">
            <input className={inputClass} value={form.portal} onChange={(e) => set('portal', e.target.value)} />
          </Field>
          <Field label="Email">
            <input className={inputClass} value={form.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Instagram">
            <input className={inputClass} value={form.instagram} onChange={(e) => set('instagram', e.target.value)} />
          </Field>
          <Field label="Alamat kantor">
            <input className={inputClass} value={form.alamat_kantor} onChange={(e) => set('alamat_kantor', e.target.value)} />
          </Field>
          <Field label="Tautan peta">
            <input className={inputClass} value={form.peta_kantor} onChange={(e) => set('peta_kantor', e.target.value)} />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Teks jam layanan" hint="Ditampilkan pada jawaban {{JAM_LAYANAN}}.">
            <textarea
              className={`${inputClass} min-h-[92px]`}
              value={form.jam_layanan_teks}
              onChange={(e) => set('jam_layanan_teks', e.target.value)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <SectionTitle title="Jam buka kantor" hint="Dipakai untuk status buka/tutup otomatis. Kosongkan kedua jam untuk hari libur." />
          <div className="grid gap-2 sm:grid-cols-2">
            {HARI.map(([k, label]) => {
              const v = jam[k] ?? ['', ''];
              return (
                <div key={k} className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] px-3 py-2">
                  <span className="w-16 text-sm font-medium">{label}</span>
                  <input
                    className={inputClass}
                    placeholder="08.00"
                    value={v[0] ?? ''}
                    onChange={(e) => setJam({ ...jam, [k]: [e.target.value, v[1] ?? ''] })}
                  />
                  <span className="text-xs text-[var(--color-text-secondary)]">s/d</span>
                  <input
                    className={inputClass}
                    placeholder="16.00"
                    value={v[1] ?? ''}
                    onChange={(e) => setJam({ ...jam, [k]: [v[0] ?? '', e.target.value] })}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Field label="Daftar pilihan berlaku (menit)">
            <input type="number" className={inputClass} value={form.menu_berlaku_menit} onChange={(e) => set('menu_berlaku_menit', Number(e.target.value))} min={5} max={1440} />
          </Field>
          <Field label="Tawaran petugas berlaku (menit)">
            <input type="number" className={inputClass} value={form.tawaran_petugas_menit} onChange={(e) => set('tawaran_petugas_menit', Number(e.target.value))} min={1} max={120} />
          </Field>
          <Field label="Sapa ulang setelah (jam)">
            <input type="number" className={inputClass} value={form.sapa_ulang_setelah_jam} onChange={(e) => set('sapa_ulang_setelah_jam', Number(e.target.value))} min={1} max={168} />
          </Field>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Toggle checked={form.aktif} onChange={(v) => set('aktif', v)} label="JELITA aktif" hint="Membalas pesan warga secara otomatis." boxed />
          <Toggle checked={form.login_wa_aktif} onChange={(v) => set('login_wa_aktif', v)} label="Login dengan WhatsApp" hint="Kirim kode OTP ke nomor WA pada profil pengguna." boxed />
        </div>

        <div className="mt-5 flex justify-end">
          <PrimaryButton onClick={() => void simpan()} disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan pengaturan'}
          </PrimaryButton>
        </div>
      </Card>

      <AIForm data={data} reload={reload} notify={notify} />
    </div>
  );
}

function AIForm({
  data,
  reload,
  notify,
}: {
  data: JelitaOverview;
  reload: () => Promise<void>;
  notify: (m: string, t?: 'success' | 'error') => void;
}) {
  const providers = data.ai.providers ?? [];
  const [provider, setProvider] = useState(data.ai.provider || 'gemini');
  const [model, setModel] = useState(data.ai.model || '');
  const [baseUrl, setBaseUrl] = useState(data.ai.base_url || '');
  const [key, setKey] = useState('');
  const [temperature, setTemperature] = useState(data.ai.temperature ?? 0.3);
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState('');

  const pilihan: JelitaProvider | undefined = useMemo(
    () => providers.find((p) => p.id === provider),
    [providers, provider],
  );

  const aiVersi = [
    data.ai.provider,
    data.ai.model,
    data.ai.base_url,
    data.ai.temperature,
    data.ai.has_key,
    data.ai.key_hint,
  ].join('|');
  const aiVersiRef = useRef(aiVersi);
  useEffect(() => {
    if (aiVersiRef.current === aiVersi) return;
    aiVersiRef.current = aiVersi;
    setProvider(data.ai.provider || 'gemini');
    setModel(data.ai.model || '');
    setBaseUrl(data.ai.base_url || '');
    setTemperature(data.ai.temperature ?? 0.3);
    setKey('');
    setHasil('');
  }, [aiVersi, data.ai]);

  const gantiProvider = (id: string) => {
    setProvider(id);
    const p = providers.find((x) => x.id === id);
    if (p) {
      setModel(p.model || '');
      setBaseUrl(p.needsBase ? '' : (p.base ?? ''));
    }
    setHasil('');
  };

  const simpan = async (kosongkanKunci = false) => {
    setBusy(true);
    try {
      const res = await jelitaApi.saveAI({
        provider,
        model: model.trim(),
        base_url: baseUrl.trim(),
        temperature,
        ...(kosongkanKunci ? { key: '' } : key.trim() ? { key: key.trim() } : {}),
      });
      setKey('');
      setHasil('');
      notify('Konfigurasi AI tersimpan.');
      if (res.data) notify(res.data.ready ? 'AI siap dipakai.' : 'AI tersimpan, tetapi belum siap.');
      await reload();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const uji = async () => {
    setBusy(true);
    setHasil('');
    try {
      const res = await jelitaApi.testAI({
        provider,
        model: model.trim(),
        base_url: baseUrl.trim(),
        ...(key.trim() ? { key: key.trim() } : {}),
      });
      const d = res.data;
      setHasil(d ? `✓ ${d.provider} · ${d.model} menjawab "${d.reply}" dalam ${d.ms} ms` : 'OK');
    } catch (e) {
      setHasil(`✗ ${pesanGalat(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <SectionTitle
        title="AI & Kunci API"
        hint="Kunci disimpan terenkripsi (AES-256-GCM) dan tidak pernah dikirim kembali ke peramban."
        right={
          <span className={`text-xs font-semibold ${data.ai.ready ? 'text-emerald-600' : 'text-slate-500'}`}>
            {data.ai.ready ? `Siap · ${data.ai.active}` : 'Belum siap'}
          </span>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Penyedia">
          <select className={inputClass} value={provider} onChange={(e) => gantiProvider(e.target.value)}>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Model" hint={pilihan?.models?.length ? `Contoh: ${pilihan.models.join(', ')}` : 'Nama model persis dari penyedia.'}>
          <input className={inputClass} value={model} onChange={(e) => setModel(e.target.value)} />
        </Field>
        <Field label="Alamat API (Base URL)" hint="Kosongkan untuk memakai bawaan penyedia. Wajib HTTPS (localhost boleh HTTP).">
          <input className={inputClass} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder={pilihan?.base ?? ''} />
        </Field>
        <Field
          label="Kunci API"
          hint={data.ai.has_key ? `Tersimpan ${data.ai.key_hint ?? ''}. Isi hanya bila ingin mengganti.` : 'Belum diisi.'}
        >
          <input
            type="password"
            className={inputClass}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={data.ai.has_key ? '•••••••• (tidak diubah)' : 'API key'}
            autoComplete="off"
          />
        </Field>
        <Field label={`Temperature (${temperature.toFixed(2)})`} hint="0 = konsisten, 1 = lebih kreatif. 0.2–0.4 disarankan.">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={temperature}
            onChange={(e) => setTemperature(Number(e.target.value))}
            className="w-full accent-amber-500"
          />
        </Field>
      </div>

      {data.ai.error && (
        <div className="mt-3">
          <Callout tone="error">{data.ai.error}</Callout>
        </div>
      )}
      {hasil && (
        <div className="mt-3">
          <Callout tone={hasil.startsWith('✓') ? 'success' : 'error'}>{hasil}</Callout>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <PrimaryButton onClick={() => void simpan()} disabled={busy}>
          {busy ? 'Menyimpan…' : 'Simpan AI'}
        </PrimaryButton>
        <SecondaryButton onClick={() => void uji()} disabled={busy}>
          Uji koneksi
        </SecondaryButton>
        {data.ai.has_key && (
          <SecondaryButton onClick={() => void simpan(true)} disabled={busy}>
            Hapus kunci
          </SecondaryButton>
        )}
      </div>

      <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
        Catatan privasi: pesan warga yang diteruskan ke AI dikirim ke penyedia yang dipilih. Jangan
        aktifkan AI bila kebijakan instansi melarang pemrosesan pesan di luar server sendiri.
      </p>
    </Card>
  );
}
