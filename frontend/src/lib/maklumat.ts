import type { MaklumatSetting } from '../types';

/** Konten default Maklumat Pelayanan (dipakai bila belum ada data tersimpan). */
export const DEFAULT_MAKLUMAT: MaklumatSetting = {
  intro:
    'Dengan ini, kami segenap aparatur Kecamatan Tamalanrea berkomitmen untuk terus memberikan pelayanan terbaik kepada masyarakat, dengan pernyataan sebagai berikut:',
  commitments: [
    'Berjanji dan sanggup untuk melaksanakan pelayanan sesuai dengan Standar Pelayanan.',
    'Memberikan pelayanan sesuai dengan kewajiban dan akan melakukan perbaikan secara terus-menerus.',
    'Bersedia menerima sanksi, dan/atau memberikan kompensasi apabila pelayanan yang diberikan tidak sesuai standar.',
  ],
  place: 'Ditetapkan di Makassar',
  signer_title: 'Camat Tamalanrea',
  signer_name: 'Andi Patiroi, S.H., M.H.',
  signer_meta: 'Pangkat: Pembina',
  pdf_url: '',
};
