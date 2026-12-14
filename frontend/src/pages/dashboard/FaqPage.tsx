import { useMemo, useState, type FormEvent } from 'react';
import { settingsApi } from '../../lib/api';
import { DEFAULT_FAQ } from '../../lib/faq';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import PageHeader from '../../components/PageHeader';
import SaveBar from '../../components/SaveBar';
import {
  Card,
  Field,
  Loading,
  SecondaryButton,
  inputClass,
} from '../../components/ui';
import { FAQ_CATEGORY_SUGGESTIONS, type FaqItem, type FaqSetting } from '../../types';

/**
 * Kelola halaman Tanya Jawab (FAQ) website publik — /faq.
 *
 * KENAPA HALAMAN INI PENTING (konteks untuk yang menyunting nanti):
 * Halaman FAQ dibuat khusus untuk menangkap pencarian Google berbentuk
 * pertanyaan, yang merupakan mayoritas cara warga mencari ("kecamatan
 * tamalanrea buka jam berapa", "syarat surat keterangan tamalanrea").
 * Daftar tanya-jawab ini juga dikirim ke Google sebagai structured data
 * FAQPage, sehingga hasil pencarian situs berpeluang tampil dengan daftar
 * pertanyaan yang bisa dibuka langsung di halaman hasil Google.
 *
 * Karena itu editor ini menampilkan penghitung kata pada jawaban: jawaban
 * 40–70 kata adalah rentang yang paling mungkin dikutip Google sebagai kotak
 * jawaban di atas hasil nomor 1. Lebih panjang akan terpotong.
 */

/** Hitung kata untuk memandu panjang jawaban. */
function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Nasihat singkat tentang panjang jawaban, berdasarkan jumlah kata. */
function answerHint(count: number): { text: string; tone: 'ok' | 'warn' | 'muted' } {
  if (count === 0) return { text: 'Belum ada jawaban', tone: 'muted' };
  if (count < 25) return { text: `${count} kata — terlalu singkat untuk dikutip Google`, tone: 'warn' };
  if (count <= 70) return { text: `${count} kata — panjang ideal`, tone: 'ok' };
  return { text: `${count} kata — kemungkinan terpotong di hasil pencarian`, tone: 'warn' };
}

/** Satu kartu penyunting butir FAQ. */
function FaqItemEditor({
  item,
  index,
  total,
  categories,
  onChange,
  onRemove,
  onMove,
}: {
  item: FaqItem;
  index: number;
  total: number;
  categories: string[];
  onChange: (patch: Partial<FaqItem>) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  // Kartu bisa dilipat agar daftar panjang tetap mudah ditelusuri. Ini murni
  // tampilan CMS dan tidak berpengaruh pada website publik.
  const [open, setOpen] = useState(false);
  const hint = answerHint(wordCount(item.answer));

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        item.hidden
          ? 'border-dashed border-[var(--color-border)] bg-black/[0.02] dark:bg-white/[0.02]'
          : 'border-[var(--color-border)]'
      }`}
    >
      {/* Baris ringkas — selalu terlihat */}
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex-1 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              {item.category || 'Tanpa kategori'}
            </span>
            {item.hidden && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400">
                Disembunyikan
              </span>
            )}
            <span
              className={`text-xs ${
                hint.tone === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : hint.tone === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--color-text-secondary)]'
              }`}
            >
              {hint.text}
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--color-text-primary)] mt-1.5">
            {item.question || <span className="italic opacity-60">Pertanyaan belum diisi</span>}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            {open ? 'Klik untuk menutup' : 'Klik untuk menyunting'}
          </p>
        </button>

        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => onMove(-1)}
              disabled={index === 0}
              title="Pindah ke atas"
              className="px-2 py-0.5 text-xs rounded border border-[var(--color-border)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => onMove(1)}
              disabled={index === total - 1}
              title="Pindah ke bawah"
              className="px-2 py-0.5 text-xs rounded border border-[var(--color-border)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              ↓
            </button>
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="text-red-600 dark:text-red-300 text-xs hover:underline cursor-pointer"
          >
            Hapus
          </button>
        </div>
      </div>

      {/* Isi penyunting — hanya saat dibuka */}
      {open && (
        <div className="space-y-4 pt-3 border-t border-[var(--color-border)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kategori">
              <input
                className={inputClass}
                list="faq-kategori"
                value={item.category}
                onChange={(e) => onChange({ category: e.target.value })}
                placeholder="mis. Lokasi & Jam"
              />
              {/* Daftar saran; admin tetap bisa menulis kategori baru. */}
              <datalist id="faq-kategori">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="Urutan dalam kategori">
              <input
                type="number"
                min={1}
                className={inputClass}
                value={item.order_no}
                onChange={(e) => onChange({ order_no: Number(e.target.value) || 1 })}
              />
            </Field>
          </div>

          <Field label="Pertanyaan">
            <input
              className={inputClass}
              value={item.question}
              onChange={(e) => onChange({ question: e.target.value })}
              placeholder="Tulis persis seperti yang diketikkan warga di Google"
            />
          </Field>

          <Field label="Jawaban">
            <textarea
              className={`${inputClass} min-h-32`}
              value={item.answer}
              onChange={(e) => onChange({ answer: e.target.value })}
              placeholder="Kalimat pertama harus sudah menjawab tuntas — bagian itulah yang dikutip Google."
            />
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">
              Kalimat <b>pertama</b> harus sudah menjawab tuntas; kalimat berikutnya baru memberi
              konteks. Panjang ideal 40–70 kata.
            </p>
          </Field>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(item.hidden)}
              onChange={(e) => onChange({ hidden: e.target.checked })}
              className="mt-0.5 cursor-pointer"
            />
            <span className="text-sm text-[var(--color-text-primary)]">
              Sembunyikan dari website publik
              <span className="block text-xs text-[var(--color-text-secondary)]">
                Teksnya tetap tersimpan di sini, tetapi tidak ditampilkan di halaman /faq dan tidak
                dikirim ke Google. Berguna untuk menyiapkan jawaban lebih dulu, atau menyembunyikan
                sementara informasi yang sedang berubah.
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}

export default function FaqPage() {
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<FaqSetting>({
    load: () => settingsApi.getFaq(),
    save: (v, since) => settingsApi.saveFaq(v, since),
    // Belum pernah disimpan → tampilkan isi bawaan sebagai titik awal, bukan
    // halaman kosong. Isi bawaan ini sama dengan yang sedang tayang di website
    // publik, jadi apa yang terlihat di sini memang mencerminkan keadaan nyata.
    fallback: DEFAULT_FAQ,
    normalize: (raw: FaqSetting) => (raw?.items?.length ? raw : DEFAULT_FAQ),
    notify: showToast,
    label: 'daftar Tanya Jawab',
  });
  const form = doc.value;
  const setForm = doc.setValue;
  useUnsavedChanges(doc.dirty);

  /** Kategori yang sudah dipakai + saran bawaan, tanpa duplikat. */
  const categories = useMemo(() => {
    const used = form.items.map((i) => i.category).filter(Boolean);
    return [...new Set([...used, ...FAQ_CATEGORY_SUGGESTIONS])];
  }, [form.items]);

  const visibleCount = form.items.filter((i) => !i.hidden).length;
  const hiddenCount = form.items.length - visibleCount;

  const updateItem = (index: number, patch: Partial<FaqItem>) =>
    setForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === index ? { ...it, ...patch } : it)),
    }));

  const removeItem = (index: number) =>
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== index) }));

  const addItem = () =>
    setForm((f) => ({
      ...f,
      items: [
        ...f.items,
        {
          question: '',
          answer: '',
          category: FAQ_CATEGORY_SUGGESTIONS[0],
          // Urutan baru = setelah butir terakhir, supaya tidak menimpa urutan
          // yang sudah ditata admin.
          order_no: f.items.length + 1,
          hidden: false,
        },
      ],
    }));

  const moveItem = (index: number, direction: -1 | 1) =>
    setForm((f) => {
      const next = [...f.items];
      const target = index + direction;
      if (target < 0 || target >= next.length) return f;
      [next[index], next[target]] = [next[target], next[index]];
      // Urutan disegarkan mengikuti posisi baru agar angka `order_no` tidak
      // bertentangan dengan urutan yang terlihat admin.
      return { ...f, items: next.map((it, i) => ({ ...it, order_no: i + 1 })) };
    });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Butir tanpa pertanyaan atau tanpa jawaban akan tampil rusak di website
    // publik dan ditolak Google sebagai structured data. Lebih baik dicegah
    // di sini daripada baru terlihat setelah tayang.
    const incomplete = form.items.findIndex((i) => !i.question.trim() || !i.answer.trim());
    if (incomplete !== -1) {
      showToast(`Butir #${incomplete + 1} belum lengkap — pertanyaan dan jawaban wajib diisi`, 'error');
      return;
    }

    if (await doc.persist()) showToast('Tanya Jawab berhasil disimpan');
  };

  if (doc.loading) return <Loading />;

  return (
    <div className="space-y-5 max-w-3xl">
      {toast}

      <PageHeader
        title="Tanya Jawab (FAQ)"
        description={
          <>
            Mengelola halaman <b>/faq</b> website publik. Halaman ini dibuat untuk menangkap
            pencarian Google berbentuk pertanyaan — mayoritas cara warga mencari informasi. Daftar di
            bawah juga dikirim ke Google sebagai data terstruktur, sehingga hasil pencarian situs
            berpeluang tampil dengan daftar pertanyaan yang bisa dibuka langsung.
          </>
        }
        hero={{
          pageName: 'Tanya Jawab',
          value: form.hero_image ?? '',
          onChange: (url) => setForm((f) => ({ ...f, hero_image: url })),
        }}
      />

      <form onSubmit={onSubmit} className="space-y-6">
        <Card className="p-6 space-y-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Judul Halaman</h2>
          <Field label="Judul">
            <input
              className={inputClass}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Tanya Jawab"
            />
          </Field>
          <Field label="Deskripsi singkat">
            <textarea
              className={`${inputClass} min-h-20`}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Kalimat pengantar di bawah judul halaman."
            />
          </Field>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-bold text-[var(--color-text-primary)]">Daftar Pertanyaan</h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                {form.items.length} butir · {visibleCount} tampil
                {hiddenCount > 0 && ` · ${hiddenCount} disembunyikan`}
              </p>
            </div>
            <SecondaryButton type="button" onClick={addItem}>
              + Tambah Pertanyaan
            </SecondaryButton>
          </div>

          <div className="space-y-3">
            {form.items.map((item, i) => (
              <FaqItemEditor
                key={i}
                item={item}
                index={i}
                total={form.items.length}
                categories={categories}
                onChange={(patch) => updateItem(i, patch)}
                onRemove={() => removeItem(i)}
                onMove={(d) => moveItem(i, d)}
              />
            ))}
            {form.items.length === 0 && (
              <p className="text-xs text-[var(--color-text-secondary)] italic">
                Belum ada pertanyaan. Halaman /faq akan menampilkan daftar bawaan selama daftar ini
                kosong, sehingga halaman publik tidak pernah tampil hampa.
              </p>
            )}
          </div>
        </Card>

        <SaveBar
          saving={doc.saving}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
        />
      </form>
    </div>
  );
}
