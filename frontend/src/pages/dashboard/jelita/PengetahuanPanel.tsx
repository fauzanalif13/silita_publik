import { useEffect, useMemo, useState } from 'react';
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
import { jelitaApi } from '../../../lib/api';
import type { JelitaKB, JelitaMenu, JelitaMenuChoice, JelitaTopic, JelitaTopicPayload } from '../../../types';
import { Callout, SectionTitle, pesanGalat } from './shared';

type TopikForm = {
  slug: string;
  judul: string;
  kataKunci: string;
  jawaban: string;
  terkait: string;
  aktif: boolean;
};

type MenuForm = {
  slug: string;
  judul: string;
  pembuka: string;
  kataKunci: string;
  pilihan: string;
  aktif: boolean;
};

function keDaftar(s: string): string[] {
  return s
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function choiceKe(c: string | JelitaMenuChoice): string {
  return typeof c === 'string' ? c : c.ke;
}

function choiceLabel(c: string | JelitaMenuChoice): string {
  return typeof c === 'string' ? '' : c.label ?? '';
}

export default function PengetahuanPanel({
  notify,
}: {
  notify: (m: string, t?: 'success' | 'error') => void;
}) {
  const [kb, setKb] = useState<JelitaKB | null>(null);
  const [err, setErr] = useState('');
  const [cari, setCari] = useState('');
  const [busy, setBusy] = useState(false);
  const [topik, setTopik] = useState<TopikForm | null>(null);
  const [menu, setMenu] = useState<MenuForm | null>(null);
  const [hapus, setHapus] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await jelitaApi.kb();
      setKb(res.data?.kb ?? null);
      setErr('');
    } catch (e) {
      setErr(pesanGalat(e, 'Gagal memuat basis pengetahuan'));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const topikList = useMemo(() => {
    if (!kb) return [];
    const q = cari.trim().toLowerCase();
    return Object.entries(kb.TOPIK)
      .filter(([id, t]) => {
        if (!q) return true;
        return (
          id.includes(q) ||
          t.judul.toLowerCase().includes(q) ||
          t.kataKunci.some((k) => k.toLowerCase().includes(q))
        );
      })
      .sort(([a], [b]) => a.localeCompare(b));
  }, [kb, cari]);

  const bukaBaru = () =>
    setTopik({ slug: '', judul: '', kataKunci: '', jawaban: '', terkait: '', aktif: true });

  const bukaEdit = (slug: string, t: JelitaTopic) =>
    setTopik({
      slug,
      judul: t.judul,
      kataKunci: t.kataKunci.join('\n'),
      jawaban: t.jawaban,
      terkait: (t.terkait ?? []).join(', '),
      aktif: t.aktif !== false,
    });

  const simpanTopik = async () => {
    if (!topik) return;
    const payload: JelitaTopicPayload = {
      judul: topik.judul.trim(),
      kata_kunci: keDaftar(topik.kataKunci),
      jawaban: topik.jawaban.trim(),
      terkait: keDaftar(topik.terkait),
      aktif: topik.aktif,
    };
    if (!payload.judul || !payload.jawaban) {
      notify('Judul & jawaban wajib diisi', 'error');
      return;
    }
    setBusy(true);
    try {
      if (topik.slug) {
        await jelitaApi.updateTopic(topik.slug, payload);
        notify('Topik tersimpan.');
      } else {
        if (!/^[a-z0-9_]{2,40}$/.test(topik.slug.trim().toLowerCase())) {
          notify('Kode topik: huruf kecil/angka/garis bawah, 2–40 karakter', 'error');
          setBusy(false);
          return;
        }
        await jelitaApi.createTopic({ ...payload, slug: topik.slug.trim().toLowerCase() });
        notify('Topik ditambahkan.');
      }
      setTopik(null);
      await load();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const hapusTopik = async () => {
    if (!hapus) return;
    setBusy(true);
    try {
      await jelitaApi.deleteTopic(hapus);
      notify('Topik dihapus.');
      setHapus(null);
      await load();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const bukaMenu = (slug: string, m: JelitaMenu) =>
    setMenu({
      slug,
      judul: m.judul,
      pembuka: m.pembuka ?? '',
      kataKunci: (m.kataKunci ?? []).join('\n'),
      pilihan: m.pilihan.map((c) => `${choiceKe(c)}${choiceLabel(c) ? ` | ${choiceLabel(c)}` : ''}`).join('\n'),
      aktif: m.aktif !== false,
    });

  const simpanMenu = async () => {
    if (!menu) return;
    const pilihan: Array<string | { label?: string; ke: string }> = menu.pilihan
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [ke, ...rest] = line.split('|');
        const label = rest.join('|').trim();
        return label ? { ke: ke.trim(), label } : ke.trim();
      });
    if (!menu.judul.trim() || pilihan.length === 0) {
      notify('Judul menu dan minimal satu pilihan wajib diisi', 'error');
      return;
    }
    setBusy(true);
    try {
      await jelitaApi.saveMenu(menu.slug, {
        judul: menu.judul.trim(),
        pembuka: menu.pembuka.trim(),
        pilihan,
        kata_kunci: keDaftar(menu.kataKunci),
        aktif: menu.aktif,
      });
      notify('Menu tersimpan.');
      setMenu(null);
      await load();
    } catch (e) {
      notify(pesanGalat(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">Basis pengetahuan</h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Topik, kata kunci, dan jawaban inilah yang dipakai JELITA sebelum AI. Perubahan berlaku
            untuk pesan berikutnya.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            className={inputClass}
            placeholder="Cari topik/kata kunci…"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
          <PrimaryButton onClick={bukaBaru}>+ Topik</PrimaryButton>
        </div>
      </div>

      {err && <Callout tone="error">{err}</Callout>}

      {!kb ? (
        <Card className="p-6">
          <p className="text-sm text-[var(--color-text-secondary)]">Memuat…</p>
        </Card>
      ) : (
        <>
          <Card className="p-0">
            {topikList.length === 0 ? (
              <div className="p-6">
                <EmptyState title="Tidak ada topik cocok" subtitle="Ubah kata pencarian atau tambahkan topik baru." />
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {topikList.map(([slug, t]) => (
                  <li key={slug} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{t.judul}</p>
                        <Badge tone={t.aktif === false ? 'neutral' : 'success'}>
                          {t.aktif === false ? 'Nonaktif' : 'Aktif'}
                        </Badge>
                        {t.perluVerifikasi && <Badge tone="warning">Perlu verifikasi</Badge>}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-secondary)]">{slug}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">{t.jawaban}</p>
                      <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                        {t.kataKunci.length} kata kunci
                        {t.terkait?.length ? ` · terkait: ${t.terkait.join(', ')}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <SecondaryButton onClick={() => bukaEdit(slug, t)}>Edit</SecondaryButton>
                      <SecondaryButton onClick={() => setHapus(slug)}>Hapus</SecondaryButton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-0">
            <div className="border-b border-[var(--color-border)] p-4">
              <SectionTitle
                title="Menu bernomor"
                hint="Urutan pilihan menentukan angka yang dibalas warga. Format edit: kode tujuan | label opsional."
              />
            </div>
            <ul className="divide-y divide-[var(--color-border)]">
              {Object.entries(kb.MENU).map(([slug, m]) => (
                <li key={slug} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {m.judul} <span className="font-mono text-[11px] font-normal text-[var(--color-text-secondary)]">/{slug}</span>
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      {m.pilihan.length} pilihan · {m.kataKunci?.join(', ') || 'tanpa kata kunci'}
                    </p>
                  </div>
                  <SecondaryButton onClick={() => bukaMenu(slug, m)}>Edit menu</SecondaryButton>
                </li>
              ))}
            </ul>
          </Card>

          <Callout tone="info">
            Data kelurahan ({kb.KELURAHAN.length}) dan sinonim ({Object.keys(kb.SINONIM).length}) ikut
            tersimpan di basis pengetahuan. Untuk mengubahnya, gunakan ekspor/impor JSON basis
            pengetahuan pada rilis berikutnya — saat ini fokus penyuntingan ada pada topik & menu.
          </Callout>
        </>
      )}

      <Modal open={Boolean(topik)} title={topik?.slug ? `Edit topik: ${topik.slug}` : 'Topik baru'} onClose={() => setTopik(null)} wide>
        {topik && (
          <div className="space-y-3">
            {!topik.slug && (
              <Field label="Kode topik" hint="Huruf kecil, angka, garis bawah. Contoh: ktp_hilang.">
                <input
                  className={inputClass}
                  value={topik.slug}
                  onChange={(e) => setTopik({ ...topik, slug: e.target.value })}
                  placeholder="ktp_hilang"
                />
              </Field>
            )}
            <Field label="Judul">
              <input
                className={inputClass}
                value={topik.judul}
                onChange={(e) => setTopik({ ...topik, judul: e.target.value })}
                placeholder="KTP Hilang"
              />
            </Field>
            <Field label="Kata kunci" hint="Satu per baris atau pisahkan dengan koma. Frasa lebih panjang menang.">
              <textarea
                className={`${inputClass} min-h-[96px]`}
                value={topik.kataKunci}
                onChange={(e) => setTopik({ ...topik, kataKunci: e.target.value })}
                placeholder={'ktp hilang\nkehilangan ktp\nhilang ktp'}
              />
            </Field>
            <Field label="Jawaban WhatsApp" hint="Gunakan *tebal* dan _miring_. Placeholder seperti {{PANGGIL}} tetap didukung.">
              <textarea
                className={`${inputClass} min-h-[160px]`}
                value={topik.jawaban}
                onChange={(e) => setTopik({ ...topik, jawaban: e.target.value })}
              />
            </Field>
            <Field label="Topik terkait" hint="Kode topik dipisahkan koma; tampil sebagai pilihan setelah jawaban.">
              <input
                className={inputClass}
                value={topik.terkait}
                onChange={(e) => setTopik({ ...topik, terkait: e.target.value })}
                placeholder="ikd, kk"
              />
            </Field>
            <Toggle
              checked={topik.aktif}
              onChange={(v) => setTopik({ ...topik, aktif: v })}
              label="Topik aktif"
              hint="Nonaktif = tidak dicocokkan, tetapi tetap tersimpan."
            />
            <div className="flex justify-end gap-2 pt-2">
              <SecondaryButton onClick={() => setTopik(null)}>Batal</SecondaryButton>
              <PrimaryButton onClick={() => void simpanTopik()} disabled={busy}>
                {busy ? 'Menyimpan…' : 'Simpan'}
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(menu)} title={`Edit menu: ${menu?.slug ?? ''}`} onClose={() => setMenu(null)} wide>
        {menu && (
          <div className="space-y-3">
            <Field label="Judul menu">
              <input className={inputClass} value={menu.judul} onChange={(e) => setMenu({ ...menu, judul: e.target.value })} />
            </Field>
            <Field label="Kalimat pembuka" hint="Boleh kosong. Placeholder {{PANGGIL}} didukung.">
              <input className={inputClass} value={menu.pembuka} onChange={(e) => setMenu({ ...menu, pembuka: e.target.value })} />
            </Field>
            <Field label="Kata kunci menu" hint="Satu per baris/koma. Bila warga mengetik kata ini saja, menu tampil.">
              <textarea
                className={`${inputClass} min-h-[72px]`}
                value={menu.kataKunci}
                onChange={(e) => setMenu({ ...menu, kataKunci: e.target.value })}
              />
            </Field>
            <Field
              label="Pilihan"
              hint={'Satu per baris: kode_tujuan atau kode_tujuan | Label khusus. Contoh: ktp_hilang | KTP Hilang.'}
            >
              <textarea
                className={`${inputClass} min-h-[160px] font-mono text-xs`}
                value={menu.pilihan}
                onChange={(e) => setMenu({ ...menu, pilihan: e.target.value })}
              />
            </Field>
            <Toggle
              checked={menu.aktif}
              onChange={(v) => setMenu({ ...menu, aktif: v })}
              label="Menu aktif"
            />
            <div className="flex justify-end gap-2 pt-2">
              <SecondaryButton onClick={() => setMenu(null)}>Batal</SecondaryButton>
              <PrimaryButton onClick={() => void simpanMenu()} disabled={busy}>
                {busy ? 'Menyimpan…' : 'Simpan'}
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(hapus)} title="Hapus topik?" onClose={() => setHapus(null)}>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Topik <b>{hapus}</b> akan dihapus dari basis pengetahuan dan dari semua menu/topik terkait.
          Tindakan ini tidak bisa dibatalkan.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <SecondaryButton onClick={() => setHapus(null)}>Batal</SecondaryButton>
          <PrimaryButton onClick={() => void hapusTopik()} disabled={busy}>
            Hapus
          </PrimaryButton>
        </div>
      </Modal>
    </div>
  );
}
