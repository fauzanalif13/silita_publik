// ============================================================================
// Bukti dukung sebuah butir — tiga bentuk dalam satu panel.
//
// Formulir ASKI meminta bukti dukung yang wujudnya bermacam-macam: unduhan
// naskah, tangkapan layar, daftar arsip, Berita Acara. Sebagian wajar diunggah,
// tetapi sebagian lain sudah berupa MAP berisi puluhan berkas yang jauh lebih
// masuk akal dibagikan sebagai tautan (Google Drive, SRIKANDI), dan sebagian
// lagi hanya perlu ditunjuk keberadaannya ("Berita Acara No. 005, boks 12").
// Karena itu panel ini menerima ketiganya, bukan hanya unggahan berkas.
// ============================================================================

import { useState } from 'react';
import { Badge, SecondaryButton, inputClass } from '../../../components/ui';
import { ASKI_BUKTI_LABELS, type AskiBukti, type AskiBuktiJenis } from '../../../types';
import { CloseIcon, Icon, LinkIcon, PaperclipIcon, PencilIcon, type IconName } from '../../../components/icons';

/** Payload penambahan bukti dari panel ini (kode butir diisi pemanggil). */
export interface BuktiBaru {
  jenis: AskiBuktiJenis;
  judul?: string;
  tautan?: string;
  keterangan?: string;
}

const TONE: Record<AskiBuktiJenis, 'info' | 'success' | 'neutral'> = {
  berkas: 'info',
  tautan: 'success',
  catatan: 'neutral',
};

/** Nama ikon SILITA per jenis bukti (dulu emoji — lihat components/icons.tsx). */
const IKON: Record<AskiBuktiJenis, IconName> = {
  berkas: 'paperclip',
  tautan: 'link',
  catatan: 'pencil',
};

/** Judul yang layak tampil untuk sebuah bukti, apa pun bentuknya. */
function labelBukti(b: AskiBukti): string {
  const judul = b.judul?.trim();
  if (judul) return judul;
  if (b.jenis === 'tautan') return b.tautan ?? 'Tautan';
  if (b.jenis === 'catatan') return (b.keterangan ?? '').slice(0, 80) || 'Catatan';
  return b.file_name || b.nomor || 'Lampiran berkas';
}

/** Satu baris bukti pada daftar. */
function BarisBukti({
  bukti,
  terkunci,
  onHapus,
}: {
  bukti: AskiBukti;
  terkunci: boolean;
  onHapus: (id: number) => void;
}) {
  const jenis = bukti.jenis ?? 'berkas';
  const alamat = jenis === 'tautan' ? bukti.tautan : bukti.file_url;

  return (
    <li className="rounded-lg border border-[var(--color-border)] px-3 py-2">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0 text-[var(--color-text-secondary)]" aria-hidden>
          <Icon name={IKON[jenis]} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {alamat ? (
              <a
                href={alamat}
                target="_blank"
                rel="noreferrer noopener"
                className="min-w-0 break-all text-sm font-medium text-[var(--color-primary)] hover:underline"
              >
                {labelBukti(bukti)}
              </a>
            ) : (
              <span className="min-w-0 break-words text-sm font-medium text-[var(--color-text-primary)]">
                {labelBukti(bukti)}
              </span>
            )}
            <Badge tone={TONE[jenis]}>{ASKI_BUKTI_LABELS[jenis]}</Badge>
          </div>
          {jenis === 'tautan' && bukti.judul && (
            <p className="mt-0.5 break-all text-xs text-[var(--color-text-secondary)]">{bukti.tautan}</p>
          )}
          {jenis === 'catatan' && bukti.keterangan && (
            <p className="mt-0.5 whitespace-pre-line break-words text-xs text-[var(--color-text-secondary)]">
              {bukti.keterangan}
            </p>
          )}
          {jenis === 'berkas' && bukti.nomor && (
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              Terbaca otomatis: {bukti.nomor}
              {bukti.perihal ? ` — ${bukti.perihal}` : ''}
            </p>
          )}
        </div>
        {!terkunci && (
          <button
            type="button"
            onClick={() => onHapus(bukti.id)}
            className="shrink-0 cursor-pointer rounded px-1 text-[var(--color-text-secondary)] transition hover:text-rose-600"
            aria-label={`Hapus bukti ${labelBukti(bukti)}`}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </li>
  );
}

/** Formulir kecil penambahan tautan atau catatan. */
function FormTeks({
  jenis,
  menyimpan,
  onBatal,
  onSimpan,
}: {
  jenis: Exclude<AskiBuktiJenis, 'berkas'>;
  menyimpan: boolean;
  onBatal: () => void;
  onSimpan: (data: BuktiBaru) => void;
}) {
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const tautan = jenis === 'tautan';

  const kirim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isi.trim()) return;
    onSimpan(
      tautan
        ? { jenis, judul: judul.trim(), tautan: isi.trim() }
        : { jenis, judul: judul.trim(), keterangan: isi.trim() },
    );
  };

  return (
    <form onSubmit={kirim} className="mt-2 space-y-2 rounded-xl bg-[var(--color-surface)] p-3">
      <input
        className={inputClass}
        placeholder={tautan ? 'Nama tautan (mis. Map bukti dukung 1.1)' : 'Judul catatan (opsional)'}
        value={judul}
        onChange={(e) => setJudul(e.target.value)}
      />
      {tautan ? (
        <input
          className={inputClass}
          required
          inputMode="url"
          placeholder="https://drive.google.com/…"
          value={isi}
          onChange={(e) => setIsi(e.target.value)}
        />
      ) : (
        <textarea
          className={inputClass}
          required
          rows={3}
          placeholder="Mis. Berita Acara Pemusnahan No. 005/KCT/2025, arsip fisik Subbag Umum boks 12."
          value={isi}
          onChange={(e) => setIsi(e.target.value)}
        />
      )}
      <p className="text-xs text-[var(--color-text-secondary)]">
        {tautan
          ? 'Pastikan tautan dapat dibuka tim pengawas — atur aksesnya minimal "siapa saja yang memiliki tautan".'
          : 'Gunakan untuk bukti yang wujudnya fisik atau tidak dapat diunggah.'}
      </p>
      <div className="flex justify-end gap-2">
        <SecondaryButton type="button" className="!py-1.5 !text-xs" onClick={onBatal}>
          Batal
        </SecondaryButton>
        <SecondaryButton
          type="submit"
          disabled={menyimpan || !isi.trim()}
          className="!py-1.5 !text-xs !border-[var(--color-primary)] !text-[var(--color-primary)]"
        >
          {menyimpan ? 'Menyimpan…' : 'Lampirkan'}
        </SecondaryButton>
      </div>
    </form>
  );
}

export default function AuditBukti({
  bukti,
  terkunci,
  mengunggah,
  onPilihBerkas,
  onTambahTeks,
  onHapus,
}: {
  bukti: AskiBukti[];
  terkunci: boolean;
  mengunggah: boolean;
  onPilihBerkas: (file: File) => void;
  onTambahTeks: (data: BuktiBaru) => Promise<void> | void;
  onHapus: (id: number) => void;
}) {
  const [form, setForm] = useState<'tautan' | 'catatan' | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  const simpanTeks = async (data: BuktiBaru) => {
    setMenyimpan(true);
    try {
      await onTambahTeks(data);
      setForm(null);
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
          Bukti dukung{bukti.length ? ` (${bukti.length})` : ''}
        </span>
        {!terkunci && (
          <>
            <label className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface)]">
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff,.doc,.docx,.xls,.xlsx"
                className="hidden"
                disabled={mengunggah}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) onPilihBerkas(f);
                }}
              />
              {mengunggah ? (
                'Membaca berkas…'
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <PaperclipIcon className="h-3.5 w-3.5" /> Unggah berkas
                </span>
              )}
            </label>
            <button
              type="button"
              onClick={() => setForm(form === 'tautan' ? null : 'tautan')}
              className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <LinkIcon className="h-3.5 w-3.5" /> Tautan
              </span>
            </button>
            <button
              type="button"
              onClick={() => setForm(form === 'catatan' ? null : 'catatan')}
              className="cursor-pointer rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-xs font-semibold text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <PencilIcon className="h-3.5 w-3.5" /> Catatan
              </span>
            </button>
          </>
        )}
      </div>

      {form && (
        <FormTeks jenis={form} menyimpan={menyimpan} onBatal={() => setForm(null)} onSimpan={simpanTeks} />
      )}

      {bukti.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {bukti.map((b) => (
            <BarisBukti key={b.id} bukti={b} terkunci={terkunci} onHapus={onHapus} />
          ))}
        </ul>
      )}
    </div>
  );
}
