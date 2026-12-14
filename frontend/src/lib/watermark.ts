// ============================================================================
// Util watermark foto Absensi Acara Kegiatan.
// Menggambar panel watermark (teks instansi, nama acara, stempel tanggal/jam
// WITA, dan lokasi/koordinat) di atas foto menggunakan Canvas 2D. Dipakai
// bersama oleh halaman "Atur Watermark" (pratinjau) & "Absensi" (hasil kamera)
// agar konsisten. Murni sisi klien — tidak butuh server.
// ============================================================================

import type { WatermarkSetting, WatermarkPosition } from '../types';

/** Template watermark default (fallback bila Superadmin belum mengatur). */
export const DEFAULT_WATERMARK: WatermarkSetting = {
  text: 'Kecamatan Tamalanrea',
  subtext: 'Kota Makassar',
  show_logo: true,
  show_datetime: true,
  show_location: true,
  show_event: true,
  position: 'bottom-left',
  size: 'medium',
  color: '#FFFFFF',
  bg_opacity: 0.45,
};

/** Data dinamis yang distempel saat memotret. */
export interface WatermarkStamp {
  event?: string;
  datetime?: Date;
  latitude?: number;
  longitude?: number;
  locationText?: string;
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** "Senin, 13 Juli 2026 · 09.30 WITA" */
export function formatStampDate(d: Date): string {
  const tgl = `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  const jam = `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
  return `${tgl} · ${jam} WITA`;
}

const SIZE_RATIO: Record<WatermarkSetting['size'], number> = {
  small: 0.022,
  medium: 0.03,
  large: 0.04,
};

/** Susun baris-baris teks watermark dari konfigurasi + data dinamis. */
function buildLines(cfg: WatermarkSetting, stamp: WatermarkStamp): string[] {
  const lines: string[] = [];
  if (cfg.show_event && stamp.event) lines.push(stamp.event);
  if (cfg.text) lines.push(cfg.text);
  if (cfg.subtext) lines.push(cfg.subtext);
  if (cfg.show_datetime && stamp.datetime) lines.push(formatStampDate(stamp.datetime));
  if (cfg.show_location) {
    if (stamp.locationText) lines.push(stamp.locationText);
    if (stamp.latitude != null && stamp.longitude != null) {
      lines.push(`Koordinat: ${stamp.latitude.toFixed(5)}, ${stamp.longitude.toFixed(5)}`);
    }
  }
  return lines;
}

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Path persegi bersudut membulat. */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Hitung posisi anchor panel watermark, dijaga tetap di dalam frame. */
function anchor(pos: WatermarkPosition, W: number, H: number, pw: number, ph: number, margin: number) {
  let left = pos.endsWith('left') ? margin : pos.endsWith('right') ? W - pw - margin : (W - pw) / 2;
  let top = pos.startsWith('top') ? margin : H - ph - margin;
  left = Math.max(margin, Math.min(left, W - pw - margin));
  top = Math.max(margin, Math.min(top, H - ph - margin));
  return { left, top };
}

/** Ukur metrik panel pada ukuran font tertentu. */
function measure(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  fontSize: number,
  hasLogo: boolean,
  base: number,
) {
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  const textW = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
  const lineHeight = Math.round(fontSize * 1.32);
  const pad = Math.round(fontSize * 0.7);
  const gap = Math.round(fontSize * 0.55);
  const logoSize = hasLogo ? Math.min(lineHeight * Math.min(3, Math.max(2, lines.length)), base * 0.18) : 0;
  const contentH = Math.max(logoSize, lines.length * lineHeight);
  const pw = pad * 2 + (logoSize ? logoSize + gap : 0) + textW;
  const ph = pad * 2 + contentH;
  return { textW, lineHeight, pad, gap, logoSize, pw, ph };
}

/**
 * Gambar watermark ke canvas yang SUDAH berisi foto. Ukuran & tata letak
 * DINAMIS terhadap orientasi (portrait/landscape): font diskalakan terhadap sisi
 * terpendek agar konsisten, panel otomatis menyusut bila melebihi lebar frame,
 * dan teks diberi bayangan tipis agar selalu terbaca. `logo` opsional.
 */
export function drawWatermark(
  canvas: HTMLCanvasElement,
  cfg: WatermarkSetting,
  stamp: WatermarkStamp,
  logo?: HTMLImageElement | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const lines = buildLines(cfg, stamp);
  const hasLogo = !!(cfg.show_logo && logo);
  if (lines.length === 0 && !hasLogo) return;

  // Basis ukuran = sisi terpendek → watermark proporsional di portrait & landscape.
  const base = Math.min(W, H);
  const margin = Math.round(base * 0.03);
  const maxPanelW = W - margin * 2;

  ctx.textBaseline = 'top';
  let fontSize = Math.max(13, Math.round(base * SIZE_RATIO[cfg.size]));
  let m = measure(ctx, lines, fontSize, hasLogo, base);

  // Susutkan font bila panel melebihi lebar frame agar selalu muat & terlihat.
  if (m.pw > maxPanelW) {
    fontSize = Math.max(11, Math.floor(fontSize * (maxPanelW / m.pw)));
    m = measure(ctx, lines, fontSize, hasLogo, base);
  }

  const { pw, ph, pad, gap, lineHeight, logoSize } = m;
  const { left, top } = anchor(cfg.position, W, H, pw, ph, margin);

  // Panel latar semi-transparan.
  ctx.fillStyle = `rgba(15, 23, 42, ${clamp01(cfg.bg_opacity)})`;
  roundRectPath(ctx, left, top, pw, ph, Math.round(fontSize * 0.45));
  ctx.fill();

  // Aksen amber di tepi kiri panel.
  ctx.fillStyle = '#F5A623';
  ctx.fillRect(left, top, Math.max(3, Math.round(fontSize * 0.14)), ph);

  let textLeft = left + pad;
  if (logoSize && logo) {
    try {
      ctx.drawImage(logo, left + pad, top + (ph - logoSize) / 2, logoSize, logoSize);
    } catch {
      /* logo gagal digambar — abaikan */
    }
    textLeft += logoSize + gap;
  }

  // Teks dengan bayangan tipis agar tetap terbaca di latar terang.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.max(2, Math.round(fontSize * 0.18));
  ctx.shadowOffsetY = Math.max(1, Math.round(fontSize * 0.04));
  ctx.fillStyle = cfg.color || '#FFFFFF';
  const textTop = top + (ph - lines.length * lineHeight) / 2;
  lines.forEach((l, i) => {
    ctx.font =
      i === 0 && cfg.show_event && stamp.event
        ? `800 ${fontSize}px ${FONT_STACK}`
        : `600 ${Math.round(fontSize * 0.92)}px ${FONT_STACK}`;
    ctx.fillText(l, textLeft, textTop + i * lineHeight);
  });
  ctx.restore();
}

/** Muat logo Kecamatan sebagai HTMLImageElement (untuk digambar ke canvas). */
export function loadLogo(src = '/logo-kct.svg'): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
