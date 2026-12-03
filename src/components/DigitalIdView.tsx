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
  Phone,
  User,
  Calendar,
  QrCode,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { RikzenLogo } from './RikzenLogo';
import { QrScannerModal } from './QrScannerModal';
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
  const [showInstantScanner, setShowInstantScanner] = useState(false);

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
      pushToast('success', 'ID card details updated.');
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
      await downloadIdCardPdf(profile, activeQrSecret);
      pushToast('success', 'Downloaded Digital ID Card PDF.');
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
      pushToast(
        'success',
        outcome === 'copied' ? 'Safe public ID details copied.' : 'Digital ID shared safely.'
      );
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
    <div className="space-y-6 pb-8 max-w-4xl mx-auto min-w-0">
      {/* Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5EAF1]">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#172033] tracking-tight">
            RIKZEN Digital ID &amp; QR Scanner
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Tap your card to flip Front &amp; Back, or launch the Instant QR Scanner to verify multiple IDs continuously.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowInstantScanner(true)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
          >
            <QrCode className="h-4 w-4" />
            <span>Open Instant QR Scanner</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>{flipped ? 'Show Front' : 'Show Back'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRegenerateConfirm(true)}
            disabled={Boolean(busyAction)}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#C5A34A]/50 bg-[#FEFCE8] px-3 text-xs font-semibold text-[#854D0E] hover:bg-[#FEF9C3] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Re-generate</span>
          </button>
        </div>
      </div>

      {/* 3D Interactive Front / Back Card Preview */}
      <div className="perspective-1200 w-full max-w-[680px] mx-auto">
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
          className={`relative w-full aspect-[85.6/54] min-h-[300px] sm:min-h-[340px] transition-transform duration-500 preserve-3d cursor-pointer rounded-2xl shadow-lg ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* ================= FRONT SIDE ================= */}
          <div className="absolute inset-0 backface-hidden rounded-2xl bg-white border border-[#E5EAF1] p-4 sm:p-6 flex flex-col justify-between overflow-hidden">
            <div className="absolute inset-2 rounded-xl border border-[#2563EB]/20 pointer-events-none" />
            <div className="absolute inset-3 rounded-lg border border-[#C5A34A]/30 pointer-events-none" />

            <div className="relative flex items-center justify-between border-b border-[#E5EAF1] pb-2.5 z-10 gap-2">
              <div className="flex items-center gap-2">
                <RikzenLogo size={32} />
                <div>
                  <div className="flex items-center gap-1">
                    <span className="font-display text-sm sm:text-base font-bold tracking-wider text-[#172033]">
                      RIKZEN
                    </span>
                    <span className="font-display text-sm sm:text-base font-bold tracking-wider text-[#C5A34A]">
                      SAFE
                    </span>
                  </div>
                  <p className="text-[10px] text-[#64748B] font-medium">Your Personal Digital Safe</p>
                </div>
              </div>

              <p className="font-display text-[10px] sm:text-[11px] font-bold tracking-wider text-[#2563EB] text-right">
                YOUR LIFE. YOUR RECORDS.
              </p>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-4 my-auto py-2">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="h-20 w-20 sm:h-28 sm:w-28 rounded-xl border-2 border-[#C5A34A] bg-[#F8FAFC] overflow-hidden flex items-center justify-center shrink-0">
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl sm:text-3xl font-bold text-[#2563EB]">
                      {profile.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base sm:text-xl font-bold text-[#172033] truncate">
                      {profile.fullName}
                    </h2>
                    <ShieldCheck className="h-4 w-4 text-[#C5A34A] shrink-0" />
                  </div>

                  <p className="flex items-center gap-1.5 text-xs sm:text-sm font-mono-num font-semibold text-[#172033] truncate">
                    <Phone className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                    <span className="truncate">{profile.mobile || 'Not provided'}</span>
                  </p>

                  <p className="flex items-center gap-1.5 text-xs sm:text-sm font-mono font-bold text-[#C5A34A] truncate">
                    <User className="h-3.5 w-3.5 text-[#C5A34A] shrink-0" />
                    <span className="truncate">{profile.rikzenId}</span>
                  </p>

                  <p className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748B]">
                    <Calendar className="h-3 w-3 text-[#64748B] shrink-0" />
                    <span>Issued: {profile.issuedAt}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="p-1.5 sm:p-2 rounded-xl bg-white border border-[#E5EAF1]">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="RIKZEN Secure Unlock QR Code"
                      className="h-24 w-24 sm:h-32 sm:w-32 qr-crisp"
                    />
                  ) : (
                    <div className="h-24 w-24 sm:h-32 sm:w-32 bg-[#F8FAFC] rounded-lg" />
                  )}
                </div>
                <span className="text-[9px] sm:text-[10px] text-[#2563EB] tracking-wider uppercase font-bold">
                  Scan to Unlock
                </span>
              </div>
            </div>

            <div className="relative z-10 flex items-end justify-between pt-2 border-t border-[#E5EAF1]">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#854D0E]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C5A34A]" />
                <span>Verified Member</span>
              </span>

              <div className="text-right">
                <p className="font-signature text-sm sm:text-base text-[#172033] font-bold">
                  {profile.fullName}
                </p>
                <p className="text-[9px] text-[#64748B] uppercase tracking-wider font-semibold">
                  Authorized Signature
                </p>
              </div>
            </div>
          </div>

          {/* ================= BACK SIDE ================= */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl bg-white border border-[#E5EAF1] p-4 sm:p-6 flex flex-col justify-between overflow-hidden">
            <div className="absolute inset-2 rounded-xl border border-[#2563EB]/20 pointer-events-none" />
            <div className="absolute inset-3 rounded-lg border border-[#C5A34A]/30 pointer-events-none" />

            <div className="relative z-10 flex items-center justify-between border-b border-[#E5EAF1] pb-2.5">
              <div className="flex items-center gap-2">
                <RikzenLogo size={30} />
                <div>
                  <span className="font-display text-sm font-bold text-[#172033]">RIKZEN </span>
                  <span className="font-display text-sm font-bold text-[#C5A34A]">SAFE</span>
                  <p className="text-[10px] text-[#2563EB] font-semibold">Digital Identity Card</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-xs font-bold text-[#C5A34A]">{profile.rikzenId}</p>
                <p className="text-[10px] text-[#64748B]">{profile.fullName}</p>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center my-auto py-1">
              <div className="space-y-2 text-left">
                <h3 className="font-display text-xs font-bold text-[#172033] tracking-wider uppercase">
                  RIKZEN SAFE — PERSONAL DIGITAL SAFE
                </h3>
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  Your private safe for managing Udhaar ledgers, websites, and secure personal records.
                </p>
                <a
                  href="https://rikzensafe.netlify.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#2563EB] hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>rikzensafe.netlify.app</span>
                </a>
                <div className="text-[10px] text-[#64748B] font-mono pt-1 border-t border-[#E5EAF1]">
                  <p>AI Model: {aiModel} · Prompt: {promptSource}</p>
                </div>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="p-1.5 rounded-xl bg-white border border-[#E5EAF1]">
                  <img
                    src={WEBSITE_QR_ASSET_PATH}
                    alt="Official RIKZEN SAFE Website QR Code"
                    className="h-24 w-24 sm:h-30 sm:w-30 qr-crisp"
                  />
                </div>
                <span className="text-[9px] text-[#C5A34A] tracking-wider uppercase font-bold">
                  Website Info QR Only
                </span>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between pt-2 border-t border-[#E5EAF1] text-[10px] text-[#64748B]">
              <span className="font-semibold text-[#172033]">Validity: Lifetime</span>
              <span className="font-semibold text-[#2563EB]">Secure · Smart · Reliable</span>
            </div>
          </div>
        </div>
      </div>

      {/* Notice when rotated v2+ QR key is not yet synced to this browser */}
      {profile.qrLookupId && !activeQrSecret && (profile.qrVersion || 1) >= 2 && (
        <div className="max-w-[680px] mx-auto rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-0.5">
              <p className="font-semibold">
                Card v{profile.qrVersion} key is not stored on this browser yet
              </p>
              <p className="text-amber-800/90 leading-relaxed">
                Scan your previously downloaded v{profile.qrVersion} ID Card once in the Instant QR Scanner to sync it here, or tap Re-generate to issue a fresh active card on this device.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowInstantScanner(true)}
              className="min-h-[36px] rounded-xl bg-white border border-amber-300 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              Sync via Scan
            </button>
            <button
              type="button"
              onClick={() => setShowRegenerateConfirm(true)}
              className="min-h-[36px] rounded-xl bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              Re-generate
            </button>
          </div>
        </div>
      )}

      {/* Download & Print Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-w-[680px] mx-auto">
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPng('front')}
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>Front PNG</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPng('back')}
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4 text-[#2563EB]" />
          <span>Back PNG</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleDownloadPdf()}
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
        >
          <FileDown className="h-4 w-4 text-[#2563EB]" />
          <span>ID PDF</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => void handleShare()}
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
        >
          <Share2 className="h-4 w-4 text-[#2563EB]" />
          <span>Share</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="col-span-2 sm:col-span-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <Printer className="h-4 w-4 text-[#2563EB]" />
          <span>Print</span>
        </button>
      </div>

      {/* Security Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[680px] mx-auto">
        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1">
          <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">Strict QR Security</p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Front QR unlocks your account. Website QR codes and plain text QRs are strictly rejected.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1">
          <Smartphone className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">
            {isCurrentDeviceTrusted ? 'Trusted Device Active' : 'Device Ready'}
          </p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Instant scanner keeps the camera live for scanning multiple ID cards without refreshing.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 space-y-1">
          <Lock className="h-5 w-5 text-[#2563EB]" />
          <p className="text-sm font-semibold text-[#172033]">Revocable Card</p>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Re-generating issues a new QR version and immediately revokes older printed cards.
          </p>
        </div>
      </div>

      {/* Continuous Multi-ID Instant QR Scanner Modal */}
      {showInstantScanner && (
        <QrScannerModal
          mode="verify"
          onClose={() => setShowInstantScanner(false)}
        />
      )}

      {/* Edit Metadata Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMeta}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#172033]">
                Edit ID Card Details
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
                  className="w-full min-h-[42px] rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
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
                  className="w-full min-h-[42px] rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMeta}
                className="flex-1 min-h-[42px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
              >
                {savingMeta ? 'Saving...' : 'Save Details'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Re-generate Confirmation Modal */}
      {showRegenerateConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#172033]">
              Re-generate Digital ID Card?
            </h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              This issues card version {(profile.qrVersion || 1) + 1} and immediately revokes your previous QR code.
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowRegenerateConfirm(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRegenerate()}
                className="flex-1 min-h-[40px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
