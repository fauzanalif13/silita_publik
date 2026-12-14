// ============================================================================
// Registrasi Surat Keluar — satu form terpadu tanpa konsep draft:
// nomor yang diregistrasi langsung berstatus TERPAKAI dan terindeks di
// Kearsipan. Preview nomor live di atas; bila nomor urut yang diketik sudah
// terpakai, preview otomatis menampilkan sisipan berikutnya (315a … 315z,
// 315aa, dst. — tanpa batas). Berkas surat (PDF/foto) WAJIB diunggah; foto
// melewati layer peningkatan kualitas (ala CamScanner) sebelum OCR, dan
// metadata isi surat terekstrak otomatis.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { nomorApi, suratApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import KlasifikasiPicker from '../../components/KlasifikasiPicker';
import BagianSeksiSelect from '../../components/BagianSeksiSelect';
import { useDisposisiOptions } from '../../hooks/useDisposisiOptions';
import type { LetterNumber, NomorOptions, SuratKategori } from '../../types';
import { Badge, Card, Field, inputClass, PrimaryButton, SecondaryButton, Toast } from '../../components/ui';
import RegistrasiSuratNav from '../../components/RegistrasiSuratNav';
import PeninjauSurat from '../../components/peninjau/PeninjauSurat';
import {
  KELAS_GRID_PENINJAU,
  KELAS_KOLOM_PENINJAU,
  usePeninjauSurat,
  type TargetIsi,
} from '../../components/peninjau/peninjau';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const ROMAWI = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// Media pengiriman surat keluar — sejajar dengan Media penerimaan surat masuk.
const MEDIA_OPTIONS = ['Fisik / Langsung', 'Email', 'WhatsApp', 'Faksimile', 'Aplikasi (SRIKANDI dll.)', 'Pos / Ekspedisi', 'Lainnya'];

/* Kolom surat keluar yang dapat diisi dari sorotan teks di peninjau.
   Dropdown (Jenis naskah, Sifat, Media), kode klasifikasi, dan tanggal tidak
   diikutkan — nilainya harus baku, bukan potongan teks mentah. */
const TARGET_ISI_KELUAR: TargetIsi[] = [
  { key: 'hal', label: 'Hal/Perihal' },
  { key: 'tujuan', label: 'Tujuan' },
  { key: 'acara', label: 'Acara' },
  { key: 'keterangan', label: 'Keterangan', multiline: true },
];

function todayISO(): string {
  return new Date().toLocaleDateString('sv-SE');
}

const METHOD_LABEL: Record<string, string> = {
  text: 'Teks digital terekstrak',
  ocr: 'Terekstrak via OCR (foto/scan)',
};

export default function RegistrasiSuratKeluarPage() {
  const nav = useNavigate();
  const { canManageSurat } = useAuth();
  const { bagianSeksiList } = useDisposisiOptions();
  const [options, setOptions] = useState<NomorOptions | null>(null);
  const [kategoriList, setKategoriList] = useState<SuratKategori[]>([]);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [created, setCreated] = useState<LetterNumber[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Mode registrasi:
  //   'baru' → Berkas Baru: berkas surat WAJIB diunggah (alur normal).
  //   'lama' → Arsip Lama: pencatatan nomor surat lama; berkas & sebagian
  //            metadata TIDAK wajib — cukup meregistrasi nomornya.
  const [mode, setMode] = useState<'baru' | 'lama'>('baru');
  const isArsipLama = mode === 'lama';

  const [f, setF] = useState({
    seq: '', // nomor urut manual (kosong = otomatis)
    tanggal: todayISO(),
    klasifikasi_kode: '',
    jenis_naskah: '',
    sifat: 'Biasa',
    hal: '',
    tujuan: '',
    unit_pengolah: '',
    kode_unit: '',
    keterangan: '',
    kategori_id: '', // id kategori surat (string dari select)
    acara: '',
    media: '',
    kustom_nomor: '', // disisipkan sebelum kode unit pada nomor
  });
  const set = (patch: Partial<typeof f>) => setF((s) => ({ ...s, ...patch }));

  /**
   * Batalkan berkas surat yang sudah diunggah.
   *
   * Ikut mengosongkan kolom yang mungkin diisi DARI berkas itu lewat peninjau
   * (Hal, Tujuan, Acara, Keterangan) — kalau tidak, nomor surat berikutnya bisa
   * teregistrasi membawa keterangan milik surat sebelumnya. Kode klasifikasi,
   * jenis naskah, dan tanggal dipertahankan: ketiganya diisi petugas, bukan
   * datang dari berkas.
   */
  const batalBerkas = () => {
    if (!confirm('Batalkan berkas surat ini? Hal, Tujuan, Acara, dan Keterangan ikut dikosongkan.')) return;
    peninjau.tutup();
    setBerkas(null);
    set({ hal: '', tujuan: '', acara: '', keterangan: '' });
    notify('Berkas dibatalkan.');
  };

  /**
   * Isi satu kolom dari teks yang disorot di peninjau surat. Kunci hanya boleh
   * datang dari TARGET_ISI_KELUAR — daftar tetap di berkas ini — sehingga
   * penegasan tipenya aman.
   */
  const isiDariSurat = (key: string, nilai: string) => {
    if (!TARGET_ISI_KELUAR.some((t) => t.key === key)) return;
    setF((prev) => ({ ...prev, [key]: nilai }) as typeof f);
    const label = TARGET_ISI_KELUAR.find((t) => t.key === key)?.label ?? key;
    notify(`${label} diisi dari isi surat.`);
  };

  // Berkas surat keluar (wajib) + hasil ekstraksi.
  const [berkas, setBerkas] = useState<{ file_url: string; file_name: string; extracted_text: string; extract_method: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const peninjau = usePeninjauSurat();
  const layarLebar = useMediaQuery('(min-width: 1024px)');

  // Sisipan huruf otomatis bila nomor urut sudah terpakai (a…z, aa…, unlimited).
  const [suffix, setSuffix] = useState('');

  const notify = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3600);
  };

  useEffect(() => {
    nomorApi.options().then((r) => {
      setOptions(r.data ?? null);
      setF((s) => ({ ...s, kode_unit: s.kode_unit || (r.data?.kode_unit_default ?? 'KCT') }));
    });
    suratApi.listKategori().then((r) => setKategoriList(r.data ?? [])).catch(() => {});
  }, []);

  // Cek ketersediaan nomor urut (debounce) → preview sisipan otomatis.
  useEffect(() => {
    if (!f.seq.trim()) {
      setSuffix('');
      return;
    }
    const year = f.tanggal ? new Date(f.tanggal).getFullYear() : new Date().getFullYear();
    const t = setTimeout(() => {
      nomorApi
        .nextSuffix(year, Number(f.seq))
        .then((r) => setSuffix(r.data?.exists ? (r.data.suffix ?? '') : ''))
        .catch(() => setSuffix(''));
    }, 300);
    return () => clearTimeout(t);
  }, [f.seq, f.tanggal]);

  // Preview nomor live — format SE 2026: Kode/Nomor/Unit/BulanRomawi/Tahun.
  const preview = useMemo(() => {
    const d = f.tanggal ? new Date(f.tanggal) : new Date();
    const valid = !Number.isNaN(d.getTime());
    const bulan = valid ? ROMAWI[d.getMonth() + 1] : '—';
    const tahun = valid ? d.getFullYear() : new Date().getFullYear();
    const kode = f.klasifikasi_kode.trim() || '···';
    const seq = f.seq.trim() ? f.seq.trim() + suffix : 'otomatis';
    const unit = f.kode_unit.trim() || 'KCT';
    const custom = f.kustom_nomor.trim();
    const mid = custom ? `${seq} / ${custom}` : seq; // kustom disisipkan sebelum unit
    return `${kode} / ${mid} / ${unit} / ${bulan} / ${tahun}`;
  }, [f.tanggal, f.klasifikasi_kode, f.seq, f.kode_unit, f.kustom_nomor, suffix]);

  /** Unggah + ekstraksi berkas surat keluar (PDF/foto — foto di-enhance dulu). */
  const onFile = async (file: File) => {
    setUploading(true);
    try {
      const r = await suratApi.parse(file);
      setBerkas({
        file_url: r.file_url,
        file_name: r.file_name,
        extracted_text: r.extracted_text ?? '',
        extract_method: r.extract_method ?? '',
      });
      /* Peninjau dibuka sendiri di layar lebar: formulir tetap utuh di
         sebelahnya, dan inilah saat petugas mencocokkan Hal, Tujuan, dan Acara
         dengan berkasnya. Di ponsel tidak dibuka otomatis — lembarnya akan
         menutupi formulir. */
      if (layarLebar) peninjau.buka();
      notify(
        r.read_ok === false
          ? 'Berkas tersimpan — isi tidak terbaca otomatis (metadata bisa diisi manual).'
          : 'Berkas terunggah & isi surat terekstrak.',
      );
    } catch {
      // Ekstraksi gagal → tetap lampirkan berkas tanpa OCR (tidak boleh gagal).
      try {
        const up = await suratApi.uploadOnly(file);
        setBerkas({ file_url: up.file_url, file_name: up.file_name, extracted_text: '', extract_method: '' });
        notify('Ekstraksi gagal, tetapi berkas berhasil dilampirkan.', 'error');
      } catch (e2) {
        notify(e2 instanceof Error ? e2.message : 'Gagal mengunggah berkas', 'error');
      }
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    // Validasi field wajib (*).
    const missing: string[] = [];
    if (!f.klasifikasi_kode.trim()) missing.push('Kode klasifikasi');
    if (!f.jenis_naskah.trim()) missing.push('Jenis naskah');
    if (!f.tanggal) missing.push('Tanggal');
    // Pada mode Arsip Lama, Hal/Tujuan/Berkas TIDAK wajib (cukup nomornya).
    if (!isArsipLama) {
      if (!f.hal.trim()) missing.push('Hal/Perihal');
      if (!f.tujuan.trim()) missing.push('Tujuan');
      if (!berkas?.file_url) missing.push('Berkas surat');
    }
    if (missing.length > 0) {
      return notify(`Wajib diisi: ${missing.join(', ')}`, 'error');
    }

    setBusy(true);
    try {
      const common = {
        klasifikasi_kode: f.klasifikasi_kode,
        klasifikasi_label: options?.klasifikasi.find((k) => k.kode === f.klasifikasi_kode)?.label,
        jenis_naskah: f.jenis_naskah,
        sifat: f.sifat,
        hal: f.hal,
        tujuan: f.tujuan,
        unit_pengolah: f.unit_pengolah,
        kode_unit: f.kode_unit,
        keterangan: f.keterangan,
        kustom_nomor: f.kustom_nomor.trim() || undefined,
        kategori_id: f.kategori_id ? Number(f.kategori_id) : undefined,
        acara: f.acara.trim() || undefined,
        media: f.media || undefined,
        file_url: berkas?.file_url ?? '',
        file_name: berkas?.file_name ?? '',
        extracted_text: berkas?.extracted_text ?? '',
        extract_method: berkas?.extract_method ?? '',
      };

      let rows: LetterNumber[] = [];
      const useManual = canManageSurat && (f.seq.trim() !== '' || f.tanggal !== todayISO());
      if (useManual) {
        const res = await nomorApi.manual({
          ...common,
          seq: f.seq ? Number(f.seq) : undefined,
          tanggal: f.tanggal || undefined,
          status: 'used',
          allow_suffix: true, // sisipan otomatis tanpa batas (a…z, aa…, dst.)
        });
        if (res.data) rows = [res.data];
      } else {
        const res = await nomorApi.ambil({ ...common, count: 1 });
        rows = res.data ?? [];
      }
      setCreated(rows);
      notify(`Nomor ${rows.map((r) => r.nomor_lengkap).join(', ')} teregistrasi & terindeks di Arsip`);
      setF((s) => ({ ...s, seq: '', hal: '', tujuan: '', keterangan: '', acara: '', kustom_nomor: '' }));
      setBerkas(null);
      setSuffix('');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal meregistrasi nomor', 'error');
    } finally {
      setBusy(false);
    }
  };

  /* Kolom peninjau hanya berarti bila ada berkasnya DAN layarnya cukup lebar. */
  const kolomPeninjau = peninjau.terbuka && layarLebar && Boolean(berkas);

  return (
    <div className={kolomPeninjau ? KELAS_GRID_PENINJAU : ''}>
      <div className="min-w-0 max-w-3xl space-y-5">
      <div>
        <button onClick={() => nav('/dashboard/nomor-surat')} className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] cursor-pointer mb-2">
          ← Buku Surat
        </button>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Registrasi Surat Keluar</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Nomor yang diregistrasi langsung tercatat di Buku Surat dan terindeks di Kearsipan.
          Field bertanda <span className="text-red-600 dark:text-red-300 font-semibold">*</span> wajib diisi.
        </p>
      </div>

      {/* Pintasan berpindah jenis registrasi — HANYA selama belum ada berkas.

          Alasannya mencegah data hilang, bukan kerapian: berpindah ke
          Registrasi Surat Masuk meninggalkan halaman ini, dan berkas beserta
          isian yang belum tersimpan ikut hilang tanpa peringatan. Selama ada
          berkas, jalan keluarnya adalah "Batal berkas surat" — keputusan yang
          disadari, bukan kecelakaan satu ketukan. */}
      {berkas ? (
        <button
          type="button"
          onClick={batalBerkas}
          className="w-full cursor-pointer rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 sm:w-auto dark:border-red-400/40 dark:text-red-300 dark:hover:bg-red-950/40"
        >
          Batal berkas surat
        </button>
      ) : (
        <RegistrasiSuratNav />
      )}

      {/* Peninjau surat — di ponsel menempel di bawah topbar saat digulir; di
          layar lebar memindahkan dirinya ke tepi kanan layar. */}
      <PeninjauSurat
        mode="menempel"
        onTutup={peninjau.tutup}
        fileUrl={berkas?.file_url}
        fileName={berkas?.file_name}
        extractedText={berkas?.extracted_text}
        extractMethod={berkas?.extract_method}
        targetIsi={TARGET_ISI_KELUAR}
        onIsi={isiDariSurat}
      />

      {/* Preview nomor — live, termasuk sisipan otomatis bila nomor terpakai */}
      <Card className="p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
          Preview nomor yang akan diregistrasi
        </p>
        <p className="text-xl sm:text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl font-mono text-[var(--color-primary)] break-all">
          {preview}
        </p>
        {suffix && (
          <p className="text-xs text-amber-700 dark:text-amber-300 mt-1.5">
            Nomor {f.seq} sudah terpakai — sistem otomatis memberi sisipan <b>{f.seq}{suffix}</b>.
          </p>
        )}
        <p className="text-xs text-[var(--color-text-secondary)] mt-1.5">
          Format SE Setda Makassar No. 000.5.1/1/DK/I/2026: Kode Klasifikasi / Nomor Urut /
          Singkatan Perangkat Daerah / Bulan (Romawi) / Tahun.
        </p>
      </Card>

      <Card className="p-6 space-y-4">
        {/* Mode registrasi: Berkas Baru vs Arsip Lama.

            Hanya digambar bagi peran Kearsipan. Arsip Lama sepenuhnya bertumpu
            pada kemampuan MENGATUR TANGGAL & NOMOR URUT — dan itu hanya dimiliki
            peran Kearsipan (endpoint /nomor-surat/manual). Bagi peran lain,
            tombolnya dulu tetap tampil namun tanggal yang mereka pilih diabaikan
            server: nomor selalu terbit bertanggal hari ini, tanpa pemberitahuan. */}
        {canManageSurat && (
        <div>
          <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 w-full sm:w-auto">
            {([
              { value: 'baru', label: 'Berkas Baru', desc: 'Unggah berkas surat' },
              { value: 'lama', label: 'Arsip Lama', desc: 'Cukup nomor surat' },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMode(opt.value)}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  mode === opt.value
                    ? 'gradient-accent text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {opt.label}
                <span className={`block text-[10px] font-normal ${mode === opt.value ? 'text-white/80' : 'text-[var(--color-text-secondary)]'}`}>
                  {opt.desc}
                </span>
              </button>
            ))}
          </div>
          {isArsipLama && (
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">
              Mode Arsip Lama: pencatatan nomor surat terdahulu. Berkas PDF, Hal, dan Tujuan tidak wajib —
              cukup kode klasifikasi, jenis naskah, nomor & tanggalnya.
            </p>
          )}
        </div>
        )}

        {/* Berkas surat keluar — WAJIB pada mode Berkas Baru */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/tiff"
          className="hidden"
          onChange={(e) => { const file = e.target.files?.[0]; if (file) onFile(file); e.target.value = ''; }}
        />
        <div className={`rounded-xl border-2 border-dashed p-4 ${berkas ? 'border-emerald-300 dark:border-emerald-400/30' : 'border-[var(--color-border)]'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Berkas surat keluar {isArsipLama ? <span className="text-[var(--color-text-secondary)] font-normal">(opsional)</span> : <span className="text-red-600 dark:text-red-300">*</span>}
              </p>
              {berkas ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <a href={berkas.file_url} target="_blank" rel="noreferrer" className="text-sm text-[var(--color-primary)] hover:underline break-all">
                    {berkas.file_name || 'berkas surat'}
                  </a>
                  {berkas.extract_method && (
                    <Badge tone={berkas.extract_method === 'ocr' ? 'warning' : 'success'}>
                      {METHOD_LABEL[berkas.extract_method] ?? berkas.extract_method}
                    </Badge>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  PDF atau foto (JPG/PNG/WEBP/TIFF), maks. 25 MB. Foto otomatis ditingkatkan
                  kualitasnya (ala CamScanner) lalu di-OCR — isi surat terekstrak sebagai metadata
                  dan dapat dipratinjau di Buku Surat.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {/* Mengintip isi surat tanpa meninggalkan formulir. */}
              {/* Layar lebar saja: di ponsel peninjau sudah tampil sebagai kartu
                  menempel di atas. */}
              {berkas && layarLebar && (
                <PrimaryButton type="button" onClick={peninjau.alih}>
                  {peninjau.terbuka ? 'Tutup isi surat' : 'Lihat isi surat'}
                </PrimaryButton>
              )}
              <SecondaryButton type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                {uploading ? 'Memproses…' : berkas ? 'Ganti berkas' : 'Pilih berkas'}
              </SecondaryButton>
            </div>
          </div>
          {berkas?.extracted_text && (
            <details className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
              <summary className="px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer">
                Lihat metadata isi surat (hasil ekstraksi)
              </summary>
              <pre className="px-3 pb-3 text-xs text-[var(--color-text-secondary)] whitespace-pre-wrap max-h-48 overflow-y-auto">
                {berkas.extracted_text}
              </pre>
            </details>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {canManageSurat && (
            <Field label="Nomor urut" hint="Kosongkan untuk nomor otomatis. Bila nomor sudah terpakai, sisipan huruf diberikan otomatis (315a, …, 315aa — tanpa batas).">
              <input
                className={inputClass}
                value={f.seq}
                onChange={(e) => set({ seq: e.target.value.replace(/[^0-9]/g, '') })}
                placeholder="otomatis"
              />
            </Field>
          )}
          <Field
            label="Tanggal surat *"
            hint={
              canManageSurat
                ? undefined
                : 'Terkunci hari ini — penanggalan mundur hanya dapat dilakukan petugas Kearsipan.'
            }
          >
            {/* Dikunci bagi peran non-Kearsipan: server menerbitkan nomor
                bertanggal hari ini (lihat handler Ambil), jadi tanggal pilihan
                mereka tidak akan pernah tersimpan. Lebih baik terkunci dan
                jelas daripada bisa diubah lalu diabaikan diam-diam. */}
            <input
              type="date"
              className={inputClass}
              value={f.tanggal}
              readOnly={!canManageSurat}
              disabled={!canManageSurat}
              onChange={(e) => set({ tanggal: e.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Kode klasifikasi arsip *" hint="Cari dari 2.967 kode resmi SE 2026 — menjadi bagian depan nomor surat.">
              <KlasifikasiPicker value={f.klasifikasi_kode} onChange={(kode) => set({ klasifikasi_kode: kode })} />
            </Field>
          </div>
          <Field label="Jenis naskah *" hint="Menentukan indeks & metadata kearsipan otomatis (JRA).">
            <select className={inputClass} value={f.jenis_naskah} onChange={(e) => set({ jenis_naskah: e.target.value })}>
              <option value="">— Pilih jenis —</option>
              {options?.jenis_naskah.map((j) => (<option key={j} value={j}>{j}</option>))}
            </select>
          </Field>
          <Field label="Sifat naskah *">
            <select className={inputClass} value={f.sifat} onChange={(e) => set({ sifat: e.target.value })}>
              {options?.sifat.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
          </Field>
          <Field label="Kategori surat" hint="Menyamakan pengelompokan dengan surat masuk.">
            <select className={inputClass} value={f.kategori_id} onChange={(e) => set({ kategori_id: e.target.value })}>
              <option value="">— Pilih kategori —</option>
              {kategoriList.map((k) => (<option key={k.id} value={k.id}>{k.nama}</option>))}
            </select>
          </Field>
          <Field label="Media pengiriman">
            <select className={inputClass} value={f.media} onChange={(e) => set({ media: e.target.value })}>
              <option value="">— Pilih —</option>
              {MEDIA_OPTIONS.map((m) => (<option key={m} value={m}>{m}</option>))}
            </select>
          </Field>
        </div>

        <Field label={`Hal / Perihal${isArsipLama ? '' : ' *'}`}>
          <textarea
            className={inputClass}
            rows={3}
            value={f.hal}
            onChange={(e) => set({ hal: e.target.value })}
            placeholder="mis. Undangan Rapat Koordinasi Persiapan Musrenbang Kecamatan Tahun 2027"
          />
        </Field>

        <Field label="Acara / Agenda (opsional)" hint="Nama acara/agenda terkait — sejajar dengan surat masuk.">
          <input
            className={inputClass}
            value={f.acara}
            onChange={(e) => set({ acara: e.target.value })}
            placeholder="mis. Rapat Koordinasi Musrenbang Kecamatan"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label={`Tujuan${isArsipLama ? '' : ' *'}`}>
            <input className={inputClass} value={f.tujuan} onChange={(e) => set({ tujuan: e.target.value })} placeholder="mis. Para Lurah se-Kecamatan Tamalanrea" />
          </Field>
          <Field label="Unit pengelola" hint="Bagian/Seksi pengelola surat — ikut tercatat pada arsip (SKKAAD).">
            <BagianSeksiSelect
              value={f.unit_pengolah}
              onChange={(v) => set({ unit_pengolah: v })}
              options={bagianSeksiList}
            />
          </Field>
          <Field label="Kode unit (format nomor)">
            <input className={inputClass} value={f.kode_unit} onChange={(e) => set({ kode_unit: e.target.value })} />
          </Field>
          <Field label="Keterangan (opsional)">
            <input className={inputClass} value={f.keterangan} onChange={(e) => set({ keterangan: e.target.value })} />
          </Field>
        </div>

        <Field
          label="Kustom Nomor Surat (opsional)"
          hint="Bila diisi, teks ini disisipkan sebagai segmen tersendiri SEBELUM kode unit (/KCT) pada nomor — mis. “315 / PANITIA / KCT / VII / 2026”."
        >
          <input
            className={inputClass}
            value={f.kustom_nomor}
            onChange={(e) => set({ kustom_nomor: e.target.value.replace(/^\s+/, '') })}
            placeholder="mis. PANITIA"
          />
        </Field>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <PrimaryButton onClick={submit} disabled={busy || uploading}>
            {busy ? 'Memproses…' : 'Registrasi Nomor'}
          </PrimaryButton>
          <SecondaryButton onClick={() => nav('/dashboard/nomor-surat')}>Lihat Buku Surat</SecondaryButton>
        </div>
      </Card>

      {created.length > 0 && (
        <Card className="p-5 border-emerald-300 dark:border-emerald-400/30">
          <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">
            Nomor teregistrasi & terindeks di Arsip:
          </p>
          <ul className="space-y-1">
            {created.map((c) => (
              <li key={c.id} className="text-sm font-mono text-[var(--color-primary)]">{c.nomor_lengkap}</li>
            ))}
          </ul>
          <p className="text-xs text-[var(--color-text-secondary)] mt-2">
            Isi surat dapat dipratinjau dari Buku Surat; metadata kearsipan terisi otomatis (JRA)
            dan bisa diedit di menu Kearsipan → Arsip & Penyusutan.
          </p>
        </Card>
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} />}
      </div>

      {/* Kolom peninjau — bagian dari tata letak halaman (lihat peninjau.ts). */}
      {kolomPeninjau && (
        <aside className={KELAS_KOLOM_PENINJAU}>
          <PeninjauSurat
            mode="kolom"
            onTutup={peninjau.tutup}
            fileUrl={berkas?.file_url}
            fileName={berkas?.file_name}
            extractedText={berkas?.extracted_text}
            extractMethod={berkas?.extract_method}
            targetIsi={TARGET_ISI_KELUAR}
            onIsi={isiDariSurat}
          />
        </aside>
      )}
    </div>
  );
}
