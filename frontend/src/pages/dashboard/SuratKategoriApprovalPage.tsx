import { useEffect, useState } from 'react';
import { suratApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { Card, PrimaryButton, SecondaryButton, Loading, EmptyState } from '../../components/ui';
import type { SuratKategori } from '../../types';

/**
 * Persetujuan kategori surat usulan (Superadmin). Kategori yang diusulkan
 * Admin Surat lewat pilihan "Lainnya" muncul di sini untuk disetujui/ditolak
 * sebelum tampil permanen di dropdown.
 */
export default function SuratKategoriApprovalPage() {
  const { toast, showToast } = useToast();
  const [items, setItems] = useState<SuratKategori[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    suratApi
      .listKategoriPending()
      .then((r) => setItems(r.data ?? []))
      .catch(() => showToast('Gagal memuat usulan kategori', 'error'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const approve = async (k: SuratKategori) => {
    try {
      await suratApi.approveKategori(k.id);
      showToast(`Kategori "${k.nama}" disetujui`);
      load();
    } catch {
      showToast('Gagal menyetujui kategori', 'error');
    }
  };

  const reject = async (k: SuratKategori) => {
    if (!confirm(`Tolak & hapus usulan kategori "${k.nama}"?`)) return;
    try {
      await suratApi.removeKategori(k.id);
      showToast('Usulan ditolak');
      load();
    } catch {
      showToast('Gagal menolak usulan', 'error');
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">ACC Kategori Surat</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Setujui kategori baru yang diusulkan Admin Surat agar tampil permanen di dropdown.
        </p>
      </div>

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <Card className="p-6">
          <EmptyState title="Tidak ada usulan" subtitle="Semua kategori sudah tertata." />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((k) => (
            <Card key={k.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[var(--color-text-primary)]">{k.nama}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Diusulkan oleh: {k.proposed_by || '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <PrimaryButton onClick={() => approve(k)}>Setujui</PrimaryButton>
                <SecondaryButton onClick={() => reject(k)}>Tolak</SecondaryButton>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
