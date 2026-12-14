// ============================================================================
// CMS → Profil → "Konten Halaman Profil"
// ----------------------------------------------------------------------------
// Mengelola SELURUH konten halaman /profil website publik dalam satu setting
// JSON (`profil`):
//   1. Header halaman   → ProfilHero
//   2. Visi & Misi      → VisiMisi (dua kartu)
//   3. Kartu keselarasan visi-misi Wali Kota → VisiMisi (kartu biru)
//   4. Profil Wilayah   → WilayahSection (narasi, Data Wilayah, Batas Wilayah)
//   5. Judul seksi Struktur Organisasi → OrgChart
//   6. Judul seksi Kantor Kelurahan    → KelurahanGrid
//
// Anggota organisasi & data kelurahan tetap dikelola di halaman tersendiri
// (Profil → Struktur Organisasi / Kantor Kelurahan) karena keduanya CRUD
// berbasis daftar, bukan konten teks.
//
// Berkas ini sengaja hanya menjadi WADAH: memuat data, memvalidasi, menyimpan.
// Markup tiap seksi tinggal di `./profil/*Section.tsx` agar satu berkas tidak
// tumbuh menjadi ratusan baris JSX yang sulit ditelusuri.
// ============================================================================

import { useMemo, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { settingsApi } from '../../lib/api';
import { DEFAULT_PROFIL, cleanProfil, normalizeProfil } from '../../lib/profil';
import { useToast } from '../../hooks/useToast';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { Loading } from '../../components/ui';
import SaveBar from '../../components/SaveBar';
import PageHeader from '../../components/PageHeader';
import SectionCard from './profil/SectionCard';
import HeadingFields from './profil/HeadingFields';
import HeaderSection from './profil/HeaderSection';
import VisiMisiSection from './profil/VisiMisiSection';
import AlignmentSection from './profil/AlignmentSection';
import WilayahSection from './profil/WilayahSection';
import type { ProfilSectionHeading, ProfilSetting } from '../../types';

/** Pintasan seksi — form ini panjang; tanpa pintasan admin harus menggulir jauh. */
const JUMP_LINKS = [
  { id: 'seksi-header', label: 'Header' },
  { id: 'seksi-visi-misi', label: 'Visi & Misi' },
  { id: 'seksi-keselarasan', label: 'Keselarasan Wali Kota' },
  { id: 'seksi-wilayah', label: 'Profil Wilayah' },
  { id: 'seksi-organisasi', label: 'Struktur Organisasi' },
  { id: 'seksi-kelurahan', label: 'Kantor Kelurahan' },
];

const HTTP_URL = /^https?:\/\//i;

export default function ProfilePage() {
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<ProfilSetting>({
    load: () => settingsApi.getProfil(),
    save: (v, since) => settingsApi.saveProfil(v, since),
    fallback: DEFAULT_PROFIL,
    normalize: normalizeProfil,
    notify: showToast,
    label: 'konten profil',
  });
  const form = doc.value;
  useUnsavedChanges(doc.dirty);

  /** Pembaruan bertipe untuk field tingkat atas. */
  const set = <K extends keyof ProfilSetting>(key: K, value: ProfilSetting[K]) =>
    doc.setValue((f) => ({ ...f, [key]: value }));

  // `normalizeProfil` menjamin seluruh sub-objek terisi, jadi aman diambil
  // langsung tanpa optional chaining berulang di seluruh JSX.
  const hero = form.hero!;
  const visiMisi = form.visi_misi!;
  const alignment = form.alignment!;
  const wilayah = form.wilayah!;

  /** Peringatan isi yang belum lengkap — ditampilkan di atas tombol simpan. */
  const warnings = useMemo(() => {
    const list: string[] = [];
    if (!form.visi.trim()) list.push('Visi masih kosong.');
    if (form.misi.filter((m) => m.trim()).length === 0)
      list.push('Misi belum berisi satu butir pun.');
    if (!hero.title.trim()) list.push('Judul header halaman masih kosong.');
    if (alignment.enabled && !alignment.title.trim())
      list.push('Kartu keselarasan aktif tetapi judulnya kosong.');
    if (alignment.enabled && alignment.source_url.trim() && !HTTP_URL.test(alignment.source_url))
      list.push('Tautan sumber harus diawali http:// atau https://.');
    if (wilayah.enabled && wilayah.paragraphs.filter((p) => p.trim()).length === 0)
      list.push('Seksi Profil Wilayah aktif tetapi belum ada paragraf narasi.');
    return list;
  }, [form.visi, form.misi, hero.title, alignment, wilayah]);

  /** Galat yang memblokir penyimpanan (bukan sekadar peringatan). */
  const blocking = useMemo(() => {
    if (!form.visi.trim()) return 'Visi wajib diisi.';
    if (form.misi.filter((m) => m.trim()).length === 0) return 'Misi minimal satu butir.';
    if (alignment.enabled && alignment.source_url.trim() && !HTTP_URL.test(alignment.source_url))
      return 'Tautan sumber harus diawali http:// atau https://.';
    return null;
  }, [form.visi, form.misi, alignment]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (blocking) {
      showToast(blocking, 'error');
      return;
    }
    if (await doc.persist(cleanProfil(form))) {
      showToast('Konten halaman Profil berhasil disimpan');
    }
  };

  if (doc.loading) return <Loading />;

  return (
    <div className="min-w-0 max-w-3xl space-y-5">
      {toast}

      <PageHeader
        title="Profil — Konten Halaman"
        description={
          <>
            Seluruh teks halaman Profil website publik. Daftar anggota dikelola di{' '}
            <Link
              to="/dashboard/organisasi"
              className="font-medium text-[var(--color-primary)] hover:underline"
            >
              Struktur Organisasi
            </Link>
            , data kelurahan di{' '}
            <Link
              to="/dashboard/kelurahan"
              className="font-medium text-[var(--color-primary)] hover:underline"
            >
              Kantor Kelurahan
            </Link>
            .
          </>
        }
        hero={{
          pageName: 'Profil',
          value: form.hero_image ?? '',
          onChange: (url) => set('hero_image', url),
        }}
      />

      <nav aria-label="Pintasan seksi" className="flex flex-wrap gap-2">
        {JUMP_LINKS.map((l) => (
          <a
            key={l.id}
            href={`#${l.id}`}
            className="rounded-full border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            {l.label}
          </a>
        ))}
      </nav>

      <form onSubmit={onSubmit} className="min-w-0 space-y-6">
        <HeaderSection value={hero} onChange={(v) => set('hero', v)} />

        <VisiMisiSection
          titles={visiMisi}
          visi={form.visi}
          misi={form.misi}
          catatan={form.catatan ?? ''}
          onTitlesChange={(v) => set('visi_misi', v)}
          onVisiChange={(v) => set('visi', v)}
          onMisiChange={(v) => set('misi', v)}
          onCatatanChange={(v) => set('catatan', v)}
        />

        <AlignmentSection value={alignment} onChange={(v) => set('alignment', v)} />

        <WilayahSection value={wilayah} onChange={(v) => set('wilayah', v)} />

        <SectionCard
          anchorId="seksi-organisasi"
          title="5. Judul seksi Struktur Organisasi"
          description="Hanya teks pengantar bagan. Anggotanya dikelola di menu Struktur Organisasi."
        >
          <HeadingFields
            value={form.organisasi as ProfilSectionHeading}
            onChange={(v) => set('organisasi', v)}
            titlePlaceholder="Struktur Organisasi"
          />
        </SectionCard>

        <SectionCard
          anchorId="seksi-kelurahan"
          title="6. Judul seksi Kantor Kelurahan"
          description="Hanya teks pengantar grid kelurahan. Datanya dikelola di menu Kantor Kelurahan."
        >
          <HeadingFields
            value={form.kelurahan_section as ProfilSectionHeading}
            onChange={(v) => set('kelurahan_section', v)}
            titlePlaceholder="Kantor Kelurahan"
          />
        </SectionCard>

        <SaveBar
          saving={doc.saving}
          dirty={doc.dirty}
          loadFailed={doc.loadFailed}
          onReload={doc.reload}
          label="Simpan Konten Profil"
          warnings={warnings}
        />
      </form>
    </div>
  );
}
