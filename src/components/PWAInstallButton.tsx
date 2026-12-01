import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  showAlwaysInSettings?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showAlwaysInSettings = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showAlwaysInSettings) return null;
    return (
      <div className="text-xs text-[#16A34A] font-semibold">
        Installed as Standalone App
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#EFF6FF] border border-[#2563EB]/20 text-[#2563EB] font-semibold hover:bg-[#2563EB] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="h-4 w-4" />
        Install App
      </button>
    );
  }

  if (isIOS || showAlwaysInSettings) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#FFFFFF] text-[#172033] font-semibold hover:border-[#2563EB]/40 hover:bg-[#F5F7FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
          }`}
        >
          <Download className="h-4 w-4 text-[#2563EB]" />
          {isIOS ? 'Install on iOS' : 'Install App'}
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172033]/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#172033]">
                  Install RIKZEN SAFE
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-2 text-[#64748B] hover:text-[#172033] rounded-xl cursor-pointer"
                  aria-label="Close install instructions"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {isIOS ? (
                <ol className="space-y-2.5 text-sm text-[#64748B] list-decimal list-inside">
                  <li>
                    Tap the <Share className="inline h-4 w-4 text-[#2563EB] mx-0.5" />{' '}
                    <span className="text-[#172033] font-semibold">Share</span> button in Safari.
                  </li>
                  <li>
                    Scroll down and select{' '}
                    <span className="text-[#172033] font-semibold">Add to Home Screen</span>.
                  </li>
                  <li>
                    Tap <span className="text-[#172033] font-semibold">Add</span> to open RIKZEN SAFE
                    like a native mobile app.
                  </li>
                </ol>
              ) : (
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Open your browser menu and select{' '}
                  <span className="text-[#172033] font-semibold">Install app</span> or{' '}
                  <span className="text-[#172033] font-semibold">Add to Home screen</span> to
                  install RIKZEN SAFE on Android or Desktop.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#2563EB] py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
