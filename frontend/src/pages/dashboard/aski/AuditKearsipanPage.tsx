// ============================================================================
// Halaman Audit Kearsipan (ASKI) — dipakai BERSAMA oleh submenu Unit Pengolah
// dan Unit Kearsipan. Perbedaan keduanya hanya pada instrumen yang dimuat,
// sehingga seluruh alur (daftar audit → data umum → penilaian butir →
// rekapitulasi → ekspor) cukup ditulis satu kali.
//
// Tiga keputusan tata letak yang menopang halaman ini:
//
//  1. TERLIPAT SECARA BAWAAN. Instrumen ini 28 butir; menampilkan semuanya
//     terbuka membuat auditor kehilangan tempat. Sub-aspek menjadi accordion,
//     butir menjadi kartu terlipat — yang terbuka hanya yang sedang dikerjakan.
//  2. ARAHAN DI PUNCAK. Panel "butir belum terisi" menjawab pertanyaan yang
//     selalu muncul ("apa lagi yang kurang?") dan setiap barisnya dapat diklik
//     untuk langsung membuka butirnya.
//  3. PENYIMPANAN YANG TERLIHAT. Isian tersimpan sendiri, tetapi statusnya
//     dinyatakan terang-terangan supaya auditor berani meninggalkan halaman.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { askiApi } from '../../../lib/api';
import { useToast } from '../../../hooks/useToast';
import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges';
import PageHeader from '../../../components/PageHeader';
import {
  Badge,
  Card,
  EmptyState,
  Loading,
  Modal,
  PrimaryButton,
  SecondaryButton,
} from '../../../components/ui';
import {
  ASKI_UNIT_LABELS,
  askiPredikatTone,
  type AskiAudit,
  type AskiAuditPayload,
  type AskiDetail,
  type AskiJawaban,
  type AskiJawabanPayload,
  type AskiLingkup,
  type AskiRekognisi,
  type AskiStatusButir,
  type AskiUnit,
} from '../../../types';
import AuditArahan from './AuditArahan';
import AuditBaruModal from './AuditBaruModal';
import AuditButir, { type PerubahanButir } from './AuditButir';
import type { BuktiBaru } from './AuditBukti';
import AuditDataUmum from './AuditDataUmum';
import AuditRekap from './AuditRekap';
import AuditSimpanBar, { type StatusSimpan } from './AuditSimpanBar';
import { butirTertunda, idButir, idSub, jamSingkat, ringkasPerSub } from './askiUtil';
import { CheckCircleIcon } from '../../../components/icons';

type Tab = 'umum' | 'penilaian' | 'rekap';

const TAB_LABEL: Record<Tab, string> = {
  umum: 'Data Umum',
  penilaian: 'Penilaian Butir',
  rekap: 'Rekapitulasi',
};

/** Jeda tulis-balik isian teks agar mengetik tidak memicu satu request per huruf. */
const JEDA_SIMPAN_MS = 900;

/** Tautan panduan — dibuka dari tombol bantuan di kepala halaman. */
const RUTE_PANDUAN = '/dashboard/surat/panduan/audit';

export default function AuditKearsipanPage({ unit }: { unit: AskiUnit }) {
  const { toast, showToast } = useToast();
  const label = ASKI_UNIT_LABELS[unit];

  const [daftar, setDaftar] = useState<AskiAudit[]>([]);
  const [aktifId, setAktifId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AskiDetail | null>(null);
  const [rekognisi, setRekognisi] = useState<Record<string, AskiRekognisi>>({});
  const [lingkup, setLingkup] = useState<AskiLingkup | null>(null);
  const [tab, setTab] = useState<Tab>('penilaian');
  const [memuat, setMemuat] = useState(true);
  const [menyimpan, setMenyimpan] = useState(false);
  const [mengekspor, setMengekspor] = useState(false);
  const [mengeksporLama, setMengeksporLama] = useState(false);
  const [buatBaru, setBuatBaru] = useState(false);
  const [konfirmasiHapus, setKonfirmasiHapus] = useState<AskiAudit | null>(null);
  const [bantuan, setBantuan] = useState(false);

  // Lipatan: sub-aspek & butir yang sedang terbuka. `subDisentuh` membedakan
  // "auditor menutup semuanya" dari "belum menyentuh apa pun" — tanpa itu,
  // menutup seksi terakhir akan langsung membukanya kembali.
  const [bukaSub, setBukaSub] = useState<Set<string>>(new Set());
  const [subDisentuh, setSubDisentuh] = useState(false);
  const [bukaButir, setBukaButir] = useState<Set<string>>(new Set());

  // Status penyimpanan draft.
  const [statusSimpan, setStatusSimpan] = useState<StatusSimpan>('bersih');
  const [waktuSimpan, setWaktuSimpan] = useState('');

  // Antrean tulis-balik: kode butir → perubahan yang belum terkirim.
  const antrean = useRef<Map<string, AskiJawabanPayload>>(new Map());
  const timer = useRef<number | null>(null);

  useUnsavedChanges(statusSimpan === 'tertunda' || statusSimpan === 'menyimpan');

  // ---------------------------------------------------------------------
  // Pemuatan data
  // ---------------------------------------------------------------------

  const ambilDaftar = useCallback(async () => {
    try {
      return (await askiApi.list({ unit })).data ?? [];
    } catch {
      showToast('Gagal memuat daftar audit', 'error');
      return null;
    }
  }, [unit, showToast]);

  const pasangDaftar = useCallback((items: AskiAudit[]) => {
    setDaftar(items);
    setAktifId((id) => (id && items.some((a) => a.id === id) ? id : (items[0]?.id ?? null)));
    setMemuat(false);
  }, []);

  const muatDaftar = useCallback(async () => {
    const items = await ambilDaftar();
    if (items) pasangDaftar(items);
  }, [ambilDaftar, pasangDaftar]);

  // Pemuatan awal. Halaman dipasang ulang saat berpindah unit (induknya memberi
  // `key` per unit), jadi tidak perlu efek pembersih tersendiri.
  useEffect(() => {
    let batal = false;
    void (async () => {
      const [items, lg] = await Promise.all([
        ambilDaftar(),
        askiApi.lingkup().then((r) => r.data ?? null).catch(() => null),
      ]);
      if (batal) return;
      setLingkup(lg);
      if (items) pasangDaftar(items);
    })();
    return () => {
      batal = true;
    };
  }, [ambilDaftar, pasangDaftar]);

  /** Ambil dokumen + saran rekognisi tanpa menulis state (pemanggil memutuskan). */
  const muatDetail = useCallback(
    async (id: number) => {
      try {
        const [d, r] = await Promise.all([askiApi.get(id), askiApi.rekognisi(id)]);
        if (!d.data) return null;
        return { detail: d.data, rekognisi: r.data?.rekognisi ?? {} };
      } catch {
        showToast('Gagal memuat dokumen audit', 'error');
        return null;
      }
    },
    [showToast],
  );

  const segarkanDetail = useCallback(
    async (id: number) => {
      const hasil = await muatDetail(id);
      if (!hasil) return;
      setDetail(hasil.detail);
      setRekognisi(hasil.rekognisi);
    },
    [muatDetail],
  );

  useEffect(() => {
    if (!aktifId) return;
    let batal = false;
    void (async () => {
      const hasil = await muatDetail(aktifId);
      // Berpindah dokumen sebelum permintaan selesai tidak boleh menimpa
      // dokumen yang sedang dilihat dengan hasil permintaan lama.
      if (batal || !hasil) return;
      setDetail(hasil.detail);
      setRekognisi(hasil.rekognisi);
    })();
    return () => {
      batal = true;
    };
  }, [aktifId, muatDetail]);

  const audit = detail?.audit;
  const instrumen = detail?.instrumen;
  const keberlakuan = useMemo(() => detail?.keberlakuan ?? {}, [detail]);
  const terkunci = audit?.status === 'final';

  const jawabanPerKode = useMemo(() => {
    const m = new Map<string, AskiJawaban>();
    for (const j of audit?.jawaban ?? []) m.set(j.kode_butir, j);
    return m;
  }, [audit]);

  const tertunda = useMemo(
    () => (instrumen ? butirTertunda(instrumen, keberlakuan) : []),
    [instrumen, keberlakuan],
  );
  const ringkasSub = useMemo(
    () => (instrumen ? ringkasPerSub(instrumen, keberlakuan) : new Map()),
    [instrumen, keberlakuan],
  );
  const jumlahSaran = useMemo(
    () => Object.values(rekognisi).filter((r) => r.sumber === 'otomatis' && r.level >= 0).length,
    [rekognisi],
  );

  /**
   * Sub-aspek yang benar-benar terbuka di layar.
   *
   * Halaman yang seluruhnya terlipat memang rapi, tetapi juga tampak kosong
   * dan tidak memberi tahu harus mulai dari mana. Selama auditor belum
   * menyentuh satu pun lipatan, seksi pertama yang masih punya butir kosong
   * dibuka sendiri sebagai titik mulai.
   */
  const subTerbuka = useMemo(() => {
    if (subDisentuh || bukaSub.size > 0) return bukaSub;
    const pertama = tertunda[0]?.subKode;
    return pertama ? new Set([pertama]) : new Set<string>();
  }, [subDisentuh, bukaSub, tertunda]);

  const toggleSub = useCallback((kode: string) => {
    setSubDisentuh(true);
    setBukaSub((s) => {
      // Saat lipatan pertama disentuh, mulai dari apa yang SEDANG terlihat
      // supaya seksi bawaan tidak ikut tertutup tanpa diminta.
      const dasar = s.size > 0 ? s : new Set<string>();
      const baru = new Set(dasar);
      if (baru.has(kode)) baru.delete(kode);
      else baru.add(kode);
      return baru;
    });
  }, []);

  // ---------------------------------------------------------------------
  // Penyimpanan jawaban (dikumpulkan lalu dikirim sekali)
  // ---------------------------------------------------------------------

  const terapkanHasilSimpan = useCallback(
    (data: { audit: AskiAudit; rekapitulasi: AskiDetail['rekapitulasi']; keberlakuan: Record<string, AskiStatusButir> }) => {
      setDetail((d) =>
        d
          ? { ...d, audit: data.audit, rekapitulasi: data.rekapitulasi, keberlakuan: data.keberlakuan }
          : d,
      );
      setDaftar((list) => list.map((a) => (a.id === data.audit.id ? data.audit : a)));
    },
    [],
  );

  const kirimAntrean = useCallback(async () => {
    if (!aktifId || antrean.current.size === 0) return;
    const kiriman = [...antrean.current.values()];
    antrean.current.clear();
    setStatusSimpan('menyimpan');
    try {
      const r = await askiApi.simpanJawaban(aktifId, kiriman);
      if (r.data) terapkanHasilSimpan(r.data);
      setWaktuSimpan(jamSingkat(new Date()));
      setStatusSimpan(antrean.current.size > 0 ? 'tertunda' : 'bersih');
    } catch {
      // Kiriman yang gagal dikembalikan ke antrean supaya tombol "Simpan
      // Draft" benar-benar mencoba ulang isian yang sama, bukan antrean kosong.
      for (const j of kiriman) if (!antrean.current.has(j.kode_butir)) antrean.current.set(j.kode_butir, j);
      setStatusSimpan('gagal');
      showToast('Gagal menyimpan jawaban — tekan Simpan Draft untuk mencoba lagi', 'error');
    }
  }, [aktifId, showToast, terapkanHasilSimpan]);

  // Kirim sisa antrean saat halaman ditinggalkan — mengetik lalu langsung
  // berpindah menu tidak boleh menghilangkan isian.
  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      void kirimAntrean();
    };
  }, [kirimAntrean]);

  const ubahButir = useCallback(
    (kode: string, perubahan: PerubahanButir) => {
      // Perbarui tampilan seketika agar radio & textarea tetap responsif.
      setDetail((d) => {
        if (!d) return d;
        const jawaban = [...(d.audit.jawaban ?? [])];
        const i = jawaban.findIndex((j) => j.kode_butir === kode);
        const dasar: AskiJawaban =
          i >= 0
            ? jawaban[i]
            : {
                id: 0, audit_id: d.audit.id, kode_butir: kode, level: -1,
                auto_level: -1, sumber_jawaban: 'manual', bukti: [],
              };
        const baru: AskiJawaban = { ...dasar, ...perubahan, sumber_jawaban: 'manual' };
        if (i >= 0) jawaban[i] = baru;
        else jawaban.push(baru);
        return { ...d, audit: { ...d.audit, jawaban } };
      });

      const sebelumnya = antrean.current.get(kode);
      const kini = jawabanPerKode.get(kode);
      antrean.current.set(kode, {
        kode_butir: kode,
        level: perubahan.level ?? sebelumnya?.level ?? kini?.level ?? -1,
        prasyarat_terpenuhi:
          perubahan.prasyarat_terpenuhi ?? sebelumnya?.prasyarat_terpenuhi ?? kini?.prasyarat_terpenuhi,
        kondisi_faktual: perubahan.kondisi_faktual ?? sebelumnya?.kondisi_faktual ?? kini?.kondisi_faktual,
        catatan_pengawas: perubahan.catatan_pengawas ?? sebelumnya?.catatan_pengawas ?? kini?.catatan_pengawas,
        rekomendasi: perubahan.rekomendasi ?? sebelumnya?.rekomendasi ?? kini?.rekomendasi,
        sumber_jawaban: 'manual',
      });
      setStatusSimpan('tertunda');

      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void kirimAntrean(), JEDA_SIMPAN_MS);
    },
    [jawabanPerKode, kirimAntrean],
  );

  const simpanSekarang = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    void kirimAntrean();
  }, [kirimAntrean]);

  // ---------------------------------------------------------------------
  // Lipatan & navigasi
  // ---------------------------------------------------------------------

  const toggleButir = (set: Set<string>, kode: string) => {
    const baru = new Set(set);
    if (baru.has(kode)) baru.delete(kode);
    else baru.add(kode);
    return baru;
  };

  /** Buka butir tertentu (beserta sub-aspeknya) lalu gulir ke sana. */
  const menujuButir = useCallback(
    (kode: string) => {
      const subKode = kode.split('.').slice(0, 2).join('.');
      setTab('penilaian');
      setSubDisentuh(true);
      setBukaSub((s) => new Set(s).add(subKode));
      setBukaButir((s) => new Set(s).add(kode));
      // Tunggu satu bingkai agar seksi & kartunya sudah ter-render sebelum
      // digulir — tanpa ini elemennya belum ada di DOM.
      window.requestAnimationFrame(() => {
        document.getElementById(idButir(kode))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    },
    [],
  );

  // ---------------------------------------------------------------------
  // Aksi tingkat dokumen
  // ---------------------------------------------------------------------

  const simpanDataUmum = async (payload: AskiAuditPayload) => {
    setMenyimpan(true);
    try {
      if (audit && !buatBaru) {
        const r = await askiApi.update(audit.id, payload);
        showToast('Data umum tersimpan');
        if (r.data) setDaftar((l) => l.map((a) => (a.id === r.data!.id ? r.data! : a)));
        await segarkanDetail(audit.id);
      } else {
        const r = await askiApi.create(payload);
        showToast('Dokumen audit dibuat — isiannya tersimpan sebagai draft');
        setBuatBaru(false);
        await muatDaftar();
        if (r.data) setAktifId(r.data.id);
        setTab('penilaian');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menyimpan', 'error');
    } finally {
      setMenyimpan(false);
    }
  };

  const terapkanSaran = async () => {
    if (!aktifId) return;
    setMenyimpan(true);
    try {
      const r = await askiApi.terapkanRekognisi(aktifId, { timpa: false });
      showToast(`${r.data?.diterapkan ?? 0} butir terisi dari rekognisi otomatis`);
      await segarkanDetail(aktifId);
      await muatDaftar();
      setWaktuSimpan(jamSingkat(new Date()));
      setStatusSimpan('bersih');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menerapkan saran', 'error');
    } finally {
      setMenyimpan(false);
    }
  };

  const ubahStatus = async (status: 'draft' | 'final') => {
    if (!aktifId) return;
    simpanSekarang();
    try {
      await askiApi.setStatus(aktifId, status);
      showToast(status === 'final' ? 'Audit ditetapkan' : 'Audit dibuka kembali sebagai draft');
      await segarkanDetail(aktifId);
      await muatDaftar();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengubah status', 'error');
    }
  };

  const ekspor = async () => {
    if (!audit) return;
    setMengekspor(true);
    try {
      await kirimAntrean();
      await askiApi.exportXlsx(audit.id, `ASKI-${unit.toUpperCase()}-${audit.tahun_pengawasan}.xlsx`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengunduh laporan', 'error');
    } finally {
      setMengekspor(false);
    }
  };

  // Formulir resmi ANRI yang dipakai tim kearsipan — berkas templat yang sama,
  // terisi jawaban SILITA, sehingga rumus & rekapitulasinya tetap berjalan.
  const eksporModelLama = async () => {
    if (!audit) return;
    setMengeksporLama(true);
    try {
      await kirimAntrean();
      await askiApi.exportModelLama(
        audit.id,
        `FORM-ASKI-PEMDA-${unit.toUpperCase()}-${audit.tahun_pengawasan}.xlsx`,
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengunduh formulir model lama', 'error');
    } finally {
      setMengeksporLama(false);
    }
  };

  const hapusAudit = async () => {
    const target = konfirmasiHapus;
    if (!target) return;
    try {
      await askiApi.remove(target.id);
      showToast('Dokumen audit dihapus');
      setKonfirmasiHapus(null);
      setAktifId(null);
      setDetail(null);
      await muatDaftar();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menghapus', 'error');
    }
  };

  const unggahBukti = async (kode: string, file: File) => {
    if (!aktifId) return;
    try {
      const hasil = await askiApi.parseBukti(file);
      await askiApi.tambahBukti(aktifId, {
        kode_butir: kode,
        jenis: 'berkas',
        file_url: hasil.file_url,
        file_name: hasil.file_name,
        judul: hasil.perihal || hasil.file_name,
        nomor: hasil.nomor,
        perihal: hasil.perihal,
        tanggal_surat: hasil.tanggal_surat?.slice(0, 10),
        surat_id: hasil.surat_id,
        extract_method: hasil.extract_method,
      });
      showToast(hasil.read_ok ? 'Bukti terlampir & isinya terbaca otomatis' : 'Bukti terlampir');
      await segarkanDetail(aktifId);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal melampirkan bukti', 'error');
    }
  };

  const tambahBuktiTeks = async (kode: string, data: BuktiBaru) => {
    if (!aktifId) return;
    try {
      await askiApi.tambahBukti(aktifId, { kode_butir: kode, ...data });
      showToast(data.jenis === 'tautan' ? 'Tautan bukti terlampir' : 'Catatan bukti tersimpan');
      await segarkanDetail(aktifId);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal melampirkan bukti', 'error');
    }
  };

  const hapusBukti = async (id: number) => {
    if (!aktifId) return;
    try {
      await askiApi.hapusBukti(id);
      await segarkanDetail(aktifId);
    } catch {
      showToast('Gagal menghapus bukti', 'error');
    }
  };

  // ---------------------------------------------------------------------
  // Tampilan
  // ---------------------------------------------------------------------

  if (memuat) return <Loading label="Memuat Audit Kearsipan…" />;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Audit Kearsipan — ${label}`}
        description={
          <>
            Lembar kerja Audit Sistem Kearsipan Internal (ASKI) Kecamatan Tamalanrea. SILITA
            membaca sendiri jejak persuratan &amp; kearsipannya dan menyarankan level tiap butir —
            tim pengawas tinggal memeriksa, melengkapi bukti, lalu mengunduh laporannya.
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBantuan(true)}
              aria-label="Bantuan pengisian Audit Kearsipan"
              title="Bantuan pengisian"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] text-sm font-bold text-[var(--color-text-secondary)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              ?
            </button>
            {audit && (
              <SecondaryButton onClick={() => void ekspor()} disabled={mengekspor}>
                {mengekspor ? 'Menyiapkan…' : '⬇️ Ekspor Excel'}
              </SecondaryButton>
            )}
            {audit && (
              <SecondaryButton
                onClick={() => void eksporModelLama()}
                disabled={mengeksporLama}
                title="Formulir resmi ANRI (FORM ASKI PEMDA 2025) yang sudah terisi — format yang dipakai tim kearsipan"
              >
                {mengeksporLama ? 'Menyiapkan…' : '⬇️ Export Model Lama'}
              </SecondaryButton>
            )}
            <PrimaryButton onClick={() => setBuatBaru(true)}>+ Audit Baru</PrimaryButton>
          </div>
        }
      />

      {/* Pemilih dokumen audit per tahun pengawasan. */}
      {daftar.length > 0 && (
        <Card className="p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              Dokumen audit
            </span>
            {daftar.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAktifId(a.id)}
                className={`cursor-pointer rounded-xl border px-3 py-1.5 text-sm font-medium transition ${
                  a.id === aktifId
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]'
                    : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                }`}
              >
                {a.tahun_pengawasan} · {a.nama_unit}
                <span className="ml-2 text-xs tabular-nums opacity-80">{a.nilai_akhir.toFixed(1)}</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {!audit ? (
        <EmptyState
          title={`Belum ada audit ${label}`}
          subtitle='Tekan "+ Audit Baru" untuk membuat dokumen audit tahun ini.'
        />
      ) : (
        <>
          {/* Bilah status dokumen. */}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={terkunci ? 'success' : 'warning'}>
                {terkunci ? 'Ditetapkan (terkunci)' : 'Draft'}
              </Badge>
              <Badge tone={askiPredikatTone(audit.nilai_akhir)}>
                {audit.nilai_akhir.toFixed(2)} · {audit.predikat}
              </Badge>
              <span className="text-sm text-[var(--color-text-secondary)]">
                {audit.dijawab}/{audit.total_butir} butir · masa audit {audit.masa_audit}
                {audit.lingkup_unit_pengolah ? ` · lingkup ${audit.lingkup_unit_pengolah}` : ''}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {!terkunci ? (
                <>
                  <SecondaryButton onClick={() => void ubahStatus('final')}>
                    <CheckCircleIcon className="h-4 w-4" /> Tetapkan
                  </SecondaryButton>
                  <SecondaryButton className="!text-rose-600 dark:text-rose-300" onClick={() => setKonfirmasiHapus(audit)}>
                    Hapus
                  </SecondaryButton>
                </>
              ) : (
                <SecondaryButton onClick={() => void ubahStatus('draft')}>
                  ↩️ Buka kembali sebagai draft
                </SecondaryButton>
              )}
            </div>
          </Card>

          <AuditSimpanBar
            status={statusSimpan}
            waktuTersimpan={waktuSimpan}
            terkunci={Boolean(terkunci)}
            onSimpan={simpanSekarang}
          />

          {/* Bilah tab: sengaja digulir mendatar, bukan dibungkus ke baris baru —
              urutan tahapan audit lebih mudah diikuti bila tetap satu baris.
              `--scroll-x-bg` disamakan dengan latar bilah agar penutup bayangan
              gulir tidak terlihat sebagai pita putih. */}
          <nav className="flex gap-1 table-scroll [--scroll-x-bg:var(--color-surface)] rounded-xl bg-[var(--color-surface)] p-1">
            {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  tab === t
                    ? 'bg-[var(--color-background)] text-[var(--color-text-primary)] shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </nav>

          {tab === 'umum' && (
            <AuditDataUmum
              key={audit.id}
              unit={unit}
              audit={audit}
              lingkup={lingkup}
              terkunci={Boolean(terkunci)}
              menyimpan={menyimpan}
              onSimpan={simpanDataUmum}
            />
          )}

          {tab === 'rekap' && detail && <AuditRekap rekap={detail.rekapitulasi} />}

          {tab === 'penilaian' && instrumen && detail && (
            <div className="space-y-5">
              <AuditRekap rekap={detail.rekapitulasi} />

              <AuditArahan
                tertunda={tertunda}
                totalBerlaku={detail.rekapitulasi.jumlah_butir}
                jumlahSaran={jumlahSaran}
                terkunci={Boolean(terkunci)}
                menyimpan={menyimpan}
                onMenuju={menujuButir}
                onIsiOtomatis={() => void terapkanSaran()}
              />

              {instrumen.aspek.map((aspek) => (
                <section key={aspek.kode} className="space-y-3">
                  <h2 className="text-sm font-extrabold uppercase tracking-wide text-[var(--color-text-primary)]">
                    {aspek.kode}. {aspek.nama}
                  </h2>

                  {aspek.sub.map((sub) => {
                    const r = ringkasSub.get(sub.kode) ?? { berlaku: 0, dijawab: 0, butuhPrasyarat: 0 };
                    const terbukaSub = subTerbuka.has(sub.kode);
                    const lengkap = r.berlaku > 0 && r.dijawab >= r.berlaku;

                    return (
                      <Card key={sub.kode} id={idSub(sub.kode)} className="scroll-mt-24 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleSub(sub.kode)}
                          aria-expanded={terbukaSub}
                          className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--color-surface)]"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-[var(--color-text-primary)]">
                              {sub.kode}. {sub.nama.replace(/^SUB-ASPEK\s*/i, '')}
                            </span>
                            <span className="mt-0.5 block text-xs text-[var(--color-text-secondary)]">
                              {r.dijawab}/{r.berlaku} butir terisi · bobot{' '}
                              {Math.round((audit.konvensional ? sub.bobot : sub.bobot_elektronik) * 100)}%
                            </span>
                          </span>
                          {lengkap ? (
                            <Badge tone="success">Lengkap</Badge>
                          ) : (
                            <Badge tone="warning">{r.berlaku - r.dijawab} belum</Badge>
                          )}
                          <span className="shrink-0 text-xs text-[var(--color-text-secondary)]">
                            {terbukaSub ? '▲' : '▼'}
                          </span>
                        </button>

                        {terbukaSub && (
                          <div className="space-y-3 border-t border-[var(--color-border)] px-4 py-4">
                            {sub.bagian.map((bagian) => (
                              <div key={`${sub.kode}-${bagian.kode}`} className="space-y-2.5">
                                {bagian.nama && (
                                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                                    {bagian.kode}. {bagian.nama}
                                  </p>
                                )}
                                {bagian.pernyataan.map((p, i) => (
                                  <AuditButir
                                    key={p.kode}
                                    pernyataan={p}
                                    jawaban={jawabanPerKode.get(p.kode)}
                                    rekognisi={rekognisi[p.kode]}
                                    status={keberlakuan[p.kode]}
                                    terkunci={Boolean(terkunci)}
                                    nomorTampil={String(i + 1)}
                                    terbuka={bukaButir.has(p.kode)}
                                    onToggle={() => setBukaButir((s) => toggleButir(s, p.kode))}
                                    onUbah={ubahButir}
                                    onUnggahBukti={unggahBukti}
                                    onTambahBuktiTeks={tambahBuktiTeks}
                                    onHapusBukti={(id) => void hapusBukti(id)}
                                  />
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {buatBaru && (
        <AuditBaruModal
          unit={unit}
          lingkup={lingkup}
          menyimpan={menyimpan}
          onTutup={() => setBuatBaru(false)}
          onSimpan={simpanDataUmum}
        />
      )}

      <Modal open={bantuan} title="Bantuan pengisian Audit Kearsipan" onClose={() => setBantuan(false)} wide>
        <ol className="space-y-3 text-sm leading-relaxed text-[var(--color-text-primary)]">
          <li>
            <b>Isi bertahap, tidak perlu sekali duduk.</b> Setiap perubahan tersimpan otomatis
            sebagai draft — bilah hijau di atas menunjukkan waktu penyimpanan terakhir. Anda boleh
            menutup halaman kapan saja.
          </li>
          <li>
            <b>Mulai dari panel "butir belum terisi".</b> Klik salah satu barisnya untuk langsung
            membuka butir yang dimaksud; panel itu juga menjelaskan apa yang harus dilakukan.
          </li>
          <li>
            <b>Periksa saran sistem lebih dulu.</b> Butir bertanda "Terdeteksi otomatis" sudah
            dihitung dari data persuratan &amp; kearsipan SILITA — buka "Lihat angka pendukung"
            untuk memeriksa dasarnya, lalu tekan "Pakai saran ini" bila setuju.
          </li>
          <li>
            <b>Butir bertanda "Verifikasi manual" tidak ditebak sistem.</b> Butir seperti verifikasi
            TTE atau kondisi ruang simpan memang harus dinilai lewat pemeriksaan lapangan.
          </li>
          <li>
            <b>Bukti dukung boleh berupa berkas, tautan, atau catatan.</b> Map Google Drive cukup
            dilampirkan sebagai tautan; bukti fisik cukup ditunjuk lewat catatan.
          </li>
          <li>
            <b>Tanda "?" di tiap butir</b> menjelaskan singkat apa yang diperiksa dan bukti dukung
            apa yang diminta.
          </li>
        </ol>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <SecondaryButton onClick={() => setBantuan(false)}>Tutup</SecondaryButton>
          <Link
            to={RUTE_PANDUAN}
            className="gradient-accent cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
          >
            Buka Panduan &amp; Dasar Hukum
          </Link>
        </div>
      </Modal>

      <Modal
        open={Boolean(konfirmasiHapus)}
        title="Hapus dokumen audit?"
        onClose={() => setKonfirmasiHapus(null)}
      >
        <p className="text-sm text-[var(--color-text-primary)]">
          Seluruh jawaban dan lampiran bukti pada dokumen{' '}
          <b>
            {konfirmasiHapus?.nama_unit} ({konfirmasiHapus?.tahun_pengawasan})
          </b>{' '}
          akan ikut terhapus dan tidak dapat dikembalikan.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <SecondaryButton onClick={() => setKonfirmasiHapus(null)}>Batal</SecondaryButton>
          <PrimaryButton className="!bg-none !bg-rose-600" onClick={() => void hapusAudit()}>
            Hapus
          </PrimaryButton>
        </div>
      </Modal>

      {toast}
    </div>
  );
}
