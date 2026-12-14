import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { newsApi, ApiError } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import NewsImagesField from '../../components/NewsImagesField';
import NewsImageAltsField from '../../components/NewsImageAltsField';
import NewsRegionsField from '../../components/NewsRegionsField';
import NewsAspectField from '../../components/NewsAspectField';
import { RichTextEditor } from '../../components/richtext';
import { buildSummary } from '../../lib/richtext';
import {
  SEO_LEVEL_CLASS,
  SUMMARY_MAX,
  TITLE_HARD_MAX,
  TITLE_MAX,
  datetimeLocalToIso,
  isoToDatetimeLocal,
  summaryStatus,
  titleStatus,
} from '../../lib/seoBerita';
import { Card, Field, Loading, PrimaryButton, SecondaryButton, inputClass } from '../../components/ui';
import {
  MAX_NEWS_IMAGES,
  NEWS_CATEGORIES,
  DEFAULT_NEWS_ASPECT,
  aspectToNumber,
  normalizeAspect,
  type NewsAspectValue,
} from '../../types';

/** Form tulis/ubah berita */
export default function NewsFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { user } = useAuth();

  const [form, setForm] = useState(() => ({
    title: '',
    category: 'pengumuman',
    summary: '',
    content: '',
    images: [] as string[],
    image_alts: [] as string[],
    regions: [] as string[],
    aspect_ratio: DEFAULT_NEWS_ASPECT as NewsAspectValue,
    author: user?.name ?? '',
    is_published: true,
    // Slug (URL) berita. Kosong saat menulis baru — dibuat backend dari judul.
    // Saat mengubah, diisi slug yang tersimpan dan hanya dikirim bila admin
    // benar-benar mengubahnya. Lihat `resolveSlugOnUpdate` di backend.
    slug: '',
    // Tanggal & jam terbit dalam format <input type="datetime-local">.
    // Kosong = biarkan backend memakai aturan cadangannya.
    published_at_local: '',
  }));
  // Slug asli dari server — pembanding untuk tahu apakah admin mengubah URL.
  const [originalSlug, setOriginalSlug] = useState('');
  // Kolom "Ubah URL" disembunyikan secara bawaan: mengubah slug memutus seluruh
  // tautan lama yang sudah tersebar, jadi tidak boleh mudah tersentuh.
  const [editSlug, setEditSlug] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  // True selagi ada gambar yang sedang diunggah — mengunci tombol Simpan agar
  // berita tidak tersimpan dengan galeri yang belum lengkap.
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    newsApi
      .getById(Number(id))
      .then((res) => {
        const n = res.data!;
        const images = n.images?.length ? n.images : n.image_url ? [n.image_url] : [];
        setForm({
          title: n.title,
          category: n.category,
          summary: n.summary,
          content: n.content,
          images,
          // Disejajarkan dengan jumlah gambar: berita lama bernilai null pada
          // kolom ini, dan indeks yang bercelah bisa menggeser pasangan
          // alt↔gambar saat disimpan kembali.
          image_alts: images.map((_, i) => n.image_alts?.[i] ?? ''),
          regions: n.regions ?? [],
          aspect_ratio: normalizeAspect(n.aspect_ratio),
          author: n.author,
          is_published: n.is_published,
          slug: n.slug,
          published_at_local: isoToDatetimeLocal(n.published_at),
        });
        setOriginalSlug(n.slug);
      })
      .catch(() => setError('Berita tidak ditemukan'))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // Referensi stabil — NewsImagesField memanggilnya dari dalam useEffect.
  const onImagesBusyChange = useCallback((busy: boolean) => setUploadingImage(busy), []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // Jaring pengaman: submit lewat tombol sudah dinonaktifkan, tapi tombol
    // Enter pada input teks tetap bisa memicu submit.
    if (uploadingImage) {
      setError('Tunggu sampai semua gambar selesai diunggah sebelum menyimpan.');
      return;
    }
    setError('');
    setSaving(true);

    // ------------------------------------------------------------------------
    // Menyusun payload. `published_at_local` adalah field khusus tampilan dan
    // TIDAK boleh ikut terkirim — backend hanya mengenal `published_at` (ISO).
    // ------------------------------------------------------------------------
    const { published_at_local, slug, ...rest } = form;

    const payload = {
      ...rest,
      // Gambar pertama = sampul (image_url) demi kompatibilitas berita lama.
      image_url: form.images[0] ?? '',
      // Alt disejajarkan sekali lagi tepat sebelum kirim — jaring pengaman bila
      // gambar dihapus setelah alt-nya diisi.
      image_alts: form.images.map((_, i) => form.image_alts[i] ?? ''),
      // undefined → key hilang dari JSON → backend memakai aturan cadangannya
      // (pertahankan tanggal tersimpan; `time.Now()` hanya untuk berita baru).
      published_at: datetimeLocalToIso(published_at_local),
      // Slug HANYA dikirim bila admin benar-benar mengubahnya. Bila dikirim
      // sama dengan yang tersimpan pun backend mempertahankannya, tapi tidak
      // mengirimnya sama sekali membuat niatnya jelas di log & permintaan.
      ...(isEdit && slug && slug !== originalSlug ? { slug } : {}),
    };

    try {
      if (isEdit) await newsApi.update(Number(id), payload);
      else await newsApi.create(payload);
      navigate('/dashboard/berita');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan berita');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;

  const titleSeo = titleStatus(form.title);
  const summarySeo = summaryStatus(form.summary);
  const slugChanged = isEdit && form.slug !== originalSlug;

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <Link to="/dashboard/berita" className="text-sm text-[var(--color-primary)] hover:underline">
          ← Kembali ke daftar berita
        </Link>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)] mt-2">
          {isEdit ? 'Ubah Berita' : 'Tulis Berita'}
        </h1>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-500/12 border border-red-200 dark:border-red-400/25 text-red-700 dark:text-red-300 text-sm px-4 py-3">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit}>
        <Card className="p-6 space-y-5">
          <div>
            <Field label="Judul berita">
              <input
                className={inputClass}
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder="mis. Pelayanan KTP Keliling di Kelurahan Tamalanrea Indah"
                maxLength={TITLE_HARD_MAX}
                required
              />
            </Field>
            {/* Penghitung karakter — PANDUAN, bukan validasi. Judul lebih dari
                60 karakter tetap boleh disimpan; Google hanya akan memotongnya
                di hasil pencarian. */}
            <span className={`mt-1 block text-xs ${SEO_LEVEL_CLASS[titleSeo.level]}`}>
              {titleSeo.count}/{TITLE_MAX} karakter — {titleSeo.message}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Kategori">
              <select
                className={`${inputClass} capitalize`}
                value={form.category}
                onChange={(e) => set('category', e.target.value)}
              >
                {NEWS_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="capitalize">
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Penulis">
              <input
                className={inputClass}
                value={form.author}
                onChange={(e) => set('author', e.target.value)}
                placeholder="Nama penulis"
              />
            </Field>
          </div>

          <div>
            <Field
              label="Ringkasan"
              hint="Dipakai sebagai kartu berita di website publik, meta description di Google, dan teks pratinjau saat tautan dibagikan ke WhatsApp."
            >
              <textarea
                className={`${inputClass} min-h-20`}
                value={form.summary}
                onChange={(e) => set('summary', e.target.value)}
                placeholder="Ringkasan singkat 1–2 kalimat…"
              />
            </Field>
            <span className={`mt-1 block text-xs ${SEO_LEVEL_CLASS[summarySeo.level]}`}>
              {summarySeo.count}/{SUMMARY_MAX} karakter — {summarySeo.message}
            </span>
            {/* Menyusun ringkasan dari paragraf pertama isi berita — penanda
                format (tebal, judul, dll.) otomatis dibuang. */}
            {form.content.trim() && (
              <button
                type="button"
                onClick={() => set('summary', buildSummary(form.content))}
                className="mt-1.5 text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
              >
                Buat ringkasan otomatis dari isi berita
              </button>
            )}
          </div>

          {/* Editor teks kaya — lihat components/richtext untuk toolbar,
              pintasan, dan penanganan tempelan dari AI. */}
          <div>
            <span className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">
              Isi berita
            </span>
            <RichTextEditor
              value={form.content}
              onChange={(content) => set('content', content)}
              images={form.images}
              placeholder="Tulis isi berita lengkap di sini… Gunakan tombol di atas atau tempel langsung dari ChatGPT/Word."
              required
            />
          </div>

          <NewsRegionsField value={form.regions} onChange={(regions) => set('regions', regions)} />

          {/* Rasio dipilih SEBELUM unggah — nilainya jadi bingkai pemotongan. */}
          <NewsAspectField
            value={form.aspect_ratio}
            onChange={(aspect_ratio) => set('aspect_ratio', aspect_ratio)}
            hasImages={form.images.length > 0}
          />

          <NewsImagesField
            label={`Gambar berita (hingga ${MAX_NEWS_IMAGES})`}
            value={form.images}
            onChange={(images) =>
              // Alt ikut digeser mengikuti gambar. Tanpa ini, menghapus gambar
              // ke-2 akan membuat alt-nya "naik" ke gambar ke-3 — keterangan
              // tertukar tanpa terlihat di CMS.
              setForm((f) => {
                const map = new Map(f.images.map((src, i) => [src, f.image_alts[i] ?? '']));
                return { ...f, images, image_alts: images.map((src) => map.get(src) ?? '') };
              })
            }
            max={MAX_NEWS_IMAGES}
            aspect={aspectToNumber(form.aspect_ratio)}
            onBusyChange={onImagesBusyChange}
            hint="Gambar pertama menjadi sampul & tampil paling awal. Arahkan kursor ke gambar untuk menghapus atau menjadikannya utama."
          />

          <NewsImageAltsField
            images={form.images}
            value={form.image_alts}
            onChange={(image_alts) => set('image_alts', image_alts)}
            fallback={form.title}
          />

          {/* ==================================================================
              TANGGAL & JAM TERBIT
              ------------------------------------------------------------------
              Sebelum field ini ada, backend selalu menulis `time.Now()`. Dua
              akibatnya: (a) berita kegiatan yang terjadi bulan-bulan lalu
              semuanya tercatat terbit HARI INI — Google melihat puluhan berita
              bertimestamp sama, pola yang tidak wajar untuk situs instansi; dan
              (b) berita yang disiapkan sebagai draft kehilangan tanggal aslinya
              begitu diterbitkan.
              ================================================================== */}
          <Field
            label="Tanggal & jam terbit"
            hint={
              isEdit
                ? 'Ubah bila tanggal terbit perlu dikoreksi. Dikosongkan berarti tanggal yang tersimpan dipertahankan.'
                : 'Isi tanggal asli kegiatan bila berita ini menceritakan peristiwa lampau. Dikosongkan berarti terbit sekarang.'
            }
          >
            <input
              type="datetime-local"
              className={inputClass}
              value={form.published_at_local}
              onChange={(e) => set('published_at_local', e.target.value)}
            />
          </Field>

          {/* ==================================================================
              URL (SLUG) — sengaja disembunyikan di balik satu klik
              ------------------------------------------------------------------
              Slug ditetapkan sekali dari judul saat berita dibuat, lalu TIDAK
              lagi mengikuti judul. Dulu ia diregenerasi setiap kali judul
              berubah, sehingga memperbaiki satu typo di judul membuat URL
              berubah dan seluruh tautan yang sudah tersebar di WhatsApp maupun
              yang sudah terindeks Google menjadi 404.
              ================================================================== */}
          {isEdit && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-[var(--color-text-primary)]">
                    URL berita
                  </span>
                  <code className="mt-0.5 block truncate text-xs text-[var(--color-text-secondary)]">
                    /berita/{form.slug}
                  </code>
                </div>
                {!editSlug && (
                  <button
                    type="button"
                    onClick={() => setEditSlug(true)}
                    className="shrink-0 text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    Ubah URL
                  </button>
                )}
              </div>

              {!editSlug && (
                <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                  URL tidak berubah meskipun judul diedit — tautan yang sudah
                  dibagikan tetap hidup.
                </p>
              )}

              {editSlug && (
                <div className="mt-3">
                  <input
                    className={inputClass}
                    value={form.slug}
                    onChange={(e) => set('slug', e.target.value)}
                    placeholder="mis. pelayanan-ktp-keliling-tamalanrea-indah"
                    aria-label="URL (slug) berita"
                  />
                  <p className="mt-2 text-xs text-red-600 dark:text-red-300">
                    <strong>Perhatian:</strong> mengubah URL membuat alamat lama
                    menjadi 404. Semua tautan yang sudah dibagikan ke WhatsApp
                    akan mati, dan peringkat yang sudah terbangun di Google untuk
                    alamat lama hilang. Ubah hanya bila URL saat ini benar-benar
                    salah dan beritanya belum lama terbit.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      set('slug', originalSlug);
                      setEditSlug(false);
                    }}
                    className="mt-2 text-xs font-medium text-[var(--color-text-secondary)] hover:underline cursor-pointer"
                  >
                    Batalkan perubahan URL
                  </button>
                  {slugChanged && (
                    <p className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-300">
                      URL akan berubah dari <code>/berita/{originalSlug}</code>{' '}
                      menjadi <code>/berita/{form.slug}</code> saat disimpan.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <label className="flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => set('is_published', e.target.checked)}
              className="w-4 h-4 accent-[var(--color-primary)]"
            />
            <span className="text-sm">
              <span className="font-medium">Terbitkan sekarang</span>{' '}
              <span className="text-[var(--color-text-secondary)]">
                (hapus centang untuk menyimpan sebagai draft)
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <PrimaryButton type="submit" disabled={saving || uploadingImage}>
              {saving
                ? 'Menyimpan…'
                : uploadingImage
                  ? 'Menunggu gambar…'
                  : isEdit
                    ? 'Simpan Perubahan'
                    : 'Simpan Berita'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => navigate('/dashboard/berita')}>
              Batal
            </SecondaryButton>
            {uploadingImage && (
              <span className="text-xs text-[var(--color-text-secondary)]">
                Gambar sedang diunggah — tombol simpan aktif kembali setelah selesai.
              </span>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}
