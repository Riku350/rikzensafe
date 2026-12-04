import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Flashlight,
  Upload,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  RefreshCw,
  SwitchCamera,
  ScanLine,
  Ban,
  WifiOff,
  History,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { useSafe, type QrVerificationResult } from '../context/SafeContext';
import { speakHindiWelcome } from '../lib/speech';
import {
  applyCameraZoom,
  classifyCameraError,
  createQrFrameDecoder,
  decodeQrFromImageFile,
  getCameraCapabilities,
  startCameraStream,
  triggerCameraRefocus,
  type ClassifiedCameraError,
} from '../lib/qrDecoder';

interface ScanHistoryEntry {
  id: string;
  scannedAt: string;
  status: QrVerificationResult['status'];
  fullName?: string;
  rikzenId?: string;
  photoDataUrl?: string;
  message: string;
}

const SAME_QR_COOLDOWN_MS = 3000;
const SCAN_CADENCE_MS = 95;
const AUTO_NEXT_DELAY_MS = 1800;

export const QrScannerView: React.FC = () => {
  const { verifyScannedQrIdentity, settings } = useSafe();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'initializing' | 'ready' | 'error'>('initializing');
  const [cameraError, setCameraError] = useState<ClassifiedCameraError | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [hasZoom, setHasZoom] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [maxZoom, setMaxZoom] = useState(1);

  const [isVerifying, setIsVerifying] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<QrVerificationResult | null>(null);
  const [autoNextScan, setAutoNextScan] = useState(false);
  const [autoCountdownMs, setAutoCountdownMs] = useState<number | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>([]);

  const activeStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const decodingRef = useRef(false);
  const lastFrameTimeRef = useRef(0);
  const lastDecodedRef = useRef<{ raw: string; at: number } | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const decoderRef = useRef<ReturnType<typeof createQrFrameDecoder> | null>(null);

  const clearAutoTimers = useCallback(() => {
    if (autoTimerRef.current) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setAutoCountdownMs(null);
  }, []);

  const stopCamera = useCallback(() => {
    clearAutoTimers();
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
    }
    setTorchOn(false);
    setHasTorch(false);
    setHasZoom(false);
    setZoomLevel(1);
    setMaxZoom(1);
  }, [clearAutoTimers]);

  // Clear previous result and resume scanning immediately while keeping camera live
  const handleScanNextId = useCallback(() => {
    clearAutoTimers();
    setVerifyResult(null);
    setInlineError(null);
    setIsVerifying(false);
    lastDecodedRef.current = null;
    pausedRef.current = false;
    decoderRef.current?.resetFrameClock();
  }, [clearAutoTimers]);

  // Optional Auto Next Scan countdown (~1.8s brief display then auto-resume)
  useEffect(() => {
    clearAutoTimers();
    if (autoNextScan && verifyResult && !isVerifying) {
      const start = Date.now();
      setAutoCountdownMs(AUTO_NEXT_DELAY_MS);
      countdownIntervalRef.current = window.setInterval(() => {
        const left = Math.max(0, AUTO_NEXT_DELAY_MS - (Date.now() - start));
        setAutoCountdownMs(left);
      }, 200);
      autoTimerRef.current = window.setTimeout(() => {
        handleScanNextId();
      }, AUTO_NEXT_DELAY_MS);
    }
    return clearAutoTimers;
  }, [autoNextScan, verifyResult, isVerifying, handleScanNextId, clearAutoTimers]);

  const processRawQr = useCallback(
    async (rawText: string, fromUpload = false) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      if (pausedRef.current && !fromUpload) return;

      const now = Date.now();
      // Cooldown applies ONLY to the exact same QR string; a different QR scans immediately
      if (
        !fromUpload &&
        lastDecodedRef.current &&
        lastDecodedRef.current.raw === trimmed &&
        now - lastDecodedRef.current.at < SAME_QR_COOLDOWN_MS
      ) {
        return;
      }

      lastDecodedRef.current = { raw: trimmed, at: now };
      pausedRef.current = true;
      setInlineError(null);
      setIsVerifying(true);
      setVerifyResult(null);

      try {
        const result = await verifyScannedQrIdentity(trimmed);
        setVerifyResult(result);

        setHistory((prev) => [
          {
            id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            scannedAt: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            status: result.status,
            fullName: result.fullName,
            rikzenId: result.rikzenId,
            photoDataUrl: result.photoDataUrl,
            message: result.message,
          },
          ...prev.slice(0, 19),
        ]);

        if (result.status === 'verified' && (settings?.voiceWelcomeEnabled ?? true) && result.fullName) {
          speakHindiWelcome(result.fullName);
        }
      } catch {
        setVerifyResult({
          status: 'network_error',
          canUnlock: false,
          message: 'Network error while verifying this QR code. Tap Scan Next ID to try again.',
        });
      } finally {
        setIsVerifying(false);
        // Camera stays live! pausedRef stays true until SCAN NEXT ID or Auto Next Scan runs.
      }
    },
    [verifyScannedQrIdentity, settings?.voiceWelcomeEnabled]
  );

  const processRawQrRef = useRef(processRawQr);
  processRawQrRef.current = processRawQr;

  // Start rear camera immediately and maintain continuous live scan loop
  useEffect(() => {
    let active = true;
    decoderRef.current = createQrFrameDecoder();

    async function bootCamera() {
      stopCamera();
      setCameraState('initializing');
      setCameraError(null);

      try {
        const stream = await startCameraStream(facingMode);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        activeStreamRef.current = stream;
        setCameraState('ready');

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.onloadedmetadata = () => {
            void video.play().catch(() => {});
          };
          await video.play().catch(() => {});
        }

        const caps = getCameraCapabilities(stream);
        setHasTorch(caps.hasTorch);
        setHasZoom(caps.hasZoom);
        setMaxZoom(caps.maxZoom);
        setZoomLevel(caps.currentZoom);

        const tick = (timestamp: number) => {
          if (!active) return;

          if (
            !pausedRef.current &&
            !decodingRef.current &&
            timestamp - lastFrameTimeRef.current >= SCAN_CADENCE_MS
          ) {
            lastFrameTimeRef.current = timestamp;
            const vid = videoRef.current;
            const decoder = decoderRef.current;
            if (vid && decoder) {
              decodingRef.current = true;
              void decoder
                .decodeVideoFrame(vid)
                .then((qrText) => {
                  if (active && qrText && !pausedRef.current) {
                    void processRawQrRef.current(qrText, false);
                  }
                })
                .finally(() => {
                  decodingRef.current = false;
                });
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (!active) return;
        setCameraError(classifyCameraError(err));
        setCameraState('error');
      }
    }

    void bootCamera();

    return () => {
      active = false;
      stopCamera();
    };
  }, [facingMode, cameraRetryKey, stopCamera]);

  const toggleTorch = async () => {
    const stream = activeStreamRef.current;
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      // @ts-expect-error torch constraint supported on mobile browsers
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // Torch unsupported on this camera
    }
  };

  const cycleZoom = async () => {
    const stream = activeStreamRef.current;
    if (!stream || !hasZoom) return;
    const steps = [1, 1.5, 2].filter((z) => z <= maxZoom + 0.05);
    const nextIdx = (steps.findIndex((z) => Math.abs(z - zoomLevel) < 0.2) + 1) % Math.max(1, steps.length);
    const target = steps[nextIdx] ?? 1;
    const applied = await applyCameraZoom(stream, target);
    setZoomLevel(applied);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setInlineError(null);
    setIsVerifying(true);
    try {
      const qrText = await decodeQrFromImageFile(file);
      if (qrText) {
        await processRawQr(qrText, true);
      } else {
        setIsVerifying(false);
        setInlineError(
          'No readable QR code was found in that image. Hold the card steady in good lighting without glare, or upload the downloaded Front PNG.'
        );
      }
    } catch {
      setIsVerifying(false);
      setInlineError('Could not read the selected image file.');
    }
  };

  const verifiedCount = history.filter((h) => h.status === 'verified').length;

  return (
    <div className="space-y-6 pb-8 min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5EAF1]">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#172033] tracking-tight">
            QR Scanner &amp; Codes
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Fast continuous RIKZEN Digital ID verification — camera stays live between scans with zero page refresh.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 self-start sm:self-auto rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-[#172033] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoNextScan}
            onChange={(e) => setAutoNextScan(e.target.checked)}
            className="h-4 w-4 accent-[#2563EB] rounded cursor-pointer"
          />
          <span>Auto Next Scan</span>
        </label>
      </div>

      {/* Main Two-Column Scanner Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Camera Viewport + Controls */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E5EAF1] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#172033]">
              <ScanLine className="h-4 w-4 text-[#2563EB]" />
              <span>Live Camera Feed</span>
            </div>
            <span className="text-xs text-[#64748B]">
              {cameraState === 'ready'
                ? verifyResult
                  ? 'Paused on result · Camera active'
                  : 'Scanning continuously...'
                : cameraState === 'initializing'
                ? 'Starting camera...'
                : 'Camera unavailable'}
            </span>
          </div>

          {/* Camera Frame (Always mounted so stream never restarts between scans) */}
          <div
            onClick={() => {
              if (cameraState === 'ready') {
                void triggerCameraRefocus(activeStreamRef.current);
              }
            }}
            className="relative w-full aspect-[4/3] sm:aspect-video max-h-[380px] rounded-2xl bg-[#F8FAFC] border border-[#E5EAF1] overflow-hidden flex items-center justify-center"
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-150 ${
                cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Initializing */}
            {cameraState === 'initializing' && (
              <div className="relative z-10 flex flex-col items-center gap-2.5 text-center p-6">
                <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
                <p className="text-sm font-semibold text-[#172033]">Starting camera...</p>
                <p className="text-xs text-[#64748B] max-w-xs">
                  Preferring main rear camera automatically for fast PVC &amp; Digital ID scanning.
                </p>
              </div>
            )}

            {/* Active Reticle */}
            {cameraState === 'ready' && !isVerifying && !verifyResult && (
              <>
                <div className="relative z-10 w-[210px] h-[210px] pointer-events-none">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-[3.5px] border-l-[3.5px] border-[#2563EB] rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-[3.5px] border-r-[3.5px] border-[#2563EB] rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-[3.5px] border-l-[3.5px] border-[#2563EB] rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-[3.5px] border-r-[3.5px] border-[#2563EB] rounded-br-lg" />
                  <div className="w-[190px] mx-auto h-0.5 bg-[#2563EB] shadow-[0_0_10px_rgba(37,99,235,0.85)] rounded-full animate-qr-scan" />
                </div>
                <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#172033]/75 px-3 py-1 text-[11px] font-medium text-white whitespace-nowrap pointer-events-none">
                  Hold PVC card 15–20 cm away · Tap to refocus
                </div>
              </>
            )}

            {/* Verifying Overlay */}
            {isVerifying && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/92 p-6 text-center space-y-2">
                <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
                <p className="font-display text-sm font-bold text-[#172033]">
                  Verifying RIKZEN ID...
                </p>
                <p className="text-xs text-[#64748B]">Checking active credential</p>
              </div>
            )}

            {/* Camera Error Overlay */}
            {cameraState === 'error' && cameraError && (
              <div className="relative z-10 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Camera className="h-6 w-6" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-bold text-[#172033]">{cameraError.title}</p>
                  <p className="text-xs text-[#64748B] leading-relaxed">{cameraError.detail}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-center">
                  <button
                    type="button"
                    onClick={() => setCameraRetryKey((k) => k + 1)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-4 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Upload QR Image</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {inlineError && (
            <div className="flex items-start justify-between gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{inlineError}</span>
              </div>
              <button
                type="button"
                onClick={() => setInlineError(null)}
                className="text-[11px] font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Hardware Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {cameraState === 'ready' && (
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 cursor-pointer"
                >
                  <SwitchCamera className="h-4 w-4 text-[#2563EB]" />
                  <span>{facingMode === 'environment' ? 'Switch to Front' : 'Switch to Rear'}</span>
                </button>
              )}

              {hasZoom && cameraState === 'ready' && (
                <button
                  type="button"
                  onClick={() => void cycleZoom()}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold border cursor-pointer ${
                    zoomLevel > 1.1
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-white text-[#172033] border-[#E5EAF1] hover:border-[#2563EB]/40'
                  }`}
                >
                  <ZoomIn className="h-4 w-4" />
                  <span>{zoomLevel.toFixed(1).replace(/\.0$/, '')}× Zoom</span>
                </button>
              )}

              {hasTorch && cameraState === 'ready' && (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold border cursor-pointer ${
                    torchOn
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-white text-[#172033] border-[#E5EAF1] hover:border-[#2563EB]/40'
                  }`}
                >
                  <Flashlight className="h-4 w-4" />
                  <span>{torchOn ? 'Flashlight On' : 'Flashlight'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => cameraPhotoInputRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 cursor-pointer"
              >
                <Camera className="h-4 w-4 text-[#2563EB]" />
                <span>Take Photo</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[#2563EB]" />
                <span>Upload QR Image</span>
              </button>
            </div>

            {verifyResult && (
              <button
                type="button"
                onClick={handleScanNextId}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-sm"
              >
                <RefreshCw className="h-4 w-4" />
                <span>SCAN NEXT ID</span>
              </button>
            )}

            <input
              ref={cameraPhotoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFileUpload(e)}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleFileUpload(e)}
            />
          </div>
        </section>

        {/* Right: Verification Result + Session History */}
        <section className="lg:col-span-5 space-y-4">
          {/* Active Verification Result Card */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#172033]">
                Verification Result
              </h2>
              <span className="text-xs font-semibold text-[#2563EB] tabular-nums">
                {verifiedCount} verified this session
              </span>
            </div>

            {!verifyResult ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] p-6 text-center space-y-2">
                <div className="h-11 w-11 rounded-xl bg-[#EFF6FF] text-[#2563EB] mx-auto flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-[#172033]">Ready for Instant Scan</p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Point the camera at any official RIKZEN Digital ID Card QR code, or upload a saved card image.
                </p>
              </div>
            ) : verifyResult.status === 'verified' ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 text-center space-y-3.5">
                <div className="relative h-20 w-20 mx-auto rounded-2xl border-2 border-[#16A34A] bg-white overflow-hidden flex items-center justify-center">
                  {verifyResult.photoDataUrl ? (
                    <img
                      src={verifyResult.photoDataUrl}
                      alt={verifyResult.fullName || 'Verified Member'}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl font-bold text-[#2563EB]">
                      {(verifyResult.fullName || 'R').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-[#16A34A] border-2 border-white flex items-center justify-center">
                    <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                  </div>
                </div>

                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#16A34A] inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>ID VERIFIED</span>
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#172033]">
                    {verifyResult.fullName || 'Verified Account'}
                  </h3>
                  {verifyResult.rikzenId && (
                    <p className="font-mono text-xs font-bold text-[#C5A34A]">
                      {verifyResult.rikzenId}
                    </p>
                  )}
                  <p className="text-xs text-[#64748B] pt-1">{verifyResult.message}</p>
                </div>

                <button
                  type="button"
                  onClick={handleScanNextId}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>
                    {autoCountdownMs !== null && autoCountdownMs > 0
                      ? `SCAN NEXT ID (${(autoCountdownMs / 1000).toFixed(1)}s)`
                      : 'SCAN NEXT ID'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-5 text-center space-y-3.5">
                <div className="h-12 w-12 mx-auto rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  {verifyResult.status === 'network_error' ? (
                    <WifiOff className="h-6 w-6" />
                  ) : (
                    <Ban className="h-6 w-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold text-rose-800">
                    {verifyResult.status === 'website_qr'
                      ? 'Website QR Rejected'
                      : verifyResult.status === 'revoked'
                      ? 'Revoked ID Card'
                      : verifyResult.status === 'other_account'
                      ? 'Different Account ID'
                      : verifyResult.status === 'network_error'
                      ? 'Network Connection Error'
                      : 'Invalid QR Code'}
                  </h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">{verifyResult.message}</p>
                </div>

                <button
                  type="button"
                  onClick={handleScanNextId}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>
                    {autoCountdownMs !== null && autoCountdownMs > 0
                      ? `SCAN NEXT ID (${(autoCountdownMs / 1000).toFixed(1)}s)`
                      : 'SCAN NEXT ID'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Session Scan History */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#2563EB]" />
                <h2 className="font-display text-sm font-bold text-[#172033]">
                  Recent Session Scans ({history.length})
                </h2>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[#64748B] py-2">
                Scanned ID verifications in this session will appear here.
              </p>
            ) : (
              <div className="divide-y divide-[#E5EAF1] max-h-64 overflow-y-auto overscroll-contain">
                {history.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172033] truncate">
                        {item.fullName ||
                          (item.status === 'website_qr'
                            ? 'Website QR'
                            : item.status === 'revoked'
                            ? 'Revoked ID'
                            : item.status === 'network_error'
                            ? 'Network Error'
                            : 'Invalid QR')}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {item.rikzenId ? `${item.rikzenId} · ` : ''}
                        {item.scannedAt}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        item.status === 'verified' ? 'text-[#16A34A]' : 'text-rose-600'
                      }`}
                    >
                      {item.status === 'verified' ? 'Verified' : 'Rejected'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
