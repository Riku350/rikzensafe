import React, { useEffect } from 'react';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { speakHindiWelcome } from '../lib/speech';

interface VerifiedWelcomeModalProps {
  onComplete: () => void;
}

export const VerifiedWelcomeModal: React.FC<VerifiedWelcomeModalProps> = ({ onComplete }) => {
  const { profile, settings } = useSafe();

  useEffect(() => {
    const isVoiceEnabled = settings?.voiceWelcomeEnabled ?? true;
    if (isVoiceEnabled && profile?.fullName) {
      speakHindiWelcome(profile.fullName);
    }

    const timer = window.setTimeout(() => {
      onComplete();
    }, 1600);

    return () => {
      window.clearTimeout(timer);
    };
  }, [profile?.fullName, settings?.voiceWelcomeEnabled, onComplete]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center bg-white/95 backdrop-blur-md p-6 animate-fade-in">
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-8 text-center space-y-5 animate-fade-up">
        {/* User Photo with Verified Badge */}
        <div className="relative w-24 h-24 mx-auto rounded-2xl bg-[#F5F7FA] border-2 border-[#2563EB]/30 overflow-hidden shadow-lg flex items-center justify-center">
          {profile?.photoDataUrl ? (
            <img
              src={profile.photoDataUrl}
              alt={profile.fullName}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="font-display text-3xl font-bold text-[#2563EB]">
              {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'R'}
            </span>
          )}
          <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[#16A34A] border-2 border-white flex items-center justify-center shadow">
            <CheckCircle2 className="h-4 w-4 text-white" />
          </div>
        </div>

        {/* Name & ID */}
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A34A] tracking-wide uppercase">
            <ShieldCheck className="h-4 w-4" />
            <span>ID Verified</span>
          </p>
          <h2 className="font-display text-xl font-bold text-[#172033]">
            {profile?.fullName || 'User'}
          </h2>
          <p className="font-mono text-xs font-semibold text-[#C5A34A]">
            {profile?.rikzenId}
          </p>
        </div>

        {/* Confirmation message */}
        <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF1] space-y-1">
          <p className="text-xs font-semibold text-[#172033]">Your identity has been confirmed.</p>
          <p className="text-xs text-[#64748B]">
            {profile?.fullName
              ? `${profile.fullName.split(' ')[0]}, aapki ID confirm ho gayi hai. Welcome to RIKZEN SAFE!`
              : 'Aapki ID confirm ho gayi hai. Welcome to RIKZEN SAFE!'}
          </p>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="w-full min-h-[42px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
        >
          Continue
        </button>
      </div>
    </div>
  );
};
