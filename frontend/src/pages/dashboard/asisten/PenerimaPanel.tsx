// Tab Penerima — grup WhatsApp & nomor pribadi yang menerima kabar.
import { useState } from 'react';
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Modal,
  PrimaryButton,
  SecondaryButton,
  Toggle,
  inputClass,
} from '../../../components/ui';
import { asistenApi } from '../../../lib/api';
import type { AsistenPenerima, AsistenSumber, WAGroup } from '../../../types';
import { Callout, SectionTitle } from './shared';
import { SUMBER_LABEL, pesanGalat } from './util';

const SEMUA_SUMBER: AsistenSumber[] = ['srikandi', 'lontara', 'sistem'];

interface FormState {
  id?: number;
  nama: string;
  jenis: 'pribadi' | 'grup';
  tujuan: string;
  sumber: AsistenSumber[];
  aktif: boolean;
}

const KOSONG: FormState = { nama: '', jenis: 'grup', tujuan: '', sumber: ['srikandi', 'lontara'], aktif: true };

export default function PenerimaPanel({
  list,
  waConnected,
  notify,
  onChanged,
}: {
  list: AsistenPenerima[];
  waConnected: boolean;
  notify: (m: string, t?: 'success' | 'error') => void;
  onChanged: () => void;
}) {
  const [form, setForm] = useState<FormState | null>(null);
  const [groups, setGroups] = useState<WAGroup[] | null>(null);
  const [groupErr, setGroupErr] = useState('');
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadGroups = async (refresh = false) => {
    setLoadingGroups(true);
    setGroupErr('');
    try {
      const res = await asistenApi.waGroups(refresh);
      setGroups(res.data ?? []);
    } catch (e) {
      setGroupErr(pesanGalat(e));
      setGroups(null);
    } finally {
      setLoadingGroups(false);
    }
  };

  // Daftar grup dimuat saat dibutuhkan (form grup dibuka), sekali per sesi halaman.
  const butuhGrup = (jenis: 'pribadi' | 'grup') => {
    if (jenis === 'grup' && groups === null && waConnected && !loadingGroups) void loadGroups();
  };

  const open = (p?: AsistenPenerima) => {
    const next: FormState = p
      ? { id: p.id, nama: p.nama, jenis: p.jenis, tujuan: '', sumber: p.sumber, aktif: p.aktif }
      : { ...KOSONG };
    setForm(next);
    butuhGrup(next.jenis);
  };

  const save = async () => {
    if (!form) return;
    if (!form.nama.trim()) return notify('Nama penerima wajib diisi', 'error');
    if (!form.id && !form.tujuan.trim())
      return notify(form.jenis === 'grup' ? 'Pilih grup tujuan' : 'Isi nomor WhatsApp', 'error');
    if (form.sumber.length === 0) return notify('Pilih minimal satu jenis kabar', 'error');
    setSaving(true);
    try {
      const payload = {
        nama: form.nama,
        jenis: form.jenis,
        tujuan: form.tujuan || undefined,
        sumber: form.sumber,
        aktif: form.aktif,
      };
      if (form.id) await asistenApi.updatePenerima(form.id, payload);
      else await asistenApi.addPenerima(payload);
      notify(form.id ? 'Penerima tersimpan' : 'Penerima ditambahkan');
      setForm(null);
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleAktif = async (p: AsistenPenerima) => {
    setBusyId(p.id);
    try {
      await asistenApi.updatePenerima(p.id, { nama: p.nama, jenis: p.jenis, sumber: p.sumber, aktif: !p.aktif });
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const uji = async (p: AsistenPenerima) => {
    setBusyId(p.id);
    try {
      const res = await asistenApi.testPenerima(p.id);
      notify(res.message || 'Pesan uji diantrekan');
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const hapus = async (p: AsistenPenerima) => {
    if (!window.confirm(`Hapus penerima "${p.nama}"?`)) return;
    setBusyId(p.id);
    try {
      await asistenApi.deletePenerima(p.id);
      notify('Penerima dihapus');
      onChanged();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const chosenGroup = groups?.find((g) => g.id === form?.tujuan);

  return (
    <Card className="p-5">
      <SectionTitle
        title="Penerima kabar"
        hint="Grup WhatsApp kantor dan nomor pribadi. Atur jenis kabar yang diterima masing-masing."
        right={<PrimaryButton onClick={() => open()}>+ Tambah penerima</PrimaryButton>}
      />
      {!waConnected && (
        <div className="mb-3">
          <Callout tone="warning">
            WhatsApp asisten belum tersambung. Penerima tetap bisa disimpan, tetapi daftar grup dan pesan uji baru
            tersedia setelah tersambung.
          </Callout>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState title="Belum ada penerima" subtitle="Tambahkan grup kantor atau nomor pribadi Anda." />
      ) : (
        <ul className="divide-y divide-[var(--color-border)]">
          {list.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="break-words">{p.nama}</span>
                  <Badge tone={p.jenis === 'grup' ? 'info' : 'neutral'}>{p.jenis === 'grup' ? 'Grup' : 'Pribadi'}</Badge>
                  {!p.aktif && <Badge tone="warning">Dijeda</Badge>}
                </p>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  {p.tujuan_samar} · {p.sumber.map((s) => SUMBER_LABEL[s]).join(', ')}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <SecondaryButton className="min-h-[36px] px-3 py-1 text-xs" disabled={busyId === p.id || !waConnected} onClick={() => uji(p)}>
                  Kirim uji
                </SecondaryButton>
                <SecondaryButton className="min-h-[36px] px-3 py-1 text-xs" disabled={busyId === p.id} onClick={() => toggleAktif(p)}>
                  {p.aktif ? 'Jeda' : 'Aktifkan'}
                </SecondaryButton>
                <SecondaryButton className="min-h-[36px] px-3 py-1 text-xs" onClick={() => open(p)}>
                  Ubah
                </SecondaryButton>
                <SecondaryButton
                  className="min-h-[36px] px-3 py-1 text-xs text-red-600 dark:text-red-300"
                  disabled={busyId === p.id}
                  onClick={() => hapus(p)}
                >
                  Hapus
                </SecondaryButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={form !== null} title={form?.id ? 'Ubah penerima' : 'Tambah penerima'} onClose={() => setForm(null)}>
        {form && (
          <div className="space-y-4">
            <div className="flex gap-1 rounded-xl bg-[var(--color-surface)] p-1" role="tablist" aria-label="Jenis penerima">
              {(
                [
                  ['grup', 'Grup WhatsApp'],
                  ['pribadi', 'Nomor pribadi'],
                ] as const
              ).map(([j, label]) => (
                <button
                  key={j}
                  type="button"
                  role="tab"
                  aria-selected={form.jenis === j}
                  onClick={() => {
                    setForm({ ...form, jenis: j, tujuan: '' });
                    butuhGrup(j);
                  }}
                  className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    form.jenis === j
                      ? 'bg-[var(--color-background)] text-[var(--color-primary)] shadow-[var(--shadow-card)]'
                      : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {form.jenis === 'grup' ? (
              <Field
                label={form.id ? 'Grup tujuan (kosongkan bila tidak diganti)' : 'Grup tujuan'}
                hint="Nomor asisten harus sudah menjadi anggota grup. Bila grup hanya mengizinkan admin mengirim, jadikan nomor asisten admin grup."
              >
                <div className="flex gap-2">
                  <select
                    className={inputClass}
                    value={form.tujuan}
                    onChange={(e) => {
                      const g = groups?.find((x) => x.id === e.target.value);
                      setForm({ ...form, tujuan: e.target.value, nama: form.nama || g?.name || '' });
                    }}
                    disabled={!groups || groups.length === 0}
                  >
                    <option value="">
                      {!waConnected
                        ? 'Tautkan WhatsApp dulu untuk melihat grup'
                        : loadingGroups
                          ? 'Memuat grup…'
                          : groups?.length
                            ? '— Pilih grup —'
                            : 'Nomor asisten belum masuk grup mana pun'}
                    </option>
                    {groups?.map((g) => (
                      <option key={g.id} value={g.id} disabled={!g.canSend}>
                        {g.name} · {g.members} anggota{!g.canSend ? ' (hanya admin yang boleh kirim)' : ''}
                      </option>
                    ))}
                  </select>
                  <SecondaryButton onClick={() => loadGroups(true)} disabled={loadingGroups || !waConnected} title="Muat ulang daftar grup">
                    ↻
                  </SecondaryButton>
                </div>
                {groupErr && <span className="mt-1 block text-xs text-red-600 dark:text-red-300">{groupErr}</span>}
                {chosenGroup?.adminsOnly && chosenGroup.isAdmin && (
                  <span className="mt-1 block text-xs text-[var(--color-text-secondary)]">
                    Grup khusus admin — nomor asisten admin, aman.
                  </span>
                )}
              </Field>
            ) : (
              <Field
                label={form.id ? 'Nomor WhatsApp (kosongkan bila tidak diganti)' : 'Nomor WhatsApp'}
                hint="Nomor pribadi adalah data pribadi: hanya tampil tersamar di daftar."
              >
                <input
                  className={inputClass}
                  inputMode="tel"
                  placeholder="0812 3456 7890"
                  value={form.tujuan}
                  onChange={(e) => setForm({ ...form, tujuan: e.target.value })}
                />
              </Field>
            )}

            <Field label="Nama penerima" hint="Untuk dikenali di daftar, mis. Grup Staf Kecamatan / Pak Sekcam.">
              <input className={inputClass} value={form.nama} maxLength={120} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </Field>

            <fieldset>
              <legend className="mb-1 text-sm font-medium">Kabar yang diterima</legend>
              <div className="grid gap-2">
                {SEMUA_SUMBER.map((s) => (
                  <Toggle
                    key={s}
                    boxed
                    checked={form.sumber.includes(s)}
                    onChange={(on) =>
                      setForm({ ...form, sumber: on ? [...form.sumber, s] : form.sumber.filter((x) => x !== s) })
                    }
                    label={SUMBER_LABEL[s]}
                    hint={
                      s === 'sistem'
                        ? 'Sesi Srikandi habis, jadwal autentikasi ulang & ganti kata sandi. Cocok untuk nomor admin.'
                        : undefined
                    }
                  />
                ))}
              </div>
            </fieldset>

            <Toggle checked={form.aktif} onChange={(v) => setForm({ ...form, aktif: v })} label="Aktif" />

            <div className="flex justify-end gap-2 pt-1">
              <SecondaryButton onClick={() => setForm(null)}>Batal</SecondaryButton>
              <PrimaryButton onClick={save} disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
