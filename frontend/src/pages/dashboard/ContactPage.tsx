import { type FormEvent } from 'react';
import { settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import PageHeader from '../../components/PageHeader';
import SaveBar from '../../components/SaveBar';
import { Card, Field, Loading, SecondaryButton, inputClass } from '../../components/ui';
import type { KontakSetting } from '../../types';

const emptyKontak: KontakSetting = {
  address: '',
  phone: '',
  whatsapp_number: '',
  whatsapp_display: '',
  email: '',
  office_hours: [
    { day: 'Senin - Kamis', hours: '08.00 - 16.00 WITA' },
    { day: 'Jumat', hours: '08.00 - 16.30 WITA' },
    { day: 'Sabtu - Minggu', hours: 'Tutup' },
  ],
  monitoring_url: '',
  hero_image: '',
};

/** Kelola informasi kontak (halaman Kontak website publik) */
export default function ContactPage() {
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<KontakSetting>({
    load: () => settingsApi.getKontak(),
    save: (v, since) => settingsApi.saveKontak(v, since),
    fallback: emptyKontak,
    // Data lama bisa saja belum punya field yang ditambahkan belakangan
    // (mis. hero_image); lengkapi agar form tidak menampilkan `undefined`.
    normalize: (raw) => ({ ...emptyKontak, ...raw }),
    notify: showToast,
    label: 'data kontak',
  });
  const form = doc.value;
  const setForm = doc.setValue;
  useUnsavedChanges(doc.dirty);

  const set = (key: keyof KontakSetting, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const setHour = (idx: number, key: 'day' | 'hours', value: string) =>
    setForm((f) => ({
      ...f,
      office_hours: f.office_hours.map((h, i) => (i === idx ? { ...h, [key]: value } : h)),
    }));

  const addHour = () =>
    setForm((f) => ({ ...f, office_hours: [...f.office_hours, { day: '', hours: '' }] }));

  const removeHour = (idx: number) =>
    setForm((f) => ({ ...f, office_hours: f.office_hours.filter((_, i) => i !== idx) }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload: KontakSetting = {
      ...form,
      office_hours: form.office_hours.filter((h) => h.day.trim() !== ''),
    };
    if (await doc.persist(payload)) showToast('Informasi kontak disimpan');
  };

  if (doc.loading) return <Loading />;

  return (
    <div className="space-y-5 max-w-3xl">
      {toast}
      <PageHeader
        title="Kontak"
        description="Alamat, kanal komunikasi, dan jam pelayanan kantor kecamatan."
        hero={{
          pageName: 'Kontak',
          value: form.hero_image ?? '',
          onChange: (url) => set('hero_image', url),
        }}
      />

      <form onSubmit={onSubmit} className="space-y-5">
        <Card className="p-6 space-y-5">
          <Field label="Alamat kantor">
            <textarea
              className={`${inputClass} min-h-20`}
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                value={form.email}
                onChange={(e) => set('email', e.target.value)}
              />
            </Field>
            <Field label="Telepon kantor">
              <input
                className={inputClass}
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                placeholder="(0411) …"
              />
            </Field>
            <Field label="Nomor WhatsApp" hint="Format internasional tanpa tanda + (mis. 628218869097)">
              <input
                className={inputClass}
                value={form.whatsapp_number}
                onChange={(e) => set('whatsapp_number', e.target.value)}
              />
            </Field>
            <Field label="Tampilan nomor WhatsApp">
              <input
                className={inputClass}
                value={form.whatsapp_display}
                onChange={(e) => set('whatsapp_display', e.target.value)}
                placeholder="+62 821-8869-097"
              />
            </Field>
          </div>
          <Field label="URL portal pemantauan pelayanan" hint="Opsional.">
            <input
              className={inputClass}
              type="url"
              value={form.monitoring_url}
              onChange={(e) => set('monitoring_url', e.target.value)}
            />
          </Field>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[var(--color-text-primary)]">Jam Pelayanan</h2>
            <SecondaryButton type="button" onClick={addHour}>
              + Tambah Baris
            </SecondaryButton>
          </div>
          <div className="space-y-3">
            {form.office_hours.map((h, i) => (
              <div key={i} className="flex gap-3 items-center">
                <input
                  className={`${inputClass} flex-1`}
                  value={h.day}
                  onChange={(e) => setHour(i, 'day', e.target.value)}
                  placeholder="Hari (mis. Senin - Kamis)"
                />
                <input
                  className={`${inputClass} flex-1`}
                  value={h.hours}
                  onChange={(e) => setHour(i, 'hours', e.target.value)}
                  placeholder="Jam (mis. 08.00 - 16.00 WITA)"
                />
                <button
                  type="button"
                  onClick={() => removeHour(i)}
                  className="text-red-600 dark:text-red-300 text-sm font-medium hover:underline cursor-pointer shrink-0"
                >
                  Hapus
                </button>
              </div>
            ))}
          </div>
        </Card>

        <SaveBar
          saving={doc.saving}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Kontak"
        />
      </form>
    </div>
  );
}
