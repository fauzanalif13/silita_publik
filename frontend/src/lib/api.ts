// ============================================================================
// Pembungkus HTTP client SILITA — semua request API lewat sini.
// Token JWT disimpan di localStorage dan otomatis dilampirkan.
// ============================================================================

import type {
  Activity,
  ApiResponse,
  EmployeeKGBRow,
  MyKGBResponse,
  MyKPResponse,
  EmployeeKPRow,
  MyPensiunResponse,
  EmployeePensiunRow,
  Notification,
  NotificationManageItem,
  NotifCategory,
  NotifTargetType,
  Role,
  BankSampahSetting,
  BerandaSetting,
  BirthdayEntry,
  CalendarSuggestion,
  BeritaSetting,
  Comment,
  DashboardStats,
  FooterSetting,
  KelurahanSetting,
  KontakSetting,
  LayananSetting,
  MaklumatSetting,
  KodeEtikSetting,
  SkmSetting,
  PemilahanSampahSetting,
  FaqSetting,
  News,
  OrgMember,
  ProfilSetting,
  ServiceCategory,
  ServiceItem,
  StandarPelayananSetting,
  Surat,
  SuratKategori,
  SuratKategoriPayload,
  SuratParseResult,
  SuratPayload,
  ArsipKlasifikasi,
  ArsipLog,
  ArsipOptions,
  ArsipStatusPayload,
  ArsipSummary,
  ArsipExportJenis,
  AskiAudit,
  AskiAuditPayload,
  AskiBukti,
  AskiBuktiJenis,
  AskiBuktiParse,
  AskiDetail,
  AskiInstrumen,
  AskiJawabanPayload,
  AskiLingkup,
  AskiRekapitulasi,
  AskiStatusButir,
  AskiRekognisiResponse,
  AskiUnit,
  DisposisiOptions,
  User,
  BriefingOverview,
  BriefingMessages,
  PublicCalendarData,
  PublicNomorRow,
  PublicSuratRow,
  PublicSuratMasukRow,
  PublicSuratMasukDetail,
  LetterNumber,
  NomorOptions,
  LeaveType,
  LeaveRequest,
  LeaveBalanceInfo,
  BriefingAnnouncement,
  TaskAssignment,
  StaffOption,
  SupportTicket,
  SupportTicketPayload,
  TicketStatus,
  TicketPriority,
  WatermarkSetting,
  Attendance,
  OfficeDocument,
  OfficeDocumentPayload,
  AsistenConfigPayload,
  AsistenHasilPeriksa,
  AsistenKabar,
  BentukPratinjau,
  AsistenLog,
  AsistenOverview,
  AsistenPenerima,
  LontaraKolom,
  PenerimaPayload,
  WAGroup,
  LontaraTiket,
  WASession,
  WAStatus,
  JelitaAIStatus,
  JelitaChat,
  JelitaChatSummary,
  JelitaConfigPayload,
  JelitaKB,
  JelitaMessage,
  JelitaOverview,
  JelitaResult,
  JelitaSimState,
  JelitaTopicPayload,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';
const TOKEN_KEY = 'silita_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** Error API dengan pesan siap tampil */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  let body: ApiResponse<T>;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(res.status, 'Server tidak merespons dengan benar');
  }

  if (!res.ok) {
    // Sesi berakhir → bersihkan token; halaman terproteksi akan mengarahkan ke login
    if (res.status === 401) setToken(null);
    throw new ApiError(res.status, body.message || 'Terjadi kesalahan');
  }
  return body;
}

const get = <T>(path: string) => apiRequest<T>(path);
const post = <T>(path: string, data?: unknown) =>
  apiRequest<T>(path, { method: 'POST', body: JSON.stringify(data ?? {}) });
const put = <T>(path: string, data?: unknown) =>
  apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(data ?? {}) });
const del = <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' });

/**
 * Unduh berkas biner (mis. .xlsx) dari API yang butuh header Authorization.
 *
 * Tautan <a href> biasa tidak dapat menyertakan token, sehingga berkas diambil
 * lewat fetch lalu disimpan sebagai object URL. Object URL SELALU dibebaskan
 * di blok finally agar tidak membocorkan memori saat unduhan gagal di tengah.
 */
async function downloadFile(path: string, fallbackName: string, errMessage: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    if (res.status === 401) setToken(null);
    throw new ApiError(res.status, errMessage);
  }
  // Hormati nama berkas dari server (Content-Disposition) bila tersedia.
  let filename = fallbackName;
  const disp = res.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disp);
  if (match?.[1]) {
    try {
      filename = decodeURIComponent(match[1]);
    } catch {
      filename = match[1];
    }
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
// Endpoint API — dikelompokkan per fitur (modular)
// ---------------------------------------------------------------------------

export const authApi = {
  login: (username: string, password: string) =>
    post<{ token: string; user: User }>('/auth/login', { username, password }),
  logout: () => post<null>('/auth/logout'),
  me: () => get<{ user: User }>('/auth/me'),
  changePassword: (old_password: string, new_password: string) =>
    put<null>('/auth/password', { old_password, new_password }),
  /**
   * Ubah profil sendiri — nama, foto, email, & data pribadi. Field
   * administratif (NIP, golongan, jabatan, unit) hanya via Manajemen Pengguna.
   */
  /** Login dengan WhatsApp (OTP). */
  waStatus: () => get<{ enabled: boolean }>('/auth/wa/status'),
  waStart: (identifier: string) =>
    post<{ challenge: string; expires_at: string }>('/auth/wa/start', { identifier }),
  waVerify: (challenge: string, code: string) =>
    post<{ token: string; user: User }>('/auth/wa/verify', { challenge, code }),
  updateProfile: (data: {
    name: string;
    photo_url?: string;
    email?: string;
    birth_place?: string;
    birth_date?: string;
    gender?: string;
    religion?: string;
    marital_status?: string;
    education_first?: string;
    education_last?: string;
    address?: string;
    phone?: string;
    mobile?: string;
  }) => put<{ user: User }>('/auth/profile', data),
};

export const dashboardApi = {
  stats: () => get<DashboardStats>('/dashboard/stats'),
};

export const newsApi = {
  list: (
    params: {
      page?: number;
      q?: string;
      category?: string;
      status?: string;
      /** Slug wilayah (lihat NEWS_REGIONS) — menyaring berita per kelurahan/kecamatan. */
      region?: string;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.status) qs.set('status', params.status);
    if (params.region) qs.set('region', params.region);
    return get<News[]>(`/news?${qs.toString()}`);
  },
  getById: (id: number) => get<News>(`/news/${id}`),
  create: (data: Partial<News>) => post<News>('/news', data),
  update: (id: number, data: Partial<News>) => put<News>(`/news/${id}`, data),
  remove: (id: number) => del<null>(`/news/${id}`),
};

export const orgApi = {
  list: () => get<OrgMember[]>('/organization'),
  tree: () => get<OrgMember[]>('/organization/tree'),
  create: (data: Partial<OrgMember>) => post<OrgMember>('/organization', data),
  update: (id: number, data: Partial<OrgMember>) => put<OrgMember>(`/organization/${id}`, data),
  remove: (id: number) => del<null>(`/organization/${id}`),
};

export const servicesApi = {
  list: () => get<ServiceCategory[]>('/services'),
  createCategory: (data: Partial<ServiceCategory>) =>
    post<ServiceCategory>('/services/categories', data),
  updateCategory: (id: number, data: Partial<ServiceCategory>) =>
    put<ServiceCategory>(`/services/categories/${id}`, data),
  removeCategory: (id: number) => del<null>(`/services/categories/${id}`),
  createItem: (data: Partial<ServiceItem>) => post<ServiceItem>('/services/items', data),
  updateItem: (id: number, data: Partial<ServiceItem>) =>
    put<ServiceItem>(`/services/items/${id}`, data),
  removeItem: (id: number) => del<null>(`/services/items/${id}`),
};

/**
 * Bentuk satu dokumen pengaturan sebagaimana dikembalikan API.
 *
 * `updated_at` BUKAN sekadar informasi: nilainya dikirim balik saat menyimpan
 * (query `?since=`) supaya server dapat menolak penyimpanan yang akan menimpa
 * suntingan admin lain. Lihat `useSettingDoc`.
 */
export interface SettingEnvelope<T> {
  key: string;
  value: T;
  updated_at: string;
}

const getSetting = <T>(key: string) => get<SettingEnvelope<T>>(`/settings/${key}`);

const saveSetting = <T>(key: string, value: T, since?: string) =>
  put<SettingEnvelope<T>>(
    `/settings/${key}${since ? `?since=${encodeURIComponent(since)}` : ''}`,
    value,
  );

/**
 * Pengaturan konten situs. Setiap kunci adalah SATU dokumen JSON utuh —
 * menyimpan berarti menimpa seluruh isinya, itulah sebabnya semua fungsi
 * `save*` menerima parameter `since` opsional untuk deteksi bentrok.
 */
export const settingsApi = {
  getKontak: () => getSetting<KontakSetting>('kontak'),
  saveKontak: (value: KontakSetting, since?: string) => saveSetting('kontak', value, since),
  getProfil: () => getSetting<ProfilSetting>('profil'),
  saveProfil: (value: ProfilSetting, since?: string) => saveSetting('profil', value, since),
  getBeranda: () => getSetting<BerandaSetting>('beranda'),
  saveBeranda: (value: BerandaSetting, since?: string) => saveSetting('beranda', value, since),
  getFooter: () => getSetting<FooterSetting>('footer'),
  saveFooter: (value: FooterSetting, since?: string) => saveSetting('footer', value, since),
  getKelurahan: () => getSetting<KelurahanSetting>('kelurahan'),
  saveKelurahan: (value: KelurahanSetting, since?: string) =>
    saveSetting('kelurahan', value, since),
  getBerita: () => getSetting<BeritaSetting>('berita'),
  saveBerita: (value: BeritaSetting, since?: string) => saveSetting('berita', value, since),
  getLayanan: () => getSetting<LayananSetting>('layanan'),
  saveLayanan: (value: LayananSetting, since?: string) => saveSetting('layanan', value, since),
  getStandarPelayanan: () => getSetting<StandarPelayananSetting>('standar_pelayanan'),
  saveStandarPelayanan: (value: StandarPelayananSetting, since?: string) =>
    saveSetting('standar_pelayanan', value, since),
  getMaklumat: () => getSetting<MaklumatSetting>('maklumat'),
  saveMaklumat: (value: MaklumatSetting, since?: string) => saveSetting('maklumat', value, since),
  /** Kode Etik Pelayanan ASN — tampil di halaman Layanan website publik. */
  getKodeEtik: () => getSetting<KodeEtikSetting>('kode_etik'),
  saveKodeEtik: (value: KodeEtikSetting, since?: string) =>
    saveSetting('kode_etik', value, since),
  /** Laporan Survei Kepuasan Masyarakat — tampil di halaman Berita website publik. */
  getSkm: () => getSetting<SkmSetting>('skm'),
  saveSkm: (value: SkmSetting, since?: string) => saveSetting('skm', value, since),
  /** Panduan Gerakan Pemilahan Sampah — tampil di halaman Berita website publik. */
  getPemilahanSampah: () => getSetting<PemilahanSampahSetting>('pemilahan_sampah'),
  savePemilahanSampah: (value: PemilahanSampahSetting, since?: string) =>
    saveSetting('pemilahan_sampah', value, since),
  /**
   * Direktori Bank Sampah Unit — dokumen tersendiri, terpisah dari
   * `pemilahan_sampah`, agar penyuntingan direktori tidak menimpa panduannya.
   */
  getBankSampah: () => getSetting<BankSampahSetting>('bank_sampah'),
  saveBankSampah: (value: BankSampahSetting, since?: string) =>
    saveSetting('bank_sampah', value, since),
  /** Tanya Jawab (FAQ) — tampil di halaman /faq website publik. */
  getFaq: () => getSetting<FaqSetting>('faq'),
  saveFaq: (value: FaqSetting, since?: string) => saveSetting('faq', value, since),
  /**
   * Baca template watermark. Endpoint terpisah dari `/settings/watermark`
   * karena boleh dibaca SEMUA pengguna yang login (untuk diterapkan saat
   * memotret), sedangkan menyimpannya khusus Superadmin.
   */
  getWatermark: () => get<SettingEnvelope<WatermarkSetting>>('/watermark'),
  saveWatermark: (value: WatermarkSetting, since?: string) =>
    saveSetting('watermark', value, since),
};

export const absensiApi = {
  /** Riwayat absensi; Superadmin & Admin Kepegawaian melihat semua, lainnya milik sendiri. */
  list: (event?: string) =>
    get<Attendance[]>(`/absensi${event ? `?event=${encodeURIComponent(event)}` : ''}`),
  create: (data: Partial<Attendance>) => post<Attendance>('/absensi', data),
  remove: (id: number) => del<null>(`/absensi/${id}`),
  /** Konfirmasi eviden (dibaca & valid) + tautkan kehadiran ke kegiatan kalender. */
  review: (id: number, data: { activity_id?: number; confirmed_event?: string }) =>
    post<Attendance>(`/absensi/${id}/review`, data),
};

export const dokumenApi = {
  /** Dokumen kantor yang boleh dilihat pengguna; opsional filter kategori. */
  list: (category?: string) =>
    get<OfficeDocument[]>(`/dokumen-kantor${category ? `?category=${category}` : ''}`),
  get: (id: number) => get<OfficeDocument>(`/dokumen-kantor/${id}`),
  create: (data: OfficeDocumentPayload) => post<OfficeDocument>('/dokumen-kantor', data),
  update: (id: number, data: OfficeDocumentPayload) => put<OfficeDocument>(`/dokumen-kantor/${id}`, data),
  addVersion: (id: number, data: { file_url: string; file_name?: string; note?: string }) =>
    post<OfficeDocument>(`/dokumen-kantor/${id}/versi`, data),
  remove: (id: number) => del<null>(`/dokumen-kantor/${id}`),
};

export const activityApi = {
  /** Daftar kegiatan; opsional filter rentang tanggal ISO (from/to). */
  list: (params: { from?: string; to?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    const query = qs.toString();
    return get<Activity[]>(`/activities${query ? `?${query}` : ''}`);
  },
  create: (data: Partial<Activity>) => post<Activity>('/activities', data),
  update: (id: number, data: Partial<Activity>) => put<Activity>(`/activities/${id}`, data),
  remove: (id: number) => del<null>(`/activities/${id}`),
  /** Ulang tahun pegawai pada bulan tertentu (1-12) — untuk summary bulan. */
  birthdays: (month: number) => get<BirthdayEntry[]>(`/activities/birthdays?month=${month}`),
  /** Kirim usulan agenda (semua pengguna). */
  createSuggestion: (data: Partial<CalendarSuggestion>) =>
    post<CalendarSuggestion>('/activities/suggestions', data),
  /** Daftar saran (khusus Superadmin & Admin Surat). */
  listSuggestions: (status?: string) =>
    get<CalendarSuggestion[]>(`/activities/suggestions${status ? `?status=${status}` : ''}`),
  updateSuggestion: (id: number, status: string) =>
    put<CalendarSuggestion>(`/activities/suggestions/${id}`, { status }),
  removeSuggestion: (id: number) => del<null>(`/activities/suggestions/${id}`),
};

export const commentsApi = {
  /** Daftar komentar warga; opsional filter per slug berita. */
  list: (slug?: string) => get<Comment[]>(`/comments${slug ? `?slug=${encodeURIComponent(slug)}` : ''}`),
  /** Balas komentar → memicu email notifikasi ke pengirim. */
  reply: (id: number, reply: string) => put<Comment>(`/comments/${id}/reply`, { reply }),
  remove: (id: number) => del<null>(`/comments/${id}`),
};

/** Kategori folder unggahan — dipetakan ke subfolder di server. */
export type UploadCategory = 'organization' | 'news' | 'beranda' | 'profile' | 'document' | 'misc';

/** Jumlah percobaan ulang saat server membalas 429 (kuota rate limit habis). */
const UPLOAD_MAX_RETRY = 3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sekali percobaan unggah. Mengembalikan URL, atau melempar ApiError. */
async function uploadOnce(file: File, category: UploadCategory): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);

  const token = getToken();
  const res = await fetch(`${API_BASE}/uploads`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  let body: ApiResponse<{ url: string }>;
  try {
    body = (await res.json()) as ApiResponse<{ url: string }>;
  } catch {
    // Respons bukan JSON — biasanya berkas terlalu besar (ditolak proxy
    // sebelum sampai ke server) atau koneksi terputus.
    const hint = res.status === 413 ? ' Ukuran gambar maksimal 5 MB.' : '';
    throw new ApiError(res.status, `Gagal mengunggah gambar.${hint} Coba lagi.`);
  }
  if (!res.ok || !body.data) {
    throw new ApiError(res.status, body.message || 'Gagal mengunggah gambar');
  }
  return body.data.url;
}

export const uploadApi = {
  /**
   * Unggah satu berkas gambar (multipart) — mengembalikan URL absolut siap pakai.
   *
   * Mengunggah beberapa gambar beruntun (mis. galeri berita 5 gambar) bisa
   * menyentuh kuota rate limit server dan dibalas 429. Alih-alih menampilkan
   * error ke admin, percobaan diulang otomatis dengan jeda menaik — persis
   * yang selama ini dilakukan admin secara manual ("tunggu sebentar lalu
   * coba lagi").
   */
  upload: async (file: File, category: UploadCategory = 'misc'): Promise<string> => {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= UPLOAD_MAX_RETRY; attempt++) {
      try {
        return await uploadOnce(file, category);
      } catch (err) {
        lastErr = err;
        const retriable = err instanceof ApiError && (err.status === 429 || err.status >= 500);
        if (!retriable || attempt === UPLOAD_MAX_RETRY) break;
        // 1,5s → 3s → 6s. Cukup untuk mengisi ulang token bucket server.
        await sleep(1500 * 2 ** attempt);
      }
    }
    throw lastErr;
  },
};

// ---------------------------------------------------------------------------
// Persuratan (Admin Surat)
// ---------------------------------------------------------------------------

export const suratApi = {
  /** Unggah PDF surat lalu baca isinya (rekognisi tanpa AI). Tidak menyimpan. */
  parse: async (file: File): Promise<SuratParseResult> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = getToken();
    const res = await fetch(`${API_BASE}/surat-parse`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    let body: ApiResponse<SuratParseResult>;
    try {
      body = (await res.json()) as ApiResponse<SuratParseResult>;
    } catch {
      const hint = res.status === 413 ? ' Ukuran berkas maksimal 25 MB.' : '';
      throw new ApiError(res.status, `Gagal membaca surat.${hint} Coba lagi.`);
    }
    if (!res.ok || !body.data) {
      throw new ApiError(res.status, body.message || 'Gagal membaca surat');
    }
    return body.data;
  },

  /** Unggah lampiran PDF TANPA rekognisi (untuk registrasi manual). */
  uploadOnly: async (file: File): Promise<{ file_url: string; file_name: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = getToken();
    const res = await fetch(`${API_BASE}/surat-upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    let body: ApiResponse<{ file_url: string; file_name: string }>;
    try {
      body = (await res.json()) as ApiResponse<{ file_url: string; file_name: string }>;
    } catch {
      const hint = res.status === 413 ? ' Ukuran berkas maksimal 25 MB.' : '';
      throw new ApiError(res.status, `Gagal mengunggah berkas.${hint} Coba lagi.`);
    }
    if (!res.ok || !body.data) {
      throw new ApiError(res.status, body.message || 'Gagal mengunggah berkas');
    }
    return body.data;
  },

  /** Daftar surat (server-side: pencarian, filter kategori/jenis/tanggal, paginasi). */
  list: (params: { q?: string; kategori?: number; jenis?: string; date_from?: string; date_to?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.kategori) qs.set('kategori', String(params.kategori));
    if (params.jenis) qs.set('jenis', params.jenis);
    if (params.date_from) qs.set('date_from', params.date_from);
    if (params.date_to) qs.set('date_to', params.date_to);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return get<Surat[]>(`/surat${query ? `?${query}` : ''}`);
  },
  get: (id: number) => get<Surat>(`/surat/${id}`),
  create: (data: SuratPayload) => post<Surat>('/surat', data),
  update: (id: number, data: SuratPayload) => put<Surat>(`/surat/${id}`, data),
  remove: (id: number) => del<null>(`/surat/${id}`),

  /** Pohon unit kerja → seksi → staf untuk dropdown disposisi. */
  disposisiOptions: () => get<DisposisiOptions>('/surat-disposisi-options'),

  // Kategori + kamus kata kunci
  listKategori: () => get<SuratKategori[]>('/surat-kategori'),
  /** Kategori usulan menunggu ACC (khusus superadmin). */
  listKategoriPending: () => get<SuratKategori[]>('/surat-kategori-pending'),
  approveKategori: (id: number) => post<SuratKategori>(`/surat-kategori/${id}/approve`),
  createKategori: (data: SuratKategoriPayload) =>
    post<SuratKategori>('/surat-kategori', data),
  updateKategori: (id: number, data: SuratKategoriPayload) =>
    put<SuratKategori>(`/surat-kategori/${id}`, data),
  removeKategori: (id: number) => del<null>(`/surat-kategori/${id}`),
  /** Unduh Daftar Buku Surat (.xlsx) sesuai filter aktif. */
  exportXlsx: (params: { q?: string; kategori?: number | ''; jenis?: string; date_from?: string; date_to?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.kategori) qs.set('kategori', String(params.kategori));
    if (params.jenis) qs.set('jenis', params.jenis);
    if (params.date_from) qs.set('date_from', params.date_from);
    if (params.date_to) qs.set('date_to', params.date_to);
    const query = qs.toString();
    return downloadFile(
      `/surat-export${query ? `?${query}` : ''}`,
      'daftar-buku-surat.xlsx',
      'Gagal mengunduh daftar surat',
    );
  },
};


// ---------------------------------------------------------------------------
// Kearsipan (daur hidup arsip dinamis & penyusutan)
// ---------------------------------------------------------------------------

export const arsipApi = {
  /** Daftar arsip per status daur hidup (filter kode/tanggal, sort asc/desc). */
  list: (params: { status?: string; q?: string; kode?: string; jenis?: string; date_from?: string; date_to?: string; sort?: 'asc' | 'desc'; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.q) qs.set('q', params.q);
    if (params.kode) qs.set('kode', params.kode);
    if (params.jenis) qs.set('jenis', params.jenis);
    if (params.date_from) qs.set('date_from', params.date_from);
    if (params.date_to) qs.set('date_to', params.date_to);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return get<Surat[]>(`/arsip${query ? `?${query}` : ''}`);
  },
  /** Hapus BERKAS arsip yang telah dimusnahkan (metadata tetap tersimpan). */
  removeFile: (id: number) => del<null>(`/arsip/${id}/file`),
  summary: () => get<ArsipSummary>('/arsip-summary'),
  due: (jenis: 'aktif' | 'inaktif') => get<Surat[]>(`/arsip-due?jenis=${jenis}`),
  options: () => get<ArsipOptions>('/arsip-options'),
  setStatus: (id: number, data: ArsipStatusPayload) => post<Surat>(`/arsip/${id}/status`, data),
  setStatusBatch: (data: ArsipStatusPayload) =>
    post<{ berhasil: number; gagal: string[] }>('/arsip-status-batch', data),
  log: (id: number) => get<ArsipLog[]>(`/arsip/${id}/log`),

  /** Kode klasifikasi arsip (SE 2026) — pencarian server-side. */
  listKlasifikasi: (params: { q?: string; parent?: string; level?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.parent) qs.set('parent', params.parent);
    if (params.level) qs.set('level', String(params.level));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return get<ArsipKlasifikasi[]>(`/arsip-klasifikasi${query ? `?${query}` : ''}`);
  },
  createKlasifikasi: (data: { kode: string; label: string }) =>
    post<ArsipKlasifikasi>('/arsip-klasifikasi', data),
  removeKlasifikasi: (id: number) => del<null>(`/arsip-klasifikasi/${id}`),

  /** Unduh daftar arsip baku (.xlsx) sesuai format lampiran resmi. */
  exportXlsx: (jenis: ArsipExportJenis) =>
    downloadFile(`/arsip-export?jenis=${jenis}`, `daftar-arsip-${jenis}.xlsx`, 'Gagal mengunduh daftar arsip'),
};

// ---------------------------------------------------------------------------
// Audit Kearsipan (ASKI) — Unit Pengolah & Unit Kearsipan
// ---------------------------------------------------------------------------

export const askiApi = {
  /** Instrumen formulir resmi sebuah unit (statis, aman di-cache klien). */
  instrumen: (unit: AskiUnit) =>
    get<{ instrumen: AskiInstrumen; skor_level: number[]; jumlah_butir: number }>(
      `/aski-instrumen?unit=${unit}`,
    ),

  /** Pilihan lingkup: nilai "Unit Pengolah" yang benar-benar dipakai data surat. */
  lingkup: () => get<AskiLingkup>('/aski-lingkup'),

  /** Daftar dokumen audit; opsional disaring unit & tahun pengawasan. */
  list: (params: { unit?: AskiUnit; tahun?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.unit) qs.set('unit', params.unit);
    if (params.tahun) qs.set('tahun', String(params.tahun));
    const query = qs.toString();
    return get<AskiAudit[]>(`/aski${query ? `?${query}` : ''}`);
  },

  /** Dokumen audit lengkap: DATA UMUM, instrumen, jawaban, & rekapitulasi. */
  get: (id: number) => get<AskiDetail>(`/aski/${id}`),
  create: (data: AskiAuditPayload) => post<AskiAudit>('/aski', data),
  update: (id: number, data: AskiAuditPayload) => put<AskiAudit>(`/aski/${id}`, data),
  remove: (id: number) => del<null>(`/aski/${id}`),

  /** Tetapkan audit (kunci jawaban) atau buka kembali menjadi draft. */
  setStatus: (id: number, status: 'draft' | 'final') =>
    post<AskiAudit>(`/aski/${id}/status`, { status }),

  /**
   * Simpan satu atau banyak butir sekaligus. Dikirim sebagai array agar
   * tombol "terapkan semua" tidak memicu puluhan request terpisah.
   */
  simpanJawaban: (id: number, jawaban: AskiJawabanPayload[]) =>
    put<{
      tersimpan: number;
      ditolak: string[];
      rekapitulasi: AskiRekapitulasi;
      keberlakuan: Record<string, AskiStatusButir>;
      audit: AskiAudit;
    }>(`/aski/${id}/jawaban`, { jawaban }),

  /** Hitung saran level dari data persuratan & kearsipan SILITA (tanpa menyimpan). */
  rekognisi: (id: number) => get<AskiRekognisiResponse>(`/aski/${id}/rekognisi`),

  /**
   * Terapkan saran sistem. Bawaan: hanya butir yang BELUM dijawab —
   * penilaian auditor tidak pernah tertimpa tanpa diminta.
   */
  terapkanRekognisi: (id: number, opts: { timpa?: boolean; kode?: string[] } = {}) =>
    post<{
      diterapkan: number;
      rekapitulasi: AskiRekapitulasi;
      keberlakuan: Record<string, AskiStatusButir>;
      audit: AskiAudit;
    }>(`/aski/${id}/rekognisi/terapkan`, opts),

  /**
   * Unggah berkas bukti dukung lalu baca isinya — memakai pipeline rekognisi
   * yang SAMA dengan registrasi surat masuk/keluar.
   */
  parseBukti: async (file: File): Promise<AskiBuktiParse> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = getToken();
    const res = await fetch(`${API_BASE}/aski-bukti-parse`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    let body: ApiResponse<AskiBuktiParse>;
    try {
      body = (await res.json()) as ApiResponse<AskiBuktiParse>;
    } catch {
      const hint = res.status === 413 ? ' Ukuran berkas maksimal 25 MB.' : '';
      throw new ApiError(res.status, `Gagal membaca bukti dukung.${hint} Coba lagi.`);
    }
    if (!res.ok || !body.data) {
      throw new ApiError(res.status, body.message || 'Gagal membaca bukti dukung');
    }
    return body.data;
  },

  /**
   * Lampirkan bukti dukung. Bentuknya bisa berkas unggahan, tautan luar
   * (mis. map Google Drive), atau catatan tertulis tanpa lampiran.
   */
  tambahBukti: (
    id: number,
    data: {
      kode_butir: string;
      jenis?: AskiBuktiJenis;
      file_url?: string;
      file_name?: string;
      tautan?: string;
      keterangan?: string;
      judul?: string;
      nomor?: string;
      perihal?: string;
      tanggal_surat?: string;
      surat_id?: number;
      extract_method?: string;
    },
  ) => post<AskiBukti>(`/aski/${id}/bukti`, data),

  /** Sunting judul/tautan/keterangan bukti tanpa melampirkan ulang. */
  ubahBukti: (
    buktiId: number,
    data: { judul?: string; tautan?: string; keterangan?: string },
  ) => put<AskiBukti>(`/aski-bukti/${buktiId}`, data),

  hapusBukti: (buktiId: number) => del<null>(`/aski-bukti/${buktiId}`),

  /** Unduh laporan audit (.xlsx): Ringkasan, Data Umum, Lembar Kerja, Risalah, Rekapitulasi. */
  exportXlsx: (id: number, namaBerkas = 'laporan-audit-kearsipan.xlsx') =>
    downloadFile(`/aski/${id}/export`, namaBerkas, 'Gagal mengunduh laporan audit'),

  /**
   * Unduh formulir resmi ANRI (FORM ASKI PEMDA UP/UK 2025) yang sudah terisi —
   * berkas yang sama dengan yang dipakai tim kearsipan, lengkap dengan rumus,
   * lembar RHAS, dan rekapitulasinya.
   */
  exportModelLama: (id: number, namaBerkas = 'form-aski-pemda.xlsx') =>
    downloadFile(`/aski/${id}/export-model-lama`, namaBerkas, 'Gagal mengunduh formulir model lama'),
};

// ---------------------------------------------------------------------------
// Kepegawaian (semua pegawai; monitoring khusus Superadmin & Admin Kepegawaian)
// ---------------------------------------------------------------------------

export const kepegawaianApi = {
  /** Data kepegawaian milik sendiri (menu "Kepegawaian"). */
  me: () => get<User>('/kepegawaian/me'),
  /** Jadwal Kenaikan Gaji Berkala milik sendiri. */
  myKGB: () => get<MyKGBResponse>('/kepegawaian/kgb'),
  /** Monitoring KGB seluruh pegawai (admin). Opsional cari nama/NIP. */
  employees: (q?: string) =>
    get<EmployeeKGBRow[]>(`/kepegawaian/employees${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  /** Catat TMT KGB terakhir seorang pegawai sesuai SK (admin). */
  setKGB: (userId: number, kgb_last_tmt: string) =>
    put<EmployeeKGBRow>(`/kepegawaian/employees/${userId}/kgb`, { kgb_last_tmt }),

  /** Perkiraan jadwal Kenaikan Pangkat milik sendiri. */
  myKP: () => get<MyKPResponse>('/kepegawaian/kp'),
  /** Monitoring KP seluruh pegawai (admin). */
  kpEmployees: (q?: string) =>
    get<EmployeeKPRow[]>(`/kepegawaian/kp/employees${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  /** Perhitungan Batas Usia Pensiun milik sendiri. */
  myPensiun: () => get<MyPensiunResponse>('/kepegawaian/pensiun'),
  /** Monitoring pensiun (BUP) seluruh pegawai (admin). */
  pensiunEmployees: (q?: string) =>
    get<EmployeePensiunRow[]>(`/kepegawaian/pensiun/employees${q ? `?q=${encodeURIComponent(q)}` : ''}`),
};

// ---------------------------------------------------------------------------
// Notifikasi internal
// ---------------------------------------------------------------------------

/** Payload buat notifikasi (Superadmin & Admin Kepegawaian). */
export interface NotifPayload {
  title: string;
  body?: string;
  category?: NotifCategory;
  target_type?: NotifTargetType;
  target_role?: Role;
  target_user_ids?: number[];
}

export const notifApi = {
  /**
   * Notifikasi milik pengguna saat ini (dengan status baca).
   * Tanpa parameter → seluruh notifikasi (panel lonceng); dengan page/limit →
   * paginasi untuk halaman "Semua Notifikasi" (response menyertakan total).
   */
  list: (params: { page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return get<Notification[]>(`/notifications${query ? `?${query}` : ''}`);
  },
  /** Jumlah notifikasi belum dibaca — untuk lencana lonceng. */
  unreadCount: () => get<{ count: number }>('/notifications/unread-count'),
  markRead: (id: number) => post<null>(`/notifications/${id}/read`),
  markAllRead: () => post<null>('/notifications/read-all'),
  // --- khusus Superadmin & Admin Kepegawaian ---
  create: (data: NotifPayload) => post<Notification>('/notifications', data),
  manageList: () => get<NotificationManageItem[]>('/notifications/manage'),
  remove: (id: number) => del<null>(`/notifications/${id}`),
};

/** Payload create/update pengguna (termasuk roles & data kepegawaian). */
export type UserPayload = Partial<
  Pick<User, 'username' | 'name' | 'email' | 'position' | 'roles' | 'is_active' | 'profile'>
> & { password?: string };

export const usersApi = {
  /** Daftar pengguna dengan pencarian & filter (server-side). */
  list: (
    params: { q?: string; role?: string; origin?: string; section?: string; status?: string } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.role) qs.set('role', params.role);
    if (params.origin) qs.set('origin', params.origin);
    if (params.section) qs.set('section', params.section);
    if (params.status) qs.set('status', params.status);
    const query = qs.toString();
    return get<User[]>(`/users${query ? `?${query}` : ''}`);
  },
  get: (id: number) => get<User>(`/users/${id}`),
  /** Opsi dropdown filter: origins (asal) & sections (Bagian/Seksi). */
  filters: () => get<{ origins: string[]; sections: string[] }>('/users/filters'),
  create: (data: UserPayload) => post<User>('/users', data),
  update: (id: number, data: UserPayload) => put<User>(`/users/${id}`, data),
  /** Aktifkan/nonaktifkan akun (kosong = toggle). Khusus Superadmin. */
  setActive: (id: number, is_active?: boolean) =>
    post<User>(`/users/${id}/active`, is_active === undefined ? {} : { is_active }),
  /** Reset kata sandi pengguna (kosong = sandi default server, atau acak). */
  resetPassword: (id: number, password?: string) =>
    post<{ password: string }>(`/users/${id}/reset-password`, password ? { password } : {}),
  remove: (id: number) => del<null>(`/users/${id}`),
};

// ---------------------------------------------------------------------------
// Briefing Kegiatan (WhatsApp) & kalender publik
// ---------------------------------------------------------------------------

export const briefingApi = {
  /** Data ringkasan briefing untuk kartu dashboard (semua staf). */
  overview: () => get<BriefingOverview>('/briefing/overview'),
  /** Pesan siap-salin (mingguan, harian, ultah) — role briefing. */
  messages: () => get<BriefingMessages>('/briefing/messages'),
};

export interface PublicSuratQuery {
  q?: string;
  year?: number;
  jenis?: string;
  page?: number;
  limit?: number;
}

/** Susun query string publik (hanya parameter yang terisi). */
function publicQuery(params: PublicSuratQuery): string {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.year) qs.set('year', String(params.year));
  if (params.jenis) qs.set('jenis', params.jenis);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  const query = qs.toString();
  return query ? `?${query}` : '';
}

export const publicApi = {
  /** Kalender publik pekanan/bulanan via token (tanpa login). */
  calendar: (token: string, view: 'week' | 'month' = 'week') =>
    get<PublicCalendarData>(`/public/calendar/${token}?view=${view}`),

  /** Register Surat Keluar publik (tanpa login). */
  suratKeluar: (params: PublicSuratQuery = {}) =>
    get<PublicNomorRow[]>(`/public/surat-keluar${publicQuery(params)}`),

  /** Register Buku Surat (masuk & keluar) publik (tanpa login). */
  bukuSurat: (params: PublicSuratQuery = {}) =>
    get<PublicSuratRow[]>(`/public/buku-surat${publicQuery(params)}`),

  /** Surat masuk terverifikasi untuk halaman publik (tanpa login). */
  suratMasuk: () => get<PublicSuratMasukRow[]>('/public/surat-masuk'),
  suratMasukDetail: (id: number) => get<PublicSuratMasukDetail>(`/public/surat-masuk/${id}`),

  /** Tahun yang tersedia pada kedua register publik. */
  suratYears: () => get<number[]>('/public/surat-years'),
};

// ---------------------------------------------------------------------------
// Buku Nomor Surat
// ---------------------------------------------------------------------------

export interface AmbilNomorPayload {
  klasifikasi_kode?: string;
  klasifikasi_label?: string;
  jenis_naskah?: string;
  sifat?: string;
  hal?: string;
  tujuan?: string;
  unit_pengolah?: string;
  kode_unit?: string;
  keterangan?: string;
  kustom_nomor?: string;
  kategori_id?: number;
  acara?: string;
  media?: string;
  count?: number;
  /** Berkas surat keluar (hasil /surat-parse) — dilampirkan ke arsip. */
  file_url?: string;
  file_name?: string;
  extracted_text?: string;
  extract_method?: string;
}

export const nomorApi = {
  list: (
    params: { year?: number; q?: string; status?: string; source?: string; mine?: boolean; page?: number; limit?: number } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.year) qs.set('year', String(params.year));
    if (params.q) qs.set('q', params.q);
    if (params.status) qs.set('status', params.status);
    if (params.source) qs.set('source', params.source);
    if (params.mine) qs.set('mine', '1');
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return get<LetterNumber[]>(`/nomor-surat${query ? `?${query}` : ''}`);
  },
  get: (id: number) => get<LetterNumber>(`/nomor-surat/${id}`),
  years: () => get<number[]>('/nomor-surat/years'),
  options: () => get<NomorOptions>('/nomor-surat/options'),
  ambil: (data: AmbilNomorPayload) => post<LetterNumber[]>('/nomor-surat/ambil', data),
  manual: (data: Partial<LetterNumber> & { seq?: number; allow_suffix?: boolean; extracted_text?: string; extract_method?: string }) =>
    post<LetterNumber>('/nomor-surat/manual', data),
  update: (id: number, data: Partial<LetterNumber>) => put<LetterNumber>(`/nomor-surat/${id}`, data),
  void: (id: number) => del<null>(`/nomor-surat/${id}`),
  /** Hapus PERMANEN nomor + arsip turunannya (pemilik / superadmin). */
  deletePermanent: (id: number) => del<null>(`/nomor-surat/${id}/permanen`),
  /** Cek nomor urut: bila sudah terpakai, kembalikan sisipan berikutnya (a…z, aa…). */
  nextSuffix: (year: number, seq: number) =>
    get<{ exists: boolean; suffix: string }>(`/nomor-surat/next-suffix?year=${year}&seq=${seq}`),

  /** Unduh Buku Surat Keluar (.xlsx) sesuai filter aktif. */
  exportXlsx: (params: { year?: number; q?: string; status?: string; source?: string; mine?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.year) qs.set('year', String(params.year));
    if (params.q) qs.set('q', params.q);
    if (params.status) qs.set('status', params.status);
    if (params.source) qs.set('source', params.source);
    if (params.mine) qs.set('mine', '1');
    const query = qs.toString();
    return downloadFile(
      `/nomor-surat-export${query ? `?${query}` : ''}`,
      'buku-surat-keluar.xlsx',
      'Gagal mengunduh Buku Surat Keluar',
    );
  },
};

// ---------------------------------------------------------------------------
// Cuti (Leave)
// ---------------------------------------------------------------------------

export interface CutiPayload {
  jenis_cuti: string;
  start_date: string;
  end_date: string;
  reason?: string;
  address_during_leave?: string;
  phone?: string;
  supporting_file_url?: string;
  supporting_file_name?: string;
}

export const cutiApi = {
  types: () => get<LeaveType[]>('/cuti/types'),
  mine: (year?: number) => get<LeaveRequest[]>(`/cuti/me${year ? `?year=${year}` : ''}`),
  balance: (year?: number) => get<LeaveBalanceInfo>(`/cuti/balance${year ? `?year=${year}` : ''}`),
  create: (data: CutiPayload) => post<LeaveRequest>('/cuti', data),
  get: (id: number) => get<LeaveRequest>(`/cuti/${id}`),
  cancel: (id: number) => post<null>(`/cuti/${id}/cancel`),
  listAll: (params: { status?: string; year?: number; jenis?: string; q?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.year) qs.set('year', String(params.year));
    if (params.jenis) qs.set('jenis', params.jenis);
    if (params.q) qs.set('q', params.q);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return get<LeaveRequest[]>(`/cuti${query ? `?${query}` : ''}`);
  },
  review: (id: number, action: 'approve' | 'reject', note?: string) =>
    post<LeaveRequest>(`/cuti/${id}/review`, { action, note }),
  setBalance: (data: { user_id: number; year?: number; quota?: number; carry_over?: number }) =>
    put<LeaveBalanceInfo>('/cuti-balance', data),
};

// ---------------------------------------------------------------------------
// Pengumuman & Arahan briefing
// ---------------------------------------------------------------------------

export const announcementApi = {
  /** Daftar pengumuman aktif; history=true untuk seluruh riwayat. */
  list: (history = false) =>
    get<BriefingAnnouncement[]>(`/briefing/announcements${history ? '?history=1' : ''}`),
  create: (data: { kind: string; content: string; active?: boolean }) =>
    post<BriefingAnnouncement>('/briefing/announcements', data),
  update: (id: number, data: { kind?: string; content?: string; active?: boolean }) =>
    put<BriefingAnnouncement>(`/briefing/announcements/${id}`, data),
  remove: (id: number) => del<null>(`/briefing/announcements/${id}`),
};

// ---------------------------------------------------------------------------
// Penugasan dari surat masuk
// ---------------------------------------------------------------------------

export const assignmentApi = {
  list: (status?: string) =>
    get<TaskAssignment[]>(`/assignments${status ? `?status=${status}` : ''}`),
  staff: () => get<StaffOption[]>('/assignments/staff'),
  assign: (id: number, user_id: number, note?: string) =>
    post<TaskAssignment>(`/assignments/${id}/assign`, { user_id, note }),
};

// ---------------------------------------------------------------------------
// Tiket Support
// ---------------------------------------------------------------------------

export const supportApi = {
  /** Daftar tiket — Superadmin: semua; lainnya: milik sendiri. */
  list: (params: { status?: string; mine?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.mine) qs.set('mine', '1');
    const query = qs.toString();
    return get<SupportTicket[]>(`/support/tickets${query ? `?${query}` : ''}`);
  },
  get: (id: number) => get<SupportTicket>(`/support/tickets/${id}`),
  create: (data: SupportTicketPayload) => post<SupportTicket>('/support/tickets', data),
  /** Tindak lanjut oleh Superadmin (status, catatan, prioritas). */
  update: (id: number, data: { status?: TicketStatus; admin_note?: string; priority?: TicketPriority }) =>
    put<SupportTicket>(`/support/tickets/${id}`, data),
  remove: (id: number) => del<null>(`/support/tickets/${id}`),
};

// ---------------------------------------------------------------------------
// Asisten Notifikasi (khusus Superadmin)
// ---------------------------------------------------------------------------


export const asistenApi = {
  overview: () => get<AsistenOverview>('/asisten'),
  saveConfig: (data: AsistenConfigPayload) => put<null>('/asisten/config', data),
  // WhatsApp
  waStatus: () => get<WAStatus>('/asisten/wa/status'),
  waConnect: () => post<WASession>('/asisten/wa/connect'),
  waPair: (phone: string) => post<{ code: string }>('/asisten/wa/pair', { phone }),
  waLogout: () => post<WASession>('/asisten/wa/logout'),
  waGroups: (refresh = false) => get<WAGroup[]>(`/asisten/wa/groups${refresh ? '?refresh=1' : ''}`),
  // Penerima
  addPenerima: (data: PenerimaPayload) => post<AsistenPenerima>('/asisten/penerima', data),
  updatePenerima: (id: number, data: PenerimaPayload) => put<null>(`/asisten/penerima/${id}`, data),
  deletePenerima: (id: number) => del<null>(`/asisten/penerima/${id}`),
  testPenerima: (id: number) => post<unknown>(`/asisten/penerima/${id}/uji`),
  // Srikandi
  srikandiSambung: (kode: string, akun: string) =>
    post<AsistenHasilPeriksa>('/asisten/srikandi/sambung', { kode, akun }),
  srikandiPutus: () => post<null>('/asisten/srikandi/putus'),
  srikandiPeriksa: () => post<AsistenHasilPeriksa>('/asisten/srikandi/periksa'),
  // Lontara+
  lontaraSimpan: (data: {
    url: string;
    email: string;
    sandi?: string;
    kecamatan: string;
    kolom?: Partial<LontaraKolom> | Record<string, never> | null;
  }) => put<AsistenHasilPeriksa>('/asisten/lontara', data),
  lontaraPeriksa: () => post<AsistenHasilPeriksa>('/asisten/lontara/periksa'),
  lontaraTiket: (limit = 50) => get<LontaraTiket[]>(`/asisten/lontara/tiket?limit=${limit}`),
  lontaraPutus: () => post<null>('/asisten/lontara/putus'),
  // Kirim, pratinjau, riwayat
  kirim: () => post<{ terkirim: number }>('/asisten/kirim'),
  pratinjau: (sumber: 'srikandi' | 'lontara', bentuk: BentukPratinjau, template?: Record<string, string>) =>
    post<{ teks: string; contoh: boolean; lampiran: string }>('/asisten/pratinjau', { sumber, bentuk, template }),
  log: (sumber?: string) => get<AsistenLog[]>(`/asisten/log${sumber ? `?sumber=${sumber}` : ''}`),
  kabar: (sumber?: string) => get<AsistenKabar[]>(`/asisten/kabar${sumber ? `?sumber=${sumber}` : ''}`),
};

// ---------------------------------------------------------------------------
// Asisten JELITA — bot WhatsApp layanan publik (khusus Superadmin)
// ---------------------------------------------------------------------------

export const jelitaApi = {
  overview: () => get<JelitaOverview>('/jelita'),
  saveConfig: (data: JelitaConfigPayload) => put<null>('/jelita/config', data),
  saveAI: (data: {
    provider?: string;
    model?: string;
    base_url?: string;
    key?: string;
    temperature?: number;
  }) => put<JelitaAIStatus>('/jelita/ai', data),
  testAI: (data: { provider?: string; model?: string; base_url?: string; key?: string }) =>
    post<{ provider: string; model: string; ms: number; reply: string }>('/jelita/ai/test', data),
  kb: () => get<{ kb: JelitaKB; sumber: string; catatan: string }>('/jelita/kb'),
  createTopic: (data: JelitaTopicPayload) => post<{ slug: string }>('/jelita/topik', data),
  updateTopic: (slug: string, data: JelitaTopicPayload) =>
    put<{ slug: string }>(`/jelita/topik/${encodeURIComponent(slug)}`, data),
  deleteTopic: (slug: string) => del<null>(`/jelita/topik/${encodeURIComponent(slug)}`),
  saveMenu: (slug: string, data: {
    judul: string;
    pembuka: string;
    pilihan: Array<string | { label?: string; ke: string }>;
    kata_kunci: string[];
    aktif?: boolean;
  }) => put<{ slug: string }>(`/jelita/menu/${encodeURIComponent(slug)}`, data),
  chats: (limit = 50) => get<{ chats: JelitaChatSummary[] }>(`/jelita/percakapan?limit=${limit}`),
  conversation: (chatID: string, limit = 200) =>
    get<{ chat: JelitaChat; messages: JelitaMessage[] }>(
      `/jelita/percakapan/${encodeURIComponent(chatID)}?limit=${limit}`,
    ),
  setMode: (chatID: string, mode: 'bot' | 'petugas') =>
    post<null>(`/jelita/percakapan/${encodeURIComponent(chatID)}/mode`, { mode }),
  send: (chatID: string, text: string) =>
    post<null>(`/jelita/percakapan/${encodeURIComponent(chatID)}/kirim`, { text }),
  simulate: (
    text: string,
    state?: JelitaSimState,
    pushName = 'Uji Dashboard',
    mode: 'bot' | 'petugas' = 'bot',
  ) =>
    post<{ hasil: JelitaResult; state: JelitaSimState }>('/jelita/uji', {
      text,
      state,
      push_name: pushName,
      mode,
    }),
  waStatus: () => get<{ enabled: boolean; status?: WAStatus }>('/jelita/wa/status'),
  waConnect: () => post<WASession>('/jelita/wa/connect'),
  waPair: (phone: string) => post<{ code: string }>('/jelita/wa/pair', { phone }),
  waLogout: () => post<WASession>('/jelita/wa/logout'),
};
