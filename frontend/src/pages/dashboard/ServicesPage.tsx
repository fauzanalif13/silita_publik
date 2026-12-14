import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { servicesApi, settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import PageHeader from '../../components/PageHeader';
import StandarPelayananCard from '../../components/StandarPelayananCard';
import MaklumatCard from '../../components/MaklumatCard';
import KodeEtikCard from '../../components/KodeEtikCard';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Loading,
  Modal,
  PrimaryButton,
  SecondaryButton,
  inputClass,
} from '../../components/ui';
import type { ServiceCategory, ServiceItem, LayananSetting } from '../../types';
import { Icon } from '../../components/icons';

const emptyCategory = {
  group: 'kecamatan' as 'kecamatan' | 'kelurahan',
  title: '',
  description: '',
  icon: 'document',
  order_no: 0,
};

const emptyItem = {
  category_id: 0,
  title: '',
  requirementsText: '',
  notesText: '',
  estimate: '',
  location: '',
  order_no: 0,
};

/** Kelola katalog layanan (kategori + jenis layanan & persyaratan) */
export default function ServicesPage() {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const { toast, showToast } = useToast();

  // Lihat catatan yang sama di NewsListPage: menyimpan lewat `doc.persist`
  // menjaga field lain pada setting `layanan` tetap utuh.
  const heroDoc = useSettingDoc<LayananSetting>({
    load: () => settingsApi.getLayanan(),
    save: (v, since) => settingsApi.saveLayanan(v, since),
    fallback: { hero_image: '' },
    notify: showToast,
    label: 'gambar hero halaman Layanan',
  });

  const saveHero = async (url: string) => {
    if (await heroDoc.persist({ ...heroDoc.value, hero_image: url })) {
      showToast(url ? 'Gambar hero disimpan' : 'Gambar hero dihapus');
    }
  };

  // Modal kategori
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<ServiceCategory | null>(null);
  const [catForm, setCatForm] = useState(emptyCategory);

  // Modal item layanan
  const [itemModal, setItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ServiceItem | null>(null);
  const [itemForm, setItemForm] = useState(emptyItem);

  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    servicesApi
      .list()
      .then((res) => setCategories(res.data ?? []))
      .catch(() => showToast('Gagal memuat katalog layanan', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  // ----- Kategori -----
  const openCreateCat = () => {
    setEditingCat(null);
    setCatForm(emptyCategory);
    setCatModal(true);
  };
  const openEditCat = (c: ServiceCategory) => {
    setEditingCat(c);
    setCatForm({
      group: c.group,
      title: c.title,
      description: c.description,
      icon: c.icon,
      order_no: c.order_no,
    });
    setCatModal(true);
  };
  const submitCat = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingCat) await servicesApi.updateCategory(editingCat.id, catForm);
      else await servicesApi.createCategory(catForm);
      showToast(editingCat ? 'Kategori diperbarui' : 'Kategori dibuat');
      setCatModal(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kategori', 'error');
    } finally {
      setSaving(false);
    }
  };
  const deleteCat = async (c: ServiceCategory) => {
    if (!window.confirm(`Hapus kategori "${c.title}" beserta ${c.items.length} layanan di dalamnya?`))
      return;
    try {
      await servicesApi.removeCategory(c.id);
      showToast('Kategori dihapus');
      load();
    } catch {
      showToast('Gagal menghapus kategori', 'error');
    }
  };

  // ----- Item layanan -----
  const openCreateItem = (categoryId: number) => {
    setEditingItem(null);
    setItemForm({ ...emptyItem, category_id: categoryId });
    setItemModal(true);
  };
  const openEditItem = (item: ServiceItem) => {
    setEditingItem(item);
    setItemForm({
      category_id: item.category_id,
      title: item.title,
      requirementsText: (item.requirements ?? []).join('\n'),
      notesText: (item.notes ?? []).join('\n'),
      estimate: item.estimate ?? '',
      location: item.location ?? '',
      order_no: item.order_no,
    });
    setItemModal(true);
  };
  const submitItem = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const toLines = (t: string) => t.split('\n').map((s) => s.trim()).filter(Boolean);
    const payload = {
      category_id: itemForm.category_id,
      title: itemForm.title,
      requirements: toLines(itemForm.requirementsText),
      notes: toLines(itemForm.notesText),
      estimate: itemForm.estimate,
      location: itemForm.location,
      order_no: itemForm.order_no,
    };
    try {
      if (editingItem) await servicesApi.updateItem(editingItem.id, payload);
      else await servicesApi.createItem(payload);
      showToast(editingItem ? 'Layanan diperbarui' : 'Layanan ditambahkan');
      setItemModal(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan layanan', 'error');
    } finally {
      setSaving(false);
    }
  };
  const deleteItem = async (item: ServiceItem) => {
    if (!window.confirm(`Hapus layanan "${item.title}"?`)) return;
    try {
      await servicesApi.removeItem(item.id);
      showToast('Layanan dihapus');
      load();
    } catch {
      showToast('Gagal menghapus layanan', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {toast}
      <PageHeader
        title="Katalog Layanan"
        description="Jenis layanan, persyaratan, dan estimasi waktu untuk halaman Layanan website publik."
        actions={<PrimaryButton onClick={openCreateCat}>+ Tambah Kategori</PrimaryButton>}
        hero={{
          pageName: 'Layanan',
          value: heroDoc.value.hero_image ?? '',
          onChange: saveHero,
          autoSaved: true, // halaman ini tanpa tombol Simpan — persist seketika
        }}
      />

      {/* Standar Pelayanan & Maklumat Pelayanan (kartu tersendiri) */}
      <StandarPelayananCard />
      <MaklumatCard />
      <KodeEtikCard />

      {loading ? (
        <Card>
          <Loading />
        </Card>
      ) : categories.length === 0 ? (
        <Card>
          <EmptyState title="Belum ada kategori layanan" subtitle="Buat kategori dahulu, lalu tambahkan jenis layanan di dalamnya." />
        </Card>
      ) : (
        <div className="space-y-4">
          {categories.map((c) => (
            <Card key={c.id} className="overflow-hidden">
              <button
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[var(--color-surface)] transition"
                onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                    <Icon
                      name={c.icon === 'identity' ? 'id-card' : c.icon === 'misc' ? 'receipt' : 'file-text'}
                      className="h-5 w-5"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--color-text-primary)] truncate">{c.title}</p>
                    <p className="text-xs text-[var(--color-text-secondary)] truncate">{c.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge tone={c.group === 'kecamatan' ? 'info' : 'neutral'}>
                    {c.group === 'kecamatan' ? 'Kecamatan' : 'Kelurahan'}
                  </Badge>
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {c.items.length} layanan
                  </span>
                  <span className="text-[var(--color-text-secondary)]">
                    {expanded === c.id ? '▲' : '▼'}
                  </span>
                </div>
              </button>

              {expanded === c.id && (
                <div className="border-t border-[var(--color-border)] px-5 py-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <SecondaryButton onClick={() => openCreateItem(c.id)}>+ Tambah Layanan</SecondaryButton>
                    <SecondaryButton onClick={() => openEditCat(c)}>Ubah Kategori</SecondaryButton>
                    <button
                      onClick={() => deleteCat(c)}
                      className="text-red-600 dark:text-red-300 text-sm font-medium px-3 hover:underline cursor-pointer"
                    >
                      Hapus Kategori
                    </button>
                  </div>

                  {c.items.length === 0 ? (
                    <p className="text-sm text-[var(--color-text-secondary)] py-2">
                      Belum ada layanan pada kategori ini.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--color-border)]">
                      {c.items.map((item) => (
                        <li key={item.id} className="py-3 flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                              {item.title}
                            </p>
                            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                              {item.requirements.length} persyaratan
                              {item.estimate && ` · ${item.estimate}`}
                              {item.location && ` · ${item.location}`}
                            </p>
                          </div>
                          <div className="shrink-0 whitespace-nowrap">
                            <button
                              onClick={() => openEditItem(item)}
                              className="text-[var(--color-primary)] text-sm font-medium hover:underline mr-3 cursor-pointer"
                            >
                              Ubah
                            </button>
                            <button
                              onClick={() => deleteItem(item)}
                              className="text-red-600 dark:text-red-300 text-sm font-medium hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Modal Kategori */}
      <Modal
        open={catModal}
        onClose={() => setCatModal(false)}
        title={editingCat ? 'Ubah Kategori Layanan' : 'Tambah Kategori Layanan'}
      >
        <form onSubmit={submitCat} className="space-y-4">
          <Field label="Judul kategori">
            <input
              className={inputClass}
              value={catForm.title}
              onChange={(e) => setCatForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="mis. Surat & Rekomendasi"
              required
            />
          </Field>
          <Field label="Deskripsi singkat">
            <textarea
              className={`${inputClass} min-h-20`}
              value={catForm.description}
              onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Grup">
              <select
                className={inputClass}
                value={catForm.group}
                onChange={(e) =>
                  setCatForm((f) => ({ ...f, group: e.target.value as 'kecamatan' | 'kelurahan' }))
                }
              >
                <option value="kecamatan">Kecamatan</option>
                <option value="kelurahan">Kelurahan</option>
              </select>
            </Field>
            <Field label="Ikon">
              <select
                className={inputClass}
                value={catForm.icon}
                onChange={(e) => setCatForm((f) => ({ ...f, icon: e.target.value }))}
              >
                <option value="document">Dokumen</option>
                <option value="identity">Identitas</option>
                <option value="misc">Lainnya</option>
              </select>
            </Field>
            <Field label="Urutan">
              <input
                className={inputClass}
                type="number"
                value={catForm.order_no}
                onChange={(e) => setCatForm((f) => ({ ...f, order_no: Number(e.target.value) }))}
              />
            </Field>
          </div>
          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setCatModal(false)}>
              Batal
            </SecondaryButton>
          </div>
        </form>
      </Modal>

      {/* Modal Item Layanan */}
      <Modal
        open={itemModal}
        onClose={() => setItemModal(false)}
        title={editingItem ? 'Ubah Layanan' : 'Tambah Layanan'}
        wide
      >
        <form onSubmit={submitItem} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nama layanan">
              <input
                className={inputClass}
                value={itemForm.title}
                onChange={(e) => setItemForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="mis. KTP Baru"
                required
              />
            </Field>
            <Field label="Kategori">
              <select
                className={inputClass}
                value={itemForm.category_id}
                onChange={(e) => setItemForm((f) => ({ ...f, category_id: Number(e.target.value) }))}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.group})
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Persyaratan" hint="Satu persyaratan per baris.">
            <textarea
              className={`${inputClass} min-h-36`}
              value={itemForm.requirementsText}
              onChange={(e) => setItemForm((f) => ({ ...f, requirementsText: e.target.value }))}
              placeholder={'Fotokopi KTP\nFotokopi KK\nSurat pengantar RT/RW'}
            />
          </Field>
          <Field label="Catatan tambahan" hint="Opsional — satu catatan per baris.">
            <textarea
              className={`${inputClass} min-h-20`}
              value={itemForm.notesText}
              onChange={(e) => setItemForm((f) => ({ ...f, notesText: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Estimasi waktu">
              <input
                className={inputClass}
                value={itemForm.estimate}
                onChange={(e) => setItemForm((f) => ({ ...f, estimate: e.target.value }))}
                placeholder="mis. 1–2 hari"
              />
            </Field>
            <Field label="Lokasi pengurusan">
              <input
                className={inputClass}
                value={itemForm.location}
                onChange={(e) => setItemForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="mis. Lantai 1 Kecamatan"
              />
            </Field>
            <Field label="Urutan">
              <input
                className={inputClass}
                type="number"
                value={itemForm.order_no}
                onChange={(e) => setItemForm((f) => ({ ...f, order_no: Number(e.target.value) }))}
              />
            </Field>
          </div>
          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setItemModal(false)}>
              Batal
            </SecondaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
