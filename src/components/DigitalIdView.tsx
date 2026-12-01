import React, { useEffect, useState } from 'react';
import {
  Download,
  FileDown,
  Lock,
  Printer,
  RotateCw,
  Share2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { RikzenLogo } from './RikzenLogo';
import {
  downloadIdCardPdf,
  downloadIdCardPng,
  generateQrDataUrl,
  shareIdCardSafe,
} from '../lib/idCard';

export const DigitalIdView: React.FC = () => {
  const { profile, isCurrentDeviceTrusted, pushToast } = useSafe();
  const [flipped, setFlipped] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    void generateQrDataUrl(profile, 300).then(setQrDataUrl);
  }, [profile]);

  if (!profile) return null;

  const handleDownloadPng = async (side: 'front' | 'back') => {
    setBusyAction(`png-${side}`);
    try {
      await downloadIdCardPng(profile, side);
      pushToast('success', `Downloaded Digital ID (${side}) as PNG.`);
    } catch {
      pushToast('error', 'Failed to generate PNG.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    try {
      await downloadIdCardPdf(profile);
      pushToast('success', 'Downloaded Digital ID Card (Front & Back) as PDF.');
    } catch {
      pushToast('error', 'Failed to generate PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    setBusyAction('share');
    try {
      const outcome = await shareIdCardSafe(profile);
      if (outcome === 'copied') {
        pushToast('success', 'Safe public ID details copied to clipboard.');
      } else {
        pushToast('success', 'Digital ID shared safely.');
      }
    } catch {
      pushToast('error', 'Unable to share card.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6 pb-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F5F5F5]">
            RIKZEN Digital ID Card
          </h1>
          <p className="text-xs text-[#8A8A94] mt-0.5">
            Personal QR-based identity card · Tap the card to inspect front & back
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/12 px-4 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/20 whitespace-nowrap cursor-pointer"
        >
          <RotateCw className="h-4 w-4" />
          {flipped ? 'Show Front Side' : 'Show Back Side'}
        </button>
      </div>

      {/* 3D Interactive Front / Back Card */}
      <div className="perspective-1200 w-full max-w-[640px] mx-auto">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setFlipped((f) => !f)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFlipped((f) => !f);
            }
          }}
          aria-label="Flip RIKZEN Digital ID Card"
          className={`relative w-full aspect-[1.62/1] min-h-[260px] transition-transform duration-500 preserve-3d cursor-pointer ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* FRONT SIDE */}
          <div className="absolute inset-0 backface-hidden rounded-3xl card-surface-gold p-5 sm:p-7 flex flex-col justify-between overflow-hidden shadow-2xl">
            {/* Subtle corner spider-web watermark graphic */}
            <svg
              className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 opacity-[0.09]"
              viewBox="0 0 200 200"
              fill="none"
              aria-hidden="true"
            >
              <g stroke="#D4AF37" strokeWidth="1">
                <circle cx="100" cy="100" r="30" />
                <circle cx="100" cy="100" r="60" />
                <circle cx="100" cy="100" r="90" />
                <line x1="100" y1="10" x2="100" y2="190" />
                <line x1="10" y1="100" x2="190" y2="100" />
                <line x1="36" y1="36" x2="164" y2="164" />
                <line x1="164" y1="36" x2="36" y2="164" />
              </g>
            </svg>

            {/* Card Top Bar */}
            <div className="relative flex items-center justify-between border-b border-[#D4AF37]/25 pb-3">
              <div className="flex items-center gap-2.5">
                <RikzenLogo size={34} />
                <div>
                  <p className="font-display text-sm sm:text-base font-semibold tracking-wider text-[#D4AF37]">
                    RIKZEN SAFE
                  </p>
                  <p className="text-[10px] tracking-[0.14em] text-[#8A8A94] uppercase">
                    Digital Identity Card
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-xs sm:text-sm font-semibold text-[#D4AF37]">
                {profile.rikzenId}
              </span>
            </div>

            {/* Card Middle */}
            <div className="relative flex items-center justify-between gap-4 my-auto py-3">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="h-16 w-16 sm:h-24 sm:w-24 rounded-2xl border-2 border-[#D4AF37]/55 bg-[#111114] overflow-hidden flex items-center justify-center shrink-0">
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl sm:text-3xl font-semibold text-[#D4AF37]">
                      {profile.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-[10px] text-[#8A8A94] uppercase tracking-wider">Cardholder</p>
                  <p className="text-base sm:text-xl font-semibold text-[#F5F5F5] truncate">
                    {profile.fullName}
                  </p>
                  <p className="text-xs sm:text-sm font-mono-num text-[#F5F5F5]/90">
                    {profile.mobile}
                  </p>
                </div>
              </div>

              {/* Scannable QR Code */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="p-1.5 sm:p-2 rounded-2xl bg-[#F5F5F5] shadow-md">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="RIKZEN Identity QR Code"
                      className="h-20 w-20 sm:h-28 sm:w-28"
                    />
                  ) : (
                    <div className="h-20 w-20 sm:h-28 sm:w-28 bg-neutral-200 animate-pulse rounded-lg" />
                  )}
                </div>
                <span className="text-[9px] text-[#8A8A94] tracking-wider uppercase">
                  Verify ID
                </span>
              </div>
            </div>

            {/* Card Footer */}
            <div className="relative flex items-center justify-between pt-2.5 border-t border-white/[0.08] text-[11px] text-[#8A8A94]">
              <span>Issued {profile.issuedAt}</span>
              <span className="text-[#D4AF37]">Trusted Device + PIN Required</span>
            </div>
          </div>

          {/* BACK SIDE */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl card-surface-gold p-5 sm:p-7 flex flex-col justify-between overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/25 pb-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl border border-[#D4AF37]/45 bg-[#111114] overflow-hidden flex items-center justify-center shrink-0">
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-sm text-[#D4AF37]">
                      {profile.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F5F5]">{profile.fullName}</p>
                  <p className="text-[11px] font-mono-num text-[#D4AF37]">
                    {profile.rikzenId} · Issued {profile.issuedAt}
                  </p>
                </div>
              </div>
              <RikzenLogo size={28} />
            </div>

            <div className="space-y-2.5 my-auto py-2 text-[11px] sm:text-xs text-[#8A8A94] leading-relaxed">
              <p className="text-[#D4AF37] font-semibold text-xs">
                Security Instructions & QR Disclaimer
              </p>
              <p>
                • This QR code carries only your public RIKZEN SAFE ID metadata. It never stores
                your PIN, vault password, encryption keys, or a permanent unlock token.
              </p>
              <p>
                • Scanning this card initiates identity verification on a trusted device and always
                requires PIN or biometric confirmation before unlocking.
              </p>
              <p>
                • If lost or shared, your vault remains encrypted end-to-end with AES-256-GCM.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.08] text-[11px] text-[#8A8A94]">
              <span>RIKZEN SAFE · Personal Security Safe</span>
              <span className="text-[#D4AF37] font-medium">Non-Transferable</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-[640px] mx-auto">
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPng('front')}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-3 text-xs font-semibold text-[#111114] hover:bg-[#E5C158] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Front PNG
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPng('back')}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#1C1C22] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#D4AF37]/40 disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4 text-[#D4AF37]" />
          Back PNG
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPdf()}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#1C1C22] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#D4AF37]/40 disabled:opacity-60 cursor-pointer"
        >
          <FileDown className="h-4 w-4 text-[#D4AF37]" />
          PDF / Print
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleShare()}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#1C1C22] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#D4AF37]/40 disabled:opacity-60 cursor-pointer"
        >
          <Share2 className="h-4 w-4 text-[#D4AF37]" />
          Share Safe
        </button>
      </div>

      {/* Security Architecture Verification Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[640px] mx-auto">
        <div className="rounded-2xl card-surface p-4 space-y-1.5">
          <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
          <p className="text-sm font-semibold text-[#F5F5F5]">Zero-Secret QR</p>
          <p className="text-xs text-[#8A8A94] leading-relaxed">
            Contains only your public RIKZEN ID and issue date — never credentials or keys.
          </p>
        </div>

        <div className="rounded-2xl card-surface p-4 space-y-1.5">
          <Smartphone className="h-5 w-5 text-[#D4AF37]" />
          <p className="text-sm font-semibold text-[#F5F5F5]">
            {isCurrentDeviceTrusted ? 'Trusted Device Active' : 'Device Unverified'}
          </p>
          <p className="text-xs text-[#8A8A94] leading-relaxed">
            QR verification checks account status and device trust before proceeding.
          </p>
        </div>

        <div className="rounded-2xl card-surface p-4 space-y-1.5">
          <Lock className="h-5 w-5 text-[#D4AF37]" />
          <p className="text-sm font-semibold text-[#F5F5F5]">PIN / Biometric Gate</p>
          <p className="text-xs text-[#8A8A94] leading-relaxed">
            A static QR scan never unlocks your safe without PIN or Biometric approval.
          </p>
        </div>
      </div>

      <div className="max-w-[640px] mx-auto text-center">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 text-xs text-[#8A8A94] hover:text-[#D4AF37] cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Current Page
        </button>
      </div>
    </div>
  );
};
