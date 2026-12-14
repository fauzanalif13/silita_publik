import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { cropToJpegBlob } from '../lib/imageOutput';

/** Ukuran kotak crop yang pas di layar (responsif, aman untuk mobile). */
function pickBoxWidth(): number {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 360;
  return Math.round(Math.min(360, Math.max(220, vw - 96)));
}

interface ImageCropperProps {
  /** Object URL gambar sumber. */
  src: string;
  /** Rasio lebar/tinggi area crop, mis. 3/4 untuk potret, 16/9 untuk lanskap. */
  aspect?: number;
  busy?: boolean;
  onCancel: () => void;
  onCropped: (blob: Blob) => void;
}

/**
 * Pemotong & pengatur posisi gambar generik: geser (drag) untuk memposisikan,
 * slider untuk memperbesar. Rasio kotak crop bisa diatur sesuai kebutuhan
 * (potret untuk foto struktur organisasi, lanskap untuk berita/hero beranda).
 * Diadaptasi dari cropper foto profil di pelayanan.tamalanreakec, digeneralisasi
 * untuk rasio non-1:1 dan dipakai bersama oleh ImageUploadField.
 */
export default function ImageCropper({ src, aspect = 1, busy = false, onCancel, onCropped }: ImageCropperProps) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const imgRef = useRef<HTMLImageElement>(null);
  const [boxW] = useState(pickBoxWidth);
  const boxH = Math.round(boxW / aspect);
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [scale, setScale] = useState(1);
  const [baseScale, setBaseScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const zoom = baseScale > 0 ? scale / baseScale : 1;

  /** Jepit offset agar gambar selalu menutupi kotak crop. */
  function clamp(x: number, y: number, s: number) {
    return {
      x: Math.min(0, Math.max(boxW - nat.w * s, x)),
      y: Math.min(0, Math.max(boxH - nat.h * s, y)),
    };
  }

  function onLoad() {
    const el = imgRef.current;
    if (!el) return;
    const w = el.naturalWidth;
    const h = el.naturalHeight;
    const base = Math.max(boxW / w, boxH / h); // skala "cover"
    setNat({ w, h });
    setBaseScale(base);
    setScale(base);
    setOffset({ x: (boxW - w * base) / 2, y: (boxH - h * base) / 2 });
  }

  function onZoom(nextZoom: number) {
    const s = baseScale * nextZoom;
    const cx = boxW / 2;
    const cy = boxH / 2;
    const px = (cx - offset.x) / scale;
    const py = (cy - offset.y) / scale;
    setScale(s);
    setOffset(clamp(cx - px * s, cy - py * s, s));
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    setOffset(clamp(drag.current.ox + dx, drag.current.oy + dy, scale));
  }
  function onPointerUp() {
    drag.current = null;
  }

  async function confirm() {
    const el = imgRef.current;
    if (!el) return;
    try {
      // Ukuran keluaran, batas byte, dan lantai resolusi hidup di lib/imageOutput
      // agar identik dengan pemotongan otomatis pada unggah massal.
      onCropped(
        await cropToJpegBlob(
          el,
          -offset.x / scale,
          -offset.y / scale,
          boxW / scale,
          boxH / scale,
          aspect,
        ),
      );
    } catch {
      /* kompresi gagal — biarkan pemanggil menampilkan galat unggah */
    }
  }

  return (
    <div className="fixed inset-0 z-[92] flex items-center justify-center bg-black/60 p-4" onClick={busy ? undefined : onCancel}>
      <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-[var(--color-background)] p-5 shadow-xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-1 text-lg font-black text-[var(--color-primary)]">Atur Gambar</h3>
        <p className="mb-4 text-xs text-[var(--color-text-secondary)]">Geser untuk memposisikan, gunakan slider untuk memperbesar.</p>

        <div className="mx-auto touch-none select-none" style={{ width: boxW, height: boxH }}>
          <div
            className="relative overflow-hidden rounded-2xl bg-[var(--color-surface-alt)]"
            style={{ width: boxW, height: boxH, cursor: 'grab' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <img
              ref={imgRef}
              src={src}
              onLoad={onLoad}
              draggable={false}
              alt="Pratinjau gambar"
              style={{
                position: 'absolute',
                left: offset.x,
                top: offset.y,
                width: nat.w * scale,
                height: nat.h * scale,
                maxWidth: 'none',
              }}
            />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <span className="text-xs font-semibold text-[var(--color-text-secondary)]">Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => onZoom(Number(e.target.value))}
            className="flex-1 accent-[var(--color-primary)]"
          />
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-text-secondary)] disabled:opacity-60 cursor-pointer">
            Batal
          </button>
          <button type="button" onClick={confirm} disabled={busy || nat.w === 0} className="rounded-xl bg-[var(--color-primary)] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--color-primary-dark)] disabled:opacity-60 cursor-pointer">
            {busy ? 'Mengunggah…' : 'Gunakan Gambar'}
          </button>
        </div>
      </div>
    </div>
  );
}
