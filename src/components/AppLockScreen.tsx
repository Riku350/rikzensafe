import React, { useState } from 'react';
import { Camera, ShieldCheck, Lock, LogOut, AlertCircle } from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { RikzenLogo } from './RikzenLogo';
import { QrScannerModal } from './QrScannerModal';
import { VerifiedWelcomeModal } from './VerifiedWelcomeModal';
import type { ParsedRikzenQr } from '../lib/idCard';

export const AppLockScreen: React.FC = () => {
  const { profile, unlockAppWithQr, logout } = useSafe();
  const [showScanner, setShowScanner] = useState(false);
  const [showVerifiedWelcome, setShowVerifiedWelcome] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const handleScanSuccess = async (parsed: ParsedRikzenQr) => {
    setIsVerifying(true);
    setScanError(null);
    try {
      const res = await unlockAppWithQr(parsed);
      if (!res.ok) {
        setScanError(res.error || 'Invalid RIKZEN SAFE Card. Please scan your registered ID Card.');
        setIsVerifying(false);
        throw new Error(res.error);
      }
      setShowScanner(false);
      setIsVerifying(false);
      setShowVerifiedWelcome(true);
    } catch (err) {
      setIsVerifying(false);
      throw err;
    }
  };

  if (showVerifiedWelcome) {
    return <VerifiedWelcomeModal onComplete={() => setShowVerifiedWelcome(false)} />;
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#172033] flex flex-col items-center justify-center p-6 sm:p-8">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-8 sm:p-10 space-y-8 text-center animate-fade-up">
        {/* Brand / Logo */}
        <div className="space-y-3">
          <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-[#EFF6FF] border border-[#2563EB]/20 shadow-sm">
            <RikzenLogo size={36} animated />
          </div>
          <p className="font-display text-sm font-bold tracking-wider text-[#2563EB]">RIKZEN SAFE</p>
        </div>

        {/* User Profile Preview */}
        <div className="space-y-4">
          <div className="relative w-20 h-20 mx-auto rounded-2xl bg-[#F5F7FA] border-2 border-[#E5EAF1] overflow-hidden shadow-inner flex items-center justify-center">
            {profile?.photoDataUrl ? (
              <img
                src={profile.photoDataUrl}
                alt={profile.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-2xl font-bold text-[#2563EB]">
                {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'R'}
              </span>
            )}
            <div className="absolute bottom-1 right-1 h-5 w-5 rounded-full bg-[#16A34A] border-2 border-white flex items-center justify-center shadow">
              <Lock className="h-2.5 w-2.5 text-white" />
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#172033]">
              Your Safe Is Locked
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Welcome back, <span className="font-semibold text-[#172033]">{profile?.fullName || 'User'}</span>
            </p>
            <p className="font-mono text-xs font-semibold text-[#C5A34A] pt-0.5">
              {profile?.rikzenId}
            </p>
          </div>
        </div>

        {/* Instructions Card */}
        <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] space-y-2 text-left">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#172033]">
            <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            <span>Secure QR Biometric App Lock</span>
          </div>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Scan your physical or printed RIKZEN Digital ID Card QR code to instantly unlock your dashboard, financial records, and password vault.
          </p>
        </div>

        {/* Scan Button */}
        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setScanError(null);
              setShowScanner(true);
            }}
            disabled={isVerifying}
            className="w-full min-h-[52px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#1D4ED8] shadow-lg shadow-blue-500/25 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60"
          >
            <Camera className="h-5 w-5 text-white" />
            <span>Scan ID Card to Unlock</span>
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-transparent text-xs font-semibold text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out / Switch Account</span>
          </button>
        </div>

        {/* Error Notification */}
        {scanError && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 text-left animate-fade-up">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span className="leading-relaxed">{scanError}</span>
          </div>
        )}
      </div>

      {/* QR Scanner Modal */}
      {showScanner && (
        <QrScannerModal
          mode="unlock"
          onScanSuccess={handleScanSuccess}
          onClose={() => setShowScanner(false)}
          externalError={scanError}
        />
      )}
    </div>
  );
};
