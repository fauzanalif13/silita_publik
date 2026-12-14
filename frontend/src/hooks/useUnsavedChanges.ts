import { useEffect } from 'react';

/**
 * Peringatkan sebelum tab ditutup/dimuat ulang saat masih ada suntingan.
 *
 * Form konten CMS kini panjang — halaman Profil saja punya enam seksi — dan
 * menutup tab tanpa menyimpan berarti kehilangan seluruh pekerjaan tanpa satu
 * pun peringatan.
 *
 * CATATAN CAKUPAN: hook ini hanya menjaga jalur keluar peramban (tutup tab,
 * muat ulang, tombol Kembali). Perpindahan rute DI DALAM aplikasi tidak bisa
 * dicegat tanpa `useBlocker`, dan `useBlocker` menuntut data router
 * (`createBrowserRouter`) sementara aplikasi ini memakai `<BrowserRouter>`.
 * Mengganti router demi fitur ini berisiko merusak seluruh navigasi, jadi
 * jalur itu ditangani secara visual: penanda "Belum disimpan" pada bilah
 * simpan yang selalu menempel di bawah layar (lihat `SaveBar`).
 */
export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      // Peramban modern mengabaikan teks kustom; cukup batalkan agar dialog
      // konfirmasi bawaan muncul.
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}
