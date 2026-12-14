import { useEffect, useRef, useState, type FormEvent } from 'react';
import { settingsApi } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import SaveBar from '../../components/SaveBar';
import { useSettingDoc } from '../../hooks/useSettingDoc';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { Card, Field, Loading, Toggle, inputClass } from '../../components/ui';
import {
  DEFAULT_WATERMARK,
  drawWatermark,
  loadLogo,
} from '../../lib/watermark';
import type { WatermarkPosition, WatermarkSetting, WatermarkSize } from '../../types';

const POSITIONS: { value: WatermarkPosition; label: string }[] = [
  { value: 'bottom-left', label: 'Kiri bawah' },
  { value: 'bottom-center', label: 'Tengah bawah' },
  { value: 'bottom-right', label: 'Kanan bawah' },
  { value: 'top-left', label: 'Kiri atas' },
  { value: 'top-right', label: 'Kanan atas' },
];
const SIZES: { value: WatermarkSize; label: string }[] = [
  { value: 'small', label: 'Kecil' },
  { value: 'medium', label: 'Sedang' },
  { value: 'large', label: 'Besar' },
];

/** Halaman Superadmin: mengatur template watermark foto Absensi Acara Kegiatan. */
export default function AturWatermarkPage() {
  const [orient, setOrient] = useState<'portrait' | 'landscape'>('portrait');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /**
   * Logo disimpan di STATE, bukan ref.
   *
   * Pratinjau digambar di dalam useEffect. Bila logo disimpan di ref, tibanya
   * gambar tidak memicu render ulang — kanvas terlanjur digambar tanpa logo dan
   * tidak pernah diperbarui. Sebagai state, kedatangannya menjalankan ulang
   * efek pratinjau.
   */
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const { toast, showToast } = useToast();
  const doc = useSettingDoc<WatermarkSetting>({
    load: () => settingsApi.getWatermark(),
    save: (v, since) => settingsApi.saveWatermark(v, since),
    fallback: DEFAULT_WATERMARK,
    normalize: (v: WatermarkSetting) => ({ ...DEFAULT_WATERMARK, ...v }),
    notify: showToast,
    label: 'template watermark',
  });
  const cfg = doc.value;
  const setCfg = doc.setValue;
  const loading = doc.loading;
  useUnsavedChanges(doc.dirty);

  // Logo dimuat terpisah dari dokumen pengaturan: sumbernya berkas statis,
  // bukan API, dan kegagalannya tidak boleh memblokir penyimpanan.
  useEffect(() => {
    let alive = true;
    loadLogo().then((img) => {
      if (alive) setLogo(img);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Pratinjau: foto contoh + watermark dengan data stempel contoh. Ukuran
  // mengikuti orientasi terpilih (portrait/landscape) agar admin melihat hasil
  // dinamis di kedua orientasi.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const [w, h] = orient === 'portrait' ? [810, 1080] : [1080, 720];
    canvas.width = w;
    canvas.height = h;

    // Latar contoh menyerupai foto (gradasi diagonal + kilau lembut).
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#475569');
    g.addColorStop(0.55, '#1f2937');
    g.addColorStop(1, '#0b1222');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.7, h * 0.3, 10, w * 0.7, h * 0.3, Math.max(w, h) * 0.5);
    glow.addColorStop(0, 'rgba(245,166,35,0.18)');
    glow.addColorStop(1, 'rgba(245,166,35,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.font = `600 ${Math.round(Math.min(w, h) * 0.045)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('Contoh foto lokasi', w / 2, h / 2);
    ctx.textAlign = 'left';

    drawWatermark(
      canvas,
      cfg,
      {
        event: 'Kerja Bakti Lingkungan',
        datetime: new Date(),
        latitude: -5.13,
        longitude: 119.49,
        locationText: 'Kantor Kecamatan Tamalanrea',
      },
      logo,
    );
  }, [cfg, loading, orient, logo]);

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    if (await doc.persist()) showToast('Template watermark disimpan');
  };

  const set = <K extends keyof WatermarkSetting>(k: K, v: WatermarkSetting[K]) =>
    setCfg((c) => ({ ...c, [k]: v }));

  if (loading) return <Loading />;

  return (
    <div className="space-y-5 max-w-4xl">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Atur Watermark</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Template watermark yang diterapkan otomatis pada foto <b>Eviden Hadir Acara</b>. Watermark menyesuaikan
          ukuran &amp; posisi secara dinamis untuk foto potret maupun lanskap.
        </p>
      </div>

      {/* Pratinjau */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">Pratinjau</p>
          <div className="inline-flex rounded-lg border border-[var(--color-border)] p-0.5 text-sm">
            {(['portrait', 'landscape'] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setOrient(o)}
                className={`px-3 py-1 rounded-md font-medium transition cursor-pointer ${
                  orient === o
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-primary)]'
                }`}
              >
                {o === 'portrait' ? 'Potret' : 'Lanskap'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-center bg-[var(--color-surface)] rounded-xl p-3">
          <canvas
            ref={canvasRef}
            className="max-h-[62vh] w-auto max-w-full rounded-lg border border-[var(--color-border)] shadow-sm"
          />
        </div>
      </Card>

      <Card className="p-6">
        <form onSubmit={onSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Teks utama (mis. nama instansi)">
              <input className={inputClass} value={cfg.text} onChange={(e) => set('text', e.target.value)} />
            </Field>
            <Field label="Baris kedua (opsional)">
              <input className={inputClass} value={cfg.subtext ?? ''} onChange={(e) => set('subtext', e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Toggle boxed label="Tampilkan logo" checked={cfg.show_logo} onChange={(v) => set('show_logo', v)} />
            <Toggle boxed label="Stempel tanggal & jam" checked={cfg.show_datetime} onChange={(v) => set('show_datetime', v)} />
            <Toggle boxed label="Stempel lokasi/GPS" checked={cfg.show_location} onChange={(v) => set('show_location', v)} />
            <Toggle boxed label="Tampilkan nama acara" checked={cfg.show_event} onChange={(v) => set('show_event', v)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Posisi">
              <select className={inputClass} value={cfg.position} onChange={(e) => set('position', e.target.value as WatermarkPosition)}>
                {POSITIONS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Ukuran">
              <select className={inputClass} value={cfg.size} onChange={(e) => set('size', e.target.value as WatermarkSize)}>
                {SIZES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Warna teks">
              <input type="color" className={`${inputClass} h-10 p-1`} value={cfg.color} onChange={(e) => set('color', e.target.value)} />
            </Field>
            <Field label={`Transparansi latar (${Math.round(cfg.bg_opacity * 100)}%)`}>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={cfg.bg_opacity}
                onChange={(e) => set('bg_opacity', Number(e.target.value))}
                className="w-full accent-[var(--color-primary)]"
              />
            </Field>
          </div>

          <SaveBar
            saving={doc.saving}
            dirty={doc.dirty}
            loadFailed={doc.loadFailed}
            onReload={doc.reload}
            label="Simpan Template"
          />
        </form>
      </Card>
    </div>
  );
}

