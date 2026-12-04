import React, { useState } from 'react';
import {
  ShieldCheck,
  QrCode,
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  KeyRound,
  User,
  Phone,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { RikzenLogo } from './RikzenLogo';
import { QrScannerModal } from './QrScannerModal';
import { generateRikzenId, generateRecoveryKey, generateQrSecretToken } from '../lib/crypto';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { downloadIdCardPng, type ParsedRikzenQr } from '../lib/idCard';
import type { UserProfile } from '../types';

export const AuthOnboarding: React.FC = () => {
  const {
    firebaseUser,
    startCreateAccountGoogleSignIn,
    verifyAndLoginWithQr,
    completeOnboarding,
    dismissOnboardingCardPreview,
  } = useSafe();

  const [mode, setMode] = useState<'welcome' | 'new_account_steps' | 'scanning_qr'>('welcome');
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Onboarding step fields
  const [onboardStep, setOnboardStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [mobile, setMobile] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState(firebaseUser?.photoURL || '');
  const [rikzenId] = useState(() => generateRikzenId());
  const [recoveryKey] = useState(() => generateRecoveryKey());
  const [qrSecretToken] = useState(() => generateQrSecretToken());
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [createdProfileForPreview, setCreatedProfileForPreview] = useState<UserProfile | null>(null);
  const [isSubmittingOnboarding, setIsSubmittingOnboarding] = useState(false);

  const handleCreateAccountClick = async () => {
    setLoadingGoogle(true);
    setErrorMessage(null);
    try {
      const outcome = await startCreateAccountGoogleSignIn();
      if (outcome.status === 'redirecting') {
        return;
      }
      if (outcome.status === 'existing' || outcome.status === 'new') {
        if (outcome.status === 'new') {
          if (firebaseUser?.displayName && !fullName) {
            setFullName(firebaseUser.displayName);
          }
          if (firebaseUser?.photoURL && !photoDataUrl) {
            setPhotoDataUrl(firebaseUser.photoURL);
          }
          setMode('new_account_steps');
        }
      } else if (outcome.status === 'error') {
        setErrorMessage(outcome.error || 'Google sign-in failed.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in encountered an error.');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 300, 0.85);
      setPhotoDataUrl(compressed);
    } catch {
      setErrorMessage('Unable to process selected image.');
    }
  };

  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    setErrorMessage(null);
    setOnboardStep(2);
  };

  const handleProceedToStep3 = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmittingOnboarding(true);

    try {
      const profile = await completeOnboarding({
        fullName: fullName.trim(),
        mobile: mobile.trim(),
        photoDataUrl,
        rikzenId,
        recoveryKey,
        qrSecretToken,
      });
      setCreatedProfileForPreview(profile);
      setOnboardStep(3);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create RIKZEN SAFE profile.');
    } finally {
      setIsSubmittingOnboarding(false);
    }
  };

  const handleQrScanSuccess = async (parsed: ParsedRikzenQr) => {
    setLoadingGoogle(true);
    setErrorMessage(null);
    try {
      const res = await verifyAndLoginWithQr(parsed);
      if (res.redirecting) return;
      if (!res.ok) {
        setErrorMessage(res.error || 'QR verification failed.');
        setMode('welcome');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'QR login failed.');
      setMode('welcome');
    } finally {
      setLoadingGoogle(false);
    }
  };

  if (firebaseUser && mode === 'welcome' && !createdProfileForPreview) {
    setTimeout(() => {
      if (mode === 'welcome') setMode('new_account_steps');
    }, 50);
  }

  return (
    <div className="min-h-dvh bg-[#FFFFFF] text-[#172033] flex flex-col justify-between p-5 sm:p-6 md:p-10 relative overflow-x-clip">
      {/* Subtle Blue & Gold Radiance */}
      <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[#2563EB]/5 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-[#C5A34A]/8 blur-3xl pointer-events-none" />

      {/* Header */}
      <header className="max-w-4xl mx-auto w-full flex items-center justify-between pb-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFFFFF] shadow-sm border border-[#E5EAF1]">
            <RikzenLogo size={32} animated />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#172033] tracking-tight">RIKZEN SAFE</h1>
            <p className="text-xs text-[#64748B] font-medium">Private Digital & Financial Vault</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#E5EAF1] px-3.5 py-2 rounded-xl">
          <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
          <span>Zero Knowledge Privacy</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-md mx-auto w-full my-auto space-y-6">
        {mode === 'welcome' && (
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#E5EAF1] shadow-xl p-8 space-y-8 animate-fade-up">
            <div className="text-center space-y-3">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#F5F7FA] border border-[#E5EAF1] shadow-inner">
                <RikzenLogo size={52} animated />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#172033]">Your Personal Digital Safe</h2>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Your money records, passwords, and important documents, securely organized.
              </p>
            </div>

            {errorMessage && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-rose-800 text-xs leading-relaxed">
                {errorMessage}
              </div>
            )}

            <div className="space-y-3.5">
              {/* CREATE NEW ACCOUNT */}
              <button
                type="button"
                onClick={() => void handleCreateAccountClick()}
                disabled={loadingGoogle}
                className="w-full min-h-[52px] flex items-center justify-center gap-3 rounded-2xl bg-[#2563EB] py-4 px-6 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-all cursor-pointer shadow-lg shadow-blue-500/20 disabled:opacity-50"
              >
                {loadingGoogle ? (
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                ) : (
                  <Sparkles className="h-5 w-5 text-white/90" />
                )}
                <span>Create New Account</span>
                <ArrowRight className="h-4 w-4 ml-auto text-white/80" />
              </button>

              {/* OLD ACCOUNT QR LOGIN */}
              <button
                type="button"
                onClick={() => setMode('scanning_qr')}
                className="w-full min-h-[52px] flex items-center justify-center gap-3 rounded-2xl bg-[#FFFFFF] border border-[#E5EAF1] py-4 px-6 text-sm font-semibold text-[#172033] hover:bg-[#F5F7FA] transition-all cursor-pointer shadow-sm"
              >
                <QrCode className="h-5 w-5 text-[#2563EB]" />
                <span>Old Account</span>
                <ArrowRight className="h-4 w-4 ml-auto text-[#64748B]" />
              </button>
            </div>

            <div className="pt-2 text-center">
              <p className="text-xs text-[#64748B]">
                Protected by client-side AES-256-GCM encryption &amp; lifetime fixed Digital ID cards.
              </p>
            </div>
          </div>
        )}

        {/* ONBOARDING STEPS */}
        {mode === 'new_account_steps' && (
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#E5EAF1] shadow-xl p-8 space-y-6 animate-fade-up">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5EAF1]">
              <div>
                <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                  Step {onboardStep} of 3
                </span>
                <h3 className="font-display text-lg font-bold text-[#172033]">
                  {onboardStep === 1 && 'Personal Profile'}
                  {onboardStep === 2 && 'Security & Recovery Key'}
                  {onboardStep === 3 && 'Your Digital ID Card'}
                </h3>
              </div>
              <div className="flex gap-1.5">
                {[1, 2, 3].map((s) => (
                  <div
                    key={s}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      s === onboardStep ? 'w-8 bg-[#2563EB]' : s < onboardStep ? 'w-2 bg-[#172033]' : 'w-2 bg-[#E5EAF1]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {errorMessage && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-rose-800 text-xs">
                {errorMessage}
              </div>
            )}

            {/* Step 1 */}
            {onboardStep === 1 && (
              <form onSubmit={handleProceedToStep2} className="space-y-5">
                <div className="flex flex-col items-center justify-center space-y-3">
                  <div className="relative group">
                    <div className="h-24 w-24 rounded-2xl bg-[#F5F7FA] border-2 border-[#2563EB]/40 overflow-hidden flex items-center justify-center shadow-md">
                      {photoDataUrl ? (
                        <img src={photoDataUrl} alt="Profile preview" className="h-full w-full object-cover" />
                      ) : (
                        <User className="h-10 w-10 text-[#64748B]" />
                      )}
                    </div>
                    <label
                      htmlFor="avatar-upload"
                      className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-lg cursor-pointer hover:bg-[#1D4ED8] transition-colors"
                      title="Upload photo"
                    >
                      <Camera className="h-4 w-4" />
                    </label>
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handlePhotoSelect(e)}
                    />
                  </div>
                  <span className="text-xs text-[#64748B]">Tap icon to add profile photo</span>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#64748B]">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] py-3 pl-10 pr-4 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#64748B]">Mobile Number (Optional)</label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] py-3 pl-10 pr-4 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none font-mono-num"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-md"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4 text-white" />
                </button>
              </form>
            )}

            {/* Step 2 */}
            {onboardStep === 2 && (
              <form onSubmit={(e) => void handleProceedToStep3(e)} className="space-y-5">
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-4 space-y-2">
                  <span className="text-xs font-semibold text-[#64748B]">Generated RIKZEN SAFE ID</span>
                  <div className="font-mono text-lg font-bold text-[#C5A34A] tracking-wider">{rikzenId}</div>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    This unique sovereign identifier is embedded into your Digital ID card QR code.
                  </p>
                </div>

                <div className="rounded-2xl bg-[#EFF6FF] border border-[#2563EB]/25 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[#2563EB] text-xs font-semibold">
                    <KeyRound className="h-4 w-4 text-[#2563EB]" />
                    <span>Offline Master Recovery Key</span>
                  </div>
                  <div className="font-mono text-xs font-bold text-[#172033] bg-white p-3 rounded-xl border border-[#2563EB]/30 select-all tracking-wider text-center">
                    {recoveryKey}
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Save this recovery key securely. It allows you to restore your vault and credentials if your device is lost.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(recoveryKey);
                      setCopiedRecovery(true);
                      setTimeout(() => setCopiedRecovery(false), 3000);
                    }}
                    className="w-full py-2.5 rounded-xl bg-white border border-[#2563EB]/40 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                  >
                    {copiedRecovery ? 'Recovery Key Copied!' : 'Copy Recovery Key'}
                  </button>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setOnboardStep(1)}
                    className="w-1/3 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] py-3 text-xs font-semibold text-[#64748B] hover:text-[#172033] transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOnboarding}
                    className="w-2/3 flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-md disabled:opacity-50"
                  >
                    {isSubmittingOnboarding ? (
                      <Loader2 className="h-4 w-4 animate-spin text-white" />
                    ) : (
                      <>
                        <span>Generate ID Card</span>
                        <ArrowRight className="h-4 w-4 text-white" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Step 3 */}
            {onboardStep === 3 && (
              <div className="space-y-5 text-center">
                <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <div>
                  <h4 className="font-display text-xl font-bold text-[#172033]">Digital ID Card Ready</h4>
                  <p className="text-xs text-[#64748B] mt-1">
                    Your sovereign RIKZEN SAFE ID Card has been generated successfully.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] space-y-2">
                  <div className="font-mono text-sm font-bold text-[#C5A34A]">{rikzenId}</div>
                  <div className="text-xs text-[#64748B]">
                    Cardholder: <span className="text-[#172033] font-semibold">{fullName}</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (createdProfileForPreview) {
                        void downloadIdCardPng(createdProfileForPreview, 'front', qrSecretToken);
                      }
                    }}
                    className="w-1/2 flex items-center justify-center gap-2 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] py-3 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] transition-colors cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-[#2563EB]" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={dismissOnboardingCardPreview}
                    className="w-1/2 flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-md"
                  >
                    <span>Open Safe</span>
                    <ArrowRight className="h-4 w-4 text-white" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* QR Scanner Modal for Old Account Login */}
        {mode === 'scanning_qr' && (
          <QrScannerModal
            onScanSuccess={(parsed) => void handleQrScanSuccess(parsed)}
            onClose={() => setMode('welcome')}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-4xl mx-auto w-full pt-8 text-center text-xs text-[#64748B]">
        RIKZEN SAFE — Sovereign Privacy & Financial Vault. All rights reserved.
      </footer>
    </div>
  );
};
