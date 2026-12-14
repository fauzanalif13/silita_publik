import { type FormEvent } from 'react';
import { settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import ImageUploadField from '../../components/ImageUploadField';
import PageLinkSelect from '../../components/PageLinkSelect';
import PageHeader from '../../components/PageHeader';
import MediaBatchButton from '../../components/MediaBatchButton';
import SaveBar from '../../components/SaveBar';
import { Card, Field, Loading, inputClass } from '../../components/ui';
import type { BerandaSetting, HeroSlide, HeroMediaType } from '../../types';
import { CloseIcon, PlusSquareIcon } from '../../components/icons';

const EMPTY: BerandaSetting = {
  hero: {
    slides: [
      { type: 'image', src: '' },
      { type: 'image', src: '' },
      { type: 'image', src: '' },
    ],
    images: ['', '', ''],
    badge: '',
    title: '',
    title_line1: '',
    title_highlight: '',
    title_line2: '',
    subtitle: '',
    cta_primary_label: '',
    cta_primary_href: '/layanan',
    cta_secondary_label: '',
    cta_secondary_href: '/kontak',
  },
  news_section: { title: '', subtitle: '' },
  commitments: {
    badge: '',
    title: '',
    subtitle: '',
    items: [
      { title: '', description: '' },
      { title: '', description: '' },
      { title: '', description: '' },
      { title: '', description: '' },
    ],
  },
  stats: {
    items: [
      { label: '', value: 0, suffix: '' },
      { label: '', value: 0, suffix: '' },
      { label: '', value: 0, suffix: '' },
      { label: '', value: 0, suffix: '' },
    ],
  },
  cta: { title: '', subtitle: '', button_label: '', button_href: '/layanan' },
};

const COMMITMENT_LABELS = ['Kartu 1 (besar)', 'Kartu 2', 'Kartu 3', 'Kartu 4 (besar)'];

/* Label <option> tidak bisa memuat komponen React (isi <option> harus teks),
   jadi di sini emoji sengaja DIBUANG tanpa diganti ikon — jenis media sudah
   jelas dari katanya sendiri. */
const HERO_TYPE_LABELS: Record<HeroMediaType, string> = {
  image: 'Gambar',
  video: 'Video (MP4)',
  youtube: 'YouTube',
};

/** Susun judul markup dari 3 bagian judul lama (kompatibilitas mundur). */
function composeTitleFromLegacy(h: BerandaSetting['hero']): string {
  const parts: string[] = [];
  if (h.title_line1) parts.push(h.title_line1);
  if (h.title_highlight) parts.push(`[u]${h.title_highlight}[/u]`);
  if (h.title_line2) parts.push(`[c]${h.title_line2}[/c]`);
  return parts.join(' ');
}

/** Pastikan `slides` & `title` terisi meski data lama hanya punya images/3-bagian. */
function migrateBeranda(value: BerandaSetting): BerandaSetting {
  const hero = { ...value.hero };
  if (!hero.slides || hero.slides.length === 0) {
    const imgs = hero.images && hero.images.length ? hero.images : ['', '', ''];
    hero.slides = imgs.map((src): HeroSlide => ({ type: 'image', src }));
  }
  if (!hero.title) hero.title = composeTitleFromLegacy(hero);
  return { ...value, hero };
}

type TitleSeg = { text: string; underline?: boolean; accent?: boolean };

/** Ubah judul bermarkup [u]/[c] menjadi segmen bergaya. */
function parseHeroTitle(title: string): TitleSeg[] {
  const segs: TitleSeg[] = [];
  const re = /\[(u|c)\]([\s\S]*?)\[\/\1\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(title)) !== null) {
    if (m.index > last) segs.push({ text: title.slice(last, m.index) });
    segs.push({ text: m[2], underline: m[1] === 'u', accent: m[1] === 'c' });
    last = m.index + m[0].length;
  }
  if (last < title.length) segs.push({ text: title.slice(last) });
  return segs;
}

/** Pratinjau langsung judul hero seperti tampil di situs publik. */
function HeroTitlePreview({ title }: { title: string }) {
  if (!title.trim()) return null;
  return (
    <div className="rounded-xl bg-[var(--color-primary-dark,#0E1547)] p-4">
      <p className="text-[10px] font-bold uppercase tracking-wider text-white/50 mb-2">Pratinjau judul</p>
      <p className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-white leading-tight">
        {parseHeroTitle(title).map((s, i) =>
          s.underline ? (
            <span key={i} className="relative whitespace-nowrap">
              {s.text}
              <span className="absolute -bottom-1 left-0 right-0 h-1 rounded-full bg-[#F5A623]" />
            </span>
          ) : s.accent ? (
            <span key={i} className="bg-clip-text text-transparent bg-gradient-to-r from-[#FBBF24] to-[#F5A623]">
              {s.text}
            </span>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </p>
    </div>
  );
}

/** Kelola konten Beranda website publik: hero, section berita, kartu komitmen, statistik, CTA. */
export default function HomePage() {
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<BerandaSetting>({
    load: () => settingsApi.getBeranda(),
    save: (v, since) => settingsApi.saveBeranda(v, since),
    fallback: EMPTY,
    normalize: migrateBeranda,
    notify: showToast,
    label: 'konten beranda',
  });
  const form = doc.value;
  const setForm = doc.setValue;
  useUnsavedChanges(doc.dirty);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // Buang slide tanpa media (src kosong) agar tidak tersimpan sebagai
    // slide blank yang tetap tampil di situs publik.
    const slides = (form.hero.slides ?? []).filter((s) => s.src.trim() !== '');
    const payload: BerandaSetting = {
      ...form,
      hero: {
        ...form.hero,
        slides,
        // Jaga kompatibilitas: `images` diisi dari slide bertipe gambar.
        images: slides.filter((s) => s.type === 'image').map((s) => s.src),
      },
    };
    if (await doc.persist(payload)) showToast('Konten beranda berhasil disimpan');
  };

  /** Perbarui satu slide hero (tipe/src) tanpa mengganggu slide lain. */
  const updateSlide = (index: number, patch: Partial<HeroSlide>) =>
    setForm((f) => ({
      ...f,
      hero: {
        ...f.hero,
        slides: (f.hero.slides ?? []).map((s, i) => (i === index ? { ...s, ...patch } : s)),
      },
    }));

  const MAX_SLIDES = 5;

  /** Tambah satu slide gambar kosong (maksimal 5). */
  const addSlide = () =>
    setForm((f) => {
      const slides = f.hero.slides ?? [];
      if (slides.length >= MAX_SLIDES) return f;
      return { ...f, hero: { ...f.hero, slides: [...slides, { type: 'image', src: '' }] } };
    });

  /**
   * Slot gambar yang masih bisa diisi unggah massal: slide gambar yang masih
   * kosong + sisa kuota slide baru. Dipakai untuk membatasi jumlah berkas yang
   * diterima agar admin tidak mengunggah 20 foto lalu 15 di antaranya terbuang.
   */
  const slides = form.hero.slides ?? [];
  const imageSlotsLeft =
    slides.filter((s) => s.type === 'image' && !s.src).length +
    Math.max(0, MAX_SLIDES - slides.length);

  /**
   * Tempatkan hasil unggah massal: isi dulu slide gambar yang kosong, sisanya
   * jadi slide baru. Mengisi yang kosong lebih dulu mencegah slide placeholder
   * bawaan tertinggal kosong dan tampil sebagai celah di carousel publik.
   */
  const fillSlidesWith = (urls: string[]) =>
    setForm((f) => {
      const next = [...(f.hero.slides ?? [])];
      const queue = [...urls];
      for (let i = 0; i < next.length && queue.length > 0; i++) {
        if (next[i].type === 'image' && !next[i].src) next[i] = { ...next[i], src: queue.shift()! };
      }
      while (queue.length > 0 && next.length < MAX_SLIDES) {
        next.push({ type: 'image', src: queue.shift()! });
      }
      return { ...f, hero: { ...f.hero, slides: next } };
    });

  /** Hapus satu slide berdasarkan indeks (minimal sisakan 1 slide). */
  const removeSlide = (index: number) =>
    setForm((f) => {
      const slides = f.hero.slides ?? [];
      if (slides.length <= 1) return f;
      return { ...f, hero: { ...f.hero, slides: slides.filter((_, i) => i !== index) } };
    });

  if (doc.loading) return <Loading />;

  return (
    <div className="space-y-5 max-w-3xl">
      {toast}
      {/*
        Beranda tidak punya "gambar latar header" tersendiri seperti menu lain —
        headernya justru slide hero di bawah, yang memang konten utama halaman.
        Karena itu PageHeader dipakai tanpa panel gambar header.
      */}
      <PageHeader
        title="Beranda"
        description="Konten halaman utama website publik Kecamatan Tamalanrea."
      />

      <form onSubmit={onSubmit} className="space-y-6">
        {/* Hero */}
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Hero (bagian teratas)</h2>
          <div>
            <p className="text-sm font-medium text-[var(--color-text-primary)] mb-1">Media slide hero</p>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3">
              Tiap slide bisa berupa gambar, video (MP4), atau video YouTube. Video &amp; YouTube
              otomatis diputar <b>tanpa suara</b> dan dibatasi ± 30–45 detik.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {(form.hero.slides ?? []).map((slide, i) => (
                <div key={i} className="rounded-xl border border-[var(--color-border)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--color-text-secondary)]">Slide {i + 1}</span>
                    <div className="flex items-center gap-1.5">
                      <select
                        className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-base text-[var(--color-text-primary)] outline-none sm:text-xs"
                        value={slide.type}
                        onChange={(e) => updateSlide(i, { type: e.target.value as HeroMediaType })}
                      >
                        {(Object.keys(HERO_TYPE_LABELS) as HeroMediaType[]).map((t) => (
                          <option key={t} value={t}>{HERO_TYPE_LABELS[t]}</option>
                        ))}
                      </select>
                      {(form.hero.slides ?? []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSlide(i)}
                          aria-label={`Hapus slide ${i + 1}`}
                          title="Hapus slide ini"
                          className="shrink-0 w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-red-600 hover:border-red-300 hover:bg-red-50 transition-colors"
                        >
                          <CloseIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {slide.type === 'image' ? (
                    <ImageUploadField
                      label=""
                      value={slide.src}
                      category="beranda"
                      aspect={16 / 9}
                      showRatio
                      hint="Format lanskap 16:9."
                      onChange={(url) => updateSlide(i, { src: url })}
                    />
                  ) : (
                    <div className="space-y-2">
                      <input
                        className={inputClass}
                        value={slide.src}
                        onChange={(e) => updateSlide(i, { src: e.target.value })}
                        placeholder={slide.type === 'youtube' ? 'https://youtu.be/xxxxxxxxxxx' : 'https://…/video.mp4'}
                      />
                      {slide.src && slide.type === 'youtube' && (
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          Tempel URL YouTube apa saja (youtu.be / watch?v= / embed).
                        </p>
                      )}
                      {slide.src && slide.type === 'video' && (
                        <video
                          src={slide.src}
                          muted
                          playsInline
                          className="w-full rounded-lg border border-[var(--color-border)] aspect-video object-cover"
                        />
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(form.hero.slides ?? []).length < MAX_SLIDES && (
                <button
                  type="button"
                  onClick={addSlide}
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-xl border border-dashed border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)] transition-colors"
                >
                  <PlusSquareIcon className="h-4 w-4" />
                  Tambah slide
                </button>
              )}
              {imageSlotsLeft > 0 && (
                <MediaBatchButton
                  label="Unggah banyak gambar"
                  aspect={16 / 9}
                  category="beranda"
                  max={imageSlotsLeft}
                  onUploaded={fillSlidesWith}
                />
              )}
            </div>
          </div>
          <Field label="Label lencana">
            <input
              className={inputClass}
              value={form.hero.badge}
              onChange={(e) => setForm((f) => ({ ...f, hero: { ...f.hero, badge: e.target.value } }))}
              placeholder="Portal Resmi Kecamatan Tamalanrea"
            />
          </Field>
          <Field
            label="Judul hero"
            hint="Bungkus kata dengan [u]…[/u] untuk garis bawah dan [c]…[/c] untuk warna aksen — bebas di kata mana saja, atau tanpa keduanya. Contoh: Melayani Warga [u]dengan[/u] [c]Sepenuh Hati[/c]"
          >
            <textarea
              className={`${inputClass} min-h-20`}
              value={form.hero.title ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, hero: { ...f.hero, title: e.target.value } }))}
              placeholder="Melayani Warga [u]dengan[/u] [c]Sepenuh Hati[/c]"
            />
          </Field>
          <HeroTitlePreview title={form.hero.title ?? ''} />
          <Field label="Subjudul">
            <textarea
              className={`${inputClass} min-h-20`}
              value={form.hero.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, hero: { ...f.hero, subtitle: e.target.value } }))}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tombol utama — label">
              <input
                className={inputClass}
                value={form.hero.cta_primary_label}
                onChange={(e) => setForm((f) => ({ ...f, hero: { ...f.hero, cta_primary_label: e.target.value } }))}
              />
            </Field>
            <PageLinkSelect
              label="Tombol utama — tujuan"
              value={form.hero.cta_primary_href}
              onChange={(href) => setForm((f) => ({ ...f, hero: { ...f.hero, cta_primary_href: href } }))}
            />
            <Field label="Tombol kedua — label">
              <input
                className={inputClass}
                value={form.hero.cta_secondary_label}
                onChange={(e) => setForm((f) => ({ ...f, hero: { ...f.hero, cta_secondary_label: e.target.value } }))}
              />
            </Field>
            <PageLinkSelect
              label="Tombol kedua — tujuan"
              value={form.hero.cta_secondary_href}
              onChange={(href) => setForm((f) => ({ ...f, hero: { ...f.hero, cta_secondary_href: href } }))}
            />
          </div>
        </Card>

        {/* Section berita */}
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Judul Section "Berita & Agenda"</h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Berita yang tampil di sini diatur dari menu <b>Berita</b> (sematkan/pin berita, atau biarkan otomatis menampilkan yang terbaru).
          </p>
          <Field label="Judul">
            <input
              className={inputClass}
              value={form.news_section.title}
              onChange={(e) => setForm((f) => ({ ...f, news_section: { ...f.news_section, title: e.target.value } }))}
            />
          </Field>
          <Field label="Subjudul">
            <textarea
              className={`${inputClass} min-h-16`}
              value={form.news_section.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, news_section: { ...f.news_section, subtitle: e.target.value } }))}
            />
          </Field>
        </Card>

        {/* Komitmen */}
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Kartu Komitmen Pelayanan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Label lencana">
              <input
                className={inputClass}
                value={form.commitments.badge}
                onChange={(e) => setForm((f) => ({ ...f, commitments: { ...f.commitments, badge: e.target.value } }))}
              />
            </Field>
            <Field label="Judul section">
              <input
                className={inputClass}
                value={form.commitments.title}
                onChange={(e) => setForm((f) => ({ ...f, commitments: { ...f.commitments, title: e.target.value } }))}
              />
            </Field>
          </div>
          <Field label="Subjudul section">
            <textarea
              className={`${inputClass} min-h-16`}
              value={form.commitments.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, commitments: { ...f.commitments, subtitle: e.target.value } }))}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {form.commitments.items.map((item, i) => (
              <div key={i} className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
                <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase">{COMMITMENT_LABELS[i]}</p>
                <Field label="Judul">
                  <input
                    className={inputClass}
                    value={item.title}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        commitments: {
                          ...f.commitments,
                          items: f.commitments.items.map((it, idx) => (idx === i ? { ...it, title: e.target.value } : it)),
                        },
                      }))
                    }
                  />
                </Field>
                <Field label="Deskripsi">
                  <textarea
                    className={`${inputClass} min-h-20`}
                    value={item.description}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        commitments: {
                          ...f.commitments,
                          items: f.commitments.items.map((it, idx) => (idx === i ? { ...it, description: e.target.value } : it)),
                        },
                      }))
                    }
                  />
                </Field>
              </div>
            ))}
          </div>
        </Card>

        {/* Statistik */}
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Statistik Kecamatan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {form.stats.items.map((item, i) => (
              <div key={i} className="rounded-xl border border-[var(--color-border)] p-4 grid grid-cols-3 gap-3">
                <Field label="Label">
                  <input
                    className={inputClass}
                    value={item.label}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        stats: { items: f.stats.items.map((it, idx) => (idx === i ? { ...it, label: e.target.value } : it)) },
                      }))
                    }
                  />
                </Field>
                <Field label="Angka">
                  <input
                    type="number"
                    step="any"
                    className={inputClass}
                    value={item.value}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        stats: { items: f.stats.items.map((it, idx) => (idx === i ? { ...it, value: Number(e.target.value) } : it)) },
                      }))
                    }
                  />
                </Field>
                <Field label="Akhiran" hint="mis. ' km²'">
                  <input
                    className={inputClass}
                    value={item.suffix}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        stats: { items: f.stats.items.map((it, idx) => (idx === i ? { ...it, suffix: e.target.value } : it)) },
                      }))
                    }
                  />
                </Field>
              </div>
            ))}
          </div>
        </Card>

        {/* CTA */}
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Bagian Ajakan (CTA) Penutup</h2>
          <Field label="Judul">
            <input
              className={inputClass}
              value={form.cta.title}
              onChange={(e) => setForm((f) => ({ ...f, cta: { ...f.cta, title: e.target.value } }))}
            />
          </Field>
          <Field label="Subjudul">
            <textarea
              className={`${inputClass} min-h-16`}
              value={form.cta.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, cta: { ...f.cta, subtitle: e.target.value } }))}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tombol — label">
              <input
                className={inputClass}
                value={form.cta.button_label}
                onChange={(e) => setForm((f) => ({ ...f, cta: { ...f.cta, button_label: e.target.value } }))}
              />
            </Field>
            <PageLinkSelect
              label="Tombol — tujuan"
              value={form.cta.button_href}
              onChange={(href) => setForm((f) => ({ ...f, cta: { ...f.cta, button_href: href } }))}
            />
          </div>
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
