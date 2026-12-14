import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { suratApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { Card, Field, PrimaryButton, SecondaryButton, Badge, Loading, inputClass } from '../../components/ui';
import KlasifikasiPicker from '../../components/KlasifikasiPicker';
import BagianSeksiSelect from '../../components/BagianSeksiSelect';
import { useDisposisiOptions } from '../../hooks/useDisposisiOptions';
import { arsipApi } from '../../lib/api';
import type { ArsipOptions, SuratFieldDef, SuratKategori, SuratParseResult, SuratPayload } from '../../types';
import { ArchiveIcon, MegaphoneIcon, PaperclipIcon, SearchIcon } from '../../components/icons';
import RegistrasiSuratNav from '../../components/RegistrasiSuratNav';
import PeninjauSurat from '../../components/peninjau/PeninjauSurat';
import {
  KELAS_GRID_PENINJAU,
  KELAS_KOLOM_PENINJAU,
  usePeninjauSurat,
  type TargetIsi,
} from '../../components/peninjau/peninjau';
import { useMediaQuery } from '../../hooks/useMediaQuery';

interface FormState {
  nomor: string;
  perihal: string;
  sifat: string;
  asal_instansi: string;
  pengirim: string;
  acara: string;
  lokasi: string;
  tanggal_surat: string; // YYYY-MM-DD
  tanggal_acara: string;
  jam_acara: string; // HH:MM
  // Registrasi / penerimaan (buku agenda)
  tanggal_diterima: string;
  media: string;
  ringkasan: string;
  catatan: string;
  // Disposisi / penunjukan internal
  disposisi_uker: string;
  disposisi_seksi: string;
  disposisi_staff: string;
  disposisi_staff_id: number | null;
  lampiran: string;
  kategori_id: number | '';
  kategori_baru: string;
  is_pengumuman: boolean;
  extra: Record<string, string>;
  // Metadata kearsipan (JRA & SKKAAD)
  klasifikasi_kode: string;
  indeks_arsip: string;
  tingkat_perkembangan: string;
  jumlah_arsip: string; // input number sebagai string
  satuan_arsip: string;
  klasifikasi_keamanan: string;
  retensi_aktif: string;
  retensi_inaktif: string;
  nasib_akhir: string;
  unit_pengolah: string;
  lokasi_simpan: string;
  file_url: string;
  file_name: string;
  extracted_text: string;
  extract_method: string;
  confidence: Record<string, boolean>;
}

/** Tanggal hari ini dalam format input date (YYYY-MM-DD). */
function todayISO(): string {
  return new Date().toLocaleDateString('sv-SE'); // sv-SE = YYYY-MM-DD
}

const EMPTY: FormState = {
  nomor: '', perihal: '', sifat: '', asal_instansi: '', pengirim: '', acara: '', lokasi: '',
  tanggal_surat: '', tanggal_acara: '', jam_acara: '',
  tanggal_diterima: '', media: '', ringkasan: '', catatan: '',
  disposisi_uker: '', disposisi_seksi: '',
  disposisi_staff: '', disposisi_staff_id: null, lampiran: '', kategori_id: '',
  kategori_baru: '', is_pengumuman: false, extra: {},
  klasifikasi_kode: '', indeks_arsip: '', tingkat_perkembangan: '', jumlah_arsip: '',
  satuan_arsip: '', klasifikasi_keamanan: '', retensi_aktif: '', retensi_inaktif: '',
  nasib_akhir: '', unit_pengolah: '', lokasi_simpan: '',
  file_url: '', file_name: '', extracted_text: '', extract_method: '', confidence: {},
};

function toDateInput(iso?: string | null): string {
  return iso ? String(iso).slice(0, 10) : '';
}

const METHOD_LABEL: Record<string, string> = {
  text: 'Dibaca otomatis (teks digital)',
  ocr: 'Dibaca via OCR (hasil pindai/scan)',
};

/* Daftar sifat naskah. Harus SELARAS dengan `sifatSah` pada backend
   (internal/surat/fields.go): nilai hasil rekognisi yang tidak ada di daftar
   ini akan tampil sebagai pilihan kosong sehingga admin mengira gagal. */
/* Kolom yang dapat diisi langsung dari teks surat yang disorot di peninjau.

   Hanya kolom teks bebas yang masuk daftar ini. Kolom bertanggal dan dropdown
   (Sifat, Kategori) sengaja TIDAK diikutkan: nilainya harus berbentuk baku, dan
   menempelkan potongan teks mentah ke dalamnya justru menghasilkan data yang
   tidak bisa disaring. Urutannya mengikuti urutan kolom di formulir supaya
   petugas tidak perlu mencari-cari. */
const TARGET_ISI_SURAT: TargetIsi[] = [
  { key: 'nomor', label: 'Nomor' },
  { key: 'perihal', label: 'Perihal' },
  { key: 'asal_instansi', label: 'Asal instansi' },
  { key: 'pengirim', label: 'Pengirim' },
  { key: 'acara', label: 'Acara' },
  { key: 'lokasi', label: 'Lokasi' },
  { key: 'lampiran', label: 'Lampiran' },
  { key: 'ringkasan', label: 'Ringkasan', multiline: true },
  { key: 'catatan', label: 'Catatan', multiline: true },
];

const SIFAT_OPTIONS = [
  'Biasa',
  'Segera',
  'Sangat Segera',
  'Penting',
  'Terbatas',
  'Rahasia',
  'Sangat Rahasia',
  'Konfidensial',
];
const MEDIA_OPTIONS = ['Fisik / Langsung', 'Email', 'WhatsApp', 'Faksimile', 'Aplikasi (SRIKANDI dll.)', 'Lainnya'];

/**
 * Form registrasi surat masuk (mode baru & edit). Form LENGKAP langsung
 * tampil untuk input manual; tombol "Rekognisi Surat" di kanan atas
 * mengunggah PDF lalu mengisi form otomatis (tanpa AI — teks/OCR).
 */
export default function SuratFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const nav = useNavigate();
  const { toast, showToast } = useToast();

  const [form, setForm] = useState<FormState>(() => ({ ...EMPTY, tanggal_diterima: todayISO() }));
  const peninjau = usePeninjauSurat();
  const layarLebar = useMediaQuery('(min-width: 1024px)');
  const [kategoriList, setKategoriList] = useState<SuratKategori[]>([]);
  const { ukers, bagianSeksiList } = useDisposisiOptions();
  const [arsipOpts, setArsipOpts] = useState<ArsipOptions | null>(null);
  const [loading, setLoading] = useState(editing);
  const [parsing, setParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const parseInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    suratApi.listKategori().then((r) => setKategoriList(r.data ?? [])).catch(() => {});
    arsipApi.options().then((r) => setArsipOpts(r.data ?? null)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!editing) return;
    suratApi
      .get(Number(id))
      .then((r) => {
        const s = r.data;
        if (!s) return;
        setForm({
          nomor: s.nomor, perihal: s.perihal, sifat: s.sifat ?? '',
          asal_instansi: s.asal_instansi, pengirim: s.pengirim,
          acara: s.acara ?? '', lokasi: s.lokasi ?? '',
          tanggal_surat: toDateInput(s.tanggal_surat), tanggal_acara: toDateInput(s.tanggal_acara),
          jam_acara: s.jam_acara ?? '',
          tanggal_diterima: toDateInput(s.tanggal_diterima), media: s.media ?? '',
          ringkasan: s.ringkasan ?? '', catatan: s.catatan ?? '',
          disposisi_uker: s.disposisi_uker ?? '', disposisi_seksi: s.disposisi_seksi ?? '',
          disposisi_staff: s.disposisi_staff ?? '', disposisi_staff_id: s.disposisi_staff_id ?? null,
          lampiran: s.lampiran ?? '', kategori_id: s.kategori_id ?? '', kategori_baru: '',
          is_pengumuman: s.is_pengumuman ?? false, extra: s.extra ?? {},
          klasifikasi_kode: s.klasifikasi_kode ?? '', indeks_arsip: s.indeks_arsip ?? '',
          tingkat_perkembangan: s.tingkat_perkembangan ?? '',
          jumlah_arsip: s.jumlah_arsip ? String(s.jumlah_arsip) : '', satuan_arsip: s.satuan_arsip ?? '',
          klasifikasi_keamanan: s.klasifikasi_keamanan ?? '',
          retensi_aktif: s.retensi_aktif ? String(s.retensi_aktif) : '',
          retensi_inaktif: s.retensi_inaktif ? String(s.retensi_inaktif) : '',
          nasib_akhir: s.nasib_akhir ?? '', unit_pengolah: s.unit_pengolah ?? '',
          lokasi_simpan: s.lokasi_simpan ?? '',
          file_url: s.file_url, file_name: s.file_name,
          extracted_text: s.extracted_text ?? '', extract_method: s.extract_method ?? '', confidence: {},
        });
      })
      .catch(() => showToast('Gagal memuat surat', 'error'))
      .finally(() => setLoading(false));
  }, [editing, id, showToast]);

  /** Rekognisi: unggah PDF → baca isi → prefill form (field manual tetap utuh). */
  const onParseFile = async (file: File) => {
    setParsing(true);
    try {
      const r: SuratParseResult = await suratApi.parse(file);
      const f = r.fields;
      setForm((prev) => ({
        ...prev,
        nomor: f.nomor || prev.nomor,
        perihal: f.perihal || prev.perihal,
        sifat: f.sifat || prev.sifat,
        asal_instansi: f.asal_instansi || prev.asal_instansi,
        pengirim: f.pengirim || prev.pengirim,
        acara: f.acara || prev.acara,
        lokasi: f.lokasi || prev.lokasi,
        tanggal_surat: toDateInput(f.tanggal_surat) || prev.tanggal_surat,
        tanggal_acara: toDateInput(f.tanggal_acara) || prev.tanggal_acara,
        jam_acara: f.jam_acara || prev.jam_acara,
        lampiran: f.lampiran || prev.lampiran,
        kategori_id: r.suggested_kategori_id || prev.kategori_id,
        is_pengumuman: r.suggested_pengumuman ?? prev.is_pengumuman,
        // Rekognisi pengarsipan otomatis — hanya mengisi bila masih kosong.
        klasifikasi_kode: prev.klasifikasi_kode || (r.suggested_klasifikasi_kode ?? ''),
        retensi_aktif: prev.retensi_aktif || (r.suggested_defaults?.retensi_aktif ? String(r.suggested_defaults.retensi_aktif) : ''),
        retensi_inaktif: prev.retensi_inaktif || (r.suggested_defaults?.retensi_inaktif ? String(r.suggested_defaults.retensi_inaktif) : ''),
        nasib_akhir: prev.nasib_akhir || (r.suggested_defaults?.nasib_akhir ?? ''),
        klasifikasi_keamanan: prev.klasifikasi_keamanan || (r.suggested_defaults?.klasifikasi_keamanan ?? ''),
        tingkat_perkembangan: prev.tingkat_perkembangan || (r.suggested_defaults?.tingkat_perkembangan ?? ''),
        satuan_arsip: prev.satuan_arsip || (r.suggested_defaults?.satuan_arsip ?? ''),
        jumlah_arsip: prev.jumlah_arsip || '1',
        file_url: r.file_url, file_name: r.file_name,
        extracted_text: r.extracted_text, extract_method: r.extract_method,
        confidence: f.confidence ?? {},
      }));
      /* Di layar lebar peninjau dibuka sendiri begitu surat selesai dibaca:
         formulir tetap utuh di sebelahnya, dan justru pada detik inilah petugas
         perlu mencocokkan kolom yang tidak terbaca otomatis. Di ponsel TIDAK
         dibuka otomatis — lembar peninjau akan menutupi formulir yang baru
         terisi, dan itu mengagetkan. */
      if (layarLebar) peninjau.buka();
      if (r.read_ok === false) {
        showToast('Berkas tersimpan, namun isinya tidak terbaca otomatis — silakan lengkapi manual.', 'error');
      } else {
        showToast(
          r.suggested_pengumuman
            ? 'Surat terbaca sebagai pengumuman (tanpa tanggal kegiatan). Periksa & lengkapi bila perlu.'
            : 'Surat berhasil dibaca. Periksa & lengkapi bila perlu.',
        );
      }
    } catch (e) {
      // Rekognisi gagal → coba tetap lampirkan berkas tanpa membaca isinya,
      // sehingga admin tidak kehilangan apa pun dan bisa lanjut mengisi manual.
      try {
        const up = await suratApi.uploadOnly(file);
        setForm((prev) => ({ ...prev, file_url: up.file_url, file_name: up.file_name }));
        showToast('Rekognisi gagal, tetapi berkas berhasil dilampirkan — silakan isi form manual.', 'error');
      } catch {
        showToast(e instanceof Error ? e.message : 'Gagal membaca surat — Anda tetap bisa mengisi form manual.', 'error');
      }
    } finally {
      setParsing(false);
    }
  };

  /** Lampirkan PDF tanpa rekognisi (cepat, tidak pernah memicu OCR). */
  const onAttachFile = async (file: File) => {
    setUploading(true);
    try {
      const up = await suratApi.uploadOnly(file);
      setForm((prev) => ({ ...prev, file_url: up.file_url, file_name: up.file_name }));
      showToast('Berkas surat berhasil dilampirkan.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengunggah berkas', 'error');
    } finally {
      setUploading(false);
    }
  };

  const set = (patch: Partial<FormState>) => setForm((s) => ({ ...s, ...patch }));

  /**
   * Batalkan berkas yang sudah diunggah, beserta seluruh hasil rekognisinya.
   *
   * KENAPA SELURUHNYA, BUKAN BERKASNYA SAJA. Nilai-nilai di formulir ini datang
   * DARI berkas itu. Melepas berkasnya saja akan meninggalkan nomor, perihal,
   * dan tanggal milik surat yang sudah tidak terlampir — lalu surat berikutnya
   * diregistrasi di atas sisa data surat sebelumnya. Mengosongkan sekalian
   * membuat "batal" berarti apa yang dikatakannya.
   *
   * Tanggal diterima dipertahankan: itu tanggal PETUGAS menerima surat di
   * loket, bukan isi berkasnya, dan hampir selalu tetap hari ini.
   */
  const batalUpload = () => {
    if (!confirm('Batalkan berkas surat ini? Seluruh isian hasil rekognisi ikut dikosongkan.')) return;
    peninjau.tutup();
    setForm({ ...EMPTY, tanggal_diterima: form.tanggal_diterima || todayISO() });
    showToast('Berkas dibatalkan — formulir dikosongkan.');
  };

  /**
   * Isi satu kolom formulir dari teks yang disorot di peninjau surat.
   *
   * Kuncinya datang dari TARGET_ISI_SURAT — daftar tetap di berkas ini, bukan
   * dari luar — jadi penegasan tipe di bawah aman: tidak ada kunci sembarang
   * yang bisa masuk ke FormState.
   */
  const isiDariSurat = (key: string, nilai: string) => {
    if (!TARGET_ISI_SURAT.some((t) => t.key === key)) return;
    setForm((prev) => ({ ...prev, [key]: nilai }) as FormState);
    const label = TARGET_ISI_SURAT.find((t) => t.key === key)?.label ?? key;
    showToast(`${label} diisi dari isi surat.`);
  };

  // Kategori "Lainnya" → tampilkan isian usulan kategori baru.
  const lainnya = useMemo(
    () => kategoriList.find((k) => k.nama.toLowerCase() === 'lainnya' || k.slug === 'lainnya'),
    [kategoriList],
  );
  const isLainnya = form.kategori_id !== '' && lainnya?.id === form.kategori_id;

  // Field dinamis kategori terpilih (sistem modular — didefinisikan admin di
  // halaman Kategori). Form menyesuaikan otomatis saat kategori berubah.
  const dynamicFields: SuratFieldDef[] = useMemo(() => {
    if (form.kategori_id === '') return [];
    const f = kategoriList.find((k) => k.id === form.kategori_id)?.fields;
    return Array.isArray(f) ? f : []; // kolom JSONB kosong bisa berupa {}
  }, [kategoriList, form.kategori_id]);

  const setExtra = (key: string, value: string) =>
    setForm((s) => ({ ...s, extra: { ...s.extra, [key]: value } }));

  // Autofill metadata kearsipan dari DEFAULT kategori terpilih — hanya
  // mengisi field yang masih kosong (isian admin tidak pernah ditimpa).
  useEffect(() => {
    if (form.kategori_id === '') return;
    const k = kategoriList.find((x) => x.id === form.kategori_id);
    if (!k) return;
    setForm((s) => ({
      ...s,
      klasifikasi_kode: s.klasifikasi_kode || (k.default_klasifikasi_kode ?? ''),
      retensi_aktif: s.retensi_aktif || (k.default_retensi_aktif ? String(k.default_retensi_aktif) : ''),
      retensi_inaktif: s.retensi_inaktif || (k.default_retensi_inaktif ? String(k.default_retensi_inaktif) : ''),
      nasib_akhir: s.nasib_akhir || (k.default_nasib_akhir ?? ''),
      klasifikasi_keamanan: s.klasifikasi_keamanan || (k.default_keamanan ?? ''),
    }));
  }, [form.kategori_id, kategoriList]);

  // Disposisi bertingkat
  const seksiList = ukers.find((u) => u.nama === form.disposisi_uker)?.seksi ?? [];
  const staffList = seksiList.find((s) => s.nama === form.disposisi_seksi)?.staff ?? [];

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.nomor.trim() && !form.perihal.trim()) {
      showToast('Minimal nomor atau perihal surat harus diisi', 'error');
      return;
    }
    for (const f of dynamicFields) {
      if (f.required && !(form.extra[f.key] ?? '').trim()) {
        showToast(`Field "${f.label}" wajib diisi`, 'error');
        return;
      }
    }
    setSaving(true);
    const payload: SuratPayload = {
      nomor: form.nomor, perihal: form.perihal, asal_instansi: form.asal_instansi, pengirim: form.pengirim,
      tujuan: form.disposisi_staff, // penerima disposisi (kompatibilitas)
      acara: form.acara, lokasi: form.lokasi,
      lampiran: form.lampiran,
      tanggal_surat: form.tanggal_surat || null, tanggal_acara: form.tanggal_acara || null,
      jam_acara: form.jam_acara,
      tanggal_diterima: form.tanggal_diterima || null,
      sifat: form.sifat, media: form.media, ringkasan: form.ringkasan, catatan: form.catatan,
      disposisi_uker: form.disposisi_uker, disposisi_seksi: form.disposisi_seksi,
      disposisi_staff: form.disposisi_staff, disposisi_staff_id: form.disposisi_staff_id,
      kategori_id: form.kategori_id === '' ? null : Number(form.kategori_id),
      kategori_baru: isLainnya ? form.kategori_baru.trim() : '',
      is_pengumuman: form.is_pengumuman,
      extra: form.extra,
      klasifikasi_kode: form.klasifikasi_kode.trim(),
      indeks_arsip: form.indeks_arsip.trim(),
      tingkat_perkembangan: form.tingkat_perkembangan,
      jumlah_arsip: form.jumlah_arsip ? Number(form.jumlah_arsip) : 0,
      satuan_arsip: form.satuan_arsip,
      klasifikasi_keamanan: form.klasifikasi_keamanan,
      retensi_aktif: form.retensi_aktif ? Number(form.retensi_aktif) : 0,
      retensi_inaktif: form.retensi_inaktif ? Number(form.retensi_inaktif) : 0,
      nasib_akhir: form.nasib_akhir,
      unit_pengolah: form.unit_pengolah.trim(),
      lokasi_simpan: form.lokasi_simpan.trim(),
      file_url: form.file_url, file_name: form.file_name,
      extracted_text: form.extracted_text, extract_method: form.extract_method, confidence: form.confidence,
    };
    try {
      if (editing) await suratApi.update(Number(id), payload);
      else await suratApi.create(payload);
      showToast('Surat berhasil disimpan');
      nav('/dashboard/nomor-surat');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan surat', 'error');
      setSaving(false);
    }
  };

  if (loading) return <Loading />;

  const hint = (k: string) =>
    form.confidence[k] === false ? 'Tidak terbaca otomatis — mohon periksa/isi manual.' : undefined;

  const adaBerkas = form.file_url !== '';
  /* Kolom peninjau hanya berarti bila ada berkasnya DAN layarnya cukup lebar. */
  const kolomPeninjau = peninjau.terbuka && layarLebar && adaBerkas;

  return (
    <div className={kolomPeninjau ? KELAS_GRID_PENINJAU : ''}>
      <div className="min-w-0 max-w-3xl space-y-5">
      {toast}

      {/* Input file tersembunyi (rekognisi & lampiran) */}
      <input
        ref={parseInputRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/tiff" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onParseFile(f); e.target.value = ''; }}
      />
      <input
        ref={attachInputRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/tiff" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onAttachFile(f); e.target.value = ''; }}
      />

      {/* Header: judul + tombol rekognisi di kanan */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={() => nav('/dashboard/nomor-surat')} className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] cursor-pointer mb-2">
            ← Buku Surat
          </button>
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">
            {editing ? 'Edit Surat' : 'Registrasi Surat Masuk'}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            {editing
              ? 'Perbaiki data surat bila ada yang kurang tepat.'
              : 'Isi form secara manual, atau gunakan tombol Rekognisi agar sistem membaca PDF dan mengisinya otomatis (tanpa AI).'}
          </p>
        </div>
        {/* Satu berkas, satu registrasi.

            Begitu sebuah berkas terlampir, tombol Rekognisi DIGANTI "Batal
            berkas surat" — bukan sekadar disembunyikan. Sebelumnya keduanya
            tetap ada, sehingga berkas kedua bisa diunggah menimpa hasil
            rekognisi yang pertama tanpa peringatan apa pun. Kalau memang mau
            berkas lain, jalannya lewat "Ganti berkas" pada kartu lampiran di
            bawah, yang jelas menyatakan bahwa yang lama digantikan. */}
        {adaBerkas ? (
          <button
            type="button"
            onClick={batalUpload}
            className="shrink-0 cursor-pointer rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-red-400/40 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            Batal berkas surat
          </button>
        ) : (
          <button
            type="button"
            onClick={() => parseInputRef.current?.click()}
            disabled={parsing}
            className="gradient-accent text-white font-semibold px-4 py-2.5 rounded-xl text-sm disabled:opacity-60 cursor-pointer shrink-0"
          >
            {parsing ? (
              'Membaca surat…'
            ) : (
              <span className="inline-flex items-center gap-2">
                <SearchIcon className="h-4 w-4" /> Rekognisi Surat (PDF/Foto)
              </span>
            )}
          </button>
        )}
      </div>

      {/* Pintasan berpindah jenis registrasi — hanya saat MEMBUAT baru DAN
          belum ada berkas terlampir.

          Alasannya bukan kerapian, melainkan mencegah data hilang: berpindah ke
          Registrasi Surat Keluar meninggalkan halaman ini, dan berkas beserta
          seluruh hasil rekognisi yang belum tersimpan ikut hilang tanpa
          peringatan. Selama ada berkas, jalan keluarnya adalah "Batal berkas
          surat" di atas — sebuah keputusan yang disadari. */}
      {!editing && !adaBerkas && <RegistrasiSuratNav />}

      {/* Peninjau surat.

          Diletakkan DI SINI, tepat di bawah kepala halaman, karena di ponsel ia
          bukan lapisan melayang melainkan kartu yang menempel di bawah topbar
          saat halaman digulir. Di layar lebar komponen ini memindahkan dirinya
          sendiri ke tepi kanan layar (portal), jadi posisinya di sini tidak
          memengaruhi tampilan desktop. */}
      <PeninjauSurat
        mode="menempel"
        onTutup={peninjau.tutup}
        fileUrl={form.file_url}
        fileName={form.file_name}
        extractedText={form.extracted_text}
        extractMethod={form.extract_method}
        targetIsi={TARGET_ISI_SURAT}
        onIsi={isiDariSurat}
      />

      {parsing && (
        <Card className="p-4">
          <Loading label="Membaca surat… (teks digital / OCR)" />
        </Card>
      )}

      <form onSubmit={onSubmit} className="space-y-5">
        {/* Lampiran berkas */}
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          {form.file_url ? (
            <>
              <div className="flex items-center gap-3">
                <PaperclipIcon className="h-6 w-6 shrink-0 text-[var(--color-text-secondary)]" />
                <div>
                  <a href={form.file_url} target="_blank" rel="noreferrer" className="font-medium text-[var(--color-primary)] hover:underline">
                    {form.file_name || 'Berkas surat'}
                  </a>
                  {form.extract_method && (
                    <div className="mt-1">
                      <Badge tone={form.extract_method === 'ocr' ? 'warning' : 'success'}>
                        {METHOD_LABEL[form.extract_method] ?? form.extract_method}
                      </Badge>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {/* Mengintip isi surat tanpa meninggalkan formulir — inti dari
                    peninjau: tidak perlu lagi membuka berkasnya di tab/aplikasi
                    lain hanya untuk mencocokkan satu dua kolom. */}
                {/* Hanya layar lebar: di ponsel peninjau sudah tampil sebagai
                    kartu menempel di atas, jadi tombol ini akan mubazir.
                    Dipilih render bersyarat, bukan `hidden lg:inline-flex` —
                    urutan kelas `display` di Tailwind ditentukan urutan CSS-nya,
                    bukan urutan penulisan, jadi pasangan itu mudah keliru. */}
                {layarLebar && (
                  <PrimaryButton type="button" onClick={peninjau.alih}>
                    {peninjau.terbuka ? 'Tutup isi surat' : 'Lihat isi surat'}
                  </PrimaryButton>
                )}
                <SecondaryButton type="button" onClick={() => attachInputRef.current?.click()} disabled={uploading}>
                  {uploading ? 'Mengunggah…' : 'Ganti berkas'}
                </SecondaryButton>
                <button
                  type="button"
                  onClick={() => set({ file_url: '', file_name: '', extracted_text: '', extract_method: '', confidence: {} })}
                  className="text-sm text-red-600 dark:text-red-300 hover:underline cursor-pointer"
                >
                  Hapus lampiran
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <PaperclipIcon className="h-6 w-6 shrink-0 text-[var(--color-text-secondary)]" />
                <div>
                  <p className="font-medium text-[var(--color-text-primary)]">Belum ada berkas terlampir</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Opsional — PDF atau foto (otomatis di-enhance ala CamScanner sebelum OCR). Maks. 25 MB.
                  </p>
                </div>
              </div>
              <SecondaryButton type="button" onClick={() => attachInputRef.current?.click()} disabled={uploading}>
                {uploading ? 'Mengunggah…' : '+ Lampirkan berkas (tanpa rekognisi)'}
              </SecondaryButton>
            </>
          )}
        </Card>

        {/* Identitas surat */}
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-[var(--color-text-primary)]">Identitas Surat</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nomor surat" hint={hint('nomor')}>
              <input className={inputClass} value={form.nomor} onChange={(e) => set({ nomor: e.target.value })} placeholder="mis. 005/123/DKM/VII/2026" />
            </Field>
            <Field label="Sifat surat">
              <select className={inputClass} value={form.sifat} onChange={(e) => set({ sifat: e.target.value })}>
                {/* Nilai hasil rekognisi yang belum ada di daftar tetap ditahan
                    sebagai pilihan, supaya tidak hilang diam-diam saat disimpan. */}
                {form.sifat !== '' && !SIFAT_OPTIONS.includes(form.sifat) && (
                  <option value={form.sifat}>{form.sifat}</option>
                )}
                <option value="">— Pilih —</option>
                {SIFAT_OPTIONS.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </Field>
          </div>
          <Field label="Perihal (tentang apa)" hint={hint('perihal')}>
            <input className={inputClass} value={form.perihal} onChange={(e) => set({ perihal: e.target.value })} />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Asal instansi (dari mana)" hint={hint('asal_instansi') ?? 'Ditebak dari kode nomor surat bila ada.'}>
              <input className={inputClass} value={form.asal_instansi} onChange={(e) => set({ asal_instansi: e.target.value })} />
            </Field>
            <Field label="Pengirim (penanda tangan)" hint={hint('pengirim')}>
              <input className={inputClass} value={form.pengirim} onChange={(e) => set({ pengirim: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tanggal surat" hint={hint('tanggal_surat')}>
              <input type="date" className={inputClass} value={form.tanggal_surat} onChange={(e) => set({ tanggal_surat: e.target.value })} />
            </Field>
            <Field label="Lampiran" hint={hint('lampiran')}>
              <input className={inputClass} value={form.lampiran} onChange={(e) => set({ lampiran: e.target.value })} placeholder="mis. 1 (satu) berkas" />
            </Field>
          </div>
        </Card>

        {/* Penerimaan / registrasi (buku agenda) */}
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-[var(--color-text-primary)]">Penerimaan Surat</h2>
          <p className="text-xs text-[var(--color-text-secondary)] -mt-2">
            Data buku agenda surat masuk — kapan & lewat apa surat diterima.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tanggal diterima">
              <input type="date" className={inputClass} value={form.tanggal_diterima} onChange={(e) => set({ tanggal_diterima: e.target.value })} />
            </Field>
            <Field label="Media penerimaan">
              <select className={inputClass} value={form.media} onChange={(e) => set({ media: e.target.value })}>
                <option value="">— Pilih —</option>
                {MEDIA_OPTIONS.map((m) => (<option key={m} value={m}>{m}</option>))}
              </select>
            </Field>
          </div>
          <Field label="Ringkasan isi (opsional)">
            <textarea className={inputClass} rows={3} value={form.ringkasan} onChange={(e) => set({ ringkasan: e.target.value })} placeholder="Rangkuman singkat isi surat…" />
          </Field>
          <Field label="Catatan internal (opsional)">
            <textarea className={inputClass} rows={2} value={form.catatan} onChange={(e) => set({ catatan: e.target.value })} placeholder="Catatan admin — tidak tampil di pengumuman/kalender." />
          </Field>
        </Card>

        {/* Pengumuman — surat tanpa tanggal kegiatan */}
        <Card className={`p-6 space-y-3 ${form.is_pengumuman ? 'ring-1 ring-[var(--color-primary)]' : ''}`}>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-[var(--color-primary)]"
              checked={form.is_pengumuman}
              onChange={(e) => set({ is_pengumuman: e.target.checked })}
            />
            <span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--color-text-primary)]">
                <MegaphoneIcon className="h-4 w-4 text-[var(--color-primary)]" /> Jadikan Pengumuman
              </span>
              <span className="block text-xs text-[var(--color-text-secondary)] mt-0.5">
                Untuk surat pengumuman/edaran <b>tanpa tanggal kegiatan</b>: informasinya tampil sebagai
                Pengumuman di briefing & dashboard — <b>tidak dipatok tanggal</b> di Kalender Kegiatan.
              </span>
            </span>
          </label>
          {form.is_pengumuman && (
            <p className="text-xs rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-text-primary)] px-3 py-2">
              Saat disimpan, pengumuman dibuat/diperbarui otomatis dari perihal, nomor, dan asal instansi surat.
            </p>
          )}
        </Card>

        {/* Acara / agenda */}
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-[var(--color-text-primary)]">Acara / Agenda</h2>
          <p className="text-xs text-[var(--color-text-secondary)] -mt-2">
            {form.is_pengumuman
              ? 'Nonaktif — surat ini diperlakukan sebagai Pengumuman (tanpa patokan tanggal).'
              : <>Bila diisi tanggalnya, agenda otomatis muncul di <b>Kalender Kegiatan</b>.</>}
          </p>
          <Field label="Nama acara / agenda" hint={hint('acara')}>
            <input className={inputClass} value={form.acara} onChange={(e) => set({ acara: e.target.value })} placeholder="mis. Rapat Koordinasi LOM" />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Tanggal acara" hint={hint('tanggal_acara')}>
              <input type="date" className={inputClass} value={form.tanggal_acara} disabled={form.is_pengumuman} onChange={(e) => set({ tanggal_acara: e.target.value })} />
            </Field>
            <Field label="Jam acara (opsional)">
              <input type="time" className={inputClass} value={form.jam_acara} disabled={form.is_pengumuman} onChange={(e) => set({ jam_acara: e.target.value })} />
            </Field>
            <Field label="Lokasi / tempat" hint={hint('lokasi')}>
              <input className={inputClass} value={form.lokasi} onChange={(e) => set({ lokasi: e.target.value })} placeholder="mis. Aula Kecamatan" />
            </Field>
          </div>
        </Card>

        {/* Disposisi / penunjukan */}
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-[var(--color-text-primary)]">Disposisi / Penunjukan</h2>
          <p className="text-xs text-[var(--color-text-secondary)] -mt-2">
            Tunjuk staf yang menangani surat ini. Kosongkan bila belum ditunjuk ke siapa pun.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Unit kerja">
              <select
                className={inputClass}
                value={form.disposisi_uker}
                onChange={(e) => set({ disposisi_uker: e.target.value, disposisi_seksi: '', disposisi_staff: '', disposisi_staff_id: null })}
              >
                <option value="">— Tidak ditunjuk —</option>
                {ukers.map((u) => (<option key={u.nama} value={u.nama}>{u.nama}</option>))}
              </select>
            </Field>
            <Field label="Bagian / Seksi">
              <BagianSeksiSelect
                value={form.disposisi_seksi}
                disabled={!form.disposisi_uker}
                options={seksiList.map((s) => s.nama)}
                placeholder="— Pilih —"
                onChange={(v) => set({ disposisi_seksi: v, disposisi_staff: '', disposisi_staff_id: null })}
              />
            </Field>
            <Field label="Staf">
              <select
                className={inputClass}
                value={form.disposisi_staff_id ?? ''}
                disabled={!form.disposisi_seksi}
                onChange={(e) => {
                  const sid = e.target.value ? Number(e.target.value) : null;
                  const st = staffList.find((x) => x.id === sid);
                  set({ disposisi_staff_id: sid, disposisi_staff: st?.name ?? '' });
                }}
              >
                <option value="">— Pilih —</option>
                {staffList.map((st) => (<option key={st.id} value={st.id}>{st.name}</option>))}
              </select>
            </Field>
          </div>
        </Card>

        {/* Kategori */}
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-[var(--color-text-primary)]">Kategori</h2>
          <Field label="Kategori surat" hint="Disarankan otomatis saat rekognisi; ubah bila kurang tepat.">
            <select className={inputClass} value={form.kategori_id} onChange={(e) => set({ kategori_id: e.target.value ? Number(e.target.value) : '' })}>
              <option value="">— Tanpa kategori —</option>
              {kategoriList.map((k) => (<option key={k.id} value={k.id}>{k.nama}</option>))}
            </select>
          </Field>
          {isLainnya && (
            <Field label="Kategori baru (usulan)" hint="Kategori baru perlu disetujui Superadmin sebelum tampil permanen di dropdown.">
              <input className={inputClass} value={form.kategori_baru} onChange={(e) => set({ kategori_baru: e.target.value })} placeholder="mis. Surat Keputusan" />
            </Field>
          )}
        </Card>

        {/* Kearsipan — klasifikasi, keamanan, retensi (JRA), nasib akhir */}
        <Card className="p-6 space-y-4">
          <h2 className="flex items-center gap-2 font-bold text-[var(--color-text-primary)]">
            <ArchiveIcon className="h-[18px] w-[18px] text-[var(--color-primary)]" /> Kearsipan
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] -mt-2">
            Metadata arsip dinamis — kode klasifikasi (SE Setda Makassar 2026), keamanan & akses,
            serta retensi/nasib akhir (JRA). <b>Terisi otomatis</b> berdasarkan jenis & sifat naskah
            (pola JRA Permendagri 20/2024) saat rekognisi maupun saat disimpan — semua nilai tetap
            bisa diedit manual. Daur hidup arsip dikelola di halaman <b>Arsip & Penyusutan</b>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Kode klasifikasi arsip" hint="Cari dari 2.967 kode resmi SE 2026.">
              <KlasifikasiPicker
                value={form.klasifikasi_kode}
                onChange={(kode) => set({ klasifikasi_kode: kode })}
              />
            </Field>
            <Field label="Indeks berkas" hint='Singkatan pengelompokan, mis. "SE", "UND".'>
              <input className={inputClass} value={form.indeks_arsip} onChange={(e) => set({ indeks_arsip: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Field label="Tingkat perkembangan">
              <select className={inputClass} value={form.tingkat_perkembangan} onChange={(e) => set({ tingkat_perkembangan: e.target.value })}>
                <option value="">— Pilih —</option>
                {(arsipOpts?.tingkat_perkembangan ?? []).map((o) => (<option key={o} value={o}>{o}</option>))}
              </select>
            </Field>
            <Field label="Jumlah">
              <input type="number" min={0} className={inputClass} value={form.jumlah_arsip} onChange={(e) => set({ jumlah_arsip: e.target.value })} />
            </Field>
            <Field label="Satuan">
              <select className={inputClass} value={form.satuan_arsip} onChange={(e) => set({ satuan_arsip: e.target.value })}>
                <option value="">— Pilih —</option>
                {(arsipOpts?.satuan ?? []).map((o) => (<option key={o} value={o}>{o}</option>))}
              </select>
            </Field>
            <Field label="Klasifikasi keamanan">
              <select className={inputClass} value={form.klasifikasi_keamanan} onChange={(e) => set({ klasifikasi_keamanan: e.target.value })}>
                <option value="">— Pilih —</option>
                {(arsipOpts?.keamanan ?? []).map((o) => (<option key={o} value={o}>{o}</option>))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Field label="Retensi aktif (tahun)" hint="Masa simpan di unit pengolah.">
              <input type="number" min={0} className={inputClass} value={form.retensi_aktif} onChange={(e) => set({ retensi_aktif: e.target.value })} />
            </Field>
            <Field label="Retensi inaktif (tahun)" hint="Masa simpan setelah inaktif.">
              <input type="number" min={0} className={inputClass} value={form.retensi_inaktif} onChange={(e) => set({ retensi_inaktif: e.target.value })} />
            </Field>
            <Field label="Nasib akhir (JRA)">
              <select className={inputClass} value={form.nasib_akhir} onChange={(e) => set({ nasib_akhir: e.target.value })}>
                <option value="">— Pilih —</option>
                {(arsipOpts?.nasib_akhir ?? []).map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
            </Field>
            {/* Dropdown, BUKAN teks bebas — dipakai daftar Bagian/Seksi yang
                sama dengan Registrasi Surat Keluar. Sebelumnya kolom ini diketik
                bebas, sehingga satu unit bisa tersimpan dalam beberapa ejaan
                ("Subbag Umum", "Subbagian Umum & Kepegawaian") dan penyaringan
                per unit — pada daftar arsip maupun rekognisi Audit Kearsipan —
                diam-diam kehilangan sebagian suratnya. */}
            <Field
              label="Unit pengolah"
              hint="Bagian/Seksi pengolah arsip surat ini — dipakai menyaring daftar arsip & lingkup Audit Kearsipan."
            >
              <BagianSeksiSelect
                value={form.unit_pengolah}
                onChange={(v) => set({ unit_pengolah: v })}
                options={bagianSeksiList}
              />
            </Field>
          </div>
          <Field label="Lokasi simpan (opsional)">
            <input className={inputClass} value={form.lokasi_simpan} onChange={(e) => set({ lokasi_simpan: e.target.value })} placeholder="mis. Lemari A-2, Ruang Arsip Kecamatan" />
          </Field>
        </Card>

        {/* Field dinamis sesuai jenis/kategori surat (sistem modular) */}
        {dynamicFields.length > 0 && (
          <Card className="p-6 space-y-4">
            <h2 className="font-bold text-[var(--color-text-primary)]">Data Tambahan — {kategoriList.find((k) => k.id === form.kategori_id)?.nama}</h2>
            <p className="text-xs text-[var(--color-text-secondary)] -mt-2">
              Field khusus jenis surat ini. Admin dapat menambah/mengubah field di halaman <b>Kategori Surat</b>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {dynamicFields.map((f) => (
                <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                  <Field label={`${f.label}${f.required ? ' *' : ''}`} hint={f.hint}>
                    {f.type === 'textarea' ? (
                      <textarea
                        className={inputClass}
                        rows={3}
                        value={form.extra[f.key] ?? ''}
                        onChange={(e) => setExtra(f.key, e.target.value)}
                      />
                    ) : f.type === 'select' ? (
                      <select
                        className={inputClass}
                        value={form.extra[f.key] ?? ''}
                        onChange={(e) => setExtra(f.key, e.target.value)}
                      >
                        <option value="">— Pilih —</option>
                        {(f.options ?? []).map((o) => (<option key={o} value={o}>{o}</option>))}
                      </select>
                    ) : (
                      <input
                        type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                        className={inputClass}
                        value={form.extra[f.key] ?? ''}
                        onChange={(e) => setExtra(f.key, e.target.value)}
                      />
                    )}
                  </Field>
                </div>
              ))}
            </div>
          </Card>
        )}

        {form.extracted_text && (
          <details className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]">
            <summary className="px-4 py-3 text-sm font-medium text-[var(--color-text-primary)] cursor-pointer">
              Lihat teks hasil pembacaan (referensi)
            </summary>
            <pre className="px-4 pb-4 text-xs text-[var(--color-text-secondary)] whitespace-pre-wrap max-h-72 overflow-y-auto">
              {form.extracted_text}
            </pre>
          </details>
        )}

        <div className="flex items-center gap-3">
          <PrimaryButton type="submit" disabled={saving || parsing}>{saving ? 'Menyimpan…' : 'Simpan Surat'}</PrimaryButton>
          <SecondaryButton type="button" onClick={() => nav('/dashboard/nomor-surat')}>Batal</SecondaryButton>
        </div>
      </form>
      </div>

      {/* Kolom peninjau — bagian dari tata letak halaman, bukan lapisan yang
          melayang di atasnya. Lihat KELAS_GRID_PENINJAU di peninjau.ts. */}
      {kolomPeninjau && (
        <aside className={KELAS_KOLOM_PENINJAU}>
          <PeninjauSurat
            mode="kolom"
            onTutup={peninjau.tutup}
            fileUrl={form.file_url}
            fileName={form.file_name}
            extractedText={form.extracted_text}
            extractMethod={form.extract_method}
            targetIsi={TARGET_ISI_SURAT}
            onIsi={isiDariSurat}
          />
        </aside>
      )}
    </div>
  );
}
