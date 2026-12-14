// ============================================================================
// Halaman "Buat Notifikasi" (menu Administrasi) — Superadmin & Admin
// Kepegawaian menyusun notifikasi internal dengan target: semua pegawai,
// pemegang role tertentu, atau pegawai terpilih. Riwayat kiriman + jumlah
// pembaca tampil di bawah form, dengan aksi hapus.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Loading,
  PrimaryButton,
  SecondaryButton,
  Toast,
  inputClass,
} from '../../components/ui';
import { kepegawaianApi, notifApi } from '../../lib/api';
import NotifIcon from '../../components/NotifIcon';
import { SendIcon, type IconName } from '../../components/icons';
import { Icon } from '../../components/icons';
import {
  ASSIGNABLE_ROLES,
  NOTIF_CATEGORIES,
  ROLE_LABELS,
  type EmployeeKGBRow,
  type NotifCategory,
  type NotifTargetType,
  type NotificationManageItem,
  type Role,
} from '../../types';

/** Label jenis target untuk tampilan riwayat. */
function targetLabel(n: NotificationManageItem): string {
  if (n.target_type === 'role') return `Role: ${ROLE_LABELS[n.target_role as Role] ?? n.target_role}`;
  if (n.target_type === 'users') return `${n.target_user_ids?.length ?? 0} pegawai terpilih`;
  return 'Semua pegawai';
}

function formatWaktu(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationsAdminPage() {
  // ----- Form -----
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NotifCategory>('info');
  const [targetType, setTargetType] = useState<NotifTargetType>('all');
  const [targetRole, setTargetRole] = useState<Role>('staff');
  const [targetUserIds, setTargetUserIds] = useState<number[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [sending, setSending] = useState(false);

  // ----- Data pendukung -----
  const [employees, setEmployees] = useState<EmployeeKGBRow[]>([]);
  const [items, setItems] = useState<NotificationManageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const showToast = (message: string, tone: 'success' | 'error') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3000);
  };

  const loadHistory = useCallback(() => {
    notifApi
      .manageList()
      .then((res) => setItems(res.data ?? []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadHistory();
    // Daftar pegawai untuk target "pegawai terpilih".
    kepegawaianApi
      .employees()
      .then((res) => setEmployees(res.data ?? []))
      .catch(() => setEmployees([]));
  }, [loadHistory]);

  const filteredEmployees = useMemo(() => {
    const needle = userSearch.trim().toLowerCase();
    if (!needle) return employees;
    return employees.filter(
      (e) => e.name.toLowerCase().includes(needle) || (e.nip ?? '').includes(needle),
    );
  }, [employees, userSearch]);

  const toggleUser = (id: number) =>
    setTargetUserIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const resetForm = () => {
    setTitle('');
    setBody('');
    setCategory('info');
    setTargetType('all');
    setTargetRole('staff');
    setTargetUserIds([]);
    setUserSearch('');
  };

  const send = async () => {
    if (!title.trim()) {
      showToast('Judul notifikasi wajib diisi', 'error');
      return;
    }
    if (targetType === 'users' && targetUserIds.length === 0) {
      showToast('Pilih minimal satu pegawai penerima', 'error');
      return;
    }
    setSending(true);
    try {
      await notifApi.create({
        title: title.trim(),
        body: body.trim(),
        category,
        target_type: targetType,
        target_role: targetType === 'role' ? targetRole : undefined,
        target_user_ids: targetType === 'users' ? targetUserIds : undefined,
      });
      showToast('Notifikasi terkirim', 'success');
      resetForm();
      loadHistory();
    } catch (e) {
      showToast((e as Error).message, 'error');
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: number) => {
    if (!confirm('Hapus notifikasi ini? Notifikasi akan hilang dari semua penerima.')) return;
    try {
      await notifApi.remove(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
      showToast('Notifikasi dihapus', 'success');
    } catch (e) {
      showToast((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Buat Notifikasi</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Kirim notifikasi internal ke pegawai — muncul pada lonceng notifikasi di dashboard masing-masing.
        </p>
      </div>

      {/* ----- Form ----- */}
      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Judul">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="mis. Batas akhir pengumpulan SKP"
              className={inputClass}
            />
          </Field>
          <Field label="Kategori">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as NotifCategory)}
              className={inputClass}
            >
              {NOTIF_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.icon} {c.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Isi (opsional)">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="Detail pengumuman / instruksi…"
            className={inputClass}
          />
        </Field>

        <Field label="Target penerima">
          <div className="flex gap-2 flex-wrap">
            {(
              [
                { value: 'all', label: 'Semua pegawai', ikon: 'users' as IconName },
                { value: 'role', label: 'Role tertentu', ikon: 'award' as IconName },
                { value: 'users', label: 'Pegawai terpilih', ikon: 'user-check' as IconName },
              ] as { value: NotifTargetType; label: string; ikon: IconName }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTargetType(opt.value)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition cursor-pointer ${
                  targetType === opt.value
                    ? 'gradient-accent text-white border-transparent shadow-sm'
                    : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Icon name={opt.ikon} className="h-4 w-4" />
                  {opt.label}
                </span>
              </button>
            ))}
          </div>
        </Field>

        {targetType === 'role' && (
          <Field label="Role penerima">
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as Role)}
              className={`${inputClass} sm:!w-72`}
            >
              {(['staff', 'atasan', ...ASSIGNABLE_ROLES] as Role[])
                .filter((r, i, arr) => arr.indexOf(r) === i)
                .map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
            </select>
          </Field>
        )}

        {targetType === 'users' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Cari nama / NIP…"
                className={`${inputClass} !w-64`}
              />
              <span className="text-xs text-[var(--color-text-secondary)]">
                {targetUserIds.length} dipilih
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-[var(--color-border)] divide-y divide-[var(--color-border)]">
              {filteredEmployees.map((e) => (
                <label
                  key={e.user_id}
                  className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-[var(--color-surface)]"
                >
                  <input
                    type="checkbox"
                    checked={targetUserIds.includes(e.user_id)}
                    onChange={() => toggleUser(e.user_id)}
                    className="accent-[var(--color-primary)]"
                  />
                  <span className="text-[var(--color-text-primary)] font-medium">{e.name}</span>
                  <span className="text-[11px] text-[var(--color-text-secondary)] truncate">
                    {e.job_title || e.origin || ''}
                  </span>
                </label>
              ))}
              {filteredEmployees.length === 0 && (
                <p className="px-3 py-4 text-sm text-[var(--color-text-secondary)] text-center">
                  Tidak ada pegawai yang cocok.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <PrimaryButton onClick={send} disabled={sending}>
            {sending ? (
            'Mengirim…'
          ) : (
            <span className="inline-flex items-center gap-2">
              <SendIcon className="h-4 w-4" /> Kirim Notifikasi
            </span>
          )}
          </PrimaryButton>
        </div>
      </Card>

      {/* ----- Riwayat ----- */}
      <div>
        <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-3">Riwayat Kiriman</h2>
        {loading ? (
          <Loading label="Memuat riwayat…" />
        ) : items.length === 0 ? (
          <EmptyState title="Belum ada notifikasi terkirim" />
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <Card key={n.id} className="p-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <NotifIcon category={n.category} />
                      <p className="font-semibold text-[var(--color-text-primary)]">{n.title}</p>
                      <Badge tone="neutral">{targetLabel(n)}</Badge>
                    </div>
                    {n.body && (
                      <p className="text-sm text-[var(--color-text-secondary)] mt-1 whitespace-pre-line line-clamp-2">
                        {n.body}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--color-text-secondary)] mt-1.5">
                      {formatWaktu(n.created_at)} • oleh {n.created_by_name || '—'} • dibaca{' '}
                      {n.read_count}×
                    </p>
                  </div>
                  <SecondaryButton
                    className="!px-3 !py-1.5 text-xs text-red-600 dark:text-red-300"
                    onClick={() => remove(n.id)}
                  >
                    Hapus
                  </SecondaryButton>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}
