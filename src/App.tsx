import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  CreditCard,
  Home,
  Settings,
  X,
  Sparkles,
  Download,
  ArrowRight,
  FolderGit2,
  HandCoins,
  QrCode,
  Loader2,
  Lock,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SafeProvider, useSafe } from './context/SafeContext';
import { RikzenLogo } from './components/RikzenLogo';
import { AuthOnboarding } from './components/AuthOnboarding';
import { AppLockScreen } from './components/AppLockScreen';
import { DashboardView } from './components/DashboardView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { downloadIdCardPng } from './lib/idCard';
import type { NavTab } from './types';

// Lazy-load secondary views so initial Dashboard bundle stays fast & lightweight
const ProjectsView = lazy(() =>
  import('./components/ProjectsView').then((m) => ({ default: m.ProjectsView }))
);
const UdharView = lazy(() =>
  import('./components/UdharView').then((m) => ({ default: m.UdharView }))
);
const QrScannerView = lazy(() =>
  import('./components/QrScannerView').then((m) => ({ default: m.QrScannerView }))
);
const DigitalIdView = lazy(() =>
  import('./components/DigitalIdView').then((m) => ({ default: m.DigitalIdView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'projects', label: 'My Websites', mobileLabel: 'Sites', icon: FolderGit2 },
  { id: 'udhar', label: 'Udhaar', mobileLabel: 'Udhaar', icon: HandCoins },
  { id: 'scanner', label: 'QR Scanner', mobileLabel: 'Scanner', icon: QrCode },
  { id: 'id', label: 'My ID', mobileLabel: 'My ID', icon: CreditCard },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

const ViewFallback: React.FC = () => (
  <div className="flex items-center justify-center py-20 text-xs font-medium text-[#64748B] gap-2">
    <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
    <span>Loading section...</span>
  </div>
);

const AppShell: React.FC = () => {
  const {
    firebaseUser,
    authReady,
    profileLoading,
    profile,
    settings,
    onboardingCardPreview,
    dismissOnboardingCardPreview,
    toasts,
    dismissToast,
    activeQrSecret,
    isLocked,
    lockApp,
  } = useSafe();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  // Reset scroll position to top cleanly on tab change (both desktop independent scroll and mobile document scroll)
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Loading Skeleton
  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-dvh bg-[#FFFFFF] text-[#172033] flex flex-col items-center justify-center p-6 gap-5">
        <RikzenLogo size={68} animated />
        <div className="space-y-2 text-center">
          <p className="font-display text-lg font-bold tracking-wider text-[#2563EB]">RIKZEN SAFE</p>
          <div className="h-1.5 w-40 rounded-full bg-[#E5EAF1] overflow-hidden mx-auto">
            <div className="h-full w-1/2 rounded-full bg-[#2563EB] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Toast Overlay
  const toastPortal = (
    <div className="no-print fixed top-4 right-4 z-[70] flex flex-col gap-2 max-w-xs w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-xl px-4 py-3 text-xs font-semibold shadow-xl border backdrop-blur-md flex items-center justify-between gap-2 ${
            t.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : t.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-white border-[#E5EAF1] text-[#172033]'
          }`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="p-1 text-[#64748B] hover:text-[#172033] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );

  // Unauthenticated or First-Time Onboarding
  if (!firebaseUser || !profile) {
    return (
      <>
        <OfflineIndicator />
        {toastPortal}
        <AuthOnboarding />
      </>
    );
  }

  // Application Locked via QR App Lock
  if (firebaseUser && profile && isLocked) {
    return (
      <>
        <OfflineIndicator />
        {toastPortal}
        <AppLockScreen />
      </>
    );
  }

  // Newly onboarded Digital ID Card preview handoff
  if (onboardingCardPreview) {
    return (
      <>
        <OfflineIndicator />
        {toastPortal}
        <div className="min-h-dvh bg-[#FFFFFF] text-[#172033] flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-7 space-y-6 text-center animate-fade-up">
            <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/30">
              <Sparkles className="h-7 w-7" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#172033]">Digital ID Card Ready</h2>
              <p className="text-xs text-[#64748B] mt-1">
                Your sovereign RIKZEN SAFE ID Card has been generated successfully.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] space-y-1.5">
              <div className="font-mono text-sm font-bold text-[#C5A34A]">{onboardingCardPreview.rikzenId}</div>
              <div className="text-xs text-[#64748B]">
                Cardholder: <span className="text-[#172033] font-semibold">{onboardingCardPreview.fullName}</span>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  void downloadIdCardPng(onboardingCardPreview, 'front', activeQrSecret);
                }}
                className="flex-1 min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
              >
                <Download className="h-4 w-4 text-[#2563EB]" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={dismissOnboardingCardPreview}
                className="flex-1 min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4 text-white" />
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  const isCompact = settings?.uiDensity === 'compact';

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden print:h-auto print:overflow-visible bg-[#FFFFFF] text-[#172033] flex overflow-x-clip">
      <OfflineIndicator />
      {toastPortal}

      {/* Desktop Left Sidebar — independently scrollable on short screens */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:h-full lg:overflow-y-auto overscroll-y-contain border-r border-[#E5EAF1] bg-[#F8FAFC] px-4 py-6 justify-between">
        <div className="space-y-7">
          <div className="flex items-center gap-3 px-2">
            <RikzenLogo size={36} />
            <div className="min-w-0">
              <p className="font-display text-base font-bold tracking-wider text-[#172033] whitespace-nowrap">
                RIKZEN SAFE
              </p>
              <p className="text-[11px] font-mono font-semibold text-[#C5A34A] truncate">
                {profile.rikzenId}
              </p>
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Main Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#172033] hover:bg-white'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : ''}`} />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-[#E5EAF1]">
          <button
            type="button"
            onClick={lockApp}
            className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock Safe</span>
          </button>
          <PWAInstallButton />
        </div>
      </aside>

      {/* Main Content Shell — scrolls independently from desktop sidebar, native document scroll on mobile */}
      <div
        ref={mainScrollRef}
        className="flex-1 min-w-0 min-h-0 flex flex-col lg:h-full lg:overflow-y-auto overscroll-y-contain print:h-auto print:overflow-visible"
      >
        {/* Compact Mobile / Tablet Sticky Header */}
        <header className="no-print sticky top-0 z-30 h-14 shrink-0 bg-white/95 backdrop-blur-md border-b border-[#E5EAF1] px-4 sm:px-6 flex items-center justify-between gap-4 lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <RikzenLogo size={28} />
            <span className="font-display text-sm font-bold tracking-wider text-[#172033] whitespace-nowrap">
              RIKZEN SAFE
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={lockApp}
              aria-label="Lock Safe Now"
              title="Lock Safe Now"
              className="min-h-[36px] px-2.5 flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] text-xs font-semibold text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock</span>
            </button>
            <PWAInstallButton compact />
          </div>
        </header>

        {/* Active View Canvas */}
        <main
          className={`flex-1 w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 print:max-w-none print:p-0 ${
            isCompact ? 'pt-4 pb-24 lg:pb-8' : 'pt-5 sm:pt-7 pb-24 lg:pb-10'
          }`}
        >
          {activeTab === 'home' && <DashboardView onNavigate={setActiveTab} />}
          <Suspense fallback={<ViewFallback />}>
            {activeTab === 'projects' && <ProjectsView />}
            {activeTab === 'udhar' && <UdharView />}
            {activeTab === 'scanner' && <QrScannerView />}
            {activeTab === 'id' && <DigitalIdView />}
            {activeTab === 'settings' && <SettingsView />}
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5EAF1] pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
      >
        <div className="grid grid-cols-6 h-16 max-w-xl mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#2563EB] font-bold' : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${isActive ? 'text-[#2563EB]' : ''}`} />
                <span className="text-[10px] tracking-tight leading-none truncate max-w-full">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <SafeProvider>
        <AppShell />
      </SafeProvider>
    </ErrorBoundary>
  );
}
