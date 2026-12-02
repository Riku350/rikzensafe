import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  FolderGit2,
  ShieldCheck,
  Smartphone,
  User,
  Sparkles,
  ArrowRight,
  Globe,
  Plus,
  HandCoins,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import type { NavTab } from '../types';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { profile, settings, projects, projectAccounts, isCurrentDeviceTrusted } = useSafe();
  const firstName = profile?.fullName.split(' ')[0] || 'Member';

  const stats = useMemo(() => {
    const totalProjects = projects.length;
    const liveProjects = projects.filter((p) => p.status === 'live').length;
    const totalAccounts = projectAccounts.length;
    return { totalProjects, liveProjects, totalAccounts };
  }, [projects, projectAccounts]);

  return (
    <div className="space-y-6 pb-8 animate-fade-up">
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl border border-[#E5EAF1] p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl bg-[#F5F7FA] border-2 border-[#2563EB]/40 overflow-hidden flex items-center justify-center shadow-sm shrink-0">
            {profile?.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt={profile.fullName} className="h-full w-full object-cover" />
            ) : (
              <User className="h-7 w-7 text-[#64748B]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-[#2563EB]">{profile?.rikzenId}</span>
              <span className="h-1 w-1 rounded-full bg-[#64748B]" />
              <span className="text-xs font-semibold text-[#16A34A]">Secure Safe Active</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172033] mt-1">
              Welcome back, {firstName}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Your sovereign personal digital safe and project vault.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="min-h-[46px] inline-flex items-center gap-2 rounded-2xl bg-[#2563EB] px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#1D4ED8] shadow-md shadow-blue-500/20 cursor-pointer"
          >
            <FolderGit2 className="h-4 w-4" />
            <span>My Projects</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('id')}
            className="min-h-[46px] inline-flex items-center gap-2 rounded-2xl border border-[#E5EAF1] bg-[#F5F7FA] px-5 py-3 text-xs sm:text-sm font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
          >
            <CreditCard className="h-4 w-4 text-[#2563EB]" />
            <span>Digital ID Card</span>
          </button>
        </div>
      </div>

      {/* Overview Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('projects')}
          className="bg-white rounded-3xl p-6 border border-[#E5EAF1] shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
        >
          <div>
            <p className="text-xs font-medium text-[#64748B]">Total Projects</p>
            <p className="font-display text-2xl font-bold text-[#172033] mt-1">{stats.totalProjects}</p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center group-hover:scale-105 transition-transform">
            <FolderGit2 className="h-6 w-6" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('projects')}
          className="bg-white rounded-3xl p-6 border border-[#E5EAF1] shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
        >
          <div>
            <p className="text-xs font-medium text-[#64748B]">Live Web Apps</p>
            <p className="font-display text-2xl font-bold text-[#16A34A] mt-1">{stats.liveProjects}</p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center group-hover:scale-105 transition-transform">
            <Globe className="h-6 w-6" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('id')}
          className="bg-white rounded-3xl p-6 border border-[#E5EAF1] shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
        >
          <div>
            <p className="text-xs font-medium text-[#64748B]">Linked Accounts & Repos</p>
            <p className="font-display text-2xl font-bold text-[#C5A34A] mt-1">{stats.totalAccounts}</p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-[#FEF3C7] text-amber-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Sparkles className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Quick Access Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5EAF1] shadow-sm space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#172033]">
              My Projects & Accounts Vault
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              Record websites, repositories, platform hosting details, and linked credentials in your secure RIKZEN vault.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#2563EB] hover:underline pt-2 cursor-pointer"
          >
            <span>Open Projects Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5EAF1] shadow-sm space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF3C7] text-amber-700">
              <CreditCard className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#172033]">
              Digital ID Card & QR Unlock
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              Your sovereign ID card featuring a dual QR architecture for app unlock and official website verification.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('id')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#2563EB] hover:underline pt-2 cursor-pointer"
          >
            <span>View Digital ID Card</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5EAF1] shadow-sm space-y-4 flex flex-col justify-between md:col-span-2">
          <div className="space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <HandCoins className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#172033]">
              Normal Udhar & Return Date Reminders
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              Track money given to people (like Monu, Rahul, etc.) with mobile numbers and collection return date reminders. Never miss a payment date again.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('udhar')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#2563EB] hover:underline pt-2 cursor-pointer"
          >
            <span>Open Udhar Reminders Ledger</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
