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
 * Starts the camera with rear-camera preference on mobile and clean single-camera fallback.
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

  try {
    return await navigator.mediaDevices.getUserMedia(preferredConstraints);
  } catch (err) {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name || '')
        : '';

    // Fallback for desktop/single-camera devices that reject facingMode/resolution constraints
    if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    throw err;
  }
}

export interface FastQrFrameDecoder {
  decodeVideoFrame: (video: HTMLVideoElement) => Promise<string | null>;
  resetFrameClock: () => void;
  engine: () => 'native' | 'jsqr';
}

/**
 * High-speed QR frame decoder:
 * - Uses hardware-accelerated BarcodeDetector when available in Chromium/Android.
 * - Falls back to jsQR on a reused 512px canvas, skipping unchanged video frames.
 */
export function createQrFrameDecoder(): FastQrFrameDecoder {
  let nativeDetector: NativeBarcodeDetector | null = null;
  let nativeChecked = false;
  let nativeBusy = false;
  let lastVideoTime = -1;
  let fallbackTick = 0;

  const canvas = document.createElement('canvas');
  let ctx: CanvasRenderingContext2D | null = null;

  const initNative = async () => {
    if (nativeChecked) return;
    nativeChecked = true;
    try {
      const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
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
      lastVideoTime = -1;
      fallbackTick = 0;
    },
    decodeVideoFrame: async (video: HTMLVideoElement): Promise<string | null> => {
      if (video.readyState < video.HAVE_CURRENT_DATA || video.videoWidth <= 0 || video.videoHeight <= 0) {
        return null;
      }

      // Skip identical video frame so we never waste CPU decoding the same frame twice
      if (video.currentTime === lastVideoTime) {
        return null;
      }
      lastVideoTime = video.currentTime;

      if (nativeDetector && !nativeBusy) {
        nativeBusy = true;
        try {
          const results = await nativeDetector.detect(video);
          if (results && results.length > 0 && results[0]?.rawValue) {
            return results[0].rawValue.trim();
          }
          return null;
        } catch {
          // Disable native detector on unexpected runtime failure and seamlessly fall back to jsQR
          nativeDetector = null;
        } finally {
          nativeBusy = false;
        }
      }

      // Optimized jsQR fallback on a reused 512px max canvas
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!ctx) {
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      }
      if (!ctx) return null;

      ctx.drawImage(video, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);

      fallbackTick += 1;
      const inversionAttempts = fallbackTick % 4 === 0 ? 'attemptBoth' : 'dontInvert';
      const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts });
      return code?.data ? code.data.trim() : null;
    },
  };
}

/**
 * Decodes a QR code from an uploaded image file (PNG/JPG/WebP).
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

  // Try native BarcodeDetector first if supported
  try {
    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
    if (Ctor) {
      const detector = new Ctor({ formats: ['qr_code'] });
      const results = await detector.detect(img);
      if (results && results.length > 0 && results[0]?.rawValue) {
        return results[0].rawValue.trim();
      }
    }
  } catch {
    // Fall through to jsQR
  }

  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return code?.data ? code.data.trim() : null;
}
