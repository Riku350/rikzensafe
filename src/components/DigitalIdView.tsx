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
  Globe,
  Edit3,
  X,
  CheckCircle2,
  Phone,
  User,
  Calendar,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { RikzenLogo } from './RikzenLogo';
import {
  downloadIdCardPdf,
  downloadIdCardPng,
  generateQrDataUrl,
  shareIdCardSafe,
} from '../lib/idCard';

const WEBSITE_QR_ASSET_PATH = '/assets/aistudio/qrcode_rikzensafe.netlify.app_00400403.png';

export const DigitalIdView: React.FC = () => {
  const {
    profile,
    settings,
    activeQrSecret,
    isCurrentDeviceTrusted,
    regenerateDigitalIdCard,
    updateSettings,
    pushToast,
  } = useSafe();

  const [flipped, setFlipped] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Editable card metadata
  const [aiModel, setAiModel] = useState(settings?.aboutAiModel || 'Gemini');
  const [promptSource, setPromptSource] = useState(settings?.aboutPromptSource || 'ChatGPT');
  const [savingMeta, setSavingMeta] = useState(false);

  useEffect(() => {
    if (!profile) return;
    void generateQrDataUrl(profile, 512, activeQrSecret).then(setQrDataUrl);
  }, [profile, activeQrSecret]);

  useEffect(() => {
    if (settings) {
      if (settings.aboutAiModel) setAiModel(settings.aboutAiModel);
      if (settings.aboutPromptSource) setPromptSource(settings.aboutPromptSource);
    }
  }, [settings]);

  if (!profile) return null;

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    try {
      await updateSettings({
        aboutAiModel: aiModel.trim(),
        aboutPromptSource: promptSource.trim(),
      });
      setShowEditModal(false);
      pushToast('success', 'ID card development details updated.');
    } catch {
      pushToast('error', 'Failed to update ID details.');
    } finally {
      setSavingMeta(false);
    }
  };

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
    <div className="space-y-6 pb-8 max-w-4xl mx-auto animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-3xl p-6 border border-[#E5EAF1] shadow-sm">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            RIKZEN Digital ID Card
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Credit-card ISO format (85.6mm × 54mm) · Tap card or button to flip Front & Back
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#2563EB]" />
            Edit ID Details
          </button>
          <button
            type="button"
            onClick={() => setShowRegenerateConfirm(true)}
            disabled={Boolean(busyAction)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#C5A34A]/50 bg-[#C5A34A]/10 px-3.5 text-xs font-semibold text-[#8C6D24] hover:bg-[#C5A34A]/20 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Re-generate Card
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-[#2563EB] text-white px-4 text-xs font-semibold hover:bg-[#1D4ED8] cursor-pointer shadow-sm"
          >
            <RotateCw className="h-3.5 w-3.5" />
            {flipped ? 'Show Front Side' : 'Show Back Side'}
          </button>
        </div>
      </div>

      {/* 3D Interactive Front / Back Card Preview */}
      <div className="perspective-1200 w-full max-w-[720px] mx-auto">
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
          className={`relative w-full aspect-[85.6/54] min-h-[340px] transition-transform duration-600 preserve-3d cursor-pointer shadow-2xl rounded-3xl ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* ================= FRONT SIDE ================= */}
          <div className="absolute inset-0 backface-hidden rounded-3xl bg-white border border-[#E5EAF1] p-5 sm:p-6 flex flex-col justify-between overflow-hidden shadow-2xl">
            {/* Elegant double border */}
            <div className="absolute inset-2.5 rounded-2xl border border-[#2563EB]/20 pointer-events-none" />
            <div className="absolute inset-3.5 rounded-xl border border-[#C5A34A]/30 pointer-events-none" />

            {/* Top Brand Header */}
            <div className="relative flex items-center justify-between border-b border-[#E5EAF1] pb-3 z-10">
              <div className="flex items-center gap-2.5">
                <RikzenLogo size={36} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-base font-bold tracking-wider text-[#172033]">
                      RIKZEN
                    </span>
                    <span className="font-display text-base font-bold tracking-wider text-[#C5A34A]">
                      SAFE
                    </span>
                  </div>
                  <p className="text-[10px] text-[#64748B] font-semibold">Your Personal Digital Safe</p>
                </div>
              </div>

              <div className="text-right">
                <p className="font-display text-[11px] font-bold tracking-wider text-[#2563EB]">
                  YOUR LIFE. YOUR RECORDS. YOUR SAFE.
                </p>
              </div>
            </div>

            {/* Card Middle: Profile Photo + Details + Scan to Unlock QR */}
            <div className="relative z-10 flex items-center justify-between gap-4 my-auto py-2">
              <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                <div className="h-28 w-28 sm:h-32 sm:w-32 rounded-2xl border-2 border-[#C5A34A] bg-[#F5F7FA] overflow-hidden flex items-center justify-center shrink-0 shadow-md">
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-3xl font-bold text-[#2563EB]">
                      {profile.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-lg sm:text-xl font-bold text-[#172033] truncate">
                      {profile.fullName}
                    </h2>
                    <ShieldCheck className="h-4 w-4 text-[#C5A34A] shrink-0" />
                  </div>

                  <p className="flex items-center gap-1.5 text-xs sm:text-sm font-mono-num font-semibold text-[#172033]">
                    <Phone className="h-3.5 w-3.5 text-[#2563EB]" />
                    {profile.mobile || '+91 98765 43210'}
                  </p>

                  <p className="flex items-center gap-1.5 text-xs sm:text-sm font-mono font-bold text-[#C5A34A]">
                    <User className="h-3.5 w-3.5 text-[#C5A34A]" />
                    RIKZEN ID : {profile.rikzenId}
                  </p>

                  <p className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748B]">
                    <Calendar className="h-3 w-3 text-[#64748B]" />
                    Issued On : {profile.issuedAt}
                  </p>
                </div>
              </div>

              {/* Front QR Code (Scan to Unlock App) */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="p-2 rounded-2xl bg-white border border-[#E5EAF1] shadow-md">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="RIKZEN Secure Unlock QR Code"
                      className="h-28 w-28 sm:h-36 sm:w-36 qr-crisp"
                    />
                  ) : (
                    <div className="h-28 w-28 sm:h-36 sm:w-36 bg-[#F5F7FA] animate-pulse rounded-lg" />
                  )}
                </div>
                <span className="text-[10px] text-[#2563EB] tracking-wider uppercase font-bold">
                  Scan to Unlock App
                </span>
              </div>
            </div>

            {/* Card Footer: Verified User badge & Authorized Signature */}
            <div className="relative z-10 flex items-end justify-between pt-2 border-t border-[#E5EAF1]">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold shadow-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C5A34A]" />
                <span>Verified User</span>
              </div>

              <div className="text-center">
                <p className="font-signature text-base sm:text-lg text-[#172033] tracking-wider font-bold">
                  {profile.fullName}
                </p>
                <p className="text-[9px] text-[#64748B] uppercase tracking-wider font-semibold">
                  Authorized Signature
                </p>
              </div>
            </div>
          </div>

          {/* ================= BACK SIDE ================= */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-white border border-[#E5EAF1] p-5 sm:p-6 flex flex-col justify-between overflow-hidden shadow-2xl">
            <div className="absolute inset-2.5 rounded-2xl border border-[#2563EB]/20 pointer-events-none" />
            <div className="absolute inset-3.5 rounded-xl border border-[#C5A34A]/30 pointer-events-none" />

            {/* Top Back Header */}
            <div className="relative z-10 flex items-center justify-between border-b border-[#E5EAF1] pb-3">
              <div className="flex items-center gap-2.5">
                <RikzenLogo size={34} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-sm font-bold text-[#172033]">RIKZEN</span>
                    <span className="font-display text-sm font-bold text-[#C5A34A]">SAFE</span>
                  </div>
                  <p className="text-[10px] text-[#2563EB] font-semibold">Digital Identity Card</p>
                </div>
              </div>

              <div className="text-right">
                <p className="font-mono text-xs font-bold text-[#C5A34A]">{profile.rikzenId}</p>
                <p className="text-[10px] text-[#64748B]">{profile.fullName}</p>
              </div>
            </div>

            {/* Back Middle: Description, Website Link & Website QR */}
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center my-auto py-1">
              <div className="space-y-2.5 text-left">
                <h3 className="font-display text-xs font-bold text-[#172033] tracking-wider uppercase">
                  RIKZEN SAFE — YOUR PERSONAL DIGITAL SAFE
                </h3>
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  Your personal digital safe for managing important records, accounts and personal information securely.
                </p>

                <div className="pt-0.5">
                  <a
                    href="https://rikzensafe.netlify.app/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#2563EB] hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>https://rikzensafe.netlify.app/</span>
                  </a>
                </div>

                <div className="text-[10px] text-[#64748B] font-mono space-y-0.5 pt-1 border-t border-[#E5EAF1]">
                  <p>Developed With : Google AI Studio | AI Model : {aiModel}</p>
                  <p>Prompt Source : {promptSource}</p>
                </div>
              </div>

              {/* Official Website QR Code */}
              <div className="flex flex-col items-center gap-1">
                <div className="p-2 rounded-2xl bg-white border border-[#E5EAF1] shadow-md">
                  <img
                    src={WEBSITE_QR_ASSET_PATH}
                    alt="Official RIKZEN SAFE Website QR Code"
                    className="h-28 w-28 sm:h-34 sm:w-34 qr-crisp"
                  />
                </div>
                <span className="text-[10px] text-[#C5A34A] tracking-wider uppercase font-bold">
                  Scan to Open Website
                </span>
              </div>
            </div>

            {/* Back Footer */}
            <div className="relative z-10 flex items-center justify-between pt-2 border-t border-[#E5EAF1] text-[10px] text-[#64748B]">
              <span className="font-semibold text-[#172033]">Card Validity : Lifetime</span>
              <span className="font-semibold text-[#2563EB]">Secure • Smart • Reliable</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-[720px] mx-auto">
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[720px] mx-auto">
        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1.5 shadow-sm">
          <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">Dual QR Architecture</p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Front QR securely unlocks your safe app. Back QR opens the official RIKZEN SAFE website.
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

      <div className="max-w-[720px] mx-auto text-center">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#2563EB] cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          Print ID Card Page
        </button>
      </div>

      {/* Edit Metadata Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMeta}
            className="w-full max-w-md rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#172033]">
                Edit ID Card Metadata
              </h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-2 text-[#64748B] hover:text-[#172033] rounded-xl cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">
                  AI Model Display
                </label>
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  placeholder="e.g. Gemini"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">
                  Prompt Source Display
                </label>
                <input
                  type="text"
                  value={promptSource}
                  onChange={(e) => setPromptSource(e.target.value)}
                  placeholder="e.g. ChatGPT"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMeta}
                className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
              >
                {savingMeta ? 'Saving...' : 'Save Details'}
              </button>
            </div>
          </form>
        </div>
      )}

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
