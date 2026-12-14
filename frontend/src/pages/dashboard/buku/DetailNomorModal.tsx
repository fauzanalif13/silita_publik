/* ============================================================================
   DetailNomorModal — rincian satu nomor surat keluar, beserta aksi Batalkan
   (void) dan Hapus permanen.
   ----------------------------------------------------------------------------
   Dipisah dari halaman Buku Surat supaya halaman itu tetap terbaca: isinya
   sudah menangani dua sumber data, tabel gabungan, dan seperangkat filter.
   ========================================================================== */

import { Badge, Modal, SecondaryButton } from '../../../components/ui';
import type { LetterNumber } from '../../../types';

const STATUS_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'error'> = {
  reserved: 'warning',
  used: 'success',
  void: 'error',
};

const STATUS_LABEL: Record<string, string> = {
  reserved: 'Diambil',
  used: 'Terpakai',
  void: 'Batal',
};

function DRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3">
      <span className="w-40 shrink-0 text-[var(--color-text-secondary)]">{k}</span>
      <span className="flex-1 font-medium break-words text-[var(--color-text-primary)]">{v}</span>
    </div>
  );
}

export function DetailNomorModal({
  detail,
  onClose,
  bisaVoid,
  bisaHapus,
  onVoid,
  onHapus,
}: {
  detail: LetterNumber | null;
  onClose: () => void;
  bisaVoid: boolean;
  bisaHapus: boolean;
  onVoid: (ln: LetterNumber) => void;
  onHapus: (ln: LetterNumber) => void;
}) {
  return (
    <Modal open={!!detail} title={detail?.nomor_lengkap ?? 'Detail Nomor'} onClose={onClose}>
      {detail && (
        <div className="space-y-2 text-sm">
          {/* Pratinjau isi surat — sengaja paling atas: itu yang dicari orang. */}
          {detail.surat?.file_url && (
            <div className="mb-3">
              {detail.surat.file_url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={detail.surat.file_url}
                  title="Preview isi surat"
                  className="h-80 w-full rounded-xl border border-[var(--color-border)] bg-white"
                />
              ) : (
                <img
                  src={detail.surat.file_url}
                  alt="Preview isi surat"
                  className="max-h-96 w-full rounded-xl border border-[var(--color-border)] bg-white object-contain"
                />
              )}
            </div>
          )}
          <DRow k="Nomor Urut / Tahun" v={`${detail.seq} / ${detail.year}`} />
          <DRow k="Nomor Lengkap" v={detail.nomor_lengkap} />
          <DRow k="Klasifikasi" v={detail.klasifikasi_label || detail.klasifikasi_kode || '—'} />
          <DRow k="Jenis Naskah" v={detail.jenis_naskah || '—'} />
          <DRow k="Sifat" v={detail.sifat || '—'} />
          <DRow k="Hal / Perihal" v={detail.hal || '—'} />
          <DRow k="Tujuan" v={detail.tujuan || '—'} />
          <DRow k="Unit Pengolah" v={detail.unit_pengolah || '—'} />
          <DRow k="Pemohon" v={detail.requested_by_name} />
          <DRow k="Tanggal" v={detail.tanggal} />
          <DRow k="Status" v={STATUS_LABEL[detail.status] ?? detail.status} />
          {detail.keterangan && <DRow k="Keterangan" v={detail.keterangan} />}

          <div className="space-y-3 border-t border-[var(--color-border)] pt-2">
            <p className="text-xs text-[var(--color-text-secondary)]">Isi / berkas surat</p>
            {detail.surat ? (
              <>
                <div className="rounded-xl border border-[var(--color-border)] p-3">
                  <p className="font-medium text-[var(--color-text-primary)]">
                    {detail.surat.perihal || detail.surat.nomor}
                  </p>
                  {detail.surat.file_url && (
                    <a
                      href={detail.surat.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-[var(--color-primary)] hover:underline"
                    >
                      Buka berkas surat
                    </a>
                  )}
                </div>
                {detail.surat.extracted_text && (
                  <details className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]">
                    <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-[var(--color-text-primary)]">
                      Metadata isi surat (hasil ekstraksi)
                    </summary>
                    <pre className="max-h-48 overflow-y-auto px-3 pb-3 text-xs whitespace-pre-wrap text-[var(--color-text-secondary)]">
                      {detail.surat.extracted_text}
                    </pre>
                  </details>
                )}
              </>
            ) : (
              <p className="text-sm text-[var(--color-text-secondary)]">
                Belum ada berkas surat yang dikaitkan dengan nomor ini.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-4 pt-3">
            {bisaVoid && detail.status !== 'void' && (
              <button
                className="cursor-pointer text-sm text-[var(--color-text-secondary)] hover:underline"
                onClick={() => onVoid(detail)}
              >
                Batalkan (void)
              </button>
            )}
            {bisaHapus && (
              <button
                className="cursor-pointer text-sm text-red-600 hover:underline dark:text-red-300"
                onClick={() => onHapus(detail)}
              >
                Hapus permanen
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Dialog konfirmasi hapus permanen — aksi ini tidak dapat dibatalkan. */
export function KonfirmasiHapusNomor({
  target,
  menghapus,
  onBatal,
  onHapus,
}: {
  target: LetterNumber | null;
  menghapus: boolean;
  onBatal: () => void;
  onHapus: () => void;
}) {
  return (
    <Modal open={Boolean(target)} title="Hapus Nomor Surat Permanen?" onClose={onBatal}>
      {target && (
        <div className="space-y-4">
          <div className="rounded-xl border border-red-300 bg-red-50 p-4 dark:border-red-400/30 dark:bg-red-950/30">
            <p className="text-sm font-semibold text-red-700 dark:text-red-300">
              Aktivitas ini TIDAK DAPAT DI-UNDO.
            </p>
            <p className="mt-1 text-sm text-red-700/90 dark:text-red-300/90">
              Nomor <b className="font-mono">{target.nomor_lengkap}</b> akan dihapus permanen dari
              Buku Surat beserta arsip surat keluar turunannya (termasuk berkas &amp; hasil
              ekstraksinya). Nomor urut yang sudah terpakai tidak didaur ulang.
            </p>
          </div>
          <div className="flex items-center justify-end gap-3">
            <SecondaryButton onClick={onBatal}>Batal</SecondaryButton>
            <button
              onClick={onHapus}
              disabled={menghapus}
              className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {menghapus ? 'Menghapus…' : 'Ya, hapus permanen'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Lencana status nomor (Diambil/Terpakai/Batal) — dipakai tabel & detail. */
export function BadgeStatusNomor({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{STATUS_LABEL[status] ?? status}</Badge>;
}
