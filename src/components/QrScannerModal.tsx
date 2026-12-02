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
} from 'lucide-react';
import jsQR from 'jsqr';
import { parseQrIdentityPayload, type ParsedRikzenQr } from '../lib/idCard';

interface QrScannerModalProps {
  onScanSuccess: (parsed: ParsedRikzenQr) => Promise<void> | void;
  onClose: () => void;
  externalError?: string | null;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  onScanSuccess,
  onClose,
  externalError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'initializing' | 'ready' | 'denied'>('initializing');
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanPhase, setScanPhase] = useState<'scanning' | 'verifying' | 'verified'>('scanning');
  const [detectedId, setDetectedId] = useState<string | null>(null);
  const [manualIdInput, setManualIdInput] = useState('');

  const activeStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lockedRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
    }
  }, []);

  const handleDetectedPayload = useCallback(
    async (rawText: string) => {
      if (lockedRef.current) return;
      const parsed = parseQrIdentityPayload(rawText);
      if (!parsed) {
        setErrorMsg('That QR code does not belong to a RIKZEN SAFE Digital ID Card.');
        return;
      }

      lockedRef.current = true;
      setErrorMsg(null);
      setDetectedId(parsed.rikzenId);
      setScanPhase('verifying');
      stopCamera();

      try {
        await onScanSuccess(parsed);
        setScanPhase('verified');
      } catch {
        lockedRef.current = false;
        setScanPhase('scanning');
      }
    },
    [stopCamera, onScanSuccess]
  );

  useEffect(() => {
    if (externalError) {
      setErrorMsg(externalError);
      lockedRef.current = false;
      setScanPhase('scanning');
    }
  }, [externalError]);

  useEffect(() => {
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('denied');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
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

        const scanTick = () => {
          if (!active || lockedRef.current) return;
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (vid && canvas && vid.readyState === vid.HAVE_ENOUGH_DATA && vid.videoWidth > 0) {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              canvas.width = vid.videoWidth;
              canvas.height = vid.videoHeight;
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'attemptBoth',
              });

              if (code && code.data) {
                void handleDetectedPayload(code.data);
                return;
              }
            }
          }
          animationFrameRef.current = requestAnimationFrame(scanTick);
        };

        animationFrameRef.current = requestAnimationFrame(scanTick);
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
  }, [stopCamera, handleDetectedPayload]);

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
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
        if (code && code.data) {
          void handleDetectedPayload(code.data);
        } else {
          setErrorMsg('No readable RIKZEN SAFE QR code was found in that image.');
        }
      };
      img.src = String(event.target?.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white sm:bg-[#172033]/40 sm:backdrop-blur-sm sm:p-4">
      <div className="relative w-full h-full sm:h-auto sm:max-w-md sm:rounded-3xl bg-[#FFFFFF] text-[#172033] sm:shadow-2xl sm:border sm:border-[#E5EAF1] overflow-hidden flex flex-col animate-fade-up">
        {/* Clean White Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5EAF1] bg-[#FFFFFF]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#172033]">
              Scan RIKZEN ID Card
            </h2>
            <p className="text-xs text-[#64748B]">
              Point your camera at the QR code on your Digital ID Card
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#64748B] hover:text-[#172033] rounded-xl hover:bg-[#F5F7FA] transition-colors cursor-pointer shrink-0"
            aria-label="Cancel QR scan"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-5 bg-[#FFFFFF] flex-1 flex flex-col justify-center">
          <div className="relative w-full aspect-square max-w-[340px] mx-auto rounded-3xl bg-[#F5F7FA] border border-[#E5EAF1] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                cameraState === 'ready' && scanPhase === 'scanning' ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Initializing camera */}
            {cameraState === 'initializing' && scanPhase === 'scanning' && (
              <div className="flex flex-col items-center gap-3 text-center p-6">
                <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
                <p className="text-sm font-medium text-[#172033]">Starting camera...</p>
                <p className="text-xs text-[#64748B]">
                  Allow camera access when prompted to scan your ID Card.
                </p>
              </div>
            )}

            {/* Clear Square Scanning Area with Blue Corners + Animated Blue Scan Line */}
            {cameraState === 'ready' && scanPhase === 'scanning' && (
              <div className="relative z-10 w-[236px] h-[236px] pointer-events-none">
                {/* Soft outer mask ring */}
                <div className="absolute -inset-24 border-[96px] border-[#172033]/35 pointer-events-none" />
                {/* Blue Corners */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-[4px] border-l-[4px] border-[#2563EB] rounded-tl-xl" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-[4px] border-r-[4px] border-[#2563EB] rounded-tr-xl" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-[4px] border-l-[4px] border-[#2563EB] rounded-bl-xl" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-[4px] border-r-[4px] border-[#2563EB] rounded-br-xl" />
                {/* Animated Scan Line */}
                <div className="w-[216px] mx-auto h-0.5 bg-[#2563EB] shadow-[0_0_12px_rgba(37,99,235,0.9)] rounded-full animate-qr-scan" />
              </div>
            )}

            {/* Verifying / Verified State */}
            {scanPhase !== 'scanning' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#FFFFFF]/95 p-6 text-center space-y-3">
                {scanPhase === 'verifying' ? (
                  <>
                    <div className="h-14 w-14 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                      <Loader2 className="h-7 w-7 animate-spin" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#172033]">
                      Verifying Account
                    </h3>
                    <p className="text-xs text-[#64748B] max-w-[240px]">
                      Confirming ownership for{' '}
                      <span className="font-mono-num font-semibold text-[#172033]">
                        {detectedId}
                      </span>
                      ...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="h-14 w-14 rounded-2xl bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center">
                      <CheckCircle2 className="h-7 w-7" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#172033]">
                      Account Verified
                    </h3>
                    <p className="text-xs text-[#64748B]">Opening your RIKZEN SAFE...</p>
                  </>
                )}
              </div>
            )}

            {/* Camera Permission Instructions */}
            {cameraState === 'denied' && scanPhase === 'scanning' && (
              <div className="flex flex-col items-center justify-center p-6 text-center space-y-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                  <Camera className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#172033]">Camera permission needed</p>
                  <p className="text-xs text-[#64748B] leading-relaxed max-w-[240px]">
                    Enable camera access in your browser address bar, or select a saved image of
                    your RIKZEN Digital ID Card below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  Select Saved ID Card
                </button>
              </div>
            )}
          </div>

          {/* Security Note */}
          <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#64748B] text-center">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
            <span>QR verifies your identity reference — never stores passwords.</span>
          </div>

          {/* Clean Validation Notice */}
          {errorMsg && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 text-xs text-[#172033]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#DC2626]" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Manual ID Entry / Emergency Bypass */}
          <div className="mt-3 pt-3 border-t border-[#E5EAF1]">
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!manualIdInput.trim()) return;
              const clean = manualIdInput.trim().toUpperCase();
              void handleDetectedPayload(clean);
            }} className="flex gap-2">
              <input
                type="text"
                placeholder="Or enter Rikzen ID (RKZ-XXXX-XXXX)"
                value={manualIdInput}
                onChange={(e) => setManualIdInput(e.target.value)}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer shrink-0"
              >
                Verify ID
              </button>
            </form>
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="px-5 py-4 bg-[#F5F7FA] border-t border-[#E5EAF1] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            {hasTorch && cameraState === 'ready' && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  torchOn
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-[#172033] border-[#E5EAF1] hover:border-[#2563EB]/40'
                }`}
              >
                <Flashlight className="h-4 w-4" />
                {torchOn ? 'Flash On' : 'Flash'}
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5EAF1] px-3.5 text-xs font-semibold text-[#172033] hover:border-[#2563EB]/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-4 w-4 text-[#2563EB]" />
              Upload Card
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
            className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-[#64748B] hover:text-[#172033] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
