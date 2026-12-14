import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { settingsApi } from '../lib/api';
import { DEFAULT_PEMILAHAN_SAMPAH } from '../lib/pemilahanSampah';
import { useToast } from '../hooks/useToast';
import { useSettingDoc } from '../hooks/useSettingDoc';
import DokumenLampiranField from './DokumenLampiranField';
import StringListEditor from './StringListEditor';
import SaveBar from './SaveBar';
import { Card, Field, inputClass } from './ui';
import type { JenisSampah, PemilahanSampahSetting } from '../types';

/**
 * Kartu pengelola panduan Gerakan Pemilahan Sampah pada dashboard Berita.
 *
 * Isinya mengikuti Instruksi Wali Kota Makassar Nomor 1 & 3 Tahun 2026.
 * Seluruh teks dapat disunting admin — termasuk tenggat, penjelasan tiap jenis
 * sampah, kewajiban, sanksi, dasar hukum, dan lampiran PDF-nya.
 *
 * Catatan: `key` tiap jenis sampah tidak dapat diubah dari CMS karena dipakai
 * website publik untuk memilih warna & ikon. Yang bisa disunting adalah label
 * dan seluruh teksnya.
 *
 * Direktori Bank Sampah TIDAK lagi disunting di sini — lihat BankSampahCard
 * (submenu Berita → Bank Sampah). Field warisannya sengaja tidak ikut ditulis
 * saat menyimpan, agar dokumen ini menyusut dengan sendirinya setelah migrasi.
 */
export default function PemilahanSampahCard() {
  const [uploading, setUploading] = useState(false);
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<PemilahanSampahSetting>({
    load: () => settingsApi.getPemilahanSampah(),
    save: (v, since) => settingsApi.savePemilahanSampah(v, since),
    fallback: DEFAULT_PEMILAHAN_SAMPAH,
    // Larik dinormalisasi sekali di sini agar seluruh komponen boleh berasumsi
    // nilainya selalu array. `site_settings.value` menerima JSON bebas, jadi
    // `null` bisa menimpa bawaan lewat spread dan membuat `.map()` melempar
    // error — yang berarti admin terkunci dari halaman ini.
    normalize: (v: PemilahanSampahSetting) => ({
      ...DEFAULT_PEMILAHAN_SAMPAH,
      ...v,
      jenis: (v?.jenis ?? DEFAULT_PEMILAHAN_SAMPAH.jenis).map((j) => ({
        ...j,
        examples: j?.examples ?? [],
      })),
      kewajiban: v?.kewajiban ?? DEFAULT_PEMILAHAN_SAMPAH.kewajiban,
      dasar_hukum: v?.dasar_hukum ?? DEFAULT_PEMILAHAN_SAMPAH.dasar_hukum,
      dokumen: (v?.dokumen ?? []).map((d) => ({ label: d?.label ?? '', url: d?.url ?? '' })),
    }),
    notify: showToast,
    label: 'panduan Pemilahan Sampah',
  });
  const data = doc.value;
  const setData = doc.setValue;

  const set = <K extends keyof PemilahanSampahSetting>(
    key: K,
    value: PemilahanSampahSetting[K],
  ) => setData((d) => ({ ...d, [key]: value }));

  const setJenis = (i: number, patch: Partial<JenisSampah>) =>
    setData((d) => ({
      ...d,
      jenis: d.jenis.map((j, idx) => (idx === i ? { ...j, ...patch } : j)),
    }));

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    // Field disebutkan satu per satu, BUKAN `...data`, supaya field warisan
    // `bank_sampah*` ikut terbuang saat menyimpan. Direktori kini punya setting
    // sendiri; menyisakan salinan usang di dokumen ini hanya akan membingungkan
    // pembaca berikutnya dan berisiko dipakai ulang tanpa sengaja.
    const payload: PemilahanSampahSetting = {
      title: data.title,
      description: data.description,
      deadline_badge: data.deadline_badge,
      deadline_text: data.deadline_text,
      kewajiban_title: data.kewajiban_title,
      sanksi_title: data.sanksi_title,
      sanksi_text: data.sanksi_text,
      kewajiban: data.kewajiban.map((s) => s.trim()).filter(Boolean),
      dasar_hukum: data.dasar_hukum.map((s) => s.trim()).filter(Boolean),
      // Lampiran tanpa berkas tidak berguna di website — dibuang saat simpan.
      dokumen: data.dokumen.filter((d) => (d.url ?? '').trim() !== ''),
      jenis: data.jenis.map((j) => ({
        ...j,
        examples: j.examples.map((s) => s.trim()).filter(Boolean),
      })),
    };
    if (await doc.persist(payload)) showToast('Panduan Pemilahan Sampah disimpan');
  };

  return (
    <Card className="p-6 space-y-4">
      {toast}

      <p className="text-sm text-[var(--color-text-secondary)]">
        Isi bawaan disusun dari Instruksi Wali Kota Makassar Nomor 1 &amp; 3 Tahun 2026 —
        silakan sesuaikan bila ada pembaruan.
      </p>

      <form onSubmit={onSave} className="space-y-5">
        <Field label="Judul bagian">
          <input
            className={inputClass}
            value={data.title}
            onChange={(e) => set('title', e.target.value)}
          />
        </Field>

        <Field label="Deskripsi">
          <textarea
            className={`${inputClass} min-h-20`}
            value={data.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>

        {/* --- Sorotan tenggat --- */}
        <div className="rounded-xl border border-amber-200 dark:border-amber-400/25 bg-amber-50/60 p-4 space-y-3">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">Sorotan tenggat</p>
          <Field label="Label tenggat" hint="Tampil sebagai lencana, mis. “Mulai 1 Agustus 2026”.">
            <input
              className={inputClass}
              value={data.deadline_badge}
              onChange={(e) => set('deadline_badge', e.target.value)}
            />
          </Field>
          <Field label="Keterangan tenggat">
            <textarea
              className={`${inputClass} min-h-20`}
              value={data.deadline_text}
              onChange={(e) => set('deadline_text', e.target.value)}
            />
          </Field>
        </div>

        {/* --- Empat jenis sampah --- */}
        <div className="space-y-3">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">Jenis sampah</p>
          {data.jenis.map((j, i) => (
            <div
              key={j.key}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-bold uppercase text-[var(--color-text-secondary)]">
                  {j.key}
                </span>
                <input
                  className={`${inputClass} flex-1`}
                  value={j.label}
                  onChange={(e) => setJenis(i, { label: e.target.value })}
                  placeholder="Nama jenis sampah"
                />
              </div>

              <Field label="Penjelasan">
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={j.description}
                  onChange={(e) => setJenis(i, { description: e.target.value })}
                />
              </Field>

              <StringListEditor
                label="Contoh"
                value={j.examples}
                onChange={(examples) => setJenis(i, { examples })}
                addLabel="Tambah contoh"
                placeholder="mis. Sisa makanan"
              />

              <Field label="Cara pengolahan">
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={j.handling}
                  onChange={(e) => setJenis(i, { handling: e.target.value })}
                />
              </Field>
            </div>
          ))}
        </div>

        {/* --- Kewajiban --- */}
        <Field label="Judul bagian kewajiban">
          <input
            className={inputClass}
            value={data.kewajiban_title}
            onChange={(e) => set('kewajiban_title', e.target.value)}
          />
        </Field>
        <StringListEditor
          label="Butir kewajiban"
          value={data.kewajiban}
          onChange={(v) => set('kewajiban', v)}
          numbered
          multiline
          addLabel="Tambah kewajiban"
          hint="Gunakan ↑ ↓ untuk mengatur urutan."
        />

        {/* --- Sanksi --- */}
        <Field label="Judul bagian sanksi">
          <input
            className={inputClass}
            value={data.sanksi_title}
            onChange={(e) => set('sanksi_title', e.target.value)}
          />
        </Field>
        <Field label="Keterangan sanksi">
          <textarea
            className={`${inputClass} min-h-24`}
            value={data.sanksi_text}
            onChange={(e) => set('sanksi_text', e.target.value)}
          />
        </Field>

        {/* --- Dasar hukum --- */}
        <StringListEditor
          label="Dasar hukum"
          value={data.dasar_hukum}
          onChange={(v) => set('dasar_hukum', v)}
          numbered
          multiline
          addLabel="Tambah dasar hukum"
        />

        {/* --- Direktori bank sampah: pindah ke submenu tersendiri --- */}
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-400/25 bg-emerald-50/50 p-4">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Direktori bank sampah</p>
          <p className="mt-1 text-sm text-emerald-900/80">
            Daftar titik Bank Sampah Unit kini dikelola pada submenu tersendiri:{' '}
            <Link
              to="/dashboard/berita/bank-sampah"
              className="font-semibold underline underline-offset-2"
            >
              Berita → Bank Sampah
            </Link>
            . Letaknya di halaman publik tidak berubah — tetap di dalam bagian Pemilahan Sampah.
          </p>
        </div>

        {/* --- Lampiran PDF --- */}
        <DokumenLampiranField
          label="Lampiran dokumen"
          value={data.dokumen}
          onChange={(v) => set('dokumen', v)}
          onBusyChange={setUploading}
          onError={(m) => showToast(m, 'error')}
          hint="Unggah PDF Instruksi Wali Kota di sini. Lampiran tanpa berkas otomatis diabaikan saat disimpan."
        />

        <SaveBar
          saving={doc.saving || uploading}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Panduan Pemilahan Sampah"
        />
      </form>
    </Card>
  );
}
