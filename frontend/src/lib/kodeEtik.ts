import type { KodeEtikSetting } from '../types';

/**
 * Isi bawaan Kode Etik Pelayanan — dipakai saat setting `kode_etik` belum
 * pernah disimpan, sehingga admin langsung melihat konten yang saat ini
 * tampil di website publik dan tinggal menyuntingnya.
 *
 * Nilai yang sama juga menjadi cadangan di sisi website publik
 * (tamalanreakec_web/frontend/src/lib/kodeEtik.ts) supaya halaman Layanan
 * tidak pernah kosong bila backend tak terjangkau.
 */
export const DEFAULT_KODE_ETIK: KodeEtikSetting = {
  title: 'Kode Etik Pelayanan',
  description:
    'Pedoman sikap, tingkah laku, dan perbuatan Pegawai Aparatur Sipil Negara (ASN) dalam melaksanakan tugas pokok dan fungsi di Kecamatan Tamalanrea.',
  heading: 'Kode Etik Pegawai Aparatur Sipil Negara',
  items: [
    'Melaksanakan tugas dengan jujur, bertanggung jawab, dan berintegritas tinggi.',
    'Melaksanakan tugas dengan cermat dan disiplin.',
    'Melayani dengan sikap hormat, sopan, dan tanpa tekanan.',
    'Melaksanakan tugas sesuai dengan ketentuan peraturan perundang-undangan.',
    'Melaksanakan tugas sesuai dengan perintah atasan atau Pejabat yang berwenang sejauh tidak bertentangan dengan ketentuan peraturan perundang-undangan dan etika pemerintahan.',
    'Menjaga kerahasiaan yang menyangkut kebijakan Negara.',
    'Menggunakan kekayaan dan barang milik Negara secara bertanggung jawab, efektif, dan efisien.',
    'Menjaga agar tidak terjadi konflik kepentingan dalam melaksanakan tugas.',
    'Memberikan informasi secara benar dan tidak menyesatkan kepada pihak lain yang memerlukan informasi terkait kepentingan kedinasan.',
    'Tidak menyalahgunakan informasi intern Negara, tugas, status, kekuasaan, dan jabatannya untuk mendapat atau mencari keuntungan bagi diri sendiri atau untuk orang lain.',
    'Memegang teguh nilai dasar ASN dan selalu menjaga reputasi integritas ASN.',
    'Melaksanakan ketentuan peraturan perundang-undangan mengenai disiplin Pegawai ASN di lingkungan Kecamatan Tamalanrea.',
  ],
  pdf_url: '',
};
