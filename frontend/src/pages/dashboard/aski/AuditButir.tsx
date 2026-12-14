// ============================================================================
// Kartu satu butir pernyataan ASKI.
//
// Instrumen ini panjang — 28 butir untuk Unit Pengolah, masing-masing dengan
// lima opsi, definisi operasional berhalaman-halaman, dan bukti dukung. Bila
// semuanya terbuka sekaligus, halaman menjadi gulungan raksasa yang membuat
// auditor kehilangan tempat. Karena itu kartu ini TERLIPAT secara bawaan:
// tertutup ia hanya menampilkan kode, bunyi butir, dan status pengisiannya;
// terbuka barulah muncul saran sistem, pilihan a–e, kolom risalah, dan bukti.
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { Badge, SecondaryButton, inputClass } from '../../../components/ui';
import {
  ASKI_LEVEL_KETERANGAN,
  ASKI_LEVEL_TONE,
  ASKI_SKOR_LEVEL,
  type AskiJawaban,
  type AskiPernyataan,
  type AskiRekognisi,
  type AskiStatusButir,
} from '../../../types';
import AuditBukti, { type BuktiBaru } from './AuditBukti';
import { idButir, ringkasBantuan } from './askiUtil';

/** Nilai yang dikirim ke induk saat auditor mengubah isian butir. */
export interface PerubahanButir {
  level?: number;
  prasyarat_terpenuhi?: boolean;
  kondisi_faktual?: string;
  catatan_pengawas?: string;
  rekomendasi?: string;
}

/** Lencana asal saran sistem. */
function LencanaSumber({ r }: { r: AskiRekognisi }) {
  if (r.sumber === 'otomatis') return <Badge tone="info">Terdeteksi otomatis</Badge>;
  if (r.sumber === 'data_kurang') return <Badge tone="warning">Data belum cukup</Badge>;
  return <Badge tone="neutral">Verifikasi manual</Badge>;
}

/** Panel saran sistem: ringkasan, angka pendukung, dan tombol pakai saran. */
function PanelRekognisi({
  rekognisi,
  levelTerpilih,
  terkunci,
  onPakai,
}: {
  rekognisi: AskiRekognisi;
  levelTerpilih: number;
  terkunci: boolean;
  onPakai: () => void;
}) {
  const [buka, setBuka] = useState(false);
  const menyimpang = rekognisi.level >= 0 && levelTerpilih >= 0 && rekognisi.level !== levelTerpilih;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <LencanaSumber r={rekognisi} />
        {rekognisi.level >= 0 && (
          <Badge tone={ASKI_LEVEL_TONE[rekognisi.level]}>
            Saran: {rekognisi.opsi?.toUpperCase()} · Level {rekognisi.level} · Skor{' '}
            {ASKI_SKOR_LEVEL[rekognisi.level]}
          </Badge>
        )}
        {menyimpang && <Badge tone="warning">Berbeda dari penilaian Anda</Badge>}
      </div>

      <p className="mt-2 text-sm text-[var(--color-text-primary)]">{rekognisi.ringkasan}</p>
      {rekognisi.catatan && (
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{rekognisi.catatan}</p>
      )}

      {!!rekognisi.metrik?.length && (
        <>
          <button
            type="button"
            onClick={() => setBuka((v) => !v)}
            className="mt-2 cursor-pointer text-xs font-semibold text-[var(--color-primary)] hover:underline"
          >
            {buka ? 'Sembunyikan angka pendukung' : 'Lihat angka pendukung'}
          </button>
          {buka && (
            <dl className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {rekognisi.metrik.map((m) => (
                <div key={m.label} className="flex gap-2 text-xs">
                  <dt className="shrink-0 text-[var(--color-text-secondary)]">{m.label}:</dt>
                  <dd className="min-w-0 break-words font-medium text-[var(--color-text-primary)]">
                    {m.nilai}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}

      {rekognisi.level >= 0 && !terkunci && levelTerpilih !== rekognisi.level && (
        <SecondaryButton className="mt-3 !py-1.5 !text-xs" onClick={onPakai}>
          Pakai saran ini
        </SecondaryButton>
      )}
    </div>
  );
}

/** Tombol "?" beserta gelembung penjelasan singkat butir. */
function Bantuan({ pernyataan }: { pernyataan: AskiPernyataan }) {
  const [buka, setBuka] = useState(false);
  const wadah = useRef<HTMLSpanElement>(null);
  const ringkas = ringkasBantuan(pernyataan);

  // Klik di luar gelembung menutupnya — pola yang sudah dikenal pengguna,
  // dan mencegah beberapa gelembung terbuka sekaligus.
  useEffect(() => {
    if (!buka) return;
    const tutup = (e: MouseEvent) => {
      if (!wadah.current?.contains(e.target as Node)) setBuka(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBuka(false);
    document.addEventListener('mousedown', tutup);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', tutup);
      document.removeEventListener('keydown', esc);
    };
  }, [buka]);

  if (!ringkas && !pernyataan.dasar_hukum) return null;

  return (
    <span ref={wadah} className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setBuka((v) => !v);
        }}
        aria-expanded={buka}
        aria-label={`Bantuan butir ${pernyataan.kode}`}
        className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] text-[11px] font-bold text-[var(--color-text-secondary)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
      >
        ?
      </button>
      {buka && (
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className="absolute top-7 right-0 z-30 w-80 max-w-[80vw] rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-left shadow-xl"
        >
          <span className="block text-xs font-bold text-[var(--color-text-primary)]">
            Apa yang diperiksa pada butir ini
          </span>
          {ringkas && (
            <span className="mt-1 block text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {ringkas}
            </span>
          )}
          {pernyataan.dasar_hukum && pernyataan.dasar_hukum !== '-' && (
            <span className="mt-2 block text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <b className="text-[var(--color-text-primary)]">Dasar hukum:</b>{' '}
              {pernyataan.dasar_hukum}
            </span>
          )}
          <span className="mt-2 block text-[11px] text-[var(--color-text-secondary)]">
            Buka butir ini untuk membaca definisi operasional selengkapnya.
          </span>
        </span>
      )}
    </span>
  );
}

/** Lencana status ringkas pada kepala kartu (terlihat saat terlipat). */
function LencanaStatus({
  status,
  level,
  jumlahBukti,
}: {
  status?: AskiStatusButir;
  level: number;
  jumlahBukti: number;
}) {
  if (status && !status.berlaku) return <Badge tone="neutral">Tidak berlaku</Badge>;
  return (
    <>
      {level >= 0 ? (
        <Badge tone={ASKI_LEVEL_TONE[level]}>
          Level {level} · {ASKI_SKOR_LEVEL[level]}
        </Badge>
      ) : (
        <Badge tone="warning">Belum diisi</Badge>
      )}
      {status?.butuh_prasyarat && <Badge tone="warning">Prasyarat belum dijawab</Badge>}
      {jumlahBukti > 0 && <Badge tone="neutral">{jumlahBukti} bukti</Badge>}
    </>
  );
}

export default function AuditButir({
  pernyataan,
  jawaban,
  rekognisi,
  status,
  terkunci,
  nomorTampil,
  terbuka,
  onToggle,
  onUbah,
  onUnggahBukti,
  onTambahBuktiTeks,
  onHapusBukti,
}: {
  pernyataan: AskiPernyataan;
  jawaban?: AskiJawaban;
  rekognisi?: AskiRekognisi;
  status?: AskiStatusButir;
  terkunci: boolean;
  /** Nomor urut butir dalam bagiannya, mis. "3". */
  nomorTampil: string;
  terbuka: boolean;
  onToggle: () => void;
  onUbah: (kode: string, perubahan: PerubahanButir) => void;
  onUnggahBukti: (kode: string, file: File) => Promise<void>;
  onTambahBuktiTeks: (kode: string, data: BuktiBaru) => Promise<void>;
  onHapusBukti: (id: number) => void;
}) {
  const [bukaDetail, setBukaDetail] = useState(false);
  const [mengunggah, setMengunggah] = useState(false);

  const level = jawaban?.level ?? -1;
  const bukti = jawaban?.bukti ?? [];
  const prasyaratDijawab = jawaban?.prasyarat_terpenuhi;
  const berlaku = status?.berlaku ?? !pernyataan.tidak_dinilai;
  const nonaktif = terkunci || !berlaku;

  const unggah = async (file: File) => {
    setMengunggah(true);
    try {
      await onUnggahBukti(pernyataan.kode, file);
    } finally {
      setMengunggah(false);
    }
  };

  return (
    <div
      id={idButir(pernyataan.kode)}
      className={`scroll-mt-24 rounded-2xl border bg-[var(--color-background)] transition ${
        terbuka ? 'border-[var(--color-primary)]' : 'border-[var(--color-border)]'
      }`}
    >
      {/* Kepala kartu — selalu terlihat, klik untuk buka/tutup. */}
      <div className="flex items-start gap-2 px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={terbuka}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
        >
          <span className="mt-0.5 shrink-0 rounded-md bg-[var(--color-surface-alt)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-text-secondary)]">
            {pernyataan.kode}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={`block text-sm font-medium text-[var(--color-text-primary)] ${
                terbuka ? '' : 'line-clamp-2'
              }`}
            >
              {nomorTampil}. {pernyataan.teks}
            </span>
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <LencanaStatus status={status} level={level} jumlahBukti={bukti.length} />
            </span>
          </span>
        </button>
        <span className="mt-0.5 flex shrink-0 items-center gap-1.5">
          <Bantuan pernyataan={pernyataan} />
          <button
            type="button"
            onClick={onToggle}
            aria-label={terbuka ? 'Tutup butir' : 'Buka butir'}
            className="cursor-pointer text-xs text-[var(--color-text-secondary)]"
          >
            {terbuka ? '▲' : '▼'}
          </button>
        </span>
      </div>

      {!terbuka && status && !status.berlaku && status.penjelasan && (
        <p className="px-4 pb-3 text-xs text-[var(--color-text-secondary)]">{status.penjelasan}</p>
      )}

      {terbuka && (
        <div className="border-t border-[var(--color-border)] px-4 py-4">
          {status && !status.berlaku && status.penjelasan && (
            <p className="mb-3 rounded-xl bg-[var(--color-surface)] p-3 text-sm text-[var(--color-text-secondary)]">
              {status.penjelasan}
            </p>
          )}

          {/* Prasyarat YA/TIDAK — menentukan butir ikut dinilai atau gugur. */}
          {pernyataan.prasyarat && (
            <div className="mb-3 rounded-xl border border-dashed border-[var(--color-border)] p-3">
              <p className="text-sm text-[var(--color-text-primary)]">{pernyataan.prasyarat}</p>
              <div className="mt-2 flex gap-2">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    disabled={terkunci}
                    onClick={() => onUbah(pernyataan.kode, { prasyarat_terpenuhi: v })}
                    className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      prasyaratDijawab === v
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                        : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    {v ? 'YA' : 'TIDAK'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {rekognisi && !nonaktif && (
            <div className="mb-3">
              <PanelRekognisi
                rekognisi={rekognisi}
                levelTerpilih={level}
                terkunci={terkunci}
                onPakai={() =>
                  onUbah(pernyataan.kode, {
                    level: rekognisi.level,
                    kondisi_faktual: jawaban?.kondisi_faktual || rekognisi.ringkasan,
                  })
                }
              />
            </div>
          )}

          {/* Lima opsi resmi a–e. */}
          {!pernyataan.tidak_dinilai && (
            <fieldset className="space-y-1.5" disabled={nonaktif}>
              <legend className="sr-only">Pilihan jawaban butir {pernyataan.kode}</legend>
              {pernyataan.opsi.map((o) => (
                <label
                  key={o.huruf}
                  className={`flex gap-2.5 rounded-xl border px-3 py-2 transition ${
                    level === o.level
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]'
                      : 'border-[var(--color-border)] hover:bg-[var(--color-surface)]'
                  } ${nonaktif ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name={`butir-${pernyataan.kode}`}
                    checked={level === o.level}
                    onChange={() => onUbah(pernyataan.kode, { level: o.level })}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-primary)]"
                  />
                  <span className="min-w-0">
                    <span className="text-sm text-[var(--color-text-primary)]">
                      <b className="uppercase">{o.huruf}.</b> {o.teks}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[var(--color-text-secondary)]">
                      Level {o.level} · Skor {o.skor} · {ASKI_LEVEL_KETERANGAN[o.level]}
                      {o.keterangan ? ` · ${o.keterangan}` : ''}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          {/* Kondisi faktual, catatan, rekomendasi — mengisi kolom risalah. */}
          {!nonaktif && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-3">
                <span className="mb-1 block text-xs font-semibold text-[var(--color-text-secondary)]">
                  Kondisi faktual
                </span>
                <textarea
                  rows={2}
                  className={inputClass}
                  value={jawaban?.kondisi_faktual ?? ''}
                  onChange={(e) => onUbah(pernyataan.kode, { kondisi_faktual: e.target.value })}
                  placeholder="Keadaan sebenarnya yang ditemukan tim pengawas…"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-[var(--color-text-secondary)]">
                  Catatan tim pengawas
                </span>
                <textarea
                  rows={2}
                  className={inputClass}
                  value={jawaban?.catatan_pengawas ?? ''}
                  onChange={(e) => onUbah(pernyataan.kode, { catatan_pengawas: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[var(--color-text-secondary)]">
                  Rekomendasi
                </span>
                <textarea
                  rows={2}
                  className={inputClass}
                  value={jawaban?.rekomendasi ?? ''}
                  onChange={(e) => onUbah(pernyataan.kode, { rekomendasi: e.target.value })}
                />
              </label>
            </div>
          )}

          <div className="mt-3">
            <AuditBukti
              bukti={bukti}
              terkunci={terkunci}
              mengunggah={mengunggah}
              onPilihBerkas={(f) => void unggah(f)}
              onTambahTeks={(data) => onTambahBuktiTeks(pernyataan.kode, data)}
              onHapus={onHapusBukti}
            />
          </div>

          {/* Definisi operasional & dasar hukum — panjang, jadi disembunyikan. */}
          {(pernyataan.definisi || pernyataan.dasar_hukum) && (
            <>
              <button
                type="button"
                onClick={() => setBukaDetail((v) => !v)}
                className="mt-3 cursor-pointer text-xs font-semibold text-[var(--color-primary)] hover:underline"
              >
                {bukaDetail
                  ? 'Sembunyikan definisi operasional'
                  : 'Definisi operasional & dasar hukum'}
              </button>
              {bukaDetail && (
                <div className="mt-2 space-y-3 rounded-xl bg-[var(--color-surface)] p-3 text-xs text-[var(--color-text-secondary)]">
                  {pernyataan.definisi && (
                    <div>
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        Definisi operasional
                      </p>
                      <p className="mt-1 whitespace-pre-line break-words">{pernyataan.definisi}</p>
                    </div>
                  )}
                  {pernyataan.dasar_hukum && pernyataan.dasar_hukum !== '-' && (
                    <div>
                      <p className="font-semibold text-[var(--color-text-primary)]">Dasar hukum</p>
                      <p className="mt-1 whitespace-pre-line break-words">
                        {pernyataan.dasar_hukum}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
