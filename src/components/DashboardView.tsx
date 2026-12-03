import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Globe,
  HandCoins,
  Percent,
  QrCode,
  User,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import {
  computeByaajSummary,
  computeUdharSummary,
  formatINR,
  getDaysUntilReturn,
} from '../lib/udharPdf';
import { QrScannerModal } from './QrScannerModal';
import type { NavTab } from '../types';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { profile, projects, udharReminders, byaajRecords } = useSafe();
  const [showInstantScanner, setShowInstantScanner] = useState(false);

  const firstName = profile?.fullName.split(' ')[0] || 'Member';

  const metrics = useMemo(() => {
    let udhaarRemaining = 0;
    let udhaarActive = 0;
    let dueSoonCount = 0;

    for (const r of udharReminders) {
      const s = computeUdharSummary(r);
      udhaarRemaining += s.remainingBalance;
      if (!s.isSettled) {
        udhaarActive++;
        const d = getDaysUntilReturn(r.returnDate);
        if (d !== null && d <= 5) dueSoonCount++;
      }
    }

    let byaajRemaining = 0;
    let byaajActive = 0;
    for (const b of byaajRecords) {
      const s = computeByaajSummary(b);
      byaajRemaining += s.remainingBalance;
      if (!s.isSettled) {
        byaajActive++;
        const d = getDaysUntilReturn(b.collectionDate);
        if (d !== null && d <= 5) dueSoonCount++;
      }
    }

    return {
      websitesCount: projects.length,
      udhaarRemaining,
      udhaarActive,
      byaajRemaining,
      byaajActive,
      dueSoonCount,
    };
  }, [projects, udharReminders, byaajRecords]);

  return (
    <div className="space-y-6 pb-8 min-w-0">
      {/* Clean Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-2xl border border-[#E5EAF1] p-5 sm:p-6">
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-14 w-14 rounded-2xl bg-[#EFF6FF] border border-[#2563EB]/25 overflow-hidden flex items-center justify-center shrink-0">
            {profile?.photoDataUrl ? (
              <img
                src={profile.photoDataUrl}
                alt={profile.fullName}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-6 w-6 text-[#2563EB]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-mono font-semibold text-[#2563EB] truncate">
              {profile?.rikzenId} · Active Safe
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#172033] mt-0.5 truncate">
              Welcome back, {firstName}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Manage your Udhaar ledger, Byaaj accounts, websites, and Digital ID in one place.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowInstantScanner(true)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
          >
            <QrCode className="h-4 w-4" />
            <span>Instant QR Scanner</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('id')}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-white px-4 text-xs sm:text-sm font-semibold text-[#172033] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <CreditCard className="h-4 w-4 text-[#2563EB]" />
            <span>My Digital ID</span>
          </button>
        </div>
      </div>

      {/* Upcoming Due Alert Strip */}
      {metrics.dueSoonCount > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              You have <strong>{metrics.dueSoonCount}</strong> Udhaar / Byaaj{' '}
              {metrics.dueSoonCount === 1 ? 'account' : 'accounts'} due within 5 days or overdue.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('udhar')}
            className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            Review Ledger →
          </button>
        </div>
      )}

      {/* Live Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('udhar')}
          className="text-left bg-white rounded-2xl p-5 border border-[#E5EAF1] hover:border-[#2563EB]/40 transition-colors cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">Normal Udhaar Pending</p>
            <p className="font-display text-2xl font-bold text-[#2563EB] tabular-nums mt-1 truncate">
              {formatINR(metrics.udhaarRemaining)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              {metrics.udhaarActive} active {metrics.udhaarActive === 1 ? 'account' : 'accounts'}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <HandCoins className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('udhar')}
          className="text-left bg-white rounded-2xl p-5 border border-[#E5EAF1] hover:border-[#2563EB]/40 transition-colors cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">Byaaj Remaining</p>
            <p className="font-display text-2xl font-bold text-[#172033] tabular-nums mt-1 truncate">
              {formatINR(metrics.byaajRemaining)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              {metrics.byaajActive} active {metrics.byaajActive === 1 ? 'record' : 'records'}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#FEFCE8] text-[#854D0E] flex items-center justify-center shrink-0">
            <Percent className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="text-left bg-white rounded-2xl p-5 border border-[#E5EAF1] hover:border-[#2563EB]/40 transition-colors cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">Saved Websites</p>
            <p className="font-display text-2xl font-bold text-[#172033] tabular-nums mt-1">
              {metrics.websitesCount}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Websites &amp; platform Gmail list</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Globe className="h-5 w-5" />
          </div>
        </button>
      </div>

      {/* Quick Module Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#E5EAF1] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <HandCoins className="h-5 w-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[#172033]">
              Udhaar &amp; Byaaj Ledger
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Separate Normal Udhaar and Byaaj accounts with full transaction tables and multi-page PDF reports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('udhar')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            <span>Open Udhaar &amp; Byaaj</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E5EAF1] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[#172033]">
              Simple Website Manager
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Save each website URL with its platform names and Gmail accounts, and export clean PDF sheets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            <span>Open My Websites</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E5EAF1] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-10 rounded-xl bg-[#FEFCE8] text-[#854D0E] flex items-center justify-center">
              <CreditCard className="h-5 w-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[#172033]">
              Digital ID &amp; QR Scanner
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Download your official RIKZEN Digital ID Card or scan multiple IDs continuously with zero refresh.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('id')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            <span>Open Digital ID</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {showInstantScanner && (
        <QrScannerModal mode="verify" onClose={() => setShowInstantScanner(false)} />
      )}
    </div>
  );
};
