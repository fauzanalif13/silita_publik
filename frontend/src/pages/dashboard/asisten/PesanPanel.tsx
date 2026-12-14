// Tab Pengiriman — cara & waktu kirim per sumber, lampiran, jam tenang, AI.
import { useState } from 'react';
import { Card, Field, PrimaryButton, Toggle, inputClass } from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import type { AsistenConfigPayload, AsistenOverview, ModeKirim } from '../../../types';
import { Callout, SectionTitle } from './shared';
import { pesanGalat, waktu } from './util';

const MODE: { v: ModeKirim; label: string; hint: string }[] = [
  { v: 'langsung', label: 'Langsung', hint: 'Dikirim begitu terdeteksi, satu pesan per surat/aduan.' },
  { v: 'berkala', label: 'Berkala', hint: 'Dikumpulkan lalu dikirim sebagai satu pesan tiap beberapa menit.' },
  { v: 'jadwal', label: 'Jam tertentu', hint: 'Rekap dikirim pada jam yang ditentukan, mis. pagi, siang, sore.' },
];

interface SumberForm {
  interval: number;
  mode: ModeKirim;
  kirim_tiap: number;
  jadwal: string;
  lampiran: boolean;
}

function SumberCard({
  title,
  hintInterval,
  f,
  onChange,
  berikutnya,
  lampiranLabel,
  lampiranHint,
  children,
}: {
  title: string;
  hintInterval: string;
  f: SumberForm;
  onChange: (f: SumberForm) => void;
  berikutnya: string | null;
  lampiranLabel: string;
  lampiranHint: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="space-y-4 p-5">
      <SectionTitle title={title} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Cara kirim</legend>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
          {MODE.map((m) => (
            <button
              key={m.v}
              type="button"
              role="radio"
              aria-checked={f.mode === m.v}
              onClick={() => onChange({ ...f, mode: m.v })}
              className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                f.mode === m.v
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]'
                  : 'border-[var(--color-border)] hover:border-[var(--color-text-secondary)]'
              }`}
            >
              <span className="block text-sm font-semibold">{m.label}</span>
              <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">{m.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Periksa sumber tiap (menit)" hint={hintInterval}>
          <input type="number" min={1} max={120} className={inputClass} value={f.interval} onChange={(e) => onChange({ ...f, interval: Number(e.target.value) })} />
        </Field>
        {f.mode === 'berkala' && (
          <Field label="Kirim rekap tiap (menit)" hint="5–720 menit. Mis. 60 = sejam sekali.">
            <input type="number" min={5} max={720} className={inputClass} value={f.kirim_tiap} onChange={(e) => onChange({ ...f, kirim_tiap: Number(e.target.value) })} />
          </Field>
        )}
        {f.mode === 'jadwal' && (
          <Field label="Jam kirim (WITA)" hint="Pisahkan dengan koma, mis. 07:30, 12:00, 15:30.">
            <input className={inputClass} value={f.jadwal} placeholder="07:30, 12:00, 15:30" onChange={(e) => onChange({ ...f, jadwal: e.target.value })} />
          </Field>
        )}
      </div>
      {f.mode !== 'langsung' && berikutnya && (
        <p className="text-xs text-[var(--color-text-secondary)]">Kiriman berikutnya paling cepat: {waktu(berikutnya)}</p>
      )}
      {f.mode === 'langsung' && (
        <p className="text-xs text-[var(--color-text-secondary)]">
          Srikandi dan Lontara+ tidak bisa “memberi tahu” SILITA, jadi kabar dikirim paling lambat {f.interval} menit setelah
          surat/aduan masuk. Bila menumpuk (mis. setelah jam tenang), kabar digabung jadi satu pesan.
        </p>
      )}

      <Toggle boxed checked={f.lampiran} onChange={(v) => onChange({ ...f, lampiran: v })} label={lampiranLabel} hint={lampiranHint} />
      {children}
    </Card>
  );
}

export default function PesanPanel({
  data,
  notify,
  onChanged,
}: {
  data: AsistenOverview;
  notify: (m: string, t?: 'success' | 'error') => void;
  onChanged: () => void;
}) {
  const s = data.setting;
  const [sk, setSk] = useState<SumberForm>({
    interval: s.srikandi_interval,
    mode: s.srikandi_mode,
    kirim_tiap: s.srikandi_kirim_tiap,
    jadwal: (s.srikandi_jadwal || '').replace(/,/g, ', '),
    lampiran: s.srikandi_lampiran,
  });
  const [lt, setLt] = useState<SumberForm>({
    interval: s.lontara_interval,
    mode: s.lontara_mode,
    kirim_tiap: s.lontara_kirim_tiap,
    jadwal: (s.lontara_jadwal || '').replace(/,/g, ', '),
    lampiran: s.lontara_lampiran,
  });
  const [ltx, setLtx] = useState({ maks_foto: s.lontara_maks_foto, update: s.lontara_update, update_tiap: s.lontara_update_tiap });
  const [g, setG] = useState({
    kop_pesan: s.kop_pesan,
    maks_item: s.maks_item || 8,
    jam_tenang_aktif: s.jam_tenang_aktif,
    jam_tenang_mulai: s.jam_tenang_mulai || '21:00',
    jam_tenang_selesai: s.jam_tenang_selesai || '06:00',
    notif_internal: s.notif_internal,
    ai_aktif: s.ai_aktif,
    ai_model: s.ai_model || 'gemini-2.5-flash',
  });
  const [aiKey, setAiKey] = useState('');
  const [saving, setSaving] = useState(false);

  const simpan = async () => {
    if (g.ai_aktif && !data.ai_key_tersimpan && !aiKey.trim()) return notify('Isi kunci API Gemini untuk mengaktifkan AI', 'error');
    const payload: AsistenConfigPayload = {
      ...g,
      maks_item: Number(g.maks_item),
      srikandi_interval: Number(sk.interval),
      srikandi_mode: sk.mode,
      srikandi_kirim_tiap: Number(sk.kirim_tiap),
      srikandi_lampiran: sk.lampiran,
      lontara_interval: Number(lt.interval),
      lontara_mode: lt.mode,
      lontara_kirim_tiap: Number(lt.kirim_tiap),
      lontara_lampiran: lt.lampiran,
      lontara_maks_foto: Number(ltx.maks_foto),
      lontara_update: ltx.update,
      lontara_update_tiap: Number(ltx.update_tiap),
      ...(sk.mode === 'jadwal' ? { srikandi_jadwal: sk.jadwal } : {}),
      ...(lt.mode === 'jadwal' ? { lontara_jadwal: lt.jadwal } : {}),
      ...(aiKey.trim() ? { ai_key: aiKey.trim() } : {}),
    };
    setSaving(true);
    try {
      await asistenApi.saveConfig(payload);
      setAiKey('');
      notify('Pengaturan pengiriman tersimpan');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const hapusKunci = async () => {
    try {
      await asistenApi.saveConfig({ ai_key: '', ai_aktif: false });
      setG({ ...g, ai_aktif: false });
      notify('Kunci AI dihapus');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <SumberCard
          title="Surat masuk Srikandi"
          hintInterval="1–120 menit. 1–5 menit untuk kabar secepatnya."
          f={sk}
          onChange={setSk}
          berikutnya={data.kirim_berikutnya?.srikandi ?? null}
          lampiranLabel="Lampirkan berkas surat (PDF)"
          lampiranHint="PDF naskah dikirim sebagai dokumen di bawah pesan. Naskah bersifat Rahasia/Terbatas tidak pernah dilampirkan."
        />
        <SumberCard
          title="Aduan Lontara+"
          hintInterval="1–120 menit. Hanya daftar tugas yang dibaca tiap kali, jadi ringan."
          f={lt}
          onChange={setLt}
          berikutnya={data.kirim_berikutnya?.lontara ?? null}
          lampiranLabel="Lampirkan foto aduan"
          lampiranHint="Foto laporan warga (untuk aduan baru) dan foto yang baru ditambahkan petugas (untuk pembaruan)."
        >
          {lt.lampiran && (
            <Field label="Maks. foto per kabar" hint="1–5 foto.">
              <input type="number" min={1} max={5} className={inputClass} value={ltx.maks_foto} onChange={(e) => setLtx({ ...ltx, maks_foto: Number(e.target.value) })} />
            </Field>
          )}
          <Toggle
            boxed
            checked={ltx.update}
            onChange={(v) => setLtx({ ...ltx, update: v })}
            label="Kabarkan pembaruan laporan"
            hint="Saat ada balasan petugas, status berubah, atau foto baru pada aduan yang sedang ditangani kecamatan."
          />
          {ltx.update && (
            <Field label="Cek pembaruan tiap (menit)" hint="2–240 menit. Membuka halaman tiap aduan, jadi jangan terlalu sering (bawaan 10).">
              <input type="number" min={2} max={240} className={inputClass} value={ltx.update_tiap} onChange={(e) => setLtx({ ...ltx, update_tiap: Number(e.target.value) })} />
            </Field>
          )}
        </SumberCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="space-y-4 p-5">
          <SectionTitle title="Umum" hint="Berlaku untuk kedua sumber." />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kop pesan" hint="Isian {kop} di template.">
              <input className={inputClass} value={g.kop_pesan} maxLength={120} onChange={(e) => setG({ ...g, kop_pesan: e.target.value })} />
            </Field>
            <Field label="Maks. item per pesan gabungan" hint="Sisanya diringkas “…dan N lainnya”.">
              <input type="number" min={1} max={20} className={inputClass} value={g.maks_item} onChange={(e) => setG({ ...g, maks_item: Number(e.target.value) })} />
            </Field>
          </div>
          <Toggle
            boxed
            checked={g.jam_tenang_aktif}
            onChange={(v) => setG({ ...g, jam_tenang_aktif: v })}
            label="Jam tenang"
            hint="Kabar di jam ini ditahan lalu dikirim saat jam tenang berakhir."
          />
          {g.jam_tenang_aktif && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mulai (WITA)">
                <input type="time" className={inputClass} value={g.jam_tenang_mulai} onChange={(e) => setG({ ...g, jam_tenang_mulai: e.target.value })} />
              </Field>
              <Field label="Selesai (WITA)">
                <input type="time" className={inputClass} value={g.jam_tenang_selesai} onChange={(e) => setG({ ...g, jam_tenang_selesai: e.target.value })} />
              </Field>
            </div>
          )}
          <Toggle
            boxed
            checked={g.notif_internal}
            onChange={(v) => setG({ ...g, notif_internal: v })}
            label="Juga tampilkan di lonceng notifikasi SILITA"
            hint="Surat Srikandi → peran Admin Surat; aduan Lontara+ → peran Atasan."
          />
        </Card>

        <Card className="space-y-4 p-5">
          <SectionTitle title="Ringkasan AI (opsional)" hint="Isian {ringkasan_ai} pada pesan gabungan." />
          <Toggle
            boxed
            checked={g.ai_aktif}
            onChange={(v) => setG({ ...g, ai_aktif: v })}
            label="Tambahkan 1–2 kalimat ringkasan dari Gemini"
            hint="Hanya judul/perihal & asal yang dikirim ke AI. Naskah Rahasia/Terbatas dan data pelapor tidak pernah dikirim. Bila AI gagal, pesan tetap terkirim."
          />
          {g.ai_aktif && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kunci API Gemini" hint={data.ai_key_tersimpan ? 'Tersimpan terenkripsi. Kosongkan bila tidak diganti.' : 'Buat di aistudio.google.com › Get API key.'}>
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="off"
                  placeholder={data.ai_key_tersimpan ? '••••••••' : 'AIza…'}
                  value={aiKey}
                  onChange={(e) => setAiKey(e.target.value)}
                />
              </Field>
              <Field label="Model">
                <input className={inputClass} value={g.ai_model} onChange={(e) => setG({ ...g, ai_model: e.target.value })} />
              </Field>
            </div>
          )}
          {data.ai_key_tersimpan && (
            <button type="button" className="cursor-pointer text-xs text-red-600 underline dark:text-red-300" onClick={hapusKunci}>
              Hapus kunci AI tersimpan
            </button>
          )}
          {g.ai_aktif && (
            <Callout tone="warning">
              Tingkat gratis Gemini dapat memakai data kiriman untuk pengembangan layanan Google. Bila keberatan, biarkan AI
              nonaktif; ringkasan aturan lokal sudah mengurutkan yang mendesak dan merekap per kelurahan.
            </Callout>
          )}
        </Card>
      </div>

      <div className="flex flex-col items-stretch gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)]/95 p-3 shadow-[var(--shadow-card)] backdrop-blur sm:flex-row sm:items-center sm:justify-between md:sticky md:bottom-4 md:z-10">
        <p className="text-xs text-[var(--color-text-secondary)]">Perubahan berlaku mulai pemeriksaan berikutnya (paling lama 1 menit).</p>
        <PrimaryButton onClick={simpan} disabled={saving}>
          {saving ? 'Menyimpan…' : 'Simpan pengaturan pengiriman'}
        </PrimaryButton>
      </div>
    </div>
  );
}
