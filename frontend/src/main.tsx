import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { PwaProvider } from './pwa/PwaProvider.tsx';
import { applyTheme, getInitialTheme } from './hooks/useTheme';

// Terapkan tema sedini mungkin agar tidak ada kedipan (flash) saat memuat.
applyTheme(getInitialTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PwaProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </PwaProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Layar awal di index.html dihapus setelah React menggambar bingkai pertama.
// requestAnimationFrame ganda memastikan penghapusan terjadi SESUDAH lukisan,
// bukan sebelumnya — kalau tidak, akan ada satu kedipan layar kosong.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    const boot = document.getElementById('silita-boot');
    if (!boot) return;
    boot.style.transition = 'opacity 180ms ease';
    boot.style.opacity = '0';
    window.setTimeout(() => boot.remove(), 220);
  });
});
