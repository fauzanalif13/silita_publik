import { useTheme } from '../hooks/useTheme';
import { MoonIcon, SunIcon } from './icons';

export default function ThemeToggle() {
  // Pakai hook tema bersama (kunci `silita_theme` + sinkron class `dark` pada
  // <html>) agar landing/login page selalu sinkron dengan dashboard & tidak
  // desinkron pada paint pertama.
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      onClick={toggle}
      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm text-slate-500 dark:text-slate-400 hover:text-amber-500 dark:hover:text-amber-400 hover:bg-white dark:hover:bg-slate-800 transition-all shadow-sm flex items-center justify-center"
      aria-label="Toggle Dark Mode"
    >
      {isDark ? (
        <SunIcon className="h-5 w-5" />
      ) : (
        <MoonIcon className="h-5 w-5" />
      )}
    </button>
  );
}
