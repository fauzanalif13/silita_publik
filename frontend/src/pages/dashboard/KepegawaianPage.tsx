// ============================================================================
// Halaman "Kepegawaian" — setiap pegawai melihat seluruh data kepegawaiannya
// sendiri (hasil impor DATA PEGAWAI + pembaruan Superadmin). Read-only;
// koreksi data administratif dilakukan lewat pengelola kepegawaian.
// ============================================================================

import { useEffect, useState } from 'react';
import Avatar from '../../components/Avatar';
import { Badge, Card, EmptyState, Loading } from '../../components/ui';
import { kepegawaianApi } from '../../lib/api';
import { PROFILE_GROUPS } from '../../lib/employeeFields';
import type { User } from '../../types';
import { PencilIcon } from '../../components/icons';

export default function KepegawaianPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    kepegawaianApi
      .me()
      .then((res) => setUser(res.data ?? null))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading label="Memuat data kepegawaian…" />;
  if (error || !user) {
    return <EmptyState title="Gagal memuat data" subtitle={error || 'Coba muat ulang halaman.'} />;
  }

  const p = user.profile;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Kepegawaian</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Data kepegawaian Anda sebagaimana tercatat di SILITA.
        </p>
      </div>

      {/* Kartu identitas ringkas */}
      <Card className="p-5">
        <div className="flex items-center gap-4 flex-wrap">
          <Avatar name={user.name} photoUrl={user.photo_url} size={64} />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold text-[var(--color-text-primary)]">{user.name}</p>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {p?.job_title || user.position || '—'}
            </p>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {p?.nip && <Badge tone="neutral">NIP {p.nip}</Badge>}
              {p?.rank && <Badge tone="neutral">Gol. {p.rank}</Badge>}
              {p?.employee_status && (
                <Badge tone={p.employee_status.toUpperCase().includes('PPPK') ? 'warning' : 'success'}>
                  {p.employee_status}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </Card>

      {!p ? (
        <EmptyState
          title="Data kepegawaian belum tersedia"
          subtitle="Profil kepegawaian Anda belum diisi. Hubungi pengelola kepegawaian (Sub Bagian Umum & Kepegawaian)."
        />
      ) : (
        PROFILE_GROUPS.map((group) => (
          <Card key={group.title} className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
              {group.title}
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
              {group.fields.map((f) => (
                <div key={f.key} className={f.full ? 'sm:col-span-2 lg:col-span-3' : ''}>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                    {f.label}
                  </dt>
                  <dd className="text-sm text-[var(--color-text-primary)] mt-0.5 break-words">
                    {(p[f.key] as string) || <span className="opacity-40">—</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        ))
      )}

      <Card className="p-4 bg-[var(--color-primary-subtle)] border-[var(--color-primary-light)]">
        <p className="text-xs text-[var(--color-primary-dark)]">
          <PencilIcon className="mr-1 inline-block h-4 w-4 align-[-3px]" />Ada data yang keliru? Data pribadi (kontak, alamat, pendidikan) dapat Anda ubah sendiri
          di menu <strong>Akun Saya</strong>. Data administratif (NIP, golongan, TMT, jabatan)
          hanya dapat diperbaiki oleh pengelola kepegawaian.
        </p>
      </Card>
    </div>
  );
}
