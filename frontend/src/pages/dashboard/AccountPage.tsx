import { useState, type FormEvent } from 'react';
import { authApi, ApiError } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../hooks/useToast';
import Avatar from '../../components/Avatar';
import ImageUploadField from '../../components/ImageUploadField';
import { Card, Field, PrimaryButton, inputClass } from '../../components/ui';
import { AppInstallCard } from '../../components/pwa/PwaUI';
import { ROLE_LABELS, primaryRole, type EmployeeProfile } from '../../types';

/** Field profil pribadi yang boleh diubah sendiri oleh pengguna. */
type PersonalKey =
  | 'birth_place'
  | 'birth_date'
  | 'gender'
  | 'religion'
  | 'marital_status'
  | 'education_first'
  | 'education_last'
  | 'address'
  | 'phone'
  | 'mobile';

const PERSONAL_FIELDS: { key: PersonalKey; label: string; full?: boolean }[] = [
  { key: 'birth_place', label: 'Tempat lahir' },
  { key: 'birth_date', label: 'Tanggal lahir' },
  { key: 'gender', label: 'Jenis kelamin' },
  { key: 'religion', label: 'Agama' },
  { key: 'marital_status', label: 'Status perkawinan' },
  { key: 'education_first', label: 'Pendidikan awal' },
  { key: 'education_last', label: 'Pendidikan akhir' },
  { key: 'phone', label: 'Telepon' },
  { key: 'mobile', label: 'HP / WhatsApp' },
  { key: 'address', label: 'Alamat rumah', full: true },
];

/** Halaman akun: data pribadi sendiri, foto, kontak, & ganti kata sandi. */
export default function AccountPage() {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [photoUrl, setPhotoUrl] = useState(user?.photo_url ?? '');
  const [personal, setPersonal] = useState<Partial<Record<PersonalKey, string>>>(() => {
    const p = user?.profile ?? {};
    return Object.fromEntries(
      PERSONAL_FIELDS.map((f) => [f.key, (p as EmployeeProfile)[f.key] ?? '']),
    );
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const { toast, showToast } = useToast();

  const setField = (k: PersonalKey, v: string) => setPersonal((s) => ({ ...s, [k]: v }));

  const onSubmitProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authApi.updateProfile({
        name: name.trim(),
        photo_url: photoUrl,
        email: email.trim(),
        ...personal,
      });
      if (res.data?.user) updateUser(res.data.user);
      showToast('Profil berhasil disimpan');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan profil', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const onSubmitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirm) {
      showToast('Konfirmasi kata sandi tidak sama', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await authApi.changePassword(oldPassword, newPassword);
      showToast('Kata sandi berhasil diubah');
      setOldPassword('');
      setNewPassword('');
      setConfirm('');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal mengubah kata sandi', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const roleLabel = user ? ROLE_LABELS[primaryRole(user.roles)] : '';

  return (
    <div className="space-y-5 max-w-2xl">
      {toast}
      <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Akun Saya</h1>

      <Card className="p-6">
        <div className="flex items-center gap-4 mb-5">
          <Avatar name={name || user?.name || ''} photoUrl={photoUrl} size={56} />
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">
              @{user?.username} · {roleLabel}
            </p>
            {user?.position && (
              <p className="text-xs text-[var(--color-text-secondary)]">{user.position}</p>
            )}
          </div>
        </div>
        <form onSubmit={onSubmitProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nama lengkap">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label="Email" hint="Dipakai untuk login & notifikasi.">
              <input
                className={inputClass}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
          </div>

          <ImageUploadField
            label="Foto profil (opsional)"
            value={photoUrl}
            onChange={setPhotoUrl}
            category="profile"
            aspect={1}
          />

          <div className="pt-2">
            <p className="text-sm font-bold text-[var(--color-text-primary)] mb-3">Data Pribadi</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PERSONAL_FIELDS.map((f) => (
                <div key={f.key} className={f.full ? 'sm:col-span-2' : ''}>
                  <Field label={f.label}>
                    <input
                      className={inputClass}
                      value={personal[f.key] ?? ''}
                      onChange={(e) => setField(f.key, e.target.value)}
                    />
                  </Field>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--color-text-secondary)] mt-2">
              Data kepegawaian (NIP, golongan, jabatan, unit kerja) hanya dapat diubah oleh
              Superadmin melalui Manajemen Pengguna.
            </p>
          </div>

          <PrimaryButton type="submit" disabled={savingProfile}>
            {savingProfile ? 'Menyimpan…' : 'Simpan Profil'}
          </PrimaryButton>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="font-bold text-[var(--color-text-primary)] mb-4">Ganti Kata Sandi</h2>
        <form onSubmit={onSubmitPassword} className="space-y-4">
          <Field label="Kata sandi lama">
            <input
              className={inputClass}
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="Kata sandi baru" hint="Minimal 8 karakter.">
            <input
              className={inputClass}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
          <Field label="Ulangi kata sandi baru">
            <input
              className={inputClass}
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
          <PrimaryButton type="submit" disabled={savingPassword}>
            {savingPassword ? 'Menyimpan…' : 'Ubah Kata Sandi'}
          </PrimaryButton>
        </form>
      </Card>

      {/* Status & pemasangan aplikasi — lihat components/pwa/PwaUI.tsx */}
      <AppInstallCard />
    </div>
  );
}
