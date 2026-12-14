// ============================================================================
// Context autentikasi SILITA — menyimpan sesi pengguna & helper role.
// ============================================================================

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { authApi, getToken, setToken } from '../lib/api';
import { ASSIGN_ROLES, BRIEFING_ROLES, CONTENT_ROLES, EDIT_BRIEFING_ROLES, KEPEGAWAIAN_ROLES, type User } from '../types';

interface AuthContextValue {
  user: User | null;
  /** true selama sesi awal masih diperiksa */
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  /** Simpan sesi dari login WhatsApp (token sudah diterbitkan server). */
  loginWithToken: (token: string, user: User) => void;
  logout: () => void;
  /** Perbarui data pengguna yang sedang login (mis. setelah ubah nama/foto sendiri). */
  updateUser: (user: User) => void;
  /** Boleh mengelola konten CMS website tamalanreakec? */
  canManageContent: boolean;
  /** Boleh mengelola Kalender Kegiatan (Superadmin & Admin Surat)? */
  canManageCalendar: boolean;
  /** Boleh mengelola modul Persuratan (Superadmin & Admin Surat)? */
  canManageSurat: boolean;
  /** Boleh mengelola Kepegawaian & mengirim notifikasi (Superadmin & Admin Kepegawaian)? */
  canManageKepegawaian: boolean;
  /** Boleh menyusun & menyalin pesan briefing (Superadmin, Admin Surat, Admin Kepegawaian)? */
  canBriefing: boolean;
  /** Boleh mengedit pengumuman/arahan briefing (Superadmin & Admin Kepegawaian)? */
  canEditBriefing: boolean;
  /** Boleh menetapkan petugas penugasan (Superadmin, Admin Kepegawaian, Atasan)? */
  canAssign: boolean;
  isSuperadmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // Hanya perlu "memuat" bila ada token tersimpan yang harus divalidasi
  const [loading, setLoading] = useState(() => !!getToken());

  // Pulihkan sesi dari token tersimpan saat aplikasi dimuat
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    authApi
      .me()
      .then((res) => setUser(res.data?.user ?? null))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string): Promise<User> => {
    const res = await authApi.login(username, password);
    const data = res.data!;
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const loginWithToken = (token: string, nextUser: User) => {
    setToken(token);
    setUser(nextUser);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Abaikan error jaringan saat logout (token tetap dihapus lokal)
    }
    setToken(null);
    setUser(null);
  };

  // Hak akses dihitung dari kumpulan role (multi-role, additive).
  const roles = user?.roles ?? (user?.role ? [user.role] : []);
  const canManageContent = roles.some((r) => CONTENT_ROLES.includes(r));
  const canManageCalendar = roles.includes('superadmin') || roles.includes('admin_surat');
  const canManageSurat = roles.includes('superadmin') || roles.includes('admin_surat');
  const canManageKepegawaian = roles.some((r) => KEPEGAWAIAN_ROLES.includes(r));
  const canBriefing = roles.some((r) => BRIEFING_ROLES.includes(r));
  const canEditBriefing = roles.some((r) => EDIT_BRIEFING_ROLES.includes(r));
  const canAssign = roles.some((r) => ASSIGN_ROLES.includes(r));
  const isSuperadmin = roles.includes('superadmin');

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        loginWithToken,
        logout,
        updateUser: setUser,
        canManageContent,
        canManageCalendar,
        canManageSurat,
        canManageKepegawaian,
        canBriefing,
        canEditBriefing,
        canAssign,
        isSuperadmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
  return ctx;
}
