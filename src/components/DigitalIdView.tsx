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
  Sparkles,
  AlertTriangle,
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
  const { profile, activeQrSecret, isCurrentDeviceTrusted, regenerateDigitalIdCard, pushToast } = useSafe();
  const [flipped, setFlipped] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);

  useEffect(() => {
    if (!profile) return;
    void generateQrDataUrl(profile, 512, activeQrSecret).then(setQrDataUrl);
  }, [profile, activeQrSecret]);

  if (!profile) return null;

  const handleDownloadPng = async (side: 'front' | 'back') => {
    setBusyAction(`png-${side}`);
    try {
      await downloadIdCardPng(profile, side, activeQrSecret);
      pushToast('success', `Downloaded Digital ID (${side}) as high-res PNG.`);
    } catch {
      pushToast('error', 'Failed to generate PNG.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    try {
      await downloadIdCardPdf(profile, activeQrSecret);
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
      const outcome = await shareIdCardSafe(profile, activeQrSecret);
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

  const handleConfirmRegenerate = async () => {
    setBusyAction('regenerate');
    setShowRegenerateConfirm(false);
    try {
      await regenerateDigitalIdCard();
    } catch {
      pushToast('error', 'Failed to re-generate Digital ID Card.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6 pb-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            RIKZEN Digital ID Card
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Credit-card ISO format (85.6mm × 54mm) · Tap card to flip Front & Back
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRegenerateConfirm(true)}
            disabled={Boolean(busyAction)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#C5A34A]/50 bg-[#C5A34A]/10 px-3.5 text-xs font-semibold text-[#8C6D24] hover:bg-[#C5A34A]/20 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            Re-generate Card
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] px-4 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
          >
            <RotateCw className="h-4 w-4 text-[#2563EB]" />
            {flipped ? 'Show Front' : 'Show Back'}
          </button>
        </div>
      </div>

      {/* 3D Interactive Front / Back Card */}
      <div className="perspective-1200 w-full max-w-[620px] mx-auto">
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
          className={`relative w-full aspect-[85.6/54] min-h-[300px] transition-transform duration-500 preserve-3d cursor-pointer shadow-2xl rounded-3xl ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* FRONT SIDE */}
          <div className="absolute inset-0 backface-hidden rounded-3xl bg-white border border-[#E5EAF1] p-6 sm:p-7 flex flex-col justify-between overflow-hidden shadow-xl">
            {/* Subtle double hair-line border */}
            <div className="absolute inset-2.5 rounded-2xl border border-[#2563EB]/25 pointer-events-none" />
            <div className="absolute inset-3.5 rounded-xl border border-[#C5A34A]/35 pointer-events-none" />

            {/* Top Brand Header */}
            <div className="relative flex items-center justify-between border-b border-[#E5EAF1] pb-3 z-10">
              <div className="flex items-center gap-2.5">
                <RikzenLogo size={36} />
                <div>
                  <p className="font-display text-sm font-bold tracking-wider text-[#172033]">
                    RIKZEN SAFE
                  </p>
                  <p className="text-[10px] tracking-[0.14em] text-[#64748B] uppercase font-semibold">
                    Digital Identity Card
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="font-mono text-xs sm:text-sm font-bold text-[#C5A34A]">
                  {profile.rikzenId}
                </span>
                <p className="text-[10px] text-[#64748B]">v{profile.qrVersion || 1}</p>
              </div>
            </div>

            {/* Card Middle: Photo + Details + LARGE QR CODE */}
            <div className="relative z-10 flex items-center justify-between gap-4 my-auto py-2">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="h-20 w-20 sm:h-28 sm:w-28 rounded-2xl border-2 border-[#C5A34A] bg-[#F5F7FA] overflow-hidden flex items-center justify-center shrink-0 shadow">
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl font-bold text-[#2563EB]">
                      {profile.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-[10px] text-[#64748B] uppercase tracking-wider font-semibold">Cardholder</p>
                  <p className="text-base sm:text-lg font-bold text-[#172033] truncate">
                    {profile.fullName}
                  </p>
                  <p className="text-xs sm:text-sm font-mono-num font-semibold text-[#2563EB]">
                    {profile.mobile || 'No mobile'}
                  </p>
                </div>
              </div>

              {/* LARGE CRISP QR CODE (~38% of usable area) */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="p-2 rounded-2xl bg-white border border-[#E5EAF1] shadow-md">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="RIKZEN Identity QR Code"
                      className="h-28 w-28 sm:h-36 sm:w-36 qr-crisp"
                    />
                  ) : (
                    <div className="h-28 w-28 sm:h-36 sm:w-36 bg-[#F5F7FA] animate-pulse rounded-lg" />
                  )}
                </div>
                <span className="text-[9px] text-[#64748B] tracking-wider uppercase font-semibold">
                  Scan to Login
                </span>
              </div>
            </div>

            {/* Card Footer */}
            <div className="relative z-10 flex items-center justify-between pt-2.5 border-t border-[#E5EAF1] text-[11px] text-[#64748B]">
              <span>Issued {profile.issuedAt}</span>
              <span className="text-[#C5A34A] font-semibold">VERIFIED RIKZEN IDENTITY</span>
            </div>
          </div>

          {/* BACK SIDE */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-white border border-[#E5EAF1] p-6 sm:p-7 flex flex-col justify-between overflow-hidden shadow-xl">
            <div className="absolute inset-2.5 rounded-2xl border border-[#2563EB]/25 pointer-events-none" />
            <div className="absolute inset-3.5 rounded-xl border border-[#C5A34A]/35 pointer-events-none" />

            <div className="relative z-10 flex items-center justify-between border-b border-[#E5EAF1] pb-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl border border-[#C5A34A] bg-[#F5F7FA] overflow-hidden flex items-center justify-center shrink-0">
                  {profile.photoDataUrl ? (
                    <img src={profile.photoDataUrl} alt={profile.fullName} className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-display text-sm text-[#2563EB]">
                      {profile.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-bold text-[#172033]">{profile.fullName}</p>
                  <p className="text-[11px] font-mono text-[#C5A34A]">
                    {profile.rikzenId} · Card v{profile.qrVersion || 1}
                  </p>
                </div>
              </div>
              <RikzenLogo size={30} />
            </div>

            <div className="relative z-10 space-y-2 my-auto py-2 text-xs text-[#64748B] leading-relaxed">
              <p className="text-[#2563EB] font-bold">Security & Verification Information</p>
              <p>
                • This QR code carries only a revocable RIKZEN identity reference. It never stores Gmail passwords, vault encryption keys, financial balances, or unrestricted tokens.
              </p>
              <p>
                • Scan this card with Open Existing Account to verify ownership securely. If lost, re-generate your card to revoke this version instantly.
              </p>
            </div>

            <div className="relative z-10 flex items-center justify-between pt-2.5 border-t border-[#E5EAF1] text-[11px] text-[#64748B]">
              <span>RIKZEN SAFE · End-to-End Encrypted Vault</span>
              <span className="text-[#172033] font-semibold">NON-TRANSFERABLE</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-[620px] mx-auto">
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPng('front')}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-sm"
        >
          <Download className="h-4 w-4" />
          Front PNG
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPng('back')}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] px-3 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4 text-[#2563EB]" />
          Back PNG
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPdf()}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] px-3 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] disabled:opacity-60 cursor-pointer"
        >
          <FileDown className="h-4 w-4 text-[#2563EB]" />
          PDF / Print
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleShare()}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] px-3 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] disabled:opacity-60 cursor-pointer"
        >
          <Share2 className="h-4 w-4 text-[#2563EB]" />
          Share Safe
        </button>
      </div>

      {/* Security Architecture Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[620px] mx-auto">
        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1.5 shadow-sm">
          <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">Zero-Secret QR</p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Contains only your public RIKZEN ID and challenge nonce — never passwords or keys.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1.5 shadow-sm">
          <Smartphone className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">
            {isCurrentDeviceTrusted ? 'Trusted Device Active' : 'Device Unverified'}
          </p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            QR verification checks account status and device trust before proceeding.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1.5 shadow-sm">
          <Lock className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">Revocable Challenge</p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Re-generating your card instantly revokes previous QR versions in Firestore.
          </p>
        </div>
      </div>

      <div className="max-w-[620px] mx-auto text-center">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#2563EB] cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          Print ID Card Page
        </button>
      </div>

      {/* Re-generate Confirmation Modal */}
      {showRegenerateConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <div className="flex h-12 w-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#172033]">
              Re-generate Digital ID Card?
            </h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              This will issue card version {(profile.qrVersion || 1) + 1} and instantly revoke your previous QR code. Any old printed cards will no longer work for quick login.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRegenerateConfirm(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRegenerate()}
                className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
              >
                Confirm Re-generate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
