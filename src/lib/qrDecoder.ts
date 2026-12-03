import jsQR from 'jsqr';

export type CameraErrorKind =
  | 'permission_denied'
  | 'in_use'
  | 'not_found'
  | 'unsupported'
  | 'unknown';

export interface ClassifiedCameraError {
  kind: CameraErrorKind;
  title: string;
  detail: string;
}

interface NativeBarcodeResult {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<NativeBarcodeResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

export function classifyCameraError(err: unknown): ClassifiedCameraError {
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      kind: 'unsupported',
      title: 'Camera not supported in this browser',
      detail: 'Use a modern HTTPS browser or upload a saved QR code image below.',
    };
  }

  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name || '')
      : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      kind: 'permission_denied',
      title: 'Camera permission denied',
      detail: 'Allow camera permission in browser settings, then tap Retry Camera — or upload a QR image.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      kind: 'in_use',
      title: 'Camera is currently in use',
      detail: 'Close other apps or browser tabs using the camera, then tap Retry Camera.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return {
      kind: 'not_found',
      title: 'No usable camera found',
      detail: 'Connect a camera or switch cameras — or upload a saved RIKZEN ID Card image below.',
    };
  }

  return {
    kind: 'unknown',
    title: 'Unable to start camera',
    detail: 'Check camera access and tap Retry Camera, or upload a QR image instead.',
  };
}

/**
 * Starts the camera with rear-camera preference, crisp HD resolution for dense QR codes,
 * continuous autofocus when supported, and clean single-camera fallback.
 */
export async function startCameraStream(
  facingMode: 'environment' | 'user'
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('MediaDevices unsupported', 'NotSupportedError');
  }

  const preferredConstraints: MediaStreamConstraints = {
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 24, max: 30 },
    },
    audio: false,
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(preferredConstraints);
  } catch (err) {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name || '')
        : '';

    if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    } else {
      throw err;
    }
  }

  // Enable continuous autofocus on mobile cameras when supported (greatly improves close-up ID card scans)
  try {
    const track = stream.getVideoTracks()[0];
    if (track) {
      const caps = track.getCapabilities?.() as MediaTrackCapabilities & {
        focusMode?: string[];
      };
      if (caps?.focusMode?.includes('continuous')) {
        await track.applyConstraints({
          advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
        });
      }
    }
  } catch {
    // Autofocus constraint optional
  }

  return stream;
}

/**
 * Runs jsQR on a cropped region of a source image/video drawn onto a reusable canvas.
 */
function runJsQrOnRegion(
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxOutputDim: number,
  inversionAttempts: 'dontInvert' | 'attemptBoth',
  boostContrast = false
): string | null {
  if (sw < 16 || sh < 16) return null;

  const scale = Math.min(1, maxOutputDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  if (canvas.width !== dw || canvas.height !== dh) {
    canvas.width = dw;
    canvas.height = dh;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  const imgData = ctx.getImageData(0, 0, dw, dh);

  if (boostContrast) {
    const d = imgData.data;
    // Compute quick average luminance and stretch contrast for low-light/glared cards
    let sum = 0;
    const step = 16;
    let count = 0;
    for (let i = 0; i < d.length; i += 4 * step) {
      sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      count++;
    }
    const avg = count > 0 ? sum / count : 128;
    const threshold = Math.min(210, Math.max(60, avg * 0.92));
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      const v = lum > threshold ? 255 : 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
  }

  const code = jsQR(imgData.data, dw, dh, { inversionAttempts });
  return code?.data ? code.data.trim() : null;
}

export interface FastQrFrameDecoder {
  decodeVideoFrame: (video: HTMLVideoElement) => Promise<string | null>;
  resetFrameClock: () => void;
  engine: () => 'native' | 'jsqr';
}

/**
 * High-accuracy, high-speed QR frame decoder:
 * - Tries native BarcodeDetector when available, AND always falls through to jsQR if native misses.
 * - Cycles high-resolution reticle center crop (720px), full frame (960px), and contrast-boosted tight crop
 *   so dense JSON Digital ID QR codes scan reliably on both mobile cameras and laptop webcams.
 */
export function createQrFrameDecoder(): FastQrFrameDecoder {
  let nativeDetector: NativeBarcodeDetector | null = null;
  let nativeChecked = false;
  let nativeBusy = false;
  let passIndex = 0;

  const canvas = document.createElement('canvas');

  const initNative = async () => {
    if (nativeChecked) return;
    nativeChecked = true;
    try {
      const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector;
      if (!Ctor) return;
      if (typeof Ctor.getSupportedFormats === 'function') {
        const formats = await Ctor.getSupportedFormats();
        if (!formats.includes('qr_code')) return;
      }
      nativeDetector = new Ctor({ formats: ['qr_code'] });
    } catch {
      nativeDetector = null;
    }
  };

  void initNative();

  return {
    engine: () => (nativeDetector ? 'native' : 'jsqr'),
    resetFrameClock: () => {
      passIndex = 0;
    },
    decodeVideoFrame: async (video: HTMLVideoElement): Promise<string | null> => {
      if (
        video.readyState < video.HAVE_CURRENT_DATA ||
        video.videoWidth <= 0 ||
        video.videoHeight <= 0
      ) {
        return null;
      }

      // 1) Try native hardware BarcodeDetector first if available.
      // CRITICAL: Never return early on empty result — always fall through to jsQR!
      if (nativeDetector && !nativeBusy) {
        nativeBusy = true;
        try {
          const results = await nativeDetector.detect(video);
          if (results && results.length > 0 && results[0]?.rawValue) {
            return results[0].rawValue.trim();
          }
        } catch {
          nativeDetector = null;
        } finally {
          nativeBusy = false;
        }
      }

      // 2) Multi-zone high-resolution jsQR scan
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const minSide = Math.min(vw, vh);
      const step = passIndex % 4;
      passIndex += 1;

      if (step === 0) {
        // High-res center square matching the on-screen reticle (72% of smaller dimension)
        const cropSize = Math.round(minSide * 0.72);
        const sx = Math.round((vw - cropSize) / 2);
        const sy = Math.round((vh - cropSize) / 2);
        return runJsQrOnRegion(canvas, video, sx, sy, cropSize, cropSize, 720, 'dontInvert', false);
      }

      if (step === 1) {
        // Full camera frame at high resolution (catches QR codes anywhere in view, including full ID card)
        return runJsQrOnRegion(canvas, video, 0, 0, vw, vh, 960, 'dontInvert', false);
      }

      if (step === 2) {
        // Tight center crop for smaller cards held slightly further away + attemptBoth for screen glare/inversion
        const cropSize = Math.round(minSide * 0.52);
        const sx = Math.round((vw - cropSize) / 2);
        const sy = Math.round((vh - cropSize) / 2);
        return runJsQrOnRegion(canvas, video, sx, sy, cropSize, cropSize, 640, 'attemptBoth', false);
      }

      // step === 3: Contrast-boosted center scan for dim lighting or glossy laminated cards
      const cropSize = Math.round(minSide * 0.78);
      const sx = Math.round((vw - cropSize) / 2);
      const sy = Math.round((vh - cropSize) / 2);
      return runJsQrOnRegion(canvas, video, sx, sy, cropSize, cropSize, 720, 'attemptBoth', true);
    },
  };
}

/**
 * Multi-pass QR decoder for uploaded images (Digital ID Card PNGs, screenshots, or camera photos).
 * Checks full image, right-half (exact RIKZEN ID Card QR placement), center crop, and contrast-boosted passes.
 */
export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image format.'));
    el.src = dataUrl;
  });

  // 1) Try native BarcodeDetector first if supported
  try {
    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector;
    if (Ctor) {
      const detector = new Ctor({ formats: ['qr_code'] });
      const results = await detector.detect(img);
      if (results && results.length > 0 && results[0]?.rawValue) {
        return results[0].rawValue.trim();
      }
    }
  } catch {
    // Continue to jsQR passes
  }

  const canvas = document.createElement('canvas');
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  // Ordered multi-pass crops to guarantee RIKZEN ID Card PNGs & phone photos decode reliably
  const passes: Array<[number, number, number, number, number, boolean]> = [
    // Full image (high res)
    [0, 0, w, h, 1600, false],
    // Right half (exact QR position on RIKZEN Digital ID Card front & back PNGs!)
    [Math.round(w * 0.45), 0, Math.round(w * 0.55), h, 1200, false],
    // Center 70% crop (common when user takes a phone photo of the card)
    [Math.round(w * 0.15), Math.round(h * 0.15), Math.round(w * 0.7), Math.round(h * 0.7), 1200, false],
    // Full image scaled down slightly (helps very noisy high-MP camera photos)
    [0, 0, w, h, 900, false],
    // Contrast-boosted right half
    [Math.round(w * 0.45), 0, Math.round(w * 0.55), h, 1100, true],
    // Contrast-boosted center
    [Math.round(w * 0.15), Math.round(h * 0.15), Math.round(w * 0.7), Math.round(h * 0.7), 1100, true],
    // Contrast-boosted full image
    [0, 0, w, h, 1200, true],
    // Left half fallback (in case card photo was rotated/cropped)
    [0, 0, Math.round(w * 0.55), h, 1100, false],
  ];

  for (const [sx, sy, sw, sh, maxDim, boost] of passes) {
    const found = runJsQrOnRegion(canvas, img, sx, sy, sw, sh, maxDim, 'attemptBoth', boost);
    if (found) return found;
  }

  return null;
}
