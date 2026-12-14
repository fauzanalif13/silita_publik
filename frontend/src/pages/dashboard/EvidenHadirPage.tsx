import { useCallback, useEffect, useRef, useState } from 'react';
import { absensiApi, settingsApi, uploadApi, ApiError } from '../../lib/api';
import { useToast } from '../../hooks/useToast';
import { Card, Field, PrimaryButton, SecondaryButton, inputClass } from '../../components/ui';
import { DEFAULT_WATERMARK, drawWatermark, loadLogo, type WatermarkStamp } from '../../lib/watermark';
import { compressCanvas } from '../../lib/imageCompress';
import { evidenWaMessage, openWhatsApp } from '../../lib/wa';
import type { Attendance, WatermarkSetting } from '../../types';
import { CameraIcon, CheckIcon, MapPinIcon, RefreshIcon } from '../../components/icons';

/** Ambil koordinat GPS (best-effort, dengan timeout). */
function getCoords(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  });
}

function fmtWhen(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function downloadImage(url: string, eventName: string) {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `Eviden_${eventName.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    console.error('Download gagal, membuka di tab baru', err);
    window.open(url, '_blank');
  }
}

/** Pesan galat kamera yang jelas & dapat ditindaklanjuti sesuai jenis error. */
function cameraErrorMessage(e: unknown): string {
  const name = (e as DOMException)?.name ?? '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'Akses kamera ditolak. Izinkan kamera untuk situs ini: ketuk ikon kamera/gembok di bilah alamat → pilih Izinkan (Allow), lalu tekan "Aktifkan Kamera" lagi.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'Kamera tidak ditemukan pada perangkat ini.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
    case 'OverconstrainedError':
      return 'Kamera tidak mendukung pengaturan yang diminta. Coba lagi.';
    default:
      return 'Tidak dapat mengakses kamera. Pastikan izin kamera diberikan dan halaman dibuka lewat HTTPS.';
  }
}

/**
 * Eviden Hadir Acara — bukti kehadiran berupa foto lokasi yang diambil LANGSUNG
 * dari kamera perangkat (ditujukan untuk HP), diberi watermark sesuai template
 * Superadmin, dikompres agar ringan (±500–700 KB), lalu disimpan beserta
 * riwayatnya. Mendukung foto portrait (default) maupun landscape.
 */
export default function EvidenHadirPage() {
  const { toast, showToast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoBlobRef = useRef<Blob | null>(null);
  const previewUrlRef = useRef<string>('');

  const [cfg, setCfg] = useState<WatermarkSetting>(DEFAULT_WATERMARK);
  const [event, setEvent] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [camError, setCamError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [photoInfo, setPhotoInfo] = useState<{ kb: number; orientation: 'portrait' | 'landscape' } | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [records, setRecords] = useState<Attendance[]>([]);

  const loadRecords = useCallback(() => {
    absensiApi.list().then((r) => setRecords(r.data ?? [])).catch(() => { });
  }, []);

  useEffect(() => {
    settingsApi.getWatermark().then((r) => r.data?.value && setCfg({ ...DEFAULT_WATERMARK, ...r.data.value })).catch(() => { });
    loadLogo().then((l) => (logoRef.current = l));
    loadRecords();
  }, [loadRecords]);

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = '';
    photoBlobRef.current = null;
    setPreviewUrl('');
    setPhotoInfo(null);
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  // Bersihkan kamera & object URL saat komponen dilepas.
  useEffect(
    () => () => {
      stopCamera();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [stopCamera],
  );

  const startCamera = async (mode: 'environment' | 'user' = facing) => {
    setCamError('');
    clearPreview();
    // Hentikan stream lama sebelum membuka yang baru (mis. saat ganti kamera).
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    // Kamera hanya tersedia pada konteks aman (HTTPS atau localhost). Ini
    // penyebab paling umum gagal saat diakses lewat alamat IP http di HP/PC.
    if (!window.isSecureContext) {
      setCamError(
        'Kamera hanya bisa dibuka lewat koneksi aman. Buka SILITA melalui alamat https:// (atau localhost) — bukan alamat IP http biasa.',
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Browser ini tidak mendukung akses kamera. Coba browser terbaru (Chrome/Safari).');
      return;
    }

    const openWith = (constraints: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(constraints);
    try {
      let stream: MediaStream;
      try {
        // Kamera sesuai pilihan (belakang/depan) + orientasi portrait. Memanggil
        // getUserMedia otomatis MEMUNCULKAN izin kamera bila diperlukan.
        stream = await openWith({
          video: { facingMode: { ideal: mode }, width: { ideal: 1080 }, height: { ideal: 1440 } },
          audio: false,
        });
      } catch (e) {
        // Perangkat tanpa kamera yang diminta / tak mendukung constraint (mis. PC):
        // coba lagi dengan kamera apa pun.
        const name = (e as DOMException)?.name;
        if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError' || name === 'NotFoundError') {
          stream = await openWith({ video: true, audio: false });
        } else {
          throw e;
        }
      }
      streamRef.current = stream;
      setFacing(mode);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => { });
      }
      setCameraOn(true);
      getCoords().then(setCoords);
    } catch (e) {
      console.error('Detail Error Kamera: ', (e as DOMException)?.name, (e as DOMException)?.message);
      setCamError(cameraErrorMessage(e));
    }
  };

  /** Ganti kamera depan ↔ belakang (khususnya berguna di HP). */
  const switchCamera = () => {
    if (!cameraOn) return;
    startCamera(facing === 'environment' ? 'user' : 'environment');
  };

  const capture = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    setBusy(true);
    try {
      const loc = coords ?? (await getCoords());
      if (loc && !coords) setCoords(loc);

      // Ukuran native frame → mempertahankan orientasi asli (portrait/landscape).
      const w = video.videoWidth || 1080;
      const h = video.videoHeight || 1440;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, w, h);

      const stamp: WatermarkStamp = {
        event: event.trim(),
        datetime: new Date(),
        latitude: loc?.lat,
        longitude: loc?.lng,
        locationText: location.trim() || undefined,
      };
      drawWatermark(canvas, cfg, stamp, logoRef.current);

      // Kompres agar ringan (target ±700 KB) sebelum ditampilkan & diunggah.
      const blob = await compressCanvas(canvas, { maxBytes: 700 * 1024 });
      photoBlobRef.current = blob;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = URL.createObjectURL(blob);
      setPreviewUrl(previewUrlRef.current);
      setPhotoInfo({ kb: Math.round(blob.size / 1024), orientation: h >= w ? 'portrait' : 'landscape' });
      stopCamera();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses foto', 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!photoBlobRef.current) return;
    setBusy(true);
    try {
      const file = new File([photoBlobRef.current], `eviden-${Date.now()}.jpg`, { type: 'image/jpeg' });
      const url = await uploadApi.upload(file, 'misc');
      await absensiApi.create({
        event_name: event.trim(),
        location: location.trim() || undefined,
        latitude: coords?.lat,
        longitude: coords?.lng,
        note: note.trim() || undefined,
        photo_url: url,
        taken_at: new Date().toISOString(),
      });
      showToast('Eviden hadir tersimpan');
      clearPreview();
      setNote('');
      loadRecords();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan eviden', 'error');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (r: Attendance) => {
    if (!window.confirm(`Hapus eviden "${r.event_name}"?`)) return;
    try {
      await absensiApi.remove(r.id);
      showToast('Eviden dihapus');
      loadRecords();
    } catch {
      showToast('Gagal menghapus', 'error');
    }
  };

  const canCapture = event.trim().length > 0;

  return (
    <div className="space-y-5 max-w-3xl">
      {toast}
      <div>
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.01em] sm:text-2xl text-[var(--color-text-primary)]">Eviden Hadir Acara</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          Ambil foto bukti kehadiran <b>langsung dari kamera</b> (disarankan lewat HP). Foto otomatis diberi watermark
          (tanggal, jam, lokasi, &amp; nama acara), dikompres agar ringan, lalu disimpan.
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nama acara/kegiatan">
            <input
              className={inputClass}
              value={event}
              onChange={(e) => setEvent(e.target.value)}
              placeholder="mis. Kerja Bakti Lingkungan"
            />
          </Field>
          <Field label="Lokasi (opsional)" hint="Nama tempat; koordinat GPS terisi otomatis.">
            <input
              className={inputClass}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="mis. Kantor Kelurahan Tamalanrea"
            />
          </Field>
        </div>

        {/* Area kamera / pratinjau — adaptif portrait & landscape */}
        <div className="rounded-xl overflow-hidden border border-[var(--color-border)] bg-black/90 flex items-center justify-center relative min-h-[240px] max-h-[70vh]">
          {previewUrl ? (
            <img src={previewUrl} alt="Pratinjau eviden" className="max-h-[70vh] w-auto max-w-full object-contain" />
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className={`max-h-[70vh] w-auto max-w-full object-contain ${cameraOn ? '' : 'hidden'}`}
            />
          )}
          {!cameraOn && !previewUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/80 text-sm px-4 text-center">
              <span className="inline-flex items-center gap-1.5">
                <CameraIcon className="h-4 w-4" /> Kamera belum aktif.
              </span>
              {camError && <span className="text-red-300">{camError}</span>}
            </div>
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" />
        {photoInfo && (
          <p className="text-xs text-[var(--color-text-secondary)]">
            Foto {photoInfo.orientation === 'portrait' ? 'potret' : 'lanskap'} · ±{photoInfo.kb} KB (terkompres).
          </p>
        )}

        {/* Kontrol */}
        <div className="flex flex-wrap gap-3">
          {!cameraOn && !previewUrl && (
            <PrimaryButton type="button" onClick={() => startCamera()}>
              <CameraIcon className="h-4 w-4" /> Aktifkan Kamera
            </PrimaryButton>
          )}
          {cameraOn && (
            <>
              <PrimaryButton type="button" onClick={capture} disabled={!canCapture || busy}>
                {busy ? 'Memproses…' : 'Ambil Foto'}
              </PrimaryButton>
              <SecondaryButton type="button" onClick={switchCamera}>
                <RefreshIcon className="h-4 w-4" />
                {facing === 'environment' ? 'Kamera Depan' : 'Kamera Belakang'}
              </SecondaryButton>
              <SecondaryButton type="button" onClick={stopCamera}>Batal</SecondaryButton>
            </>
          )}
          {previewUrl && (
            <>
              <PrimaryButton type="button" onClick={save} disabled={busy}>
                {busy ? 'Menyimpan…' : 'Simpan Eviden'}
              </PrimaryButton>
              <SecondaryButton type="button" onClick={() => startCamera()}>Ganti / Ambil Ulang Foto</SecondaryButton>
            </>
          )}
        </div>
        {!canCapture && (
          <p className="text-xs text-[var(--color-text-secondary)]">Isi nama acara dulu sebelum mengambil foto.</p>
        )}

        <Field label="Catatan (opsional)">
          <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Card>

      {/* Riwayat */}
      <div>
        <h2 className="font-bold text-[var(--color-text-primary)] mb-3">Riwayat Eviden Hadir</h2>
        {records.length === 0 ? (
          <Card className="p-6 text-sm text-[var(--color-text-secondary)]">Belum ada eviden.</Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.map((r) => (
              <Card key={r.id} className="overflow-hidden flex flex-col">
                <a href={r.photo_url} target="_blank" rel="noopener noreferrer" className="block aspect-video bg-[var(--color-surface)]">
                  <img src={r.photo_url} alt={r.event_name} className="w-full h-full object-cover" />
                </a>
                <div className="p-3 flex-1 flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-[var(--color-text-primary)] truncate">{r.event_name}</p>
                    {r.reviewed ? (
                      <span className="shrink-0 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-200 dark:border-emerald-400/25 rounded-full px-1.5 py-0.5">
                        <CheckIcon className="mr-0.5 inline-block h-3 w-3 align-[-1px]" />
                        Dibaca
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-400/25 rounded-full px-1.5 py-0.5">
                        Menunggu
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)]">{fmtWhen(r.taken_at || r.created_at)}</p>
                  {r.location && (
                    <p className="truncate text-xs text-[var(--color-text-secondary)]">
                      <MapPinIcon className="mr-1 inline-block h-3 w-3 align-[-1px]" />
                      {r.location}
                    </p>
                  )}
                  <p className="text-xs text-[var(--color-text-secondary)] truncate">oleh {r.taken_by_name || r.taken_by}</p>
                  {r.reviewed && r.reviewed_by && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">Dikonfirmasi: {r.reviewed_by}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openWhatsApp(evidenWaMessage(r))}
                      className="text-xs font-semibold text-[#1FAE52] hover:underline cursor-pointer"
                    >
                      Kirim WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadImage(r.photo_url, r.event_name)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-300 hover:underline cursor-pointer"
                    >
                      Download Gambar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(r)}
                      className="text-xs font-medium text-red-600 dark:text-red-300 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
