import jsQR from 'jsqr';
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from '@zxing/library';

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

export interface CameraHardwareCapabilities {
  hasTorch: boolean;
  hasZoom: boolean;
  minZoom: number;
  maxZoom: number;
  currentZoom: number;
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

// Shared ZXing QRCodeReader configured with TRY_HARDER for glossy PVC cards, tilt & uneven lighting
const zxingReader = new QRCodeReader();
const zxingHints = new Map<DecodeHintType, unknown>();
zxingHints.set(DecodeHintType.TRY_HARDER, true);
zxingHints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);

export function classifyCameraError(err: unknown): ClassifiedCameraError {
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      kind: 'unsupported',
      title: 'Camera not supported in this browser',
      detail: 'Use a modern HTTPS browser, tap Take Photo, or upload a saved QR code image below.',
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
      detail: 'Allow camera permission in browser settings, then tap Retry Camera — or use Take Photo / Upload.',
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
    detail: 'Check camera access and tap Retry Camera, or use Take Photo / Upload instead.',
  };
}

/**
 * Picks the best rear camera device ID when multiple back lenses exist
 * (avoids fixed-focus ultrawide/macro/depth lenses that blur printed PVC cards).
 */
async function pickBestRearCameraId(): Promise<string | undefined> {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return undefined;
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
    if (cameras.length <= 1) return undefined;

    const backCameras = cameras.filter((c) => /back|rear|environment/i.test(c.label));
    if (backCameras.length <= 1) return backCameras[0]?.deviceId;

    // Prefer main camera ("camera2 0" or plain back camera), deprioritize ultra-wide / macro / telephoto
    const preferred =
      backCameras.find(
        (c) => !/ultra|wide|0\.5|0\.6|macro|depth|tele/i.test(c.label)
      ) || backCameras[0];
    return preferred?.deviceId;
  } catch {
    return undefined;
  }
}

/**
 * Starts the camera with HD resolution for crisp PVC QR scanning,
 * continuous autofocus when supported, and clean fallback for single-camera devices.
 */
export async function startCameraStream(
  facingMode: 'environment' | 'user'
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('MediaDevices unsupported', 'NotSupportedError');
  }

  const bestRearId = facingMode === 'environment' ? await pickBestRearCameraId() : undefined;

  const videoConstraints: MediaTrackConstraints = bestRearId
    ? {
        deviceId: { ideal: bestRearId },
        width: { ideal: 1920, min: 640 },
        height: { ideal: 1080, min: 480 },
        frameRate: { ideal: 24, max: 30 },
      }
    : {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920, min: 640 },
        height: { ideal: 1080, min: 480 },
        frameRate: { ideal: 24, max: 30 },
      };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: false,
    });
  } catch (err) {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name || '')
        : '';

    if (
      name === 'OverconstrainedError' ||
      name === 'NotFoundError' ||
      name === 'DevicesNotFoundError'
    ) {
      // Fallback to basic facingMode, then generic video: true
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
    } else {
      throw err;
    }
  }

  // Enable continuous autofocus on mobile cameras when supported
  await triggerCameraRefocus(stream);

  return stream;
}

export function getCameraCapabilities(stream: MediaStream | null): CameraHardwareCapabilities {
  const defaults: CameraHardwareCapabilities = {
    hasTorch: false,
    hasZoom: false,
    minZoom: 1,
    maxZoom: 1,
    currentZoom: 1,
  };
  if (!stream) return defaults;
  const track = stream.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== 'function') return defaults;

  try {
    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      torch?: boolean;
      zoom?: { min?: number; max?: number; step?: number };
    };
    const settings = track.getSettings?.() as MediaTrackSettings & { zoom?: number };

    const minZoom = typeof caps.zoom?.min === 'number' ? caps.zoom.min : 1;
    const maxZoom = typeof caps.zoom?.max === 'number' ? caps.zoom.max : 1;
    const hasZoom = maxZoom > minZoom && maxZoom >= 1.4;
    const currentZoom = typeof settings?.zoom === 'number' ? settings.zoom : 1;

    return {
      hasTorch: Boolean(caps.torch),
      hasZoom,
      minZoom,
      maxZoom,
      currentZoom,
    };
  } catch {
    return defaults;
  }
}

export async function applyCameraZoom(
  stream: MediaStream | null,
  targetZoom: number
): Promise<number> {
  if (!stream) return 1;
  const track = stream.getVideoTracks()[0];
  if (!track) return 1;
  try {
    const caps = getCameraCapabilities(stream);
    if (!caps.hasZoom) return 1;
    const clamped = Math.min(caps.maxZoom, Math.max(caps.minZoom, targetZoom));
    await track.applyConstraints({
      advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
    });
    return clamped;
  } catch {
    return 1;
  }
}

export async function triggerCameraRefocus(stream: MediaStream | null): Promise<void> {
  if (!stream) return;
  const track = stream.getVideoTracks()[0];
  if (!track) return;
  try {
    const caps = track.getCapabilities?.() as MediaTrackCapabilities & {
      focusMode?: string[];
    };
    if (caps?.focusMode?.includes('continuous')) {
      await track.applyConstraints({
        advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
      });
    } else if (caps?.focusMode?.includes('single-shot')) {
      await track.applyConstraints({
        advanced: [{ focusMode: 'single-shot' } as MediaTrackConstraintSet],
      });
    }
  } catch {
    // Autofocus constraint is optional across browsers
  }
}

/**
 * Converts RGBA ImageData to 1-byte-per-pixel grayscale luminance buffer (fast green-weighted average).
 */
function rgbaToLuminance(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const len = width * height;
  const lum = new Uint8ClampedArray(len);
  for (let i = 0, p = 0; i < len; i++, p += 4) {
    lum[i] = (rgba[p] + (rgba[p + 1] << 1) + rgba[p + 2]) >> 2;
  }
  return lum;
}

/**
 * Attempts ZXing QRCodeReader (HybridBinarizer + TRY_HARDER) on a luminance buffer.
 * Handles perspective tilt, glossy PVC reflections, and uneven shadows much better than global thresholding.
 */
function tryZxingDecode(
  luminances: Uint8ClampedArray,
  width: number,
  height: number,
  tryInverted = false
): string | null {
  try {
    const source = new RGBLuminanceSource(luminances, width, height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const result = zxingReader.decode(bitmap, zxingHints);
    const text = result?.getText()?.trim();
    if (text) return text;
  } catch {
    // Not found in normal orientation
  }

  if (tryInverted) {
    try {
      const source = new RGBLuminanceSource(luminances, width, height);
      const bitmap = new BinaryBitmap(new HybridBinarizer(source.invert()));
      const result = zxingReader.decode(bitmap, zxingHints);
      const text = result?.getText()?.trim();
      if (text) return text;
    } catch {
      // Not found inverted
    }
  }

  return null;
}

/**
 * Bradley-Roth local adaptive thresholding using a 2D integral image (O(W*H)).
 * Cleanly separates black QR modules from white PVC plastic even across glossy glare lines or shadows.
 */
function applyLocalAdaptiveThreshold(
  luminances: Uint8ClampedArray,
  width: number,
  height: number,
  outRgba: Uint8ClampedArray
) {
  const integral = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += luminances[rowOff + x];
      integral[rowOff + x] = y === 0 ? rowSum : integral[rowOff - width + x] + rowSum;
    }
  }

  const s = Math.max(15, Math.min(64, width >> 3));
  const half = s >> 1;
  const factor = 0.87; // 13% darker than local neighborhood -> black module

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - half);
    const y2 = Math.min(height - 1, y + half);
    const rowOff = y * width;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - half);
      const x2 = Math.min(width - 1, x + half);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);

      let sum = integral[y2 * width + x2];
      if (y1 > 0) sum -= integral[(y1 - 1) * width + x2];
      if (x1 > 0) sum -= integral[y2 * width + (x1 - 1)];
      if (y1 > 0 && x1 > 0) sum += integral[(y1 - 1) * width + (x1 - 1)];

      const v = luminances[rowOff + x] * count < sum * factor ? 0 : 255;
      const p = (rowOff + x) << 2;
      outRgba[p] = v;
      outRgba[p + 1] = v;
      outRgba[p + 2] = v;
      outRgba[p + 3] = 255;
    }
  }
}

/**
 * Decodes a cropped region using ZXing HybridBinarizer + jsQR (and optional Bradley-Roth adaptive binarization).
 */
function decodeRegionMultiEngine(
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLImageElement | ImageBitmap,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxOutputDim: number,
  options: {
    inversionAttempts: 'dontInvert' | 'attemptBoth';
    useZxing?: boolean;
    adaptiveThreshold?: boolean;
  }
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

  // 1) Try ZXing HybridBinarizer (best for tilted/glossy PVC cards and uneven room light)
  let lum: Uint8ClampedArray | null = null;
  if (options.useZxing !== false) {
    lum = rgbaToLuminance(imgData.data, dw, dh);
    const zxingHit = tryZxingDecode(lum, dw, dh, options.inversionAttempts === 'attemptBoth');
    if (zxingHit) return zxingHit;
  }

  // 2) Try jsQR directly on original pixels
  const directJsQr = jsQR(imgData.data, dw, dh, {
    inversionAttempts: options.inversionAttempts,
  });
  if (directJsQr?.data) return directJsQr.data.trim();

  // 3) If requested, apply Bradley-Roth local adaptive thresholding to slice through PVC glare/shadows
  if (options.adaptiveThreshold) {
    const luminanceBuf = lum ?? rgbaToLuminance(imgData.data, dw, dh);
    applyLocalAdaptiveThreshold(luminanceBuf, dw, dh, imgData.data);
    const adaptiveJsQr = jsQR(imgData.data, dw, dh, {
      inversionAttempts: 'attemptBoth',
    });
    if (adaptiveJsQr?.data) return adaptiveJsQr.data.trim();
  }

  return null;
}

export interface FastQrFrameDecoder {
  decodeVideoFrame: (video: HTMLVideoElement) => Promise<string | null>;
  resetFrameClock: () => void;
  engine: () => 'native+zxing+jsqr' | 'zxing+jsqr';
}

/**
 * Triple-engine high-accuracy QR frame decoder (Native BarcodeDetector + ZXing HybridBinarizer + jsQR):
 * - Never short-circuits on empty native detector result.
 * - Cycles 5 targeted scan zones (full frame, center reticle, right-side PVC card zone, tight center zoom,
 *   and Bradley-Roth local adaptive threshold) so physical PVC cards & screens decode instantly.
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
    engine: () => (nativeDetector ? 'native+zxing+jsqr' : 'zxing+jsqr'),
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

      // 1) Try native hardware BarcodeDetector first if available (never short-circuit on empty!)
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

      // 2) Multi-zone ZXing + jsQR scan cycle tailored for PVC ID cards & phones
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const minSide = Math.min(vw, vh);
      const step = passIndex % 5;
      passIndex += 1;

      if (step === 0) {
        // Full camera frame (catches QR anywhere in view, including centered horizontal PVC card!)
        return decodeRegionMultiEngine(canvas, video, 0, 0, vw, vh, 1024, {
          inversionAttempts: 'dontInvert',
          useZxing: true,
        });
      }

      if (step === 1) {
        // Center square reticle crop (high pixel density when QR is aimed inside the box)
        const cropSize = Math.round(minSide * 0.72);
        const sx = Math.round((vw - cropSize) / 2);
        const sy = Math.round((vh - cropSize) / 2);
        return decodeRegionMultiEngine(canvas, video, sx, sy, cropSize, cropSize, 720, {
          inversionAttempts: 'dontInvert',
          useZxing: true,
        });
      }

      if (step === 2) {
        // Right-side ID card zone (exact region where QR sits when user centers a horizontal PVC card!)
        const sx = Math.round(vw * 0.36);
        const sy = Math.round(vh * 0.08);
        const sw = Math.max(16, vw - sx);
        const sh = Math.round(vh * 0.84);
        return decodeRegionMultiEngine(canvas, video, sx, sy, sw, sh, 760, {
          inversionAttempts: 'dontInvert',
          useZxing: true,
        });
      }

      if (step === 3) {
        // Tight center zoom crop (great when PVC card is held further back for crisp camera autofocus)
        const cropSize = Math.round(minSide * 0.5);
        const sx = Math.round((vw - cropSize) / 2);
        const sy = Math.round((vh - cropSize) / 2);
        return decodeRegionMultiEngine(canvas, video, sx, sy, cropSize, cropSize, 640, {
          inversionAttempts: 'attemptBoth',
          useZxing: true,
        });
      }

      // step === 4: Bradley-Roth local adaptive thresholding across center/full frame (slices through glossy PVC glare)
      const cropSize = Math.round(minSide * 0.82);
      const sx = Math.round((vw - cropSize) / 2);
      const sy = Math.round((vh - cropSize) / 2);
      return decodeRegionMultiEngine(canvas, video, sx, sy, cropSize, cropSize, 760, {
        inversionAttempts: 'attemptBoth',
        useZxing: false,
        adaptiveThreshold: true,
      });
    },
  };
}

/**
 * Multi-pass triple-engine QR decoder for uploaded images OR native mobile camera photos.
 * Uses EXIF-aware createImageBitmap when available and checks full image, right-half (PVC ID card QR zone),
 * center crops, downscaled high-MP photos, and Bradley-Roth local adaptive thresholding.
 */
export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  let source: HTMLImageElement | ImageBitmap;
  let w = 0;
  let h = 0;
  let bitmapToClose: ImageBitmap | null = null;

  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      source = bmp;
      bitmapToClose = bmp;
      w = bmp.width;
      h = bmp.height;
    } catch {
      source = await loadFileAsImage(file);
      w = source.naturalWidth || source.width;
      h = source.naturalHeight || source.height;
    }
  } else {
    source = await loadFileAsImage(file);
    w = source.naturalWidth || source.width;
    h = source.naturalHeight || source.height;
  }

  try {
    // 1) Try native BarcodeDetector first if supported
    try {
      const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector;
      if (Ctor) {
        const detector = new Ctor({ formats: ['qr_code'] });
        const results = await detector.detect(source);
        if (results && results.length > 0 && results[0]?.rawValue) {
          return results[0].rawValue.trim();
        }
      }
    } catch {
      // Continue to ZXing + jsQR passes
    }

    const canvas = document.createElement('canvas');

    // Ordered multi-pass crops to guarantee both 600-DPI PNG cards and real phone photos of PVC cards decode
    const passes: Array<[number, number, number, number, number, boolean]> = [
      // Full image (high res)
      [0, 0, w, h, 1600, false],
      // Right half (exact QR placement on RIKZEN Front & Back PVC ID Cards!)
      [Math.round(w * 0.44), 0, Math.round(w * 0.56), h, 1280, false],
      // Center 72% crop (typical phone photo of a physical PVC card)
      [Math.round(w * 0.14), Math.round(h * 0.14), Math.round(w * 0.72), Math.round(h * 0.72), 1280, false],
      // Downscaled full image (reduces sensor noise on 12MP–50MP phone cameras)
      [0, 0, w, h, 900, false],
      // Tight center 50% crop (when card was photographed from slightly farther away)
      [Math.round(w * 0.25), Math.round(h * 0.25), Math.round(w * 0.5), Math.round(h * 0.5), 1000, false],
      // Bradley-Roth local adaptive thresholding on right half (glossy PVC glare)
      [Math.round(w * 0.44), 0, Math.round(w * 0.56), h, 1100, true],
      // Bradley-Roth local adaptive thresholding on center
      [Math.round(w * 0.14), Math.round(h * 0.14), Math.round(w * 0.72), Math.round(h * 0.72), 1100, true],
      // Bradley-Roth local adaptive thresholding on full image
      [0, 0, w, h, 1200, true],
      // Left half & bottom half fallbacks (for rotated portrait phone photos of PVC card)
      [0, 0, Math.round(w * 0.56), h, 1100, false],
      [0, Math.round(h * 0.42), w, Math.round(h * 0.58), 1100, false],
    ];

    for (const [sx, sy, sw, sh, maxDim, adaptive] of passes) {
      const found = decodeRegionMultiEngine(canvas, source, sx, sy, sw, sh, maxDim, {
        inversionAttempts: 'attemptBoth',
        useZxing: true,
        adaptiveThreshold: adaptive,
      });
      if (found) return found;
    }

    return null;
  } finally {
    bitmapToClose?.close();
  }
}

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image format.'));
      el.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}
