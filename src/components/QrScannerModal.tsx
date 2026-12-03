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
} from 'lucide-react';
import jsQR from 'jsqr';
import { classifyRawQrCode, type ParsedRikzenQr } from '../lib/idCard';
import { useSafe, type QrVerificationResult } from '../context/SafeContext';
import { speakHindiWelcome } from '../lib/speech';

interface QrScannerModalProps {
  mode?: 'unlock' | 'verify';
  onScanSuccess?: (parsed: ParsedRikzenQr) => Promise<void> | void;
  onClose: () => void;
  externalError?: string | null;
}

const SAME_QR_COOLDOWN_MS = 3500;
const SCAN_INTERVAL_MS = 120;
const AUTO_NEXT_DELAY_MS = 2800;

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  mode = 'unlock',
  onScanSuccess,
  onClose,
  externalError,
}) => {
  const { verifyScannedQrIdentity, settings } = useSafe();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'initializing' | 'ready' | 'denied'>('initializing');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);

  const [isVerifying, setIsVerifying] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<QrVerificationResult | null>(null);
  const [autoNextScan, setAutoNextScan] = useState(false);
  const [autoCountdown, setAutoCountdown] = useState<number | null>(null);
  const [sessionScanCount, setSessionScanCount] = useState(0);

  const activeStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const lastFrameTimeRef = useRef(0);
  const lastDecodedRef = useRef<{ raw: string; at: number } | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);

  const clearAutoTimers = useCallback(() => {
    if (autoTimerRef.current) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setAutoCountdown(null);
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
  }, [clearAutoTimers]);

  // Resume scanning immediately WITHOUT restarting camera or refreshing page
  const handleScanNextId = useCallback(() => {
    clearAutoTimers();
    setVerifyResult(null);
    setInlineError(null);
    setIsVerifying(false);
    pausedRef.current = false;
  }, [clearAutoTimers]);

  // Schedule auto-resume when Auto Next Scan is enabled in verify mode
  useEffect(() => {
    clearAutoTimers();
    if (mode === 'verify' && autoNextScan && verifyResult) {
      let remaining = Math.ceil(AUTO_NEXT_DELAY_MS / 1000);
      setAutoCountdown(remaining);
      countdownIntervalRef.current = window.setInterval(() => {
        remaining -= 1;
        setAutoCountdown(Math.max(0, remaining));
      }, 1000);
      autoTimerRef.current = window.setTimeout(() => {
        handleScanNextId();
      }, AUTO_NEXT_DELAY_MS);
    }
    return clearAutoTimers;
  }, [mode, autoNextScan, verifyResult, handleScanNextId, clearAutoTimers]);

  // Reflect external error from parent without stopping camera
  useEffect(() => {
    if (externalError) {
      setInlineError(externalError);
      setIsVerifying(false);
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
            status: 'invalid',
            canUnlock: false,
            message: 'Unable to verify QR right now. Check connection and scan again.',
          });
        } finally {
          setIsVerifying(false);
          // Keep pausedRef = true while result panel is shown; SCAN NEXT ID or Auto Next Scan clears it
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
        // If parent closes modal on success, unmount cleans up camera.
        // If parent keeps modal open, release lock cleanly.
        setIsVerifying(false);
        pausedRef.current = false;
      } catch (err) {
        setInlineError(
          err instanceof Error && err.message
            ? err.message
            : 'Invalid or revoked RIKZEN ID Card. Please scan your active ID Card.'
        );
        setIsVerifying(false);
        pausedRef.current = false;
      }
    },
    [mode, onScanSuccess, verifyScannedQrIdentity, settings?.voiceWelcomeEnabled]
  );

  // Persistent camera stream + throttled continuous scan loop
  useEffect(() => {
    let active = true;

    async function startCamera() {
      stopCamera();
      setCameraState('initializing');

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('denied');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        activeStreamRef.current = stream;
        setCameraState('ready');

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }

        const track = stream.getVideoTracks()[0];
        if (track) {
          const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
          if (caps?.torch) {
            setHasTorch(true);
          }
        }

        const scanTick = (timestamp: number) => {
          if (!active) return;

          if (!pausedRef.current && timestamp - lastFrameTimeRef.current >= SCAN_INTERVAL_MS) {
            lastFrameTimeRef.current = timestamp;
            const vid = videoRef.current;
            const canvas = canvasRef.current;
            if (vid && canvas && vid.readyState >= vid.HAVE_CURRENT_DATA && vid.videoWidth > 0) {
              const scale = Math.min(1, 640 / Math.max(vid.videoWidth, vid.videoHeight));
              const w = Math.max(1, Math.round(vid.videoWidth * scale));
              const h = Math.max(1, Math.round(vid.videoHeight * scale));
              if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(vid, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const code = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (code && code.data) {
                  void processRawQr(code.data, false);
                }
              }
            }
          }

          // ALWAYS schedule next animation frame so stream & loop stay alive without refresh
          rafRef.current = requestAnimationFrame(scanTick);
        };

        rafRef.current = requestAnimationFrame(scanTick);
      } catch {
        if (!active) return;
        setCameraState('denied');
      }
    }

    void startCamera();

    return () => {
      active = false;
      stopCamera();
    };
  }, [facingMode, cameraRetryKey, stopCamera, processRawQr]);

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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setInlineError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data.data, data.width, data.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code && code.data) {
          void processRawQr(code.data, true);
        } else {
          setInlineError('No readable QR code was found in that image.');
        }
      };
      img.src = String(event.target?.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white sm:bg-[#172033]/50 sm:backdrop-blur-xs sm:p-4">
      <div className="relative w-full h-full sm:h-auto sm:max-w-lg sm:rounded-2xl bg-white text-[#172033] sm:shadow-2xl sm:border sm:border-[#E5EAF1] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5EAF1] bg-white">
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

        {/* Mode Bar for Verify Mode (Auto Next Scan Toggle) */}
        {mode === 'verify' && (
          <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E5EAF1] flex items-center justify-between gap-3">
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
        <div className="p-5 bg-white flex-1 overflow-y-auto flex flex-col justify-center space-y-4">
          <div className="relative w-full aspect-square max-w-[320px] mx-auto rounded-2xl bg-[#F8FAFC] border border-[#E5EAF1] overflow-hidden flex items-center justify-center">
            {/* Video element stays mounted and live at all times */}
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Initializing */}
            {cameraState === 'initializing' && (
              <div className="relative z-10 flex flex-col items-center gap-2.5 text-center p-6">
                <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
                <p className="text-sm font-semibold text-[#172033]">Starting camera...</p>
                <p className="text-xs text-[#64748B]">
                  Allow camera access to scan RIKZEN ID Cards instantly.
                </p>
              </div>
            )}

            {/* Live Scanning Reticle */}
            {cameraState === 'ready' && !isVerifying && !verifyResult && (
              <div className="relative z-10 w-[216px] h-[216px] pointer-events-none">
                <div className="absolute -inset-24 border-[96px] border-[#172033]/35 pointer-events-none" />
                <div className="absolute top-0 left-0 w-7 h-7 border-t-[3.5px] border-l-[3.5px] border-[#2563EB] rounded-tl-lg" />
                <div className="absolute top-0 right-0 w-7 h-7 border-t-[3.5px] border-r-[3.5px] border-[#2563EB] rounded-tr-lg" />
                <div className="absolute bottom-0 left-0 w-7 h-7 border-b-[3.5px] border-l-[3.5px] border-[#2563EB] rounded-bl-lg" />
                <div className="absolute bottom-0 right-0 w-7 h-7 border-b-[3.5px] border-r-[3.5px] border-[#2563EB] rounded-br-lg" />
                <div className="w-[196px] mx-auto h-0.5 bg-[#2563EB] shadow-[0_0_10px_rgba(37,99,235,0.85)] rounded-full animate-qr-scan" />
              </div>
            )}

            {/* Verifying Overlay (Camera keeps streaming behind it) */}
            {isVerifying && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/95 p-6 text-center space-y-2.5">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
                <p className="font-display text-base font-bold text-[#172033]">
                  Verifying RIKZEN ID...
                </p>
                <p className="text-xs text-[#64748B]">Checking active credential in Firestore</p>
              </div>
            )}

            {/* Continuous Verification Result Overlay (Camera stays alive underneath!) */}
            {mode === 'verify' && verifyResult && !isVerifying && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/97 p-5 text-center space-y-3">
                {verifyResult.status === 'verified' ? (
                  <>
                    <div className="relative h-20 w-20 rounded-2xl border-2 border-[#16A34A] bg-[#F8FAFC] overflow-hidden flex items-center justify-center">
                      {verifyResult.photoDataUrl ? (
                        <img
                          src={verifyResult.photoDataUrl}
                          alt={verifyResult.fullName || 'Verified Member'}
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
                      <Ban className="h-7 w-7" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-base font-bold text-rose-700">
                        {verifyResult.status === 'website_qr'
                          ? 'Website QR Rejected'
                          : verifyResult.status === 'revoked'
                          ? 'Revoked ID Card'
                          : verifyResult.status === 'other_account'
                          ? 'Different Account ID'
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
                    {autoCountdown !== null && autoCountdown > 0
                      ? `SCAN NEXT ID (${autoCountdown}s)`
                      : 'SCAN NEXT ID'}
                  </span>
                </button>
              </div>
            )}

            {/* Camera Permission Denied */}
            {cameraState === 'denied' && (
              <div className="relative z-10 flex flex-col items-center justify-center p-5 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Camera className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#172033]">Camera permission needed</p>
                  <p className="text-xs text-[#64748B] leading-relaxed max-w-[240px]">
                    Allow camera access in your browser, or upload a saved RIKZEN ID Card image below.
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

          {/* Inline Error Banner (Never freezes scanner!) */}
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
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E5EAF1] flex items-center justify-between gap-2 flex-wrap">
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
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5EAF1] px-3 text-xs font-semibold text-[#172033] hover:border-[#2563EB]/40 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#2563EB]" />
              <span>Upload</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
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
