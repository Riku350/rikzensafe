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
  Lock,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { RikzenLogo } from './RikzenLogo';
import { QrScannerModal } from './QrScannerModal';
import { generateRikzenId, generateRecoveryKey, generateQrSecretToken } from '../lib/crypto';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { renderIdCardCanvas, downloadIdCardPng, type ParsedRikzenQr } from '../lib/idCard';
import type { UserProfile } from '../types';

export const AuthOnboarding: React.FC = () => {
  const { firebaseUser, startCreateAccountGoogleSignIn, verifyAndLoginWithQr, completeOnboarding } = useSafe();

  const [mode, setMode] = useState<'welcome' | 'new_account_steps' | 'scanning_qr'>('welcome');
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Onboarding step fields (when signed in with Google but no profile yet)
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
      if (outcome.status === 'existing' || outcome.status === 'new') {
        // If already existing, SafeContext profile is set and App.tsx renders dashboard automatically.
        // If 'new', firebaseUser is authenticated, so we transition to Step 1 of onboarding.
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

  // If user is signed in with Google but hasn't created a profile yet, show onboarding steps
  if (firebaseUser && mode === 'welcome') {
    // Check if profile is missing (handled by App.tsx, but if user reached here, show step 1)
    setTimeout(() => {
      if (mode === 'welcome') setMode('new_account_steps');
    }, 50);
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex flex-col justify-between p-6 md:p-12 relative overflow-hidden">
      {/* Decorative background radiance */}
      <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[#C9A227]/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-[#C9A227]/5 blur-3xl pointer-events-none" />

      {/* Top Header */}
      <header className="max-w-4xl mx-auto w-full flex items-center justify-between pb-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#171717] shadow-lg border border-[#C9A227]/40">
            <RikzenLogo size={32} animated />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#171717] tracking-tight">RIKZEN SAFE</h1>
            <p className="text-xs text-[#777777] font-medium">Private Digital & Financial Vault</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227] bg-[#F7F8FA] border border-[#E8E8E8] px-3.5 py-2 rounded-xl">
          <ShieldCheck className="h-4 w-4" />
          <span>Zero Knowledge Privacy</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-md mx-auto w-full my-auto space-y-6">
        {mode === 'welcome' && (
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#E8E8E8] shadow-2xl p-8 space-y-8 animate-fade-in">
            <div className="text-center space-y-3">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#F7F8FA] border border-[#E8E8E8] shadow-inner">
                <RikzenLogo size={52} animated />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#171717]">Secure Your Digital Life</h2>
              <p className="text-sm text-[#777777] leading-relaxed">
                Manage interest records, udhar, passwords, and private documents with sovereign security.
              </p>
            </div>

            {errorMessage && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-rose-700 text-xs leading-relaxed">
                {errorMessage}
              </div>
            )}

            <div className="space-y-3.5">
              {/* CREATE NEW ACCOUNT */}
              <button
                type="button"
                onClick={() => void handleCreateAccountClick()}
                disabled={loadingGoogle}
                className="w-full flex items-center justify-center gap-3 rounded-2xl bg-[#171717] py-4 px-6 text-sm font-semibold text-white hover:bg-[#333333] transition-all cursor-pointer shadow-lg disabled:opacity-50"
              >
                {loadingGoogle ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#C9A227]" />
                ) : (
                  <Sparkles className="h-5 w-5 text-[#C9A227]" />
                )}
                <span>Create New Account</span>
                <ArrowRight className="h-4 w-4 ml-auto text-[#C9A227]" />
              </button>

              {/* OLD ACCOUNT QR LOGIN */}
              <button
                type="button"
                onClick={() => setMode('scanning_qr')}
                className="w-full flex items-center justify-center gap-3 rounded-2xl bg-[#F7F8FA] border border-[#E8E8E8] py-4 px-6 text-sm font-semibold text-[#171717] hover:bg-[#EEEEEE] transition-all cursor-pointer shadow-sm"
              >
                <QrCode className="h-5 w-5 text-[#C9A227]" />
                <span>Old Account (Scan ID Card)</span>
                <ArrowRight className="h-4 w-4 ml-auto text-[#777777]" />
              </button>
            </div>

            <div className="pt-2 text-center">
              <p className="text-xs text-[#777777]">
                Protected by client-side AES-256-GCM encryption and revocable digital identity cards.
              </p>
            </div>
          </div>
        )}

        {/* ONBOARDING STEPS (When creating new account) */}
        {mode === 'new_account_steps' && (
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#E8E8E8] shadow-2xl p-8 space-y-6 animate-fade-in">
            {/* Step Progress */}
            <div className="flex items-center justify-between pb-4 border-b border-[#E8E8E8]">
              <div>
                <span className="text-xs font-bold text-[#C9A227] uppercase tracking-wider">
                  Step {onboardStep} of 3
                </span>
                <h3 className="font-display text-lg font-bold text-[#171717]">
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
                      s === onboardStep ? 'w-8 bg-[#C9A227]' : s < onboardStep ? 'w-2 bg-[#171717]' : 'w-2 bg-[#E8E8E8]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {errorMessage && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-rose-700 text-xs">
                {errorMessage}
              </div>
            )}

            {/* Step 1: Profile Info */}
            {onboardStep === 1 && (
              <form onSubmit={handleProceedToStep2} className="space-y-5">
                <div className="flex flex-col items-center justify-center space-y-3">
                  <div className="relative group">
                    <div className="h-24 w-24 rounded-2xl bg-[#F7F8FA] border-2 border-[#C9A227] overflow-hidden flex items-center justify-center shadow-md">
                      {photoDataUrl ? (
                        <img src={photoDataUrl} alt="Profile preview" className="h-full w-full object-cover" />
                      ) : (
                        <User className="h-10 w-10 text-[#777777]" />
                      )}
                    </div>
                    <label
                      htmlFor="avatar-upload"
                      className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#171717] text-[#C9A227] shadow-lg cursor-pointer hover:bg-[#333333] transition-colors"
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
                  <span className="text-xs text-[#777777]">Tap icon to add profile photo</span>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#777777]">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-3.5 h-4 w-4 text-[#777777]" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] py-3 pl-10 pr-4 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#777777]">Mobile Number (Optional)</label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-[#777777]" />
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] py-3 pl-10 pr-4 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#171717] py-3.5 text-sm font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer shadow-md"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4 text-[#C9A227]" />
                </button>
              </form>
            )}

            {/* Step 2: Recovery Key & Unique ID */}
            {onboardStep === 2 && (
              <form onSubmit={(e) => void handleProceedToStep3(e)} className="space-y-5">
                <div className="rounded-2xl bg-[#F7F8FA] border border-[#E8E8E8] p-4 space-y-2">
                  <span className="text-xs font-semibold text-[#777777]">Generated RIKZEN ID</span>
                  <div className="font-mono text-lg font-bold text-[#C9A227] tracking-wider">{rikzenId}</div>
                  <p className="text-xs text-[#777777] leading-relaxed">
                    This unique sovereign identifier is embedded into your Digital ID card QR code.
                  </p>
                </div>

                <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold">
                    <KeyRound className="h-4 w-4 text-[#C9A227]" />
                    <span>Offline Master Recovery Key</span>
                  </div>
                  <div className="font-mono text-xs font-bold text-[#171717] bg-white p-3 rounded-xl border border-amber-200 select-all tracking-wider text-center">
                    {recoveryKey}
                  </div>
                  <p className="text-xs text-[#777777] leading-relaxed">
                    Save this recovery key securely. It allows you to restore your vault and credentials if your device is lost.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(recoveryKey);
                      setCopiedRecovery(true);
                      setTimeout(() => setCopiedRecovery(false), 3000);
                    }}
                    className="w-full py-2 rounded-xl bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    {copiedRecovery ? 'Recovery Key Copied!' : 'Copy Recovery Key'}
                  </button>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setOnboardStep(1)}
                    className="w-1/3 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] py-3 text-xs font-semibold text-[#777777] hover:text-[#171717] transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOnboarding}
                    className="w-2/3 flex items-center justify-center gap-2 rounded-xl bg-[#171717] py-3 text-sm font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer shadow-md disabled:opacity-50"
                  >
                    {isSubmittingOnboarding ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#C9A227]" />
                    ) : (
                      <>
                        <span>Generate ID Card</span>
                        <ArrowRight className="h-4 w-4 text-[#C9A227]" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Step 3: Success & Digital ID Card Preview */}
            {onboardStep === 3 && (
              <div className="space-y-5 text-center">
                <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <div>
                  <h4 className="font-display text-xl font-bold text-[#171717]">Digital ID Card Ready</h4>
                  <p className="text-xs text-[#777777] mt-1">
                    Your sovereign RIKZEN SAFE ID Card has been generated successfully.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#F7F8FA] border border-[#E8E8E8] space-y-2">
                  <div className="font-mono text-sm font-bold text-[#C9A227]">{rikzenId}</div>
                  <div className="text-xs text-[#777777]">
                    Cardholder: <span className="text-[#171717] font-semibold">{fullName}</span>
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
                    className="w-1/2 flex items-center justify-center gap-2 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] py-3 text-xs font-semibold text-[#171717] hover:bg-[#EEEEEE] transition-colors cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-[#C9A227]" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="w-1/2 flex items-center justify-center gap-2 rounded-xl bg-[#171717] py-3 text-xs font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer shadow-md"
                  >
                    <span>Open Safe</span>
                    <ArrowRight className="h-4 w-4 text-[#C9A227]" />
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
      <footer className="max-w-4xl mx-auto w-full pt-8 text-center text-xs text-[#777777]">
        RIKZEN SAFE — Sovereign Privacy & Financial Vault. All rights reserved.
      </footer>
    </div>
  );
};
