import type { FormEvent } from 'react';
import { settingsApi } from '../lib/api';
import {
  DEFAULT_BANK_SAMPAH_SETTING,
  groupBankSampah,
  normalizeBankSampah,
  normalizeBankSampahSetting,
} from '../lib/bankSampah';
import { loadBankSampahDoc } from '../lib/bankSampahApi';
import { useToast } from '../hooks/useToast';
import { useSettingDoc } from '../hooks/useSettingDoc';
import BankSampahField from './BankSampahField';
import SaveBar from './SaveBar';
import { Card, Field, inputClass } from './ui';
import type { BankSampahSetting } from '../types';

/**
 * Kartu pengelola direktori Bank Sampah Unit (BSU) — submenu Berita → Bank
 * Sampah.
 *
 * Menyunting setting `bank_sampah` secara utuh dan mandiri. Sebelumnya bagian
 * ini menumpang pada kartu Pemilahan Sampah; dipisah karena daftarnya (59
 * titik, 8 kelurahan) berubah jauh lebih sering daripada panduannya, sedangkan
 * satu penyimpanan menimpa seluruh dokumen JSON — artinya menyunting direktori
 * berisiko menghapus suntingan panduan admin lain, dan sebaliknya.
 */
export default function BankSampahCard() {
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<BankSampahSetting>({
    load: loadBankSampahDoc,
    save: (v, since) => settingsApi.saveBankSampah(v, since),
    fallback: DEFAULT_BANK_SAMPAH_SETTING,
    // `site_settings.value` menerima JSON bebas, jadi `null`/field hilang bisa
    // masuk lewat penyuntingan langsung di basis data. Dinormalisasi sekali di
    // sini agar seluruh komponen di bawah boleh berasumsi datanya utuh.
    normalize: normalizeBankSampahSetting,
    notify: showToast,
    label: 'direktori Bank Sampah',
  });
  const data = doc.value;

  const set = <K extends keyof BankSampahSetting>(key: K, value: BankSampahSetting[K]) =>
    doc.setValue((d) => ({ ...d, [key]: value }));

  // Peringatan isi — tidak memblokir penyimpanan, hanya menandai daftar yang
  // kemungkinan besar belum selesai disunting.
  const warnings: string[] = [];
  const emptyGroups = groupBankSampah(data.units).filter((g) => g.slug === '');
  if (emptyGroups.length) {
    warnings.push(
      `${emptyGroups[0].units.length} titik belum berkelurahan dan tidak akan tampil dikelompokkan di website.`,
    );
  }
  if (data.units.length === 0) {
    warnings.push('Daftar kosong — bagian direktori akan disembunyikan dari halaman Berita.');
  }

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    // Titik tanpa nama tidak berguna di website maupun di CMS — dibuang saat
    // simpan, bukan saat mengetik, agar baris baru yang masih kosong tidak
    // lenyap di tengah penyuntingan.
    const payload: BankSampahSetting = { ...data, units: normalizeBankSampah(data.units) };
    if (await doc.persist(payload)) showToast('Direktori Bank Sampah disimpan');
  };

  return (
    <Card className="p-6 space-y-4">
      {toast}

      <p className="text-sm text-[var(--color-text-secondary)]">
        Isi bawaan disusun dari Daftar Bank Sampah Unit (BSU) 2026 Kecamatan Tamalanrea —
        silakan sesuaikan bila ada pembaruan.
      </p>

      <form onSubmit={onSave} className="space-y-5">
        <Field label="Judul bagian" hint="Tampil sebagai judul sub-bagian di halaman Berita.">
          <input
            className={inputClass}
            value={data.title}
            onChange={(e) => set('title', e.target.value)}
          />
        </Field>

        <Field label="Pengantar">
          <textarea
            className={`${inputClass} min-h-20`}
            value={data.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>

        <BankSampahField
          value={data.units}
          onChange={(units) => set('units', units)}
          hint="Buka satu kelurahan untuk menambah, menyunting, mengurutkan, atau menghapus titiknya. Alamat, pengelola, kontak, dan koordinat bersifat opsional — yang kosong tidak ditampilkan di website. Bila seluruh titik dihapus, bagian ini otomatis hilang dari halaman Berita."
        />

        <SaveBar
          saving={doc.saving}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          warnings={warnings}
          label="Simpan Direktori Bank Sampah"
        />
      </form>
    </Card>
  );
}
