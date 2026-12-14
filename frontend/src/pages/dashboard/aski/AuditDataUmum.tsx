// ============================================================================
// DATA UMUM & PERNYATAAN AWAL dokumen audit.
//
// Pernyataan awal bukan sekadar isian administratif: jawabannya MENENTUKAN
// butir mana yang berlaku dan bobot sub-aspek mana yang dipakai. Karena itu
// dampaknya ditulis apa adanya di bawah setiap sakelar, bukan disembunyikan
// di balik dokumentasi.
// ============================================================================

import { useState } from 'react';
import { Card, Field, PrimaryButton, Toggle, inputClass } from '../../../components/ui';
import {
  ASKI_UNIT_LABELS,
  type AskiAudit,
  type AskiAuditPayload,
  type AskiLingkup,
  type AskiUnit,
} from '../../../types';

/** Bentuk form — seluruh field disimpan sebagai teks agar input terkendali. */
type FormState = Record<string, string | boolean>;

const KOSONG = (unit: AskiUnit, tahun: number): FormState => ({
  nama_unit: '',
  tahun_pengawasan: String(tahun),
  masa_audit: String(tahun - 1),
  kurun_tahun: '5',
  lingkup_unit_pengolah: '',
  alamat_unit: 'Jl. Perintis Kemerdekaan, Kecamatan Tamalanrea, Kota Makassar',
  perangkat_daerah: 'Kecamatan Tamalanrea Kota Makassar',
  penanggung_jawab: '',
  jumlah_arsiparis: '0',
  jumlah_pengelola: '0',
  volume_arsip_aktif: '',
  arsip_terdaftar: '',
  jumlah_pengguna: '0',
  tahun_arsip_tertua: '',
  narahubung: '',
  nomor_hp: '',
  arsip_vital: '',
  arsip_terjaga: '',
  arsip_non_tekstual: '',
  naskah_khas: '',
  catatan: '',
  konvensional: true,
  sepenuhnya_konvensional: false,
  naskah_konvensional: unit === 'up',
});

function dariAudit(a: AskiAudit): FormState {
  const t = (v: unknown) => (v === undefined || v === null ? '' : String(v));
  return {
    nama_unit: t(a.nama_unit),
    tahun_pengawasan: t(a.tahun_pengawasan),
    masa_audit: t(a.masa_audit),
    kurun_tahun: t(a.kurun_tahun),
    lingkup_unit_pengolah: t(a.lingkup_unit_pengolah),
    alamat_unit: t(a.alamat_unit),
    perangkat_daerah: t(a.perangkat_daerah),
    penanggung_jawab: t(a.penanggung_jawab),
    jumlah_arsiparis: t(a.jumlah_arsiparis),
    jumlah_pengelola: t(a.jumlah_pengelola),
    volume_arsip_aktif: t(a.volume_arsip_aktif),
    arsip_terdaftar: t(a.arsip_terdaftar),
    jumlah_pengguna: t(a.jumlah_pengguna),
    tahun_arsip_tertua: a.tahun_arsip_tertua > 0 ? t(a.tahun_arsip_tertua) : '',
    narahubung: t(a.narahubung),
    nomor_hp: t(a.nomor_hp),
    arsip_vital: t(a.arsip_vital),
    arsip_terjaga: t(a.arsip_terjaga),
    arsip_non_tekstual: t(a.arsip_non_tekstual),
    naskah_khas: t(a.naskah_khas),
    catatan: t(a.catatan),
    konvensional: a.konvensional,
    sepenuhnya_konvensional: a.sepenuhnya_konvensional,
    naskah_konvensional: a.naskah_konvensional,
  };
}

/** Ubah state form menjadi payload API (angka dikonversi di satu tempat). */
function kePayload(f: FormState, unit: AskiUnit): AskiAuditPayload {
  const s = (k: string) => String(f[k] ?? '').trim();
  const n = (k: string) => Number.parseInt(s(k), 10) || 0;
  return {
    unit,
    nama_unit: s('nama_unit'),
    tahun_pengawasan: n('tahun_pengawasan'),
    masa_audit: n('masa_audit'),
    kurun_tahun: n('kurun_tahun') || 5,
    lingkup_unit_pengolah: unit === 'up' ? s('lingkup_unit_pengolah') : '',
    alamat_unit: s('alamat_unit'),
    perangkat_daerah: s('perangkat_daerah'),
    penanggung_jawab: s('penanggung_jawab'),
    jumlah_arsiparis: n('jumlah_arsiparis'),
    jumlah_pengelola: n('jumlah_pengelola'),
    volume_arsip_aktif: s('volume_arsip_aktif'),
    arsip_terdaftar: s('arsip_terdaftar'),
    jumlah_pengguna: n('jumlah_pengguna'),
    tahun_arsip_tertua: n('tahun_arsip_tertua'),
    narahubung: s('narahubung'),
    nomor_hp: s('nomor_hp'),
    arsip_vital: s('arsip_vital'),
    arsip_terjaga: s('arsip_terjaga'),
    arsip_non_tekstual: s('arsip_non_tekstual'),
    naskah_khas: s('naskah_khas'),
    catatan: s('catatan'),
    konvensional: Boolean(f.konvensional),
    sepenuhnya_konvensional: Boolean(f.sepenuhnya_konvensional),
    naskah_konvensional: Boolean(f.naskah_konvensional),
  };
}

export default function AuditDataUmum({
  unit,
  audit,
  lingkup,
  terkunci,
  menyimpan,
  onSimpan,
}: {
  unit: AskiUnit;
  /** Kosong = form pembuatan audit baru. */
  audit?: AskiAudit;
  /** Pilihan unit pengolah yang benar-benar dipakai data surat. */
  lingkup?: AskiLingkup | null;
  terkunci: boolean;
  menyimpan: boolean;
  onSimpan: (payload: AskiAuditPayload) => void;
}) {
  // Form ini SENGAJA tidak menyelaraskan diri lewat efek saat prop `audit`
  // berganti: induk memberinya `key` per dokumen audit, sehingga berpindah
  // dokumen berarti komponen dipasang ulang dengan isian yang segar. Cara ini
  // menghindari efek yang memanggil setState — sumber render berantai — dan
  // sekaligus mencegah suntingan dokumen lama bocor ke dokumen baru.
  const [form, setForm] = useState<FormState>(() =>
    audit ? dariAudit(audit) : KOSONG(unit, new Date().getFullYear()),
  );

  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const teks = (k: string) => String(form[k] ?? '');

  const label = ASKI_UNIT_LABELS[unit];
  const isiTeks = (k: string, judul: string, hint?: string, rows = 2) => (
    <Field label={judul} hint={hint}>
      <textarea
        rows={rows}
        className={inputClass}
        disabled={terkunci}
        value={teks(k)}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSimpan(kePayload(form, unit));
      }}
      className="space-y-5"
    >
      <Card className="p-5">
        <h2 className="font-bold text-[var(--color-text-primary)]">Data Umum {label}</h2>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Identitas objek pengawasan sesuai halaman DATA UMUM formulir ASKI.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={`Nama ${label}`} hint="Mis. Subbagian Umum dan Kepegawaian">
            <input
              className={inputClass}
              required
              disabled={terkunci}
              value={teks('nama_unit')}
              onChange={(e) => set('nama_unit', e.target.value)}
            />
          </Field>
          <Field label="Nama Perangkat Daerah">
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('perangkat_daerah')}
              onChange={(e) => set('perangkat_daerah', e.target.value)}
            />
          </Field>
          <Field label="Penanggung Jawab">
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('penanggung_jawab')}
              onChange={(e) => set('penanggung_jawab', e.target.value)}
            />
          </Field>

          <Field label="Tahun Pengawasan" hint="Tahun kegiatan pengawasan dilaksanakan">
            <input
              type="number"
              className={inputClass}
              disabled={terkunci}
              value={teks('tahun_pengawasan')}
              onChange={(e) => set('tahun_pengawasan', e.target.value)}
            />
          </Field>
          <Field label="Masa Audit" hint="Rentang waktu penilaian kinerja, biasanya tahun sebelumnya">
            <input
              type="number"
              className={inputClass}
              disabled={terkunci}
              value={teks('masa_audit')}
              onChange={(e) => set('masa_audit', e.target.value)}
            />
          </Field>
          <Field label="Kurun Waktu (tahun)" hint="Dihitung mundur dari masa audit — bawaan 5 tahun">
            <input
              type="number"
              className={inputClass}
              disabled={terkunci}
              value={teks('kurun_tahun')}
              onChange={(e) => set('kurun_tahun', e.target.value)}
            />
          </Field>

          {unit === 'up' && (
            <Field
              label="Lingkup data rekognisi"
              hint="Menyaring surat yang dibaca sistem ke satu unit pengolah, agar penilaian seksi ini tidak tercampur surat seksi lain."
            >
              <select
                className={inputClass}
                disabled={terkunci}
                value={teks('lingkup_unit_pengolah')}
                onChange={(e) => set('lingkup_unit_pengolah', e.target.value)}
              >
                <option value="">Seluruh surat kecamatan</option>
                {lingkup?.unit.map((u) => (
                  <option key={u.nama} value={u.nama}>
                    {u.nama} ({u.jumlah_surat} surat)
                  </option>
                ))}
                {/* Nilai tersimpan yang tak lagi ada di data surat tetap
                    ditampilkan supaya tidak diam-diam berubah saat disimpan. */}
                {teks('lingkup_unit_pengolah') &&
                  !lingkup?.unit.some((u) => u.nama === teks('lingkup_unit_pengolah')) && (
                    <option value={teks('lingkup_unit_pengolah')}>
                      {teks('lingkup_unit_pengolah')} (tidak ada surat)
                    </option>
                  )}
              </select>
            </Field>
          )}

          <Field label="Alamat Unit">
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('alamat_unit')}
              onChange={(e) => set('alamat_unit', e.target.value)}
            />
          </Field>
          <Field label="Narahubung">
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('narahubung')}
              onChange={(e) => set('narahubung', e.target.value)}
            />
          </Field>
          <Field label="Nomor HP">
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('nomor_hp')}
              onChange={(e) => set('nomor_hp', e.target.value)}
            />
          </Field>

          <Field label="Jumlah Arsiparis">
            <input
              type="number"
              min={0}
              className={inputClass}
              disabled={terkunci}
              value={teks('jumlah_arsiparis')}
              onChange={(e) => set('jumlah_arsiparis', e.target.value)}
            />
          </Field>
          <Field label="Jumlah Pengelola Arsip">
            <input
              type="number"
              min={0}
              className={inputClass}
              disabled={terkunci}
              value={teks('jumlah_pengelola')}
              onChange={(e) => set('jumlah_pengelola', e.target.value)}
            />
          </Field>
          <Field label="Jumlah Pengguna Arsip (1 tahun terakhir)">
            <input
              type="number"
              min={0}
              className={inputClass}
              disabled={terkunci}
              value={teks('jumlah_pengguna')}
              onChange={(e) => set('jumlah_pengguna', e.target.value)}
            />
          </Field>

          <Field label="Volume Arsip Aktif" hint='Isi "-" bila belum dilakukan pemberkasan'>
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('volume_arsip_aktif')}
              onChange={(e) => set('volume_arsip_aktif', e.target.value)}
            />
          </Field>
          <Field label="Arsip Aktif yang Telah Terdaftar">
            <input
              className={inputClass}
              disabled={terkunci}
              value={teks('arsip_terdaftar')}
              onChange={(e) => set('arsip_terdaftar', e.target.value)}
            />
          </Field>
          <Field label="Tahun Arsip Tertua yang Masih Disimpan">
            <input
              type="number"
              className={inputClass}
              disabled={terkunci}
              value={teks('tahun_arsip_tertua')}
              onChange={(e) => set('tahun_arsip_tertua', e.target.value)}
            />
          </Field>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isiTeks('arsip_vital', 'Arsip Vital', 'Mis. sertifikat tanah, BPKB')}
          {isiTeks('arsip_terjaga', 'Arsip Terjaga', 'Mis. arsip perbatasan')}
          {isiTeks('arsip_non_tekstual', 'Arsip Non-Tekstual', 'Mis. foto, video, peta')}
          {isiTeks(
            'naskah_khas',
            'Naskah Dinas Khas yang Diciptakan',
            'Naskah yang hanya tercipta di unit ini, mis. surat keterangan domisili',
          )}
        </div>
      </Card>

      {unit === 'up' && (
        <Card className="p-5">
          <h2 className="font-bold text-[var(--color-text-primary)]">Pernyataan Awal</h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Jawaban di sini menentukan butir mana yang berlaku dan bobot sub-aspek mana yang
            dipakai — sama seperti rumus pada lembar Rekapitulasi formulir resmi.
          </p>
          <div className="mt-4 space-y-3">
            <Toggle
              boxed
              checked={Boolean(form.konvensional)}
              onChange={(v) => set('konvensional', v)}
              label="Unit masih menciptakan dan mengelola arsip konvensional"
              hint="Bila dimatikan, seluruh butir Bagian Konvensional gugur dan bobot sub-aspek beralih ke skema sepenuhnya elektronik."
            />
            <Toggle
              boxed
              checked={Boolean(form.sepenuhnya_konvensional)}
              onChange={(v) => set('sepenuhnya_konvensional', v)}
              label="Unit mengelola arsip sepenuhnya konvensional (sama sekali tanpa aplikasi)"
              hint="Bila diaktifkan, seluruh butir Bagian Elektronik gugur dari penilaian."
            />
            <Toggle
              boxed
              checked={Boolean(form.naskah_konvensional)}
              onChange={(v) => set('naskah_konvensional', v)}
              label="Masih terdapat pembuatan naskah dinas secara konvensional"
              hint="Khusus Sub-Aspek Penciptaan — bila dimatikan, Bagian Konvensional pada 1.1 tidak dinilai."
            />
          </div>
        </Card>
      )}

      <Card className="p-5">
        {isiTeks('catatan', 'Catatan Audit', 'Catatan bebas tim pengawas atas dokumen audit ini', 3)}
      </Card>

      {!terkunci && (
        <div className="flex justify-end">
          <PrimaryButton type="submit" disabled={menyimpan}>
            {menyimpan ? 'Menyimpan…' : audit ? 'Simpan Data Umum' : 'Buat Dokumen Audit'}
          </PrimaryButton>
        </div>
      )}
    </form>
  );
}
