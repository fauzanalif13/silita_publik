import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { orgApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import ImageUploadField from '../../components/ImageUploadField';
import Avatar from '../../components/Avatar';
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
import {
  ORG_MEMBER_TYPES,
  ORG_MEMBER_TYPE_LABELS,
  findHiddenMembers,
  memberTypeContext,
  resolveMemberType,
  type OrgMemberType,
} from '../../lib/organization';
import type { OrgMember } from '../../types';

const LEVEL_LABELS: Record<number, string> = {
  1: 'Camat',
  2: 'Sekretaris',
  3: 'Kasubag / Kasi / Lurah',
  4: 'Staf',
};

const emptyForm = {
  name: '',
  position: '',
  nip: '',
  photo_url: '',
  level: 1,
  parent_id: null as number | null,
  description: '',
  order_no: 0,
  member_type: '' as OrgMemberType | '',
};

/**
 * Peringkat jabatan agar urutan tabel Struktur Organisasi konsisten dengan
 * bagan di landing page publik: Camat → Sekretaris → Kasubag Umum &
 * Kepegawaian → Kasubag Perencanaan/Keuangan → Kasi (kiri→kanan) → lainnya.
 */
function positionRank(position: string): number {
  const p = position.toLowerCase();
  if (p.includes('camat') && !p.includes('sekretaris')) return 0;
  if (p.includes('sekretaris') || p.startsWith('sekcam')) return 1;
  if (p.includes('kasubag') || p.includes('sub bagian') || p.includes('sub-bagian')) {
    if (p.includes('umum') || p.includes('kepegawaian')) return 2;
    if (p.includes('perencanaan') || p.includes('keuangan')) return 3;
    return 4;
  }
  if (p.includes('kasi') || p.includes('seksi')) return 5;
  return 6;
}

/**
 * Urutkan anggota struktur (bukan Lurah) secara deterministik: level dulu,
 * lalu urutan manual (order_no) bila diisi, lalu peringkat jabatan, lalu id —
 * sehingga tidak pernah tampil acak.
 */
function compareStructure(a: OrgMember, b: OrgMember): number {
  if (a.level !== b.level) return a.level - b.level;
  if (a.order_no !== b.order_no) return a.order_no - b.order_no;
  const ra = positionRank(a.position);
  const rb = positionRank(b.position);
  if (ra !== rb) return ra - rb;
  return a.id - b.id;
}

/** Judul seksi + jumlah entri + tombol aksi — dipakai konsisten di seluruh halaman. */
function SectionHeader({
  title,
  subtitle,
  count,
  action,
}: {
  title: string;
  subtitle: string;
  count?: number;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="font-bold text-[var(--color-text-primary)]">{title}</h2>
          {count !== undefined && (
            <span className="text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text-secondary)] px-2 py-0.5 rounded-full">
              {count}
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/** Kelola struktur organisasi (tampil di halaman Profil website publik). */
export default function OrganizationPage() {
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast, showToast } = useToast();

  // --- Modal anggota organisasi ---
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OrgMember | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    orgApi
      .list()
      .then((res) => setMembers(res.data ?? []))
      .catch(() => showToast('Gagal memuat struktur organisasi', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  // Pengelompokan memakai helper bersama agar CMS dan website publik selalu
  // sepakat tentang siapa Lurah dan siapa bukan.
  const ctx = memberTypeContext(members);
  const isLurah = (m: OrgMember) => resolveMemberType(m, ctx) === 'lurah';
  const structureMembers = members.filter((m) => !isLurah(m)).sort(compareStructure);
  const lurahMembers = members.filter(isLurah);
  const camat = members.find((m) => m.level === 1);
  const hiddenMembers = findHiddenMembers(members);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  /** Tambah Lurah — prasetel level 3 & atasan langsung ke Camat. */
  const openCreateLurah = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      level: 3,
      parent_id: camat?.id ?? null,
      position: 'Lurah ',
      member_type: 'lurah',
    });
    setModalOpen(true);
  };

  const openEdit = (m: OrgMember) => {
    setEditing(m);
    setForm({
      name: m.name,
      position: m.position,
      nip: m.nip ?? '',
      photo_url: m.photo_url ?? '',
      level: m.level,
      parent_id: m.parent_id ?? null,
      description: m.description ?? '',
      order_no: m.order_no,
      // Data lama belum punya kelompok eksplisit → isi dengan hasil tebakan
      // supaya admin tinggal menyimpan untuk membakukannya.
      member_type: resolveMemberType(m, ctx),
    });
    setModalOpen(true);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) await orgApi.update(editing.id, form);
      else await orgApi.create(form);
      showToast(editing ? 'Anggota diperbarui' : 'Anggota ditambahkan');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (m: OrgMember) => {
    if (!window.confirm(`Hapus "${m.name}" dari struktur organisasi?`)) return;
    try {
      await orgApi.remove(m.id);
      showToast('Anggota dihapus');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus', 'error');
    }
  };

  /** Calon atasan: anggota dengan level lebih kecil dari level form */
  const parentCandidates = members.filter(
    (m) => m.level < form.level && m.id !== editing?.id,
  );

  /** Tabel anggota — dipakai untuk kedua klaster (Struktur Organisasi & Lurah). */
  const renderTable = (list: OrgMember[], emptyText: string) =>
    list.length === 0 ? (
      <EmptyState title={emptyText} />
    ) : (
      <div className="table-scroll">
        {/* `min-w-[720px]`: tanpa lebar minimum, kolom justru MENYUSUT dan
            memampatkan nama/jabatan menjadi satu huruf per baris di ponsel.
            Dengan lebar minimum, tabel digulir mendatar DI DALAM kartu — bukan
            memaksa seluruh halaman ikut melebar. */}
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-left text-xs text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
              <th className="px-5 py-3 font-semibold"></th>
              <th className="px-5 py-3 font-semibold">Nama &amp; Jabatan</th>
              <th className="px-5 py-3 font-semibold">NIP</th>
              <th className="px-5 py-3 font-semibold">Level</th>
              <th className="px-5 py-3 font-semibold">Atasan</th>
              <th className="px-5 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.map((m) => (
              <tr key={m.id} className="hover:bg-[var(--color-surface)]">
                <td className="pl-5 py-3.5">
                  <Avatar name={m.name} photoUrl={m.photo_url} size={36} />
                </td>
                <td className="px-5 py-3.5">
                  <p className="font-medium break-words text-[var(--color-text-primary)]">
                    {m.name}
                  </p>
                  <p className="text-xs break-words text-[var(--color-text-secondary)]">
                    {m.position}
                  </p>
                </td>
                <td className="px-5 py-3.5 text-xs break-all">{m.nip || '—'}</td>
                <td className="px-5 py-3.5">
                  <span className="text-xs font-medium bg-[var(--color-primary-subtle)] text-[var(--color-primary)] px-2 py-1 rounded-lg">
                    {m.level} · {LEVEL_LABELS[m.level] ?? 'Lainnya'}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-xs break-words">
                  {members.find((p) => p.id === m.parent_id)?.name ?? '—'}
                </td>
                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="text-[var(--color-primary)] font-medium hover:underline mr-4 cursor-pointer"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(m)}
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
    );

  return (
    <div className="space-y-8">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
          Struktur Organisasi
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Bagan organisasi pada halaman Profil website publik. Kantor Kelurahan kini dikelola pada
          menu{' '}
          <Link
            to="/dashboard/kelurahan"
            className="font-medium text-[var(--color-primary)] hover:underline"
          >
            Profil → Kantor Kelurahan
          </Link>
          .
        </p>
      </div>

      {!loading && hiddenMembers.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-400/25 bg-amber-50 dark:bg-amber-500/12 p-4">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
            {hiddenMembers.length} anggota belum tampil di bagan website publik
          </p>
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
            Bagan publik hanya menampilkan Camat, Sekretaris, anggota level 3 di bawah Sekretaris
            (Sub-bagian), serta anggota level 3 di bawah Camat (Kasi &amp; Lurah). Perbaiki level
            atau atasan langsung anggota berikut agar ikut tampil:
          </p>
          <ul className="mt-2 list-inside list-disc space-y-0.5 text-xs break-words text-amber-800 dark:text-amber-200">
            {hiddenMembers.map((m) => (
              <li key={m.id}>
                {m.name} — {m.position} (level {m.level})
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <Loading />
      ) : (
        <>
          {/* Klaster 1: Camat s/d Kasubag/Kasi */}
          <section className="space-y-3">
            <SectionHeader
              title="Struktur Organisasi"
              subtitle="Camat, Sekretaris, Sub-bagian, dan Seksi."
              count={structureMembers.length}
              action={<PrimaryButton onClick={openCreate}>+ Tambah Anggota</PrimaryButton>}
            />
            <Card>{renderTable(structureMembers, 'Belum ada anggota struktur organisasi')}</Card>
          </section>

          {/* Klaster 2: Lurah se-Kecamatan */}
          <section className="space-y-3">
            <SectionHeader
              title="Lurah Kecamatan Tamalanrea"
              subtitle='Setara Kasubag/Kasi — tampil pada bagian "Lurah se-Kecamatan" di website publik.'
              count={lurahMembers.length}
              action={<PrimaryButton onClick={openCreateLurah}>+ Tambah Lurah</PrimaryButton>}
            />
            <Card>{renderTable(lurahMembers, 'Belum ada Lurah yang ditambahkan')}</Card>
          </section>
        </>
      )}

      {/* Modal anggota organisasi */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Ubah Anggota Organisasi' : 'Tambah Anggota Organisasi'}
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Nama lengkap (beserta gelar)">
            <input
              className={inputClass}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="mis. Andi Patiroi, SH, M.H"
              required
            />
          </Field>
          <Field label="Jabatan">
            <input
              className={inputClass}
              value={form.position}
              onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))}
              placeholder="mis. Camat Tamalanrea"
              required
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="NIP (opsional)">
              <input
                className={inputClass}
                value={form.nip}
                onChange={(e) => setForm((f) => ({ ...f, nip: e.target.value }))}
              />
            </Field>
            <Field label="Urutan tampil">
              <input
                className={inputClass}
                type="number"
                min={0}
                value={form.order_no}
                // `Number('')` bernilai 0 — tanpa penjagaan, mengosongkan kolom
                // (mis. untuk mengetik ulang "12") diam-diam menyetel urutan ke 0.
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    order_no: e.target.value === '' ? f.order_no : Number(e.target.value),
                  }))
                }
              />
            </Field>
          </div>
          <Field
            label="Kelompok pada bagan publik"
            hint="Menentukan di baris mana anggota ini muncul di halaman Profil website publik. Sebelumnya ditebak dari teks jabatan — sekarang dipilih langsung agar tidak pernah salah tempat."
          >
            <select
              className={inputClass}
              value={form.member_type}
              onChange={(e) =>
                setForm((f) => ({ ...f, member_type: e.target.value as OrgMemberType | '' }))
              }
            >
              <option value="">— Tentukan otomatis dari level &amp; jabatan —</option>
              {ORG_MEMBER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ORG_MEMBER_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Level hierarki">
              <select
                className={inputClass}
                value={form.level}
                onChange={(e) =>
                  setForm((f) => ({ ...f, level: Number(e.target.value), parent_id: null }))
                }
              >
                {[1, 2, 3, 4].map((lv) => (
                  <option key={lv} value={lv}>
                    {lv} — {LEVEL_LABELS[lv]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Atasan langsung">
              <select
                className={inputClass}
                value={form.parent_id ?? ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    parent_id: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                disabled={form.level === 1}
              >
                <option value="">— Tidak ada —</option>
                {parentCandidates.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.position})
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <ImageUploadField
            label="Foto (opsional)"
            value={form.photo_url}
            onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))}
            category="organization"
            aspect={3 / 4}
            showRatio
            hint="Foto setengah badan, rasio potret."
          />
          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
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
