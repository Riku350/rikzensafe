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
    }, 2800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [profile?.fullName, settings?.voiceWelcomeEnabled, onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/95 backdrop-blur-md p-6 animate-fade-in">
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-8 text-center space-y-6 animate-fade-up">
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
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0FDF4] border border-[#DCFCE7] text-xs font-semibold text-[#16A34A] mb-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>ID VERIFIED</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#172033]">
            {profile?.fullName || 'User'}
          </h2>
          <p className="font-mono text-xs font-semibold text-[#C5A34A]">
            {profile?.rikzenId}
          </p>
        </div>

        {/* Confirmation message */}
        <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] space-y-1">
          <p className="text-xs font-semibold text-[#172033]">Your identity has been confirmed.</p>
          <p className="text-[11px] text-[#64748B]">
            {profile?.fullName ? `${profile.fullName.split(' ')[0]}, aapki ID confirm ho gayi hai. RIKZEN SAFE mein aapka swagat hai.` : 'Aapki ID confirm ho gayi hai.'}
          </p>
        </div>

        <div className="flex justify-center">
          <div className="h-1.5 w-32 rounded-full bg-[#E5EAF1] overflow-hidden">
            <div className="h-full w-full rounded-full bg-[#2563EB] animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
};
