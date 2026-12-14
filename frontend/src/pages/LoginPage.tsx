import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError, authApi } from '../lib/api';
import ThemeToggle from '../components/ThemeToggle';
import { InstallCard } from '../components/pwa/PwaUI';
import {
  AlertTriangleIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  UserIcon,
} from '../components/icons';

/**
 * Gaya input login — solid (tanpa transparansi) & konsisten di light/dark.
 * Dibuat mandiri (tidak menumpuk `inputClass` global) agar tak ada utility
 * Tailwind yang saling bertabrakan. Padding kiri untuk ikon ditambahkan
 * per-field (`pl-11`), padding kanan menyesuaikan (tombol lihat sandi).
 */
const loginInputClass =
  'w-full rounded-xl border py-3.5 text-base sm:text-sm outline-none transition ' +
  'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 ' +
  'text-[var(--color-text-primary)] placeholder:text-slate-400 dark:placeholder:text-slate-500 ' +
  'focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30';

type Mode = 'password' | 'wa';
type WAStep = 'identify' | 'verify';

/** Halaman login staf SILITA — kata sandi atau kode WhatsApp (OTP). */
export default function LoginPage() {
  const { login, loginWithToken } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };

  const [mode, setMode] = useState<Mode>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Login WhatsApp
  const [waAvailable, setWaAvailable] = useState(false);
  const [waChecked, setWaChecked] = useState(false);
  const [waStep, setWaStep] = useState<WAStep>('identify');
  const [identifier, setIdentifier] = useState('');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [waInfo, setWaInfo] = useState('');
  const [waBusy, setWaBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    authApi
      .waStatus()
      .then((res) => alive && setWaAvailable(Boolean(res.data?.enabled)))
      .catch(() => alive && setWaAvailable(false))
      .finally(() => alive && setWaChecked(true));
    return () => {
      alive = false;
    };
  }, []);

  const finish = () => navigate(location.state?.from ?? '/dashboard', { replace: true });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      finish();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    } finally {
      setSubmitting(false);
    }
  };

  const mintaKode = async () => {
    setError('');
    setWaInfo('');
    if (!identifier.trim()) {
      setError('Isi username, email, NIP, atau nomor WhatsApp Anda');
      return;
    }
    setWaBusy(true);
    try {
      const res = await authApi.waStart(identifier.trim());
      setChallenge(res.data?.challenge ?? '');
      setWaStep('verify');
      setWaInfo(
        'Jika akun Anda memiliki nomor WhatsApp terdaftar, kode 6 digit telah dikirim. Kode berlaku 5 menit.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal meminta kode WhatsApp');
    } finally {
      setWaBusy(false);
    }
  };

  const verifikasi = async (e?: FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!/^\d{4,6}$/.test(code.trim())) {
      setError('Masukkan kode 6 digit dari WhatsApp');
      return;
    }
    setWaBusy(true);
    try {
      const res = await authApi.waVerify(challenge, code.trim());
      if (!res.data) throw new Error('Respons login tidak lengkap');
      loginWithToken(res.data.token, res.data.user);
      finish();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kode salah atau sudah kedaluwarsa');
    } finally {
      setWaBusy(false);
    }
  };

  const pilihMode = (m: Mode) => {
    setMode(m);
    setError('');
    setWaInfo('');
  };

  return (
    <div className="login-bg relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] font-sans transition-colors duration-300">
      {/* Ornamen latar — blob lembut. Light vs dark ditukar via varian `dark:`. */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-200 rounded-full mix-blend-multiply filter blur-[100px] opacity-50 animate-pulse dark:hidden"></div>
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-amber-200 rounded-full mix-blend-multiply filter blur-[120px] opacity-40 dark:hidden"></div>
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-500 rounded-full mix-blend-overlay filter blur-[100px] opacity-30 animate-pulse hidden dark:block"></div>
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-amber-500 rounded-full mix-blend-overlay filter blur-[120px] opacity-20 hidden dark:block"></div>
      </div>

      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-20 sm:right-6">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-[420px] relative z-10">
        <Link to="/" className="flex items-center justify-center gap-4 mb-10 group">
          <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center p-1.5 shadow-xl shadow-slate-200/50 dark:shadow-black/10 group-hover:scale-105 transition-transform duration-300 border border-slate-100 dark:border-none">
            <img
              src="/icons/logo-kct-256.png"
              alt="Logo Kecamatan Tamalanrea"
              width={56}
              height={56}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="text-slate-900 dark:text-white leading-tight transition-colors duration-300">
            <p className="font-black tracking-tight text-3xl drop-shadow-sm dark:drop-shadow-md">SILITA</p>
            <p className="text-xs text-slate-600 dark:text-white/80 font-medium tracking-wide">Sistem Informasi Internal</p>
          </div>
        </Link>

        <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-xl shadow-slate-200/50 dark:shadow-2xl dark:shadow-black/30 border border-slate-100 dark:border-slate-800 p-8 sm:p-10 transition-colors duration-300">
          <div className="text-center mb-6">
            <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Selamat Datang</h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-2 font-medium">
              Masuk dengan akun internal Anda
            </p>
          </div>

          {waChecked && waAvailable && (
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist" aria-label="Cara masuk">
              {(
                [
                  ['password', 'Kata Sandi'],
                  ['wa', 'WhatsApp'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => pilihMode(m)}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    mode === m
                      ? 'bg-white text-amber-600 shadow-sm dark:bg-slate-700 dark:text-amber-300'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="mb-6 rounded-2xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800/50 text-red-700 dark:text-red-400 text-sm px-5 py-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
              <AlertTriangleIcon className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'password' ? (
            <form onSubmit={onSubmit} className="space-y-5">
              <label className="block">
                <span className="block text-sm font-bold text-[var(--color-text-primary)] mb-2">Username, Email, atau NIP</span>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-amber-500 transition-colors">
                    <UserIcon className="h-5 w-5" />
                  </div>
                  <input
                    className={`${loginInputClass} pl-11 pr-4`}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="mis. adminweb, email, atau NIP"
                    autoComplete="username"
                    autoFocus
                    required
                  />
                </div>
              </label>

              <label className="block">
                <span className="block text-sm font-bold text-[var(--color-text-primary)] mb-2">Kata Sandi</span>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-amber-500 transition-colors">
                    <LockIcon className="h-5 w-5" />
                  </div>
                  <input
                    className={`${loginInputClass} pl-11 pr-14`}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-amber-500 focus:outline-none transition-colors rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full gradient-accent text-white font-bold text-lg py-3.5 rounded-xl shadow-lg shadow-amber-500/20 hover:shadow-amber-500/40 hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none mt-2 flex justify-center items-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
                    Memproses...
                  </>
                ) : (
                  'Masuk'
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              {waStep === 'identify' ? (
                <>
                  <label className="block">
                    <span className="block text-sm font-bold text-[var(--color-text-primary)] mb-2">
                      Username, Email, NIP, atau Nomor WhatsApp
                    </span>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-amber-500 transition-colors">
                        <UserIcon className="h-5 w-5" />
                      </div>
                      <input
                        className={`${loginInputClass} pl-11 pr-4`}
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="mis. adminweb atau 0812 3456 7890"
                        autoComplete="username"
                        autoFocus
                        onKeyDown={(e) => e.key === 'Enter' && void mintaKode()}
                      />
                    </div>
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Kode 6 digit dikirim ke nomor WhatsApp yang terdaftar di profil Anda. Pastikan
                    nomor sudah diisi di <span className="font-semibold">Akun › Profil</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => void mintaKode()}
                    disabled={waBusy}
                    className="w-full gradient-accent text-white font-bold text-lg py-3.5 rounded-xl shadow-lg shadow-amber-500/20 hover:shadow-amber-500/40 hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none flex justify-center items-center gap-2 cursor-pointer"
                  >
                    {waBusy ? (
                      <>
                        <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
                        Mengirim...
                      </>
                    ) : (
                      'Kirim kode ke WhatsApp'
                    )}
                  </button>
                </>
              ) : (
                <form onSubmit={(e) => void verifikasi(e)} className="space-y-5">
                  {waInfo && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200">
                      {waInfo}
                    </div>
                  )}
                  <label className="block">
                    <span className="block text-sm font-bold text-[var(--color-text-primary)] mb-2">Kode Verifikasi</span>
                    <input
                      className={`${loginInputClass} px-4 text-center text-2xl font-bold tracking-[0.35em]`}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      required
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={waBusy}
                    className="w-full gradient-accent text-white font-bold text-lg py-3.5 rounded-xl shadow-lg shadow-amber-500/20 hover:shadow-amber-500/40 hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none flex justify-center items-center gap-2 cursor-pointer"
                  >
                    {waBusy ? (
                      <>
                        <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
                        Memeriksa...
                      </>
                    ) : (
                      'Masuk'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWaStep('identify');
                      setCode('');
                      setChallenge('');
                      setWaInfo('');
                      setError('');
                    }}
                    className="w-full cursor-pointer text-sm font-semibold text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-300"
                  >
                    Ubah akun / kirim ulang kode
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <div className="mt-6">
          <InstallCard variant="compact" />
        </div>

        <p className="mx-auto mt-8 w-fit max-w-full rounded-2xl border border-slate-200 bg-white px-4 py-2 text-center text-sm font-medium text-slate-600 shadow-sm transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:rounded-full">
          Lupa kata sandi? Hubungi <span className="text-amber-600 dark:text-amber-300 font-bold">Superadmin</span> kecamatan.
        </p>
      </div>
    </div>
  );
}
