// ============================================================================
// Modal pembuatan dokumen audit.
//
// DATA UMUM formulir ASKI memuat enam belas isian, tetapi hanya empat yang
// benar-benar dibutuhkan untuk MEMULAI: unit apa, tahun pengawasan berapa,
// masa audit mana, dan data surat unit mana yang dibaca rekognisi. Sisanya
// justru lebih mudah dilengkapi belakangan sambil menilai. Modal ini menanyakan
// yang empat itu saja; selebihnya disunting di tab Data Umum.
// ============================================================================

import { useState } from 'react';
import { Field, Modal, PrimaryButton, SecondaryButton, inputClass } from '../../../components/ui';
import { ASKI_UNIT_LABELS, type AskiAuditPayload, type AskiLingkup, type AskiUnit } from '../../../types';

export default function AuditBaruModal({
  unit,
  lingkup,
  menyimpan,
  onTutup,
  onSimpan,
}: {
  unit: AskiUnit;
  /** Pilihan unit pengolah yang benar-benar dipakai data surat. */
  lingkup: AskiLingkup | null;
  menyimpan: boolean;
  onTutup: () => void;
  onSimpan: (payload: AskiAuditPayload) => void;
}) {
  const tahunIni = new Date().getFullYear();
  const [namaUnit, setNamaUnit] = useState('');
  const [tahun, setTahun] = useState(String(tahunIni));
  const [masa, setMasa] = useState(String(tahunIni - 1));
  const [lingkupUnit, setLingkupUnit] = useState('');

  // Isian tidak perlu dikosongkan lewat efek: induk hanya me-render modal ini
  // saat benar-benar dibuka, jadi setiap pembukaan memasangnya dari awal.
  const label = ASKI_UNIT_LABELS[unit];

  return (
    <Modal open title={`Audit Kearsipan ${label} baru`} onClose={onTutup}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSimpan({
            unit,
            nama_unit: namaUnit.trim(),
            tahun_pengawasan: Number.parseInt(tahun, 10) || tahunIni,
            masa_audit: Number.parseInt(masa, 10) || tahunIni - 1,
            kurun_tahun: 5,
            perangkat_daerah: 'Kecamatan Tamalanrea Kota Makassar',
            lingkup_unit_pengolah: unit === 'up' ? lingkupUnit : '',
            konvensional: true,
            sepenuhnya_konvensional: false,
            naskah_konvensional: unit === 'up',
          });
        }}
        className="space-y-4"
      >
        <Field
          label={`Nama ${label}`}
          hint={
            unit === 'up'
              ? 'Seksi/Subbagian yang dinilai, mis. Seksi Pemerintahan'
              : 'Unit kearsipan kecamatan, mis. Subbagian Umum dan Kepegawaian'
          }
        >
          <input
            className={inputClass}
            required
            autoFocus
            value={namaUnit}
            onChange={(e) => setNamaUnit(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tahun Pengawasan" hint="Tahun kegiatan pengawasan dilaksanakan">
            <input
              type="number"
              className={inputClass}
              required
              value={tahun}
              onChange={(e) => setTahun(e.target.value)}
            />
          </Field>
          <Field label="Masa Audit" hint="Rentang waktu yang dinilai — biasanya tahun sebelumnya">
            <input
              type="number"
              className={inputClass}
              required
              value={masa}
              onChange={(e) => setMasa(e.target.value)}
            />
          </Field>
        </div>

        {unit === 'up' && (
          <Field
            label="Lingkup data rekognisi"
            hint="Menyaring surat yang dibaca sistem ke satu unit pengolah. Kosongkan bila ingin memakai seluruh surat kecamatan."
          >
            <select
              className={inputClass}
              value={lingkupUnit}
              onChange={(e) => setLingkupUnit(e.target.value)}
            >
              <option value="">Seluruh surat kecamatan</option>
              {lingkup?.unit.map((u) => (
                <option key={u.nama} value={u.nama}>
                  {u.nama} ({u.jumlah_surat} surat)
                </option>
              ))}
            </select>
          </Field>
        )}

        <p className="rounded-xl bg-[var(--color-surface)] p-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          Isian DATA UMUM lainnya — alamat, penanggung jawab, jumlah arsiparis, arsip vital, dan
          Pernyataan Awal — dilengkapi setelah dokumen dibuat, pada tab <b>Data Umum</b>. Seluruh
          isian tersimpan sebagai draft, jadi boleh dikerjakan bertahap.
        </p>

        <div className="flex justify-end gap-2">
          <SecondaryButton type="button" onClick={onTutup}>
            Batal
          </SecondaryButton>
          <PrimaryButton type="submit" disabled={menyimpan || !namaUnit.trim()}>
            {menyimpan ? 'Membuat…' : 'Buat & Mulai Menilai'}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
