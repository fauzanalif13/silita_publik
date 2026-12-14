import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types';

/**
 * Pembungkus route terproteksi.
 * - Belum login → arahkan ke /login
 * - `roles` diisi → hanya role tsb yang boleh masuk, sisanya ke /dashboard
 */
export default function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-surface)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[var(--color-primary-subtle)] border-t-[var(--color-primary)] rounded-full animate-spin" />
          <p className="text-sm text-[var(--color-text-secondary)]">Memeriksa sesi…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  // Multi-role: boleh masuk bila memegang salah satu role yang diizinkan.
  // Superadmin selalu diizinkan (implisit memegang semua hak akses).
  const userRoles = user.roles ?? (user.role ? [user.role] : []);
  const allowed =
    !roles || userRoles.includes('superadmin') || roles.some((r) => userRoles.includes(r));
  if (!allowed) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}
