import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { newsApi, settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import PageHeader from '../../components/PageHeader';
import { Badge, Card, EmptyState, Loading, PrimaryButton, SecondaryButton, inputClass } from '../../components/ui';
import { NEWS_CATEGORIES, NEWS_REGIONS, regionLabel, type BeritaSetting, type News } from '../../types';
import { newsSeoIssues } from '../../lib/seoBerita';
import { PinIcon } from '../../components/icons';

const LIMIT = 10;

/**
 * Ringkasan kelengkapan SEO satu berita.
 *
 * Sengaja hanya INFORMATIF — tidak ada yang diblokir, tidak ada berita yang
 * disembunyikan. Tujuannya membuat berita yang perlu dirapikan langsung terlihat
 * dari daftar, karena memeriksanya dengan membuka satu per satu tidak praktis
 * begitu beritanya sudah banyak.
 *
 * Setiap badge punya `title` berisi penjelasan lengkap, jadi alasannya bisa
 * dibaca tanpa perlu menghafal artinya.
 */
function SeoCell({ news }: { news: News }) {
  const issues = newsSeoIssues(news);

  if (issues.length === 0) {
    return (
      <Badge tone="success">Lengkap</Badge>
    );
  }

  return (
    <div className="flex max-w-48 flex-wrap gap-1">
      {issues.map((issue) => (
        <span key={issue.label} title={issue.detail} className="cursor-help">
          <Badge tone="warning">{issue.label}</Badge>
        </span>
      ))}
    </div>
  );
}

/** Daftar & pengelolaan berita */
export default function NewsListPage() {
  const [items, setItems] = useState<News[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  /** Slug wilayah terpilih pada filter — kosong = semua wilayah. */
  const [region, setRegion] = useState('');
  const [status, setStatus] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const { toast, showToast } = useToast();

  // Gambar hero disimpan pada setting `berita` yang terpisah dari daftar
  // berita. `doc.persist` menyebar nilai lama, jadi field lain pada setting itu
  // tidak ikut terhapus bila kelak ditambahkan.
  const heroDoc = useSettingDoc<BeritaSetting>({
    load: () => settingsApi.getBerita(),
    save: (v, since) => settingsApi.saveBerita(v, since),
    fallback: { hero_image: '' },
    notify: showToast,
    label: 'gambar hero halaman Berita',
  });

  const saveHero = async (url: string) => {
    if (await heroDoc.persist({ ...heroDoc.value, hero_image: url })) {
      showToast(url ? 'Gambar hero disimpan' : 'Gambar hero dihapus');
    }
  };

  const load = useCallback(() => {
    newsApi
      .list({ page, q, category, status, region })
      .then((res) => {
        setItems(res.data ?? []);
        setTotal(res.total ?? 0);
      })
      .catch(() => showToast('Gagal memuat berita', 'error'))
      .finally(() => setLoading(false));
  }, [page, q, category, status, region, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const onDelete = async (item: News) => {
    if (!window.confirm(`Hapus berita "${item.title}"? Berita juga hilang dari website publik.`)) return;
    try {
      await newsApi.remove(item.id);
      showToast('Berita dihapus');
      load();
    } catch {
      showToast('Gagal menghapus berita', 'error');
    }
  };

  const onTogglePin = async (item: News) => {
    try {
      await newsApi.update(item.id, { ...item, is_pinned: !item.is_pinned });
      showToast(item.is_pinned ? 'Sematan dilepas' : 'Berita disematkan di beranda');
      load();
    } catch {
      showToast('Gagal mengubah sematan', 'error');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  // Filter tanggal diterapkan di sisi klien pada halaman yang sedang tampil.
  const visibleItems = dateFilter
    ? items.filter((n) => (n.published_at ?? '').slice(0, 10) === dateFilter)
    : items;

  return (
    <div className="space-y-5">
      {toast}
      <PageHeader
        title="Berita"
        description="Berita yang terbit langsung tampil di website publik Kecamatan Tamalanrea."
        actions={
          <Link to="/dashboard/berita/baru">
            <PrimaryButton>+ Tulis Berita</PrimaryButton>
          </Link>
        }
        hero={{
          pageName: 'Berita',
          value: heroDoc.value.hero_image ?? '',
          onChange: saveHero,
          autoSaved: true, // halaman ini tanpa tombol Simpan — persist seketika
        }}
      />

      {/* Filter */}
      <Card className="p-4 flex flex-col sm:flex-row sm:flex-wrap gap-3">
        <input
          className={`${inputClass} sm:flex-1 sm:min-w-48`}
          placeholder="Cari judul berita…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          className={`${inputClass} sm:w-44 capitalize`}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua kategori</option>
          {NEWS_CATEGORIES.map((c) => (
            <option key={c} value={c} className="capitalize">
              {c}
            </option>
          ))}
        </select>
        <select
          className={`${inputClass} sm:w-52`}
          value={region}
          onChange={(e) => {
            setRegion(e.target.value);
            setPage(1);
          }}
          title="Saring berdasarkan wilayah terkait"
        >
          <option value="">Semua wilayah</option>
          {NEWS_REGIONS.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.label}
            </option>
          ))}
        </select>
        <select
          className={`${inputClass} sm:w-36`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua status</option>
          <option value="published">Terbit</option>
          <option value="draft">Draft</option>
        </select>
        <input
          type="date"
          className={`${inputClass} sm:w-44`}
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          title="Saring berdasarkan tanggal terbit"
        />
      </Card>

      <Card>
        {loading ? (
          <Loading />
        ) : visibleItems.length === 0 ? (
          <EmptyState
            title={dateFilter ? 'Tidak ada berita pada tanggal ini' : 'Belum ada berita'}
            subtitle={dateFilter ? 'Coba tanggal lain atau hapus filter tanggal.' : 'Klik “Tulis Berita” untuk membuat berita pertama.'}
          />
        ) : (
          <div className="table-scroll">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                  <th className="px-5 py-3 font-semibold">Judul</th>
                  <th className="px-5 py-3 font-semibold">Kategori</th>
                  <th className="px-5 py-3 font-semibold">Wilayah</th>
                  <th className="px-5 py-3 font-semibold">Tanggal</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Beranda</th>
                  {/* Kelengkapan SEO per baris. Dengan berita yang sudah banyak,
                      memeriksanya dengan membuka tiap berita satu per satu tidak
                      praktis — dan itulah yang membuat berita lama tidak pernah
                      dirapikan. */}
                  <th className="px-5 py-3 font-semibold">SEO</th>
                  <th className="px-5 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleItems.map((n) => (
                  <tr key={n.id} className="hover:bg-[var(--color-surface)]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[var(--color-text-primary)] line-clamp-1">{n.title}</p>
                      <p className="text-xs text-[var(--color-text-secondary)]">/{n.slug}</p>
                    </td>
                    <td className="px-5 py-3.5 capitalize">{n.category}</td>
                    <td className="px-5 py-3.5">
                      {n.regions?.length ? (
                        <div className="flex flex-wrap gap-1 max-w-56">
                          {n.regions.map((slug) => (
                            <Badge key={slug} tone="neutral">
                              {regionLabel(slug).replace(/^Kelurahan /, '')}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-text-secondary)]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {new Date(n.published_at).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={n.is_published ? 'success' : 'warning'}>
                        {n.is_published ? 'Terbit' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => onTogglePin(n)}
                        className="cursor-pointer"
                        title={n.is_pinned ? 'Lepas sematan dari beranda' : 'Sematkan di beranda'}
                      >
                        <Badge tone={n.is_pinned ? 'warning' : 'neutral'}>
                          {n.is_pinned ? (
                            <>
                              <PinIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                              {`Disematkan${n.pin_order ? ` #${n.pin_order}` : ''}`}
                            </>
                          ) : (
                            'Sematkan'
                          )}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <SeoCell news={n} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Link
                        to={`/dashboard/berita/${n.id}/edit`}
                        className="text-[var(--color-primary)] font-medium hover:underline mr-4"
                      >
                        Ubah
                      </Link>
                      <button
                        onClick={() => onDelete(n)}
                        className="text-red-600 dark:text-red-300 font-medium hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Paginasi */}
        {!loading && total > LIMIT && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-[var(--color-border)] text-sm">
            <p className="text-[var(--color-text-secondary)]">
              {total} berita · halaman {page}/{totalPages}
            </p>
            <div className="flex gap-2">
              <SecondaryButton disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                ← Sebelumnya
              </SecondaryButton>
              <SecondaryButton disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Berikutnya →
              </SecondaryButton>
            </div>
          </div>
        )}
      </Card>

    </div>
  );
}
