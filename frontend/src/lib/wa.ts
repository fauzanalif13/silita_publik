// ============================================================================
// Util WhatsApp — menyusun pesan eviden hadir & membuka WhatsApp. Target nomor
// opsional: bila kosong, WhatsApp terbuka dan pengguna memilih kontak sendiri
// (kirim ke siapa saja secara manual). Modular, dipakai lintas halaman.
// ============================================================================

import type { Attendance } from '../types';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** "Senin, 13 Juli 2026 · 09.30" dari ISO. */
function longDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const tgl = `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  const jam = `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
  return `${tgl} pukul ${jam} WITA`;
}

/** Susun pesan WhatsApp eviden hadir dari sebuah catatan. */
export function evidenWaMessage(a: Attendance): string {
  const when = longDateTime(a.taken_at || a.created_at);
  let m = 'Tabe Bapak/Ibu, izin mengirimkan eviden kehadiran saya';
  m += ` pada kegiatan *${a.event_name}*`;
  if (when) m += ` yang berlangsung ${when}`;
  if (a.location) m += `, di ${a.location}`;
  m += '.';
  m += `\n\nNama: ${a.taken_by_name || a.taken_by}`;
  m += `\nFoto bukti kehadiran: ${a.photo_url}`;
  if (a.latitude != null && a.longitude != null) {
    m += `\nTitik lokasi: https://maps.google.com/?q=${a.latitude},${a.longitude}`;
  }
  m += '\n\nDemikian saya sampaikan, terima kasih.';
  return m;
}

/** Normalisasi nomor Indonesia: 08xx → 628xx, hapus non-digit. */
function normalizePhone(phone: string): string {
  const num = phone.replace(/[^0-9]/g, '');
  if (num.startsWith('0')) return '62' + num.slice(1);
  if (num.startsWith('62')) return num;
  if (num.startsWith('8')) return '62' + num;
  return num;
}

/**
 * Buka WhatsApp dengan pesan. Bila `phone` diisi → langsung ke nomor itu;
 * bila kosong → WhatsApp terbuka dan pengguna memilih kontak tujuan sendiri.
 */
export function openWhatsApp(message: string, phone?: string): void {
  const text = encodeURIComponent(message);
  const num = phone ? normalizePhone(phone) : '';
  const url = num
    ? `https://wa.me/${num}?text=${text}`
    : `https://api.whatsapp.com/send?text=${text}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
