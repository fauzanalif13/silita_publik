// ============================================================================
// BANK SAMPAH — pemuat dokumen setting `bank_sampah` beserta migrasinya
// ----------------------------------------------------------------------------
// Dipisahkan dari `bankSampah.ts` (murni data & logika, tanpa I/O) dan dari
// komponen kartunya, supaya aturan migrasi berikut punya satu tempat tinggal
// yang bisa diuji dan dibaca sendiri.
// ============================================================================

import { settingsApi, type SettingEnvelope } from './api';
import { DEFAULT_BANK_SAMPAH_TITLE, DEFAULT_BANK_SAMPAH_DESCRIPTION } from './bankSampah';
import { isNotFound } from '../hooks/useSettingDoc';
import type { ApiResponse, BankSampahSetting } from '../types';

/**
 * Muat direktori BSU untuk CMS, sekaligus memigrasi dokumen lama.
 *
 * Sebelum pemisahan submenu, direktori tersimpan di dalam `pemilahan_sampah`
 * sebagai field `bank_sampah*`. Instalasi yang sudah pernah menyunting daftar
 * itu tidak boleh kehilangannya hanya karena kunci settingnya berpindah, jadi:
 *
 *   1. `bank_sampah` ada           → dipakai apa adanya;
 *   2. `bank_sampah` 404 (belum
 *      pernah disimpan) dan
 *      `pemilahan_sampah` memuat
 *      field warisan               → daftar warisan dikembalikan sebagai isi
 *                                    awal form, tanpa `updated_at` (baris
 *                                    barunya memang belum ada), lalu ikut
 *                                    tersimpan saat admin menekan Simpan;
 *   3. keduanya kosong             → 404 dilempar ulang agar `useSettingDoc`
 *                                    memakai `fallback` (isi bawaan resmi).
 *
 * Ini jaring pengaman kedua: migrasi sesungguhnya dilakukan backend saat menyala
 * (`internal/database/seed_bank_sampah.go`), sehingga urutan halaman yang dibuka
 * admin tidak pernah menentukan selamat atau tidaknya data.
 *
 * Galat selain 404 SELALU dilempar ulang — pada kedua permintaan. `useSettingDoc`
 * mengandalkannya untuk membedakan "belum pernah disimpan" dari "server/jaringan
 * bermasalah", dan memblokir penyimpanan pada kasus kedua. Menelan galat di sini
 * akan menampilkan 59 titik bawaan seolah-olah itu isi sebenarnya, dan sekali
 * Simpan daftar admin tertimpa.
 */
export async function loadBankSampahDoc(): Promise<ApiResponse<SettingEnvelope<BankSampahSetting>>> {
  try {
    return await settingsApi.getBankSampah();
  } catch (err) {
    if (!isNotFound(err)) throw err;

    const legacy = await settingsApi.getPemilahanSampah().catch((legacyErr) => {
      // `pemilahan_sampah` yang juga belum pernah disimpan = memang tidak ada
      // warisan. Galat lain berarti server/jaringan, dan harus terasa.
      if (isNotFound(legacyErr)) return null;
      throw legacyErr;
    });
    const v = legacy?.data?.value;
    // `Array.isArray`, BUKAN `.length` — larik kosong adalah keputusan admin
    // ("sembunyikan bagian ini") dan ikut dimigrasi apa adanya. Menganggapnya
    // "tidak ada warisan" akan memunculkan kembali 59 titik bawaan dan
    // membalik keputusan itu diam-diam pada penyimpanan berikutnya.
    if (!Array.isArray(v?.bank_sampah)) throw err;

    return {
      success: true,
      message: 'Direktori bank sampah dimigrasi dari panduan Pemilahan Sampah',
      data: {
        key: 'bank_sampah',
        // `updated_at` kosong: dokumen `bank_sampah` belum ada di basis data,
        // jadi tidak ada versi yang bisa dibandingkan. Nilai falsy membuat
        // penyimpanan pertama tidak mengirim `?since=` dan tidak pernah 409.
        updated_at: '',
        value: {
          title: (v.bank_sampah_title ?? '').trim() || DEFAULT_BANK_SAMPAH_TITLE,
          description: (v.bank_sampah_description ?? '').trim() || DEFAULT_BANK_SAMPAH_DESCRIPTION,
          units: v.bank_sampah,
        },
      },
    };
  }
}
