import React, { useState } from 'react';
import {
  CreditCard,
  Home,
  KeyRound,
  Lock,
  ReceiptIndianRupee,
  Settings,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SafeProvider, useSafe } from './context/SafeContext';
import { RikzenLogo } from './components/RikzenLogo';
import { AuthOnboarding } from './components/AuthOnboarding';
import { DashboardView } from './components/DashboardView';
import { HisaabView } from './components/HisaabView';
import { VaultView } from './components/VaultView';
import { DigitalIdView } from './components/DigitalIdView';
import { SettingsView } from './components/SettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { FinancialRecord, HisaabSubTab, NavTab, VaultSubTab } from './types';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'hisaab', label: 'Hisaab', icon: ReceiptIndianRupee },
  { id: 'vault', label: 'Vault', icon: KeyRound },
  { id: 'id', label: 'ID Card', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const AppShell: React.FC = () => {
  const {
    firebaseUser,
    authReady,
    profileLoading,
    profile,
    toasts,
    dismissToast,
  } = useSafe();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [hisaabSubTab, setHisaabSubTab] = useState<HisaabSubTab>('interest');
  const [vaultSubTab, setVaultSubTab] = useState<VaultSubTab>('passwords');

  const [externalAddFinancial, setExternalAddFinancial] = useState<{
    type: 'interest' | 'udhar';
    nonce: number;
  } | null>(null);
  const [externalPayRecord, setExternalPayRecord] = useState<{
    record: FinancialRecord | null;
    nonce: number;
  } | null>(null);

  const handleQuickAddFinancial = (type: 'interest' | 'udhar') => {
    setHisaabSubTab(type);
    setActiveTab('hisaab');
    setExternalAddFinancial({ type, nonce: Date.now() });
  };

  const handleQuickRecordPayment = (record?: FinancialRecord) => {
    if (record) setHisaabSubTab(record.recordType);
    setActiveTab('hisaab');
    setExternalPayRecord({ record: record ?? null, nonce: Date.now() });
  };

  const handleOpenVaultTab = (sub: VaultSubTab) => {
    setVaultSubTab(sub);
    setActiveTab('vault');
  };

  const handleOpenHisaabTab = (sub: HisaabSubTab) => {
    setHisaabSubTab(sub);
    setActiveTab('hisaab');
  };

  // Loading Skeleton
  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex flex-col items-center justify-center p-6 gap-5">
        <RikzenLogo size={68} animated />
        <div className="space-y-2 text-center">
          <p className="font-display text-lg font-bold tracking-wider text-[#C9A227]">RIKZEN SAFE</p>
          <div className="h-1.5 w-40 rounded-full bg-[#E8E8E8] overflow-hidden mx-auto">
            <div className="h-full w-1/2 rounded-full bg-[#C9A227] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Toast Overlay
  const toastPortal = (
    <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-xs w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-xl px-4 py-3 text-xs font-semibold shadow-xl border backdrop-blur-md flex items-center justify-between gap-2 ${
            t.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : t.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-white border-[#E8E8E8] text-[#171717]'
          }`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="p-1 text-[#777777] hover:text-[#171717] cursor-pointer"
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

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex">
      <OfflineIndicator />
      {toastPortal}

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-[#E8E8E8] bg-[#F7F8FA] px-4 py-6 justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-3 px-2">
            <RikzenLogo size={36} />
            <div className="min-w-0">
              <p className="font-display text-base font-bold tracking-wider text-[#171717] whitespace-nowrap">
                RIKZEN SAFE
              </p>
              <p className="text-[11px] font-mono font-semibold text-[#C9A227] truncate">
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
                  className={`w-full min-h-[46px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#171717] text-white shadow-md'
                      : 'text-[#777777] hover:text-[#171717] hover:bg-white'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#C9A227]' : ''}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E8E8E8]">
          <PWAInstallButton />
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Compact Mobile / Tablet Sticky Header */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 backdrop-blur-md border-b border-[#E8E8E8] px-4 sm:px-6 flex items-center justify-between gap-4 lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <RikzenLogo size={28} />
            <span className="font-display text-sm font-bold tracking-wider text-[#171717] whitespace-nowrap">
              RIKZEN SAFE
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-24 lg:pb-10">
          {activeTab === 'home' && (
            <DashboardView
              onNavigate={setActiveTab}
              onQuickAddFinancial={handleQuickAddFinancial}
              onQuickRecordPayment={handleQuickRecordPayment}
              onOpenVaultTab={handleOpenVaultTab}
              onOpenHisaabTab={handleOpenHisaabTab}
            />
          )}
          {activeTab === 'hisaab' && (
            <HisaabView
              activeSubTab={hisaabSubTab}
              onChangeSubTab={setHisaabSubTab}
              externalAddTrigger={externalAddFinancial}
              externalPayRecord={externalPayRecord}
            />
          )}
          {activeTab === 'vault' && (
            <VaultView activeSubTab={vaultSubTab} onChangeSubTab={setVaultSubTab} />
          )}
          {activeTab === 'id' && <DigitalIdView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 Primary Destinations) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E8E8E8] pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#171717] font-bold' : 'text-[#777777] hover:text-[#171717]'
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-[#C9A227]' : ''}`} />
                <span className="text-[10px] tracking-tight">{item.label}</span>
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
