// ============================================================================
// Halaman "Kantor Kelurahan" (CMS → Profil) — kelola SELURUH informasi
// kelurahan yang tampil di website publik tamalanreakec:
//   - kartu kantor pada halaman Profil (bagian bawah Struktur Organisasi), dan
//   - halaman detail /kelurahan/[slug] (foto, tentang, alamat, kode pos,
//     lurah, telepon, email, dan titik koordinat Google Maps).
// Data tersimpan sebagai satu setting JSON (`kelurahan`) berisi daftar office.
// ============================================================================

import { useState, type FormEvent } from 'react';
import { settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import ImageUploadField from '../../components/ImageUploadField';
import {
  Card,
  EmptyState,
  Field,
  Loading,
  Modal,
  PrimaryButton,
  SecondaryButton,
  inputClass,
} from '../../components/ui';
import type { KelurahanOffice, KelurahanSetting } from '../../types';
import { MapPinIcon } from '../../components/icons';

type KelForm = Omit<KelurahanOffice, 'id'>;

const emptyForm: KelForm = {
  slug: '',
  name: '',
  lurah: '',
  address: '',
  postal_code: '',
  phone: '',
  email: '',
  photo_url: '',
  description: '',
  map_lat: '',
  map_lng: '',
  map_url: '',
  order_no: 0,
};

/** Buat id unik untuk entri Kantor Kelurahan (aman di semua browser). */
function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `kel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Slug URL dari nama kelurahan — HARUS sama dengan aturan slug di website
 * publik agar konten tersambung (mis. "Kelurahan Tamalanrea Indah" →
 * "tamalanrea-indah").
 */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/^kelurahan\s+/, '')
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
}

/** Validasi longgar koordinat: angka desimal, boleh negatif. */
const isCoord = (v: string) => v.trim() === '' || !Number.isNaN(Number(v.trim()));

const EMPTY_SETTING: KelurahanSetting = { offices: [] };

export default function KelurahanPage() {
  const { toast, showToast } = useToast();
  /**
   * Seluruh kelurahan disimpan sebagai SATU dokumen JSON, jadi menyimpan berarti
   * menimpa daftar utuh. `useSettingDoc` yang memastikan hal itu aman: hanya
   * HTTP 404 yang berarti "daftar memang kosong"; galat lain memblokir
   * penyimpanan agar kedelapan kelurahan tidak terhapus oleh daftar kosong.
   */
  const doc = useSettingDoc<KelurahanSetting>({
    load: () => settingsApi.getKelurahan(),
    save: (v, since) => settingsApi.saveKelurahan(v, since),
    fallback: EMPTY_SETTING,
    notify: showToast,
    label: 'daftar kelurahan',
  });
  const offices = doc.value.offices ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<KelForm>(emptyForm);
  const [slugTouched, setSlugTouched] = useState(false);

  const set = <K extends keyof KelForm>(key: K, value: KelForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm, order_no: offices.length });
    setSlugTouched(false);
    setModalOpen(true);
  };

  const openEdit = (o: KelurahanOffice) => {
    setEditingId(o.id);
    setForm({
      slug: o.slug ?? slugify(o.name),
      name: o.name,
      lurah: o.lurah ?? '',
      address: o.address ?? '',
      postal_code: o.postal_code ?? '',
      phone: o.phone ?? '',
      email: o.email ?? '',
      photo_url: o.photo_url ?? '',
      description: o.description ?? '',
      map_lat: o.map_lat ?? '',
      map_lng: o.map_lng ?? '',
      map_url: o.map_url ?? '',
      order_no: o.order_no,
    });
    setSlugTouched(true);
    setModalOpen(true);
  };

  /** Nama berubah → slug ikut otomatis selama belum diedit manual. */
  const onNameChange = (name: string) =>
    setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }));

  /** Simpan seluruh daftar kelurahan; kembalikan true bila sukses. */
  const persist = (next: KelurahanOffice[]): Promise<boolean> =>
    doc.persist({ offices: [...next].sort((a, b) => a.order_no - b.order_no) });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCoord(form.map_lat ?? '') || !isCoord(form.map_lng ?? '')) {
      showToast('Koordinat harus berupa angka desimal, mis. -5.1286', 'error');
      return;
    }

    const slug = slugify(form.slug?.trim() || form.name);

    // Slug adalah alamat halaman publik /kelurahan/[slug]. Bila kosong (nama
    // hanya berisi simbol) halaman itu tidak akan pernah bisa dibuka.
    if (!slug) {
      showToast('Slug URL tidak boleh kosong — isi dengan huruf/angka.', 'error');
      return;
    }

    // Slug ganda membuat salah satu kelurahan TIDAK DAPAT DIAKSES di website
    // publik: pencocokan di sisi publik mengambil entri pertama yang cocok,
    // sehingga entri kedua seolah hilang. Sebelumnya tidak ada pemeriksaan ini.
    const clash = offices.find((o) => o.id !== editingId && (o.slug ?? slugify(o.name)) === slug);
    if (clash) {
      showToast(`Slug "${slug}" sudah dipakai oleh "${clash.name}".`, 'error');
      return;
    }

    const clean: KelForm = {
      ...form,
      name: form.name.trim(),
      slug,
      lurah: form.lurah?.trim(),
      address: form.address?.trim(),
      postal_code: form.postal_code?.trim(),
      phone: form.phone?.trim(),
      email: form.email?.trim(),
      description: form.description?.trim(),
      map_lat: form.map_lat?.trim(),
      map_lng: form.map_lng?.trim(),
      map_url: form.map_url?.trim(),
    };
    const next = editingId
      ? offices.map((o) => (o.id === editingId ? { ...o, ...clean, id: o.id } : o))
      : [...offices, { ...clean, id: newId() }];
    const ok = await persist(next);
    if (ok) {
      showToast(editingId ? 'Kelurahan diperbarui' : 'Kelurahan ditambahkan');
      setModalOpen(false);
    }
  };

  const onDelete = async (o: KelurahanOffice) => {
    if (!window.confirm(`Hapus Kantor Kelurahan "${o.name}"?`)) return;
    const ok = await persist(offices.filter((x) => x.id !== o.id));
    if (ok) showToast('Kelurahan dihapus');
  };

  return (
    <div className="space-y-6">
      {toast}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
            Kantor Kelurahan
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Informasi lengkap tiap kelurahan — tampil pada halaman Profil &amp; halaman detail{' '}
            <span className="font-mono text-xs">/kelurahan/[slug]</span> website publik.
          </p>
        </div>
        <PrimaryButton onClick={openCreate} disabled={doc.loadFailed}>
          + Tambah Kelurahan
        </PrimaryButton>
      </div>

      {doc.loadFailed && (
        <div className="rounded-2xl border border-red-200 dark:border-red-400/25 bg-red-50 dark:bg-red-500/12 p-4">
          <p className="text-sm font-semibold text-red-800 dark:text-red-200">Daftar kelurahan gagal dimuat</p>
          <p className="mt-1 text-xs break-words text-red-800 dark:text-red-200">
            Menyimpan dinonaktifkan sementara. Seluruh kelurahan tersimpan sebagai satu dokumen,
            jadi menyimpan sekarang akan menimpa data yang sebenarnya masih utuh di server.
          </p>
          <SecondaryButton type="button" onClick={doc.reload} className="mt-3">
            Coba muat ulang
          </SecondaryButton>
        </div>
      )}

      {doc.loading ? (
        <Loading />
      ) : offices.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada Kantor Kelurahan"
            subtitle="Tambahkan kantor kelurahan beserta foto dan informasinya."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {offices.map((o) => (
            // `min-w-0`: sel grid menolak menyusut di bawah lebar kontennya,
            // sehingga satu alamat email panjang tanpa `min-w-0` membuat
            // seluruh grid — dan halaman — melebar ke kanan di ponsel.
            <Card key={o.id} className="overflow-hidden flex flex-col min-w-0">
              <div className="aspect-video bg-[var(--color-surface)] overflow-hidden">
                {o.photo_url ? (
                  <img src={o.photo_url} alt={o.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[var(--color-text-secondary)] text-xs">
                    Belum ada foto
                  </div>
                )}
              </div>
              <div className="p-4 flex flex-col gap-1 flex-1 min-w-0">
                <h3 className="font-bold text-[var(--color-text-primary)] break-words">
                  {o.name || 'Tanpa nama'}
                </h3>
                <p className="text-[11px] font-mono text-[var(--color-text-secondary)] break-all">
                  /kelurahan/{o.slug || slugify(o.name)}
                </p>
                {o.lurah && (
                  <p className="text-xs text-[var(--color-text-secondary)] break-words">
                    Lurah: {o.lurah}
                  </p>
                )}
                {o.address && (
                  <p className="text-xs text-[var(--color-text-secondary)] break-words">
                    {o.address}
                    {o.postal_code ? ` ${o.postal_code}` : ''}
                  </p>
                )}
                {(o.phone || o.email) && (
                  <p className="text-xs text-[var(--color-text-secondary)] break-all">
                    {[o.phone, o.email].filter(Boolean).join(' • ')}
                  </p>
                )}
                {o.map_lat && o.map_lng && (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    <MapPinIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                      {o.map_lat}, {o.map_lng}
                  </p>
                )}
                {o.description && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1 line-clamp-3">
                    {o.description}
                  </p>
                )}
                <div className="mt-3 pt-3 border-t border-[var(--color-border)] flex gap-4">
                  <button
                    type="button"
                    onClick={() => openEdit(o)}
                    className="text-xs text-[var(--color-primary)] font-medium hover:underline cursor-pointer"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(o)}
                    className="text-xs text-red-600 dark:text-red-300 font-medium hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal tambah/ubah */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Kantor Kelurahan' : 'Tambah Kantor Kelurahan'}
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nama kelurahan">
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="mis. Kelurahan Tamalanrea"
                required
              />
            </Field>
            <Field
              label="Slug URL"
              hint="Alamat halaman publik: /kelurahan/[slug]. Terisi otomatis dari nama."
            >
              <input
                className={inputClass}
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set('slug', e.target.value);
                }}
                placeholder="mis. tamalanrea"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nama Lurah">
              <input
                className={inputClass}
                value={form.lurah}
                onChange={(e) => set('lurah', e.target.value)}
                placeholder="mis. Sulaeman, S.IP"
              />
            </Field>
            <Field label="Nomor telepon">
              <input
                className={inputClass}
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                placeholder="mis. (0411) 123456"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Field label="Alamat">
                <input
                  className={inputClass}
                  value={form.address}
                  onChange={(e) => set('address', e.target.value)}
                  placeholder="mis. Jl. Perintis Kemerdekaan No. 1"
                />
              </Field>
            </div>
            <Field label="Kode pos">
              <input
                className={inputClass}
                value={form.postal_code}
                onChange={(e) => set('postal_code', e.target.value)}
                placeholder="mis. 90245"
              />
            </Field>
          </div>

          <Field label="Email">
            <input
              className={inputClass}
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="mis. kel.tamalanrea@makassarkota.go.id"
            />
          </Field>

          <Field
            label="Titik koordinat Google Maps"
            hint="Klik kanan lokasi di Google Maps → salin angka koordinat. Dipakai untuk peta pada halaman detail."
          >
            <div className="grid grid-cols-2 gap-3">
              <input
                className={inputClass}
                value={form.map_lat}
                onChange={(e) => set('map_lat', e.target.value)}
                placeholder="Latitude, mis. -5.1286"
              />
              <input
                className={inputClass}
                value={form.map_lng}
                onChange={(e) => set('map_lng', e.target.value)}
                placeholder="Longitude, mis. 119.4903"
              />
            </div>
          </Field>

          <Field
            label="Tautan Google Maps (opsional)"
            hint="Bila diisi, tombol “Buka di Google Maps” memakai tautan ini."
          >
            <input
              className={inputClass}
              value={form.map_url}
              onChange={(e) => set('map_url', e.target.value)}
              placeholder="https://maps.app.goo.gl/…"
            />
          </Field>

          <Field
            label="Tentang kelurahan"
            hint='Tampil pada bagian "Tentang" halaman detail kelurahan.'
          >
            <textarea
              className={`${inputClass} min-h-24`}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </Field>

          <Field label="Urutan tampil">
            <input
              className={inputClass}
              type="number"
              min={0}
              value={form.order_no}
              // `Number('')` bernilai 0 — tanpa penjagaan, mengosongkan kolom
              // diam-diam memindahkan kelurahan ini ke urutan pertama.
              onChange={(e) =>
                e.target.value !== '' && set('order_no', Number(e.target.value))
              }
            />
          </Field>

          <ImageUploadField
            label="Foto kantor (opsional)"
            value={form.photo_url ?? ''}
            onChange={(url) => set('photo_url', url)}
            category="organization"
            aspect={16 / 9}
            showRatio
            hint="Foto gedung/kantor, rasio lanskap. Atur & lihat pratinjau sebelum diunggah."
          />

          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={doc.saving || doc.loadFailed}>
              {doc.saving ? 'Menyimpan…' : 'Simpan'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Batal
            </SecondaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
