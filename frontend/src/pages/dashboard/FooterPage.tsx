import { type FormEvent } from 'react';
import { settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import PageLinkSelect from '../../components/PageLinkSelect';
import SaveBar from '../../components/SaveBar';
import { Card, Field, Loading, SecondaryButton, inputClass } from '../../components/ui';
import type { FooterLink, FooterSetting } from '../../types';

const EMPTY: FooterSetting = {
  about_text: '',
  social: { facebook: '', instagram: '', tiktok: '', youtube: '' },
  quick_links: [],
  service_links: [],
  copyright_text: '',
};

/** Editor daftar tautan (Tautan Cepat / Layanan) dengan tambah & hapus baris. */
function LinkListEditor({
  title,
  hint,
  links,
  onChange,
}: {
  title: string;
  hint?: string;
  links: FooterLink[];
  onChange: (links: FooterLink[]) => void;
}) {
  const update = (i: number, patch: Partial<FooterLink>) =>
    onChange(links.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(links.filter((_, idx) => idx !== i));
  const add = () => onChange([...links, { label: '', href: '' }]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">{title}</p>
          {hint && <p className="text-xs text-[var(--color-text-secondary)]">{hint}</p>}
        </div>
        <SecondaryButton type="button" onClick={add}>
          + Tambah
        </SecondaryButton>
      </div>
      <div className="space-y-4">
        {links.map((l, i) => (
          <div key={i} className="flex gap-3 items-start rounded-xl border border-[var(--color-border)] p-3">
            <div className="flex-1 space-y-3">
              <input
                className={inputClass}
                placeholder="Label (mis. Layanan KTP)"
                value={l.label}
                onChange={(e) => update(i, { label: e.target.value })}
              />
              <PageLinkSelect
                label="Tujuan"
                value={l.href}
                onChange={(href) => update(i, { href })}
              />
            </div>
            <button
              type="button"
              onClick={() => remove(i)}
              className="text-red-600 dark:text-red-300 text-sm hover:underline cursor-pointer flex-shrink-0 mt-1"
            >
              Hapus
            </button>
          </div>
        ))}
        {links.length === 0 && (
          <p className="text-xs text-[var(--color-text-secondary)] italic">Belum ada tautan.</p>
        )}
      </div>
    </div>
  );
}

/** Kelola konten Footer website publik: tentang, sosial media, tautan cepat, tautan layanan. */
export default function FooterPage() {
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<FooterSetting>({
    load: () => settingsApi.getFooter(),
    save: (v, since) => settingsApi.saveFooter(v, since),
    fallback: EMPTY,
    notify: showToast,
    label: 'konten footer',
  });
  const form = doc.value;
  const setForm = doc.setValue;
  useUnsavedChanges(doc.dirty);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (await doc.persist()) showToast('Konten footer berhasil disimpan');
  };

  if (doc.loading) return <Loading />;

  return (
    <div className="space-y-5 max-w-3xl">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Footer</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Konten bagian bawah (footer) di setiap halaman website publik. Alamat, WhatsApp, email,
          dan jam pelayanan pada kolom Kontak footer mengikuti menu <b>Kontak</b> secara otomatis.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Tentang</h2>
          <Field label="Deskripsi singkat">
            <textarea
              className={`${inputClass} min-h-24`}
              value={form.about_text}
              onChange={(e) => setForm((f) => ({ ...f, about_text: e.target.value }))}
            />
          </Field>
        </Card>

        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Media Sosial</h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Kosongkan bila belum punya akun — ikon tidak akan ditampilkan. WhatsApp otomatis mengikuti menu Kontak.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Facebook">
              <input
                className={inputClass}
                value={form.social.facebook}
                onChange={(e) => setForm((f) => ({ ...f, social: { ...f.social, facebook: e.target.value } }))}
                placeholder="https://facebook.com/…"
              />
            </Field>
            <Field label="Instagram">
              <input
                className={inputClass}
                value={form.social.instagram}
                onChange={(e) => setForm((f) => ({ ...f, social: { ...f.social, instagram: e.target.value } }))}
                placeholder="https://instagram.com/…"
              />
            </Field>
            <Field label="TikTok">
              <input
                className={inputClass}
                value={form.social.tiktok}
                onChange={(e) => setForm((f) => ({ ...f, social: { ...f.social, tiktok: e.target.value } }))}
                placeholder="https://tiktok.com/@…"
              />
            </Field>
            <Field label="YouTube">
              <input
                className={inputClass}
                value={form.social.youtube}
                onChange={(e) => setForm((f) => ({ ...f, social: { ...f.social, youtube: e.target.value } }))}
                placeholder="https://youtube.com/…"
              />
            </Field>
          </div>
        </Card>

        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Tautan</h2>
          <LinkListEditor
            title="Tautan Cepat"
            links={form.quick_links}
            onChange={(quick_links) => setForm((f) => ({ ...f, quick_links }))}
          />
          <div className="border-t border-[var(--color-border)] pt-5">
            <LinkListEditor
              title="Layanan"
              hint="mis. arahkan ke /layanan#slug-layanan"
              links={form.service_links}
              onChange={(service_links) => setForm((f) => ({ ...f, service_links }))}
            />
          </div>
        </Card>

        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Hak Cipta</h2>
          <Field label="Teks hak cipta">
            <input
              className={inputClass}
              value={form.copyright_text}
              onChange={(e) => setForm((f) => ({ ...f, copyright_text: e.target.value }))}
              placeholder="© 2026 Pemerintah Kota Makassar. Hak Cipta Dilindungi."
            />
          </Field>
        </Card>

        <SaveBar
          saving={doc.saving}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Semua Perubahan"
        />
      </form>
    </div>
  );
}
