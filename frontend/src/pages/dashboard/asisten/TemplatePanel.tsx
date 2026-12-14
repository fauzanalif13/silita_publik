// Tab Template — ubah isi pesan WhatsApp per jenis kabar, dengan pratinjau langsung.
import { useEffect, useRef, useState } from 'react';
import { Badge, Card, PrimaryButton, SecondaryButton, inputClass } from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import type { AsistenOverview, BentukPratinjau } from '../../../types';
import { Callout, SectionTitle, WAText } from './shared';
import { pesanGalat } from './util';

interface TplDef {
  key: string;
  label: string;
  sumber: 'srikandi' | 'lontara';
  bentuk: BentukPratinjau;
  hint: string;
}

const TEMPLATES: TplDef[] = [
  { key: 'srikandi_satuan', label: 'Srikandi · satu surat', sumber: 'srikandi', bentuk: 'satuan', hint: 'Dipakai pada cara kirim Langsung.' },
  { key: 'srikandi_gabungan', label: 'Srikandi · rekap', sumber: 'srikandi', bentuk: 'gabungan', hint: 'Pesan gabungan (Berkala/Jam tertentu, atau saat kabar menumpuk). {daftar} diisi dari template baris.' },
  { key: 'srikandi_baris', label: 'Srikandi · baris rekap', sumber: 'srikandi', bentuk: 'gabungan', hint: 'Satu surat di dalam {daftar} pesan rekap.' },
  { key: 'lontara_baru', label: 'Lontara+ · aduan baru', sumber: 'lontara', bentuk: 'satuan', hint: 'Aduan yang baru ditugaskan ke kecamatan.' },
  { key: 'lontara_update', label: 'Lontara+ · pembaruan', sumber: 'lontara', bentuk: 'update', hint: 'Ada balasan petugas, status berubah, atau foto baru.' },
  { key: 'lontara_gabungan', label: 'Lontara+ · rekap', sumber: 'lontara', bentuk: 'gabungan', hint: 'Pesan gabungan aduan baru & pembaruan.' },
  { key: 'lontara_baris_baru', label: 'Lontara+ · baris aduan baru', sumber: 'lontara', bentuk: 'gabungan', hint: 'Satu aduan baru di dalam {daftar}.' },
  { key: 'lontara_baris_update', label: 'Lontara+ · baris pembaruan', sumber: 'lontara', bentuk: 'gabungan', hint: 'Satu pembaruan di dalam {daftar}.' },
];

const ISIAN_KET: Record<string, string> = {
  kop: 'Kop pesan',
  waktu: 'Waktu kirim (WITA)',
  tanda: '❗ bila mendesak',
  hal: 'Perihal',
  asal: 'Instansi pengirim (dirapikan)',
  pengirim: 'Nama pengirim',
  nomor: 'Nomor naskah',
  tanggal: 'Tanggal',
  jenis: 'Jenis (ditebak dari perihal)',
  sifat: 'Sifat naskah',
  urgensi: 'Urgensi',
  tautan: 'Tautan',
  ringkasan_ai: 'Ringkasan AI (bila aktif)',
  jumlah: 'Jumlah item',
  jumlah_mendesak: 'Jumlah mendesak',
  keterangan_mendesak: '“ (2 mendesak)”',
  daftar: 'Daftar item (dari template baris)',
  sisa: '“…dan N lainnya”',
  no: 'Nomor urut',
  id: 'Nomor tiket',
  judul: 'Judul aduan',
  kategori: 'Kategori aduan',
  status: 'Status sekarang',
  status_lama: 'Status sebelumnya',
  status_berubah: '“Lama → Baru”',
  kelurahan: 'Kelurahan',
  kecamatan: 'Kecamatan',
  prioritas: 'Prioritas tugas',
  tag: 'Tag tugas',
  peta: 'Tautan Google Maps lokasi',
  isi: 'Isi laporan warga (hati-hati: bisa memuat data pribadi)',
  balasan: 'Balasan terbaru + nama petugas',
  pembalas: 'Nama petugas yang membalas',
  isi_balasan: 'Isi balasan saja',
  jumlah_foto: '“N foto terlampir.”',
  jumlah_baru: 'Jumlah aduan baru',
  jumlah_update: 'Jumlah pembaruan',
  rincian: '“2 aduan baru, 1 pembaruan”',
  rekap_kelurahan: 'Rekap per kelurahan',
};

export default function TemplatePanel({
  data,
  notify,
  onChanged,
}: {
  data: AsistenOverview;
  notify: (m: string, t?: 'success' | 'error') => void;
  onChanged: () => void;
}) {
  const [aktif, setAktif] = useState(TEMPLATES[0].key);
  const [draf, setDraf] = useState<Record<string, string>>(() => ({ ...data.template }));
  const [preview, setPreview] = useState<{ teks: string; contoh: boolean; lampiran: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const def = TEMPLATES.find((t) => t.key === aktif) ?? TEMPLATES[0];
  const nilai = draf[aktif] ?? '';
  const bawaan = data.template_bawaan?.[aktif] ?? '';
  const isian = data.template_isian?.[aktif] ?? [];
  const berubah = TEMPLATES.filter((t) => (draf[t.key] ?? '') !== (data.template?.[t.key] ?? ''));
  const unknown = [...new Set([...nilai.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]))].filter((k) => !isian.includes(k));

  // Pratinjau memakai draf (ditunda 400 ms setelah mengetik).
  useEffect(() => {
    let alive = true;
    const id = window.setTimeout(() => {
      asistenApi
        .pratinjau(def.sumber, def.bentuk, draf)
        .then((res) => alive && setPreview(res.data ?? null))
        .catch((e) => alive && setPreview({ teks: pesanGalat(e), contoh: true, lampiran: '' }));
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [def.sumber, def.bentuk, draf]);

  const sisip = (k: string) => {
    const el = ta.current;
    const token = `{${k}}`;
    if (!el) return setDraf({ ...draf, [aktif]: nilai + token });
    const a = el.selectionStart ?? nilai.length;
    const b = el.selectionEnd ?? nilai.length;
    const next = nilai.slice(0, a) + token + nilai.slice(b);
    setDraf({ ...draf, [aktif]: next });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + token.length, a + token.length);
    });
  };

  const simpan = async () => {
    if (unknown.length) return notify(`Isian tidak dikenal: {${unknown.join('}, {')}}`, 'error');
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      for (const t of TEMPLATES) payload[t.key] = draf[t.key] === data.template_bawaan[t.key] ? '' : (draf[t.key] ?? '');
      await asistenApi.saveConfig({ template: payload });
      notify('Template tersimpan');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <Card className="space-y-4 p-5">
        <SectionTitle
          title="Template pesan"
          hint="Ubah susunan pesan WhatsApp. Baris yang semua isiannya kosong otomatis dihilangkan. *tebal* dan _miring_ mengikuti format WhatsApp."
        />
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATES.map((t) => {
            const diubah = (draf[t.key] ?? '') !== (data.template_bawaan?.[t.key] ?? '');
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setAktif(t.key)}
                aria-pressed={aktif === t.key}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  aktif === t.key
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                    : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {t.label}
                {diubah && <span className="ml-1">•</span>}
              </button>
            );
          })}
        </div>
        <p className="text-sm text-[var(--color-text-secondary)]">{def.hint}</p>
        <textarea
          ref={ta}
          className={`${inputClass} h-64 font-mono text-[13px] leading-relaxed`}
          value={nilai}
          onChange={(e) => setDraf({ ...draf, [aktif]: e.target.value })}
          spellCheck={false}
          aria-label={`Template ${def.label}`}
        />
        {unknown.length > 0 && (
          <Callout tone="error">
            Isian tidak dikenal: {unknown.map((k) => `{${k}}`).join(', ')}. Pilih dari daftar di bawah.
          </Callout>
        )}
        <div>
          <p className="mb-1.5 text-xs font-medium text-[var(--color-text-secondary)]">Klik untuk menyisipkan isian di posisi kursor:</p>
          <div className="flex flex-wrap gap-1.5">
            {isian.map((k) => (
              <button
                key={k}
                type="button"
                title={ISIAN_KET[k] ?? k}
                onClick={() => sisip(k)}
                className="cursor-pointer rounded-md bg-[var(--color-surface)] px-2 py-0.5 font-mono text-xs text-[var(--color-text-primary)] hover:ring-1 hover:ring-[var(--color-primary)]"
              >
                {`{${k}}`}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton onClick={simpan} disabled={saving || berubah.length === 0}>
            {saving ? 'Menyimpan…' : berubah.length ? `Simpan (${berubah.length} diubah)` : 'Tersimpan'}
          </PrimaryButton>
          <SecondaryButton onClick={() => setDraf({ ...draf, [aktif]: bawaan })} disabled={nilai === bawaan}>
            Kembalikan bawaan
          </SecondaryButton>
          <SecondaryButton onClick={() => setDraf({ ...data.template })} disabled={berubah.length === 0}>
            Batalkan perubahan
          </SecondaryButton>
        </div>
      </Card>

      <Card className="p-5 xl:sticky xl:top-4 xl:self-start">
        <SectionTitle
          title="Pratinjau"
          hint={preview?.contoh ? 'Memakai contoh (belum ada kabar tersimpan).' : 'Memakai kabar terakhir. Tidak mengirim apa pun.'}
          right={<Badge tone="info">{def.label}</Badge>}
        />
        <div className="rounded-2xl bg-[#efeae2] p-3 dark:bg-[#0b141a]">
          {preview ? <WAText text={preview.teks} /> : <p className="text-sm">Memuat…</p>}
          {preview?.lampiran && (
            <div className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-xs text-gray-700 dark:bg-white/10 dark:text-gray-200">📎 {preview.lampiran}</div>
          )}
        </div>
        <details className="mt-3 text-xs text-[var(--color-text-secondary)]">
          <summary className="cursor-pointer">Arti tiap isian</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {isian.map((k) => (
              <div key={k} className="contents">
                <dt className="font-mono">{`{${k}}`}</dt>
                <dd>{ISIAN_KET[k] ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Card>
    </div>
  );
}
