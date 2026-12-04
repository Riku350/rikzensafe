import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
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
  ZoomIn,
} from 'lucide-react';
import { classifyRawQrCode, type ParsedRikzenQr } from '../lib/idCard';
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

interface QrScannerModalProps {
  mode?: 'unlock' | 'verify';
  onScanSuccess?: (parsed: ParsedRikzenQr) => Promise<void> | void;
  onClose: () => void;
  externalError?: string | null;
}

const SAME_QR_COOLDOWN_MS = 3000;
const SCAN_CADENCE_MS = 95;
const AUTO_NEXT_DELAY_MS = 1800;

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  mode = 'unlock',
  onScanSuccess,
  onClose,
  externalError,
}) => {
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
  const [sessionScanCount, setSessionScanCount] = useState(0);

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

  // Resume scanning immediately WITHOUT restarting camera or refreshing page
  const handleScanNextId = useCallback(() => {
    clearAutoTimers();
    setVerifyResult(null);
    setInlineError(null);
    setIsVerifying(false);
    lastDecodedRef.current = null;
    pausedRef.current = false;
    decoderRef.current?.resetFrameClock();
  }, [clearAutoTimers]);

  // Schedule auto-resume when Auto Next Scan is enabled in verify mode
  useEffect(() => {
    clearAutoTimers();
    if (mode === 'verify' && autoNextScan && verifyResult && !isVerifying) {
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
  }, [mode, autoNextScan, verifyResult, isVerifying, handleScanNextId, clearAutoTimers]);

  // Reflect external error from parent without stopping camera
  useEffect(() => {
    if (externalError) {
      setInlineError(externalError);
      setIsVerifying(false);
      lastDecodedRef.current = null;
      pausedRef.current = false;
    }
  }, [externalError]);

  const processRawQr = useCallback(
    async (rawText: string, fromUpload = false) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      if (pausedRef.current && !fromUpload) return;

      const now = Date.now();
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

      // Continuous Multi-ID Verification Mode
      if (mode === 'verify') {
        setIsVerifying(true);
        setVerifyResult(null);
        try {
          const result = await verifyScannedQrIdentity(trimmed);
          setVerifyResult(result);
          if (result.status === 'verified') {
            setSessionScanCount((c) => c + 1);
            if ((settings?.voiceWelcomeEnabled ?? true) && result.fullName) {
              speakHindiWelcome(result.fullName);
            }
          }
        } catch {
          setVerifyResult({
            status: 'network_error',
            canUnlock: false,
            message: 'Network error while verifying QR. Check connection and scan again.',
          });
        } finally {
          setIsVerifying(false);
        }
        return;
      }

      // App Unlock / Old Account Login Mode
      const classification = classifyRawQrCode(trimmed);
      if (classification.kind === 'website_qr') {
        setInlineError(
          'Website QR code detected. Please scan the front "Scan to Unlock App" QR on your RIKZEN Digital ID Card.'
        );
        pausedRef.current = false;
        return;
      }

      if (classification.kind !== 'id_credential') {
        setInlineError(
          'Invalid QR code. Only official RIKZEN SAFE Digital ID Card QR codes can unlock this safe.'
        );
        pausedRef.current = false;
        return;
      }

      setIsVerifying(true);
      try {
        if (onScanSuccess) {
          await onScanSuccess(classification.parsed);
        }
        setIsVerifying(false);
        pausedRef.current = false;
      } catch (err) {
        setInlineError(
          err instanceof Error && err.message
            ? err.message
            : 'Invalid or revoked RIKZEN ID Card. Please scan your active ID Card.'
        );
        setIsVerifying(false);
        lastDecodedRef.current = null;
        pausedRef.current = false;
      }
    },
    [mode, onScanSuccess, verifyScannedQrIdentity, settings?.voiceWelcomeEnabled]
  );

  const processRawQrRef = useRef(processRawQr);
  processRawQrRef.current = processRawQr;

  // Persistent camera stream + fast continuous scan loop
  useEffect(() => {
    let active = true;
    decoderRef.current = createQrFrameDecoder();

    async function startCamera() {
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

        const scanTick = (timestamp: number) => {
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

          rafRef.current = requestAnimationFrame(scanTick);
        };

        rafRef.current = requestAnimationFrame(scanTick);
      } catch (err) {
        if (!active) return;
        setCameraError(classifyCameraError(err));
        setCameraState('error');
      }
    }

    void startCamera();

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
      // Torch unsupported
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
          'No readable QR code was found in that image. Hold the PVC card steady without glare, or upload the downloaded Front PNG.'
        );
      }
    } catch {
      setIsVerifying(false);
      setInlineError('Could not read the selected image file.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain flex items-start sm:items-center justify-center bg-white sm:bg-[#172033]/50 sm:backdrop-blur-xs sm:p-4">
      <div className="relative my-auto w-full min-h-dvh sm:min-h-0 sm:max-h-[calc(100dvh-2rem)] sm:max-w-lg sm:rounded-2xl bg-white text-[#172033] sm:shadow-2xl sm:border sm:border-[#E5EAF1] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[#E5EAF1] bg-white">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172033]">
              {mode === 'verify' ? 'Instant QR ID Scanner' : 'Scan RIKZEN ID Card'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {mode === 'verify'
                ? `Continuous multi-ID scanning${sessionScanCount > 0 ? ` · ${sessionScanCount} verified` : ''}`
                : 'Point camera at the front QR code on your RIKZEN ID Card'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#64748B] hover:text-[#172033] rounded-xl hover:bg-[#F8FAFC] transition-colors cursor-pointer shrink-0"
            aria-label="Close QR scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Bar for Verify Mode */}
        {mode === 'verify' && (
          <div className="shrink-0 px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E5EAF1] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <ScanLine className="h-4 w-4 text-[#2563EB]" />
              <span>Camera stays live — zero refresh needed</span>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172033] cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={autoNextScan}
                onChange={(e) => setAutoNextScan(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB] rounded cursor-pointer"
              />
              <span>Auto Next Scan</span>
            </label>
          </div>
        )}

        {/* Camera Viewport & Result Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 bg-white flex flex-col justify-center space-y-4">
          <div
            onClick={() => {
              if (cameraState === 'ready') {
                void triggerCameraRefocus(activeStreamRef.current);
              }
            }}
            className="relative w-full aspect-square max-w-[320px] mx-auto rounded-2xl bg-[#F8FAFC] border border-[#E5EAF1] overflow-hidden flex items-center justify-center"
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
                <p className="text-xs text-[#64748B]">
                  Allow camera access to scan PVC &amp; Digital ID Cards instantly.
                </p>
              </div>
            )}

            {/* Live Scanning Reticle */}
            {cameraState === 'ready' && !isVerifying && !verifyResult && (
              <>
                <div className="relative z-10 w-[216px] h-[216px] pointer-events-none">
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-[3.5px] border-l-[3.5px] border-[#2563EB] rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-[3.5px] border-r-[3.5px] border-[#2563EB] rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-[3.5px] border-l-[3.5px] border-[#2563EB] rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-[3.5px] border-r-[3.5px] border-[#2563EB] rounded-br-lg" />
                  <div className="w-[196px] mx-auto h-0.5 bg-[#2563EB] shadow-[0_0_10px_rgba(37,99,235,0.85)] rounded-full animate-qr-scan" />
                </div>
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#172033]/75 px-2.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap pointer-events-none">
                  Hold 15–20 cm · Tap to refocus
                </div>
              </>
            )}

            {/* Verifying Overlay */}
            {isVerifying && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/95 p-6 text-center space-y-2.5">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
                <p className="font-display text-base font-bold text-[#172033]">
                  Verifying RIKZEN ID...
                </p>
                <p className="text-xs text-[#64748B]">Checking active credential</p>
              </div>
            )}

            {/* Continuous Verification Result Overlay */}
            {mode === 'verify' && verifyResult && !isVerifying && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/97 p-5 text-center space-y-3">
                {verifyResult.status === 'verified' ? (
                  <>
                    <div className="relative h-20 w-20 rounded-2xl border-2 border-[#16A34A] bg-[#F8FAFC] overflow-hidden flex items-center justify-center">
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
                      <p className="font-mono text-xs font-bold text-[#C5A34A]">
                        {verifyResult.rikzenId}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="h-14 w-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                      {verifyResult.status === 'network_error' ? (
                        <WifiOff className="h-7 w-7" />
                      ) : (
                        <Ban className="h-7 w-7" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-base font-bold text-rose-700">
                        {verifyResult.status === 'website_qr'
                          ? 'Website QR Rejected'
                          : verifyResult.status === 'revoked'
                          ? 'Revoked ID Card'
                          : verifyResult.status === 'other_account'
                          ? 'Different Account ID'
                          : verifyResult.status === 'network_error'
                          ? 'Network Error'
                          : 'Invalid QR Code'}
                      </p>
                      <p className="text-xs text-[#64748B] leading-relaxed max-w-[260px]">
                        {verifyResult.message}
                      </p>
                    </div>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleScanNextId}
                  className="w-full max-w-[230px] min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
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

            {/* Camera Error State */}
            {cameraState === 'error' && cameraError && (
              <div className="relative z-10 flex flex-col items-center justify-center p-5 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Camera className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#172033]">{cameraError.title}</p>
                  <p className="text-xs text-[#64748B] leading-relaxed max-w-[240px]">
                    {cameraError.detail}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCameraRetryKey((k) => k + 1)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Retry Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Card</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Inline Error Banner */}
          {inlineError && (
            <div className="flex items-start justify-between gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span className="leading-relaxed">{inlineError}</span>
              </div>
              <button
                type="button"
                onClick={handleScanNextId}
                className="text-[11px] font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {/* Security Footer Note */}
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B] text-center">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
            <span>Rejects website links &amp; revoked cards · Verifies active RIKZEN ID only.</span>
          </div>
        </div>

        {/* Bottom Hardware Controls */}
        <div className="shrink-0 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E5EAF1] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {cameraState === 'ready' && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5EAF1] px-3 text-xs font-semibold text-[#172033] hover:border-[#2563EB]/40 cursor-pointer"
              >
                <SwitchCamera className="h-4 w-4 text-[#2563EB]" />
                <span>{facingMode === 'environment' ? 'Front Cam' : 'Rear Cam'}</span>
              </button>
            )}

            {hasZoom && cameraState === 'ready' && (
              <button
                type="button"
                onClick={() => void cycleZoom()}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold border cursor-pointer ${
                  zoomLevel > 1.1
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-[#172033] border-[#E5EAF1] hover:border-[#2563EB]/40'
                }`}
              >
                <ZoomIn className="h-4 w-4" />
                <span>{zoomLevel.toFixed(1).replace(/\.0$/, '')}×</span>
              </button>
            )}

            {hasTorch && cameraState === 'ready' && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold border cursor-pointer ${
                  torchOn
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-[#172033] border-[#E5EAF1] hover:border-[#2563EB]/40'
                }`}
              >
                <Flashlight className="h-4 w-4" />
                <span>{torchOn ? 'Flash On' : 'Flash'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => cameraPhotoInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5EAF1] px-3 text-xs font-semibold text-[#172033] hover:border-[#2563EB]/40 cursor-pointer"
            >
              <Camera className="h-4 w-4 text-[#2563EB]" />
              <span>Photo</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5EAF1] px-3 text-xs font-semibold text-[#172033] hover:border-[#2563EB]/40 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#2563EB]" />
              <span>Upload</span>
            </button>
          </div>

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

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-h-[40px] rounded-xl px-3.5 text-xs font-semibold text-[#64748B] hover:text-[#172033] hover:bg-white cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
