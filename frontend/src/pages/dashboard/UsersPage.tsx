import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { usersApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import Avatar from '../../components/Avatar';
import { LockIcon } from '../../components/icons';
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
import {
  ASSIGNABLE_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  primaryRole,
  type Role,
  type User,
} from '../../types';
import {
  PROFILE_GROUPS,
  profileToForm,
  type ProfileKey,
} from '../../lib/employeeFields';

const STATUS_OPTIONS = ['PNS', 'PPPK'];

const roleTone = (role: Role) =>
  role === 'superadmin'
    ? 'error'
    : role === 'admin_website' || role === 'admin_surat' || role === 'admin'
      ? 'info'
      : role === 'atasan'
        ? 'warning'
        : 'neutral';

type FormState = {
  username: string;
  name: string;
  email: string;
  position: string;
  password: string;
  is_active: boolean;
  roles: Role[];
  profile: Record<ProfileKey, string>;
};

const buildForm = (u?: User): FormState => ({
  username: u?.username ?? '',
  name: u?.name ?? '',
  email: u?.email ?? '',
  position: u?.position ?? '',
  password: '',
  is_active: u?.is_active ?? true,
  roles: u?.roles ?? ['staff'],
  profile: profileToForm(u?.profile),
});

/** Manajemen pengguna SILITA — khusus Superadmin */
export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [origins, setOrigins] = useState<string[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Pencarian & filter
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [originFilter, setOriginFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modal form (create/edit) & detail
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(buildForm());
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<User | null>(null);

  const { toast, showToast } = useToast();

  const load = useCallback(
    (params: { q?: string; role?: string; origin?: string; section?: string; status?: string }) => {
      setLoading(true);
      usersApi
        .list(params)
        .then((res) => setUsers(res.data ?? []))
        .catch(() => showToast('Gagal memuat pengguna', 'error'))
        .finally(() => setLoading(false));
    },
    [showToast],
  );

  // Muat opsi dropdown filter (asal & Bagian/Seksi) sekali.
  useEffect(() => {
    usersApi
      .filters()
      .then((res) => {
        setOrigins(res.data?.origins ?? []);
        setSections(res.data?.sections ?? []);
      })
      .catch(() => {});
  }, []);

  const filterParams = () => ({
    q,
    role: roleFilter,
    origin: originFilter,
    section: sectionFilter,
    status: statusFilter,
  });

  // Muat ulang saat filter berubah (pencarian di-debounce).
  useEffect(() => {
    const t = setTimeout(
      () => load({ q, role: roleFilter, origin: originFilter, section: sectionFilter, status: statusFilter }),
      q ? 300 : 0,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, roleFilter, originFilter, sectionFilter, statusFilter, load]);

  const reload = () => load(filterParams());

  const openCreate = () => {
    setEditing(null);
    setForm(buildForm());
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setForm(buildForm(u));
    setModalOpen(true);
  };

  const openDetail = async (u: User) => {
    // Ambil detail lengkap (memastikan profil termuat).
    try {
      const res = await usersApi.get(u.id);
      setDetail(res.data ?? u);
    } catch {
      setDetail(u);
    }
  };

  const toggleRole = (r: Role, checked: boolean) => {
    setForm((f) => {
      const set = new Set(f.roles);
      if (checked) set.add(r);
      else set.delete(r);
      set.add('staff'); // staff = status dasar, selalu ada
      return { ...f, roles: Array.from(set) };
    });
  };

  const setProfileField = (k: ProfileKey, v: string) =>
    setForm((f) => ({ ...f, profile: { ...f.profile, [k]: v } }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      username: form.username,
      name: form.name,
      email: form.email,
      position: form.profile.job_title || form.position,
      roles: form.roles,
      is_active: form.is_active,
      profile: form.profile,
      ...(form.password ? { password: form.password } : {}),
    };
    try {
      if (editing) await usersApi.update(editing.id, payload);
      else await usersApi.create(payload);
      showToast(editing ? 'Pengguna diperbarui' : 'Pengguna dibuat');
      setModalOpen(false);
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengguna', 'error');
    } finally {
      setSaving(false);
    }
  };

  const onReset = async (u: User) => {
    if (!window.confirm(`Reset kata sandi "${u.name}" Sandi lama tidak berlaku lagi.`))
      return;
    try {
      const res = await usersApi.resetPassword(u.id);
      window.prompt(`Kata sandi baru "${u.name}" (salin sekarang):`, res.data?.password ?? '');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mereset kata sandi', 'error');
    }
  };

  const onToggleActive = async (u: User) => {
    try {
      const res = await usersApi.setActive(u.id);
      const next = res.data?.is_active ?? !u.is_active;
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, is_active: next } : x)));
      showToast(next ? 'Akun diaktifkan' : 'Akun dinonaktifkan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status akun', 'error');
    }
  };

  const onDelete = async (u: User) => {
    if (!window.confirm(`Hapus akun "${u.name}" (@${u.username})?`)) return;
    try {
      await usersApi.remove(u.id);
      showToast('Pengguna dihapus');
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus pengguna', 'error');
    }
  };

  const hasFilter = !!(q || roleFilter || originFilter || sectionFilter || statusFilter);
  const clearFilters = () => {
    setQ('');
    setRoleFilter('');
    setOriginFilter('');
    setSectionFilter('');
    setStatusFilter('');
  };

  return (
    <div className="space-y-5">
      {toast}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
            Manajemen Pengguna
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Kelola akun pegawai Kecamatan Tamalanrea beserta peran & penempatannya.
          </p>
        </div>
        <PrimaryButton onClick={openCreate}>+ Tambah Pengguna</PrimaryButton>
      </div>

      {/* Toolbar pencarian & filter */}
      <Card className="p-4 space-y-3">
        <input
          className={inputClass}
          placeholder="Cari nama, NIP, jabatan, unit, email…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select className={inputClass} value={originFilter} onChange={(e) => setOriginFilter(e.target.value)}>
            <option value="">Semua Asal / Penempatan</option>
            {origins.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <select className={inputClass} value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)}>
            <option value="">Semua Bagian / Seksi</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select className={inputClass} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">Semua Peran</option>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <select className={inputClass} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Semua Status Pegawai</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        {hasFilter && (
          <div className="flex justify-end">
            <button
              onClick={clearFilters}
              className="text-sm text-[var(--color-text-secondary)] hover:underline cursor-pointer"
            >
              Reset filter
            </button>
          </div>
        )}
      </Card>

      <Card>
        {loading ? (
          <Loading />
        ) : users.length === 0 ? (
          <EmptyState
            title={hasFilter ? 'Tidak ada pengguna yang cocok' : 'Belum ada pengguna'}
            subtitle={hasFilter ? 'Coba ubah kata kunci atau filter.' : undefined}
          />
        ) : (
          <>
            <div className="px-5 pt-4 text-xs text-[var(--color-text-secondary)]">
              Menampilkan <span className="font-semibold">{users.length}</span> pengguna
            </div>
            <div className="table-scroll">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                    <th className="px-5 py-3 font-semibold"></th>
                    <th className="px-5 py-3 font-semibold">Pengguna</th>
                    <th className="px-5 py-3 font-semibold">Penempatan</th>
                    <th className="px-5 py-3 font-semibold">Peran</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {users.map((u) => (
                    <tr
                      key={u.id}
                      className="hover:bg-[var(--color-surface)] cursor-pointer"
                      onClick={() => openDetail(u)}
                    >
                      <td className="pl-5 py-3.5">
                        <Avatar name={u.name} photoUrl={u.photo_url} size={36} />
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[var(--color-text-primary)]">
                          {u.name}
                          {u.id === me?.id && (
                            <span className="ml-2 text-[10px] text-[var(--color-text-secondary)]">(Anda)</span>
                          )}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          @{u.username}
                          {u.profile?.nip ? ` · ${u.profile.nip}` : ''}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-[var(--color-text-primary)]">
                          {u.profile?.origin || '—'}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {[u.profile?.section, u.position].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {(u.roles ?? []).map((r) => (
                            <Badge key={r} tone={roleTone(r)}>
                              {ROLE_LABELS[r]}
                            </Badge>
                          ))}
                          {u.is_protected && (
                            <LockIcon className="h-3 w-3 text-[var(--color-text-secondary)]" title="Akun terlindungi" />
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <ActiveToggle
                          active={u.is_active}
                          disabled={u.is_protected || u.id === me?.id}
                          onToggle={() => onToggleActive(u)}
                        />
                      </td>
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => openEdit(u)}
                          className="text-[var(--color-primary)] font-medium hover:underline mr-3 cursor-pointer"
                        >
                          Ubah
                        </button>
                        <button
                          onClick={() => onReset(u)}
                          className="text-amber-600 dark:text-amber-300 font-medium hover:underline mr-3 cursor-pointer"
                        >
                          Reset
                        </button>
                        {u.id !== me?.id && !u.is_protected && (
                          <button
                            onClick={() => onDelete(u)}
                            className="text-red-600 dark:text-red-300 font-medium hover:underline cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Modal form create/edit */}
      <UserFormModal
        open={modalOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        saving={saving}
        onSubmit={onSubmit}
        onClose={() => setModalOpen(false)}
        toggleRole={toggleRole}
        setProfileField={setProfileField}
      />

      {/* Modal detail */}
      <UserDetailModal user={detail} onClose={() => setDetail(null)} onEdit={openEdit} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-komponen: Modal form (create/edit)
// ---------------------------------------------------------------------------
function UserFormModal({
  open,
  editing,
  form,
  setForm,
  saving,
  onSubmit,
  onClose,
  toggleRole,
  setProfileField,
}: {
  open: boolean;
  editing: User | null;
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  saving: boolean;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
  toggleRole: (r: Role, checked: boolean) => void;
  setProfileField: (k: ProfileKey, v: string) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Ubah Pengguna' : 'Tambah Pengguna'} wide>
      <form onSubmit={onSubmit} className="space-y-5">
        {/* Akun */}
        <section>
          <p className="text-sm font-bold text-[var(--color-text-primary)] mb-3">Akun</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Username">
              <input
                className={inputClass}
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="huruf kecil, tanpa spasi"
                required
              />
            </Field>
            <Field label="Nama lengkap">
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </Field>
            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </Field>
            <Field
              label={editing ? 'Kata sandi baru (kosongkan bila tidak diubah)' : 'Kata sandi'}
              hint={editing ? undefined : 'Minimal 8 karakter. Boleh kosong hanya bila server mengatur sandi default.'}
            >
              <input
                className={inputClass}
                type="password"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="min. 8 karakter"
              />
            </Field>
          </div>
          <label className="flex items-center gap-3 cursor-pointer select-none mt-3">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="w-4 h-4 accent-[var(--color-primary)]"
            />
            <span className="text-sm font-medium">Akun aktif</span>
          </label>
        </section>

        {/* Peran / tanggung jawab */}
        <section>
          <p className="text-sm font-bold text-[var(--color-text-primary)] mb-1">Peran (Tanggung Jawab)</p>
          <p className="text-xs text-[var(--color-text-secondary)] mb-3">
            Setiap pengguna berstatus <b>Staff</b> (basis). Centang peran tambahan untuk membuka
            menu terkait pada dashboard-nya.
          </p>
          <div className="space-y-2">
            <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[var(--color-surface)] opacity-80">
              <input type="checkbox" checked disabled className="w-4 h-4 accent-[var(--color-primary)]" />
              <div>
                <span className="text-sm font-medium">Staff</span>
                <span className="block text-xs text-[var(--color-text-secondary)]">
                  {ROLE_DESCRIPTIONS.staff}
                </span>
              </div>
            </div>
            {ASSIGNABLE_ROLES.map((r) => {
              // Superadmin pada akun terlindungi tidak dapat dicabut.
              const locked = r === 'superadmin' && !!editing?.is_protected;
              return (
                <label
                  key={r}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl ${
                    locked ? 'opacity-80 cursor-not-allowed' : 'hover:bg-[var(--color-surface)] cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.roles.includes(r)}
                    disabled={locked}
                    onChange={(e) => toggleRole(r, e.target.checked)}
                    className="w-4 h-4 accent-[var(--color-primary)]"
                  />
                  <div>
                    <span className="text-sm font-medium">
                      {ROLE_LABELS[r]}
                      {locked && (
                        <span className="ml-2 inline-flex items-center gap-1 text-[10px] text-[var(--color-text-secondary)]">
                          <LockIcon className="h-3 w-3" /> terkunci
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-[var(--color-text-secondary)]">
                      {ROLE_DESCRIPTIONS[r]}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Data kepegawaian */}
        {PROFILE_GROUPS.map((group) => (
          <section key={group.title}>
            <p className="text-sm font-bold text-[var(--color-text-primary)] mb-3">{group.title}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {group.fields.map((f) => (
                <div key={f.key} className={f.full ? 'sm:col-span-2' : ''}>
                  <Field label={f.label}>
                    {f.options ? (
                      <select
                        className={inputClass}
                        value={form.profile[f.key] ?? ''}
                        onChange={(e) => setProfileField(f.key, e.target.value)}
                      >
                        <option value="">— pilih —</option>
                        {f.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className={inputClass}
                        value={form.profile[f.key] ?? ''}
                        onChange={(e) => setProfileField(f.key, e.target.value)}
                      />
                    )}
                  </Field>
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="flex gap-3 pt-1">
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan'}
          </PrimaryButton>
          <SecondaryButton type="button" onClick={onClose}>
            Batal
          </SecondaryButton>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Sub-komponen: Modal detail (readonly)
// ---------------------------------------------------------------------------
function UserDetailModal({
  user,
  onClose,
  onEdit,
}: {
  user: User | null;
  onClose: () => void;
  onEdit: (u: User) => void;
}) {
  const meta = useMemo(() => {
    if (!user) return [];
    const login = user.last_login_at
      ? new Date(user.last_login_at).toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Belum pernah';
    return [
      { label: 'Username', value: `@${user.username}` },
      { label: 'Email', value: user.email || '—' },
      { label: 'Status Akun', value: user.is_active ? 'Aktif' : 'Nonaktif' },
      { label: 'Login Terakhir', value: login },
    ];
  }, [user]);

  if (!user) return null;

  return (
    <Modal open={!!user} onClose={onClose} title="Detail Pengguna" wide>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Avatar name={user.name} photoUrl={user.photo_url} size={64} />
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-[var(--color-text-primary)] flex items-center gap-2">
              {user.name}
              {user.is_protected && (
                <LockIcon className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" title="Akun terlindungi" />
              )}
            </h3>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {user.position || ROLE_LABELS[primaryRole(user.roles)]}
            </p>
            <div className="flex flex-wrap gap-1 mt-2">
              {(user.roles ?? []).map((r) => (
                <Badge key={r} tone={roleTone(r)}>
                  {ROLE_LABELS[r]}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        {/* Info akun */}
        <DetailGrid title="Akun" items={meta} />

        {/* Kelompok profil kepegawaian */}
        {PROFILE_GROUPS.map((group) => {
          const items = group.fields
            .map((f) => ({ label: f.label, value: (user.profile?.[f.key] as string) || '' }))
            .filter((i) => i.value);
          if (items.length === 0) return null;
          return <DetailGrid key={group.title} title={group.title} items={items} />;
        })}

        <div className="flex gap-3 pt-1">
          <PrimaryButton
            type="button"
            onClick={() => {
              onClose();
              onEdit(user);
            }}
          >
            Ubah Data
          </PrimaryButton>
          <SecondaryButton type="button" onClick={onClose}>
            Tutup
          </SecondaryButton>
        </div>
      </div>
    </Modal>
  );
}

// Sakelar aktif/nonaktif akun (khusus Superadmin). Dinonaktifkan untuk akun
// terlindungi & akun sendiri (harus tetap aktif).
function ActiveToggle({
  active,
  disabled,
  onToggle,
}: {
  active: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        disabled={disabled}
        onClick={onToggle}
        title={disabled ? 'Akun ini harus tetap aktif' : active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
          active ? 'bg-emerald-500' : 'bg-[var(--color-border)]'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
            active ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
      <span className={`text-xs font-medium ${active ? 'text-emerald-600 dark:text-emerald-300' : 'text-[var(--color-text-secondary)]'}`}>
        {active ? 'Aktif' : 'Nonaktif'}
      </span>
    </div>
  );
}

function DetailGrid({ title, items }: { title: string; items: { label: string; value: string }[] }) {
  return (
    <section>
      <p className="text-sm font-bold text-[var(--color-text-primary)] mb-3">{title}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
        {items.map((i) => (
          <div key={i.label} className="border-b border-[var(--color-border)] pb-2">
            <p className="text-[11px] uppercase tracking-wide text-[var(--color-text-secondary)]">
              {i.label}
            </p>
            <p className="text-sm text-[var(--color-text-primary)] break-words">{i.value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
