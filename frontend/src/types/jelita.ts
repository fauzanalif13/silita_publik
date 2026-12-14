// Tipe Asisten JELITA — bot WhatsApp layanan publik (pengganti n8n).

import type { WAStatus } from './asisten';

export type JelitaMode = 'kb' | 'hibrida' | 'ai';
export type JelitaChatMode = 'bot' | 'petugas';

export interface JelitaSetting {
  aktif: boolean;
  mode: JelitaMode;
  nama_bot: string;
  panggilan: string;
  website: string;
  portal: string;
  email: string;
  instagram: string;
  alamat_kantor: string;
  peta_kantor: string;
  jam_layanan_teks: string;
  jam_buka: string; // JSON {"1":["08.00","16.00"], …}
  menu_berlaku_menit: number;
  tawaran_petugas_menit: number;
  sapa_ulang_setelah_jam: number;
  batas_pesan_per_menit: number;
  jeda_info_media_menit: number;
  login_wa_aktif: boolean;
  ai_provider: string;
  ai_model: string;
  ai_base_url: string;
  ai_temperature: number;
  updated_at: string;
}

export interface JelitaPengaturan {
  namaBot: string;
  panggilan: string;
  website: string;
  portal: string;
  email: string;
  instagram: string;
  alamatKantor: string;
  petaKantor: string;
  jamBuka: Record<string, string[]>;
  jamLayananTeks: string;
  menuBerlakuMenit: number;
  tawaranPetugasMenit: number;
  sapaUlangSetelahJam: number;
  batasPesanPerMenit: number;
  jedaInfoMediaMenit: number;
}

export interface JelitaTopic {
  judul: string;
  kataKunci: string[];
  jawaban: string;
  terkait?: string[];
  perluVerifikasi?: boolean;
  aktif?: boolean;
}

export interface JelitaMenuChoice {
  label?: string;
  ke: string;
}

export interface JelitaMenu {
  judul: string;
  pembuka?: string;
  pilihan: Array<string | JelitaMenuChoice>;
  kataKunci?: string[];
  aktif?: boolean;
}

export interface JelitaKelurahan {
  slug: string;
  nama: string;
  lurah: string;
  alamat: string;
  kodePos?: string;
  peta?: string;
  deskripsi: string;
  kataKunci?: string[];
}

export interface JelitaKB {
  PENGATURAN: JelitaPengaturan;
  MENU: Record<string, JelitaMenu>;
  KELURAHAN: JelitaKelurahan[];
  TOPIK: Record<string, JelitaTopic>;
  KATA: Record<string, string[]>;
  SINONIM: Record<string, string>;
  TEKS: Record<string, string | string[]>;
}

export interface JelitaProvider {
  id: string;
  label: string;
  kind: 'gemini' | 'anthropic' | 'openai';
  base?: string;
  model: string;
  models: string[] | null;
  needsBase?: boolean;
  keyUrl?: string;
}

export interface JelitaAIStatus {
  provider: string;
  model: string;
  base_url: string;
  temperature: number;
  has_key: boolean;
  ready: boolean;
  providers: JelitaProvider[];
  key_hint?: string;
  active?: string;
  error?: string;
}

export interface JelitaStats {
  masuk: number;
  keluar: number;
  otomatis: number;
  ai: number;
  petugas: number;
  chat_hari_ini: number;
  butuh_petugas: number;
  total_chat: number;
}

export interface JelitaChatSummary {
  chat_id: string;
  phone: string;
  push_name: string;
  mode: JelitaChatMode;
  last_intent: string;
  last_message: string;
  last_message_at: string;
  masuk: number;
  keluar: number;
  butuh_petugas: boolean;
}

export interface JelitaChat {
  id: number;
  chat_id: string;
  phone: string;
  push_name: string;
  mode: JelitaChatMode;
  last_intent: string;
  last_message: string;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface JelitaMessage {
  id: number;
  chat_id: string;
  wa_id: string;
  direction: 'in' | 'out';
  text: string;
  intent: string;
  action: string;
  sumber: 'kb' | 'ai' | 'petugas' | 'sistem';
  model?: string;
  error?: string;
  created_at: string;
}

export interface JelitaLog {
  id: number;
  waktu: string;
  jenis: string;
  status: 'ok' | 'gagal' | 'info';
  ringkasan: string;
}

export interface JelitaOverview {
  setting: JelitaSetting;
  pengaturan: JelitaPengaturan;
  stats: JelitaStats;
  chats: JelitaChatSummary[];
  log: JelitaLog[];
  wa: { enabled: boolean; status?: WAStatus; error?: string };
  ai: JelitaAIStatus;
  login_wa: { enabled: boolean; catatan: string };
  kb: { topik: number; menu: number; kelurahan: number; versi: string };
}

export interface JelitaSimState {
  choices?: string[];
  choicesTitle?: string;
  choicesAt?: number;
  offerAdminAt?: number;
  hits?: number[];
  unknownStreak?: number;
  mediaNoticeAt?: number;
  lastSeenAt?: number;
  lastIntent?: string;
}

export interface JelitaResult {
  action: 'balas' | 'teruskan_admin' | 'aktifkan_bot' | 'diam';
  intent: string;
  bubbles: string[];
  debug: {
    teks_normal: string;
    tanpa_sapaan: string;
    mode_petugas: boolean;
    kantor_buka: boolean;
    kandidat_topik?: Array<{ ke: string; judul: string; skor: number }>;
  };
}

export interface JelitaTopicPayload {
  slug?: string;
  judul: string;
  kata_kunci: string[];
  jawaban: string;
  terkait: string[];
  aktif?: boolean;
}

export interface JelitaConfigPayload {
  aktif?: boolean;
  mode?: JelitaMode;
  nama_bot?: string;
  panggilan?: string;
  website?: string;
  portal?: string;
  email?: string;
  instagram?: string;
  alamat_kantor?: string;
  peta_kantor?: string;
  jam_layanan_teks?: string;
  jam_buka?: Record<string, string[]>;
  menu_berlaku_menit?: number;
  tawaran_petugas_menit?: number;
  sapa_ulang_setelah_jam?: number;
  batas_pesan_per_menit?: number;
  jeda_info_media_menit?: number;
  login_wa_aktif?: boolean;
}
