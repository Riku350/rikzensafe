import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CalendarClock,
  CreditCard,
  FilePlus2,
  HandCoins,
  KeyRound,
  Percent,
  ReceiptIndianRupee,
  Search,
  User,
  X,
  AlertCircle,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import {
  calculateRecordFinancials,
  formatCurrency,
  formatDisplayDate,
  getEffectiveStatus,
} from '../lib/finance';
import type { FinancialRecord, HisaabSubTab, NavTab, VaultSubTab } from '../types';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onQuickAddFinancial: (type: 'interest' | 'udhar') => void;
  onQuickRecordPayment: (record?: FinancialRecord) => void;
  onOpenVaultTab: (sub: VaultSubTab) => void;
  onOpenHisaabTab: (sub: HisaabSubTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onQuickAddFinancial,
  onQuickRecordPayment,
  onOpenVaultTab,
  onOpenHisaabTab,
}) => {
  const { profile, settings, financialRecords, payments, passwordEntries, documents } = useSafe();
  const sym = settings?.currencySymbol || '₹';
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);

  const summary = useMemo(() => {
    let totalLentPrincipal = 0;
    let totalBorrowedPrincipal = 0;
    let totalOutstandingLent = 0;
    let totalOutstandingBorrowed = 0;
    let totalInterestAccrued = 0;
    let totalInterestRemaining = 0;
    let totalRepaid = 0;

    const upcoming: { record: FinancialRecord; calc: ReturnType<typeof calculateRecordFinancials>; status: string }[] = [];
    const overdueList: { record: FinancialRecord; calc: ReturnType<typeof calculateRecordFinancials> }[] = [];

    for (const r of financialRecords) {
      const calc = calculateRecordFinancials(r);
      const status = getEffectiveStatus(r, calc);

      if (r.direction === 'lent') {
        totalLentPrincipal += calc.originalPrincipal;
        totalOutstandingLent += calc.totalOutstanding;
      } else {
        totalBorrowedPrincipal += calc.originalPrincipal;
        totalOutstandingBorrowed += calc.totalOutstanding;
      }
      totalInterestAccrued += calc.accruedInterest;
      totalInterestRemaining += calc.remainingInterest;
      totalRepaid += r.totalRepaid;

      if (status !== 'paid') {
        upcoming.push({ record: r, calc, status });
        if (status === 'overdue') {
          overdueList.push({ record: r, calc });
        }
      }
    }

    upcoming.sort((a, b) => {
      const da = a.calc.daysUntilDue ?? 99999;
      const db = b.calc.daysUntilDue ?? 99999;
      return da - db;
    });

    const totalOutstanding = totalOutstandingLent + totalOutstandingBorrowed;

    return {
      totalLentPrincipal,
      totalBorrowedPrincipal,
      totalOutstandingLent,
      totalOutstandingBorrowed,
      totalOutstanding,
      totalInterestAccrued,
      totalInterestRemaining,
      totalRepaid,
      upcoming: upcoming.slice(0, 5),
      overdueList,
    };
  }, [financialRecords]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return financialRecords.filter(
      (r) =>
        r.personName.toLowerCase().includes(q) ||
        r.mobile.includes(q) ||
        r.notes.toLowerCase().includes(q)
    );
  }, [financialRecords, searchQuery]);

  const chartData = useMemo(
    () => [
      { name: 'Lent', amount: Math.round(summary.totalLentPrincipal), color: '#2563EB' },
      { name: 'Borrowed', amount: Math.round(summary.totalBorrowedPrincipal), color: '#DC2626' },
      { name: 'Repaid', amount: Math.round(summary.totalRepaid), color: '#16A34A' },
      { name: 'Interest', amount: Math.round(summary.totalInterestAccrued), color: '#C5A34A' },
    ],
    [summary]
  );

  const recentActivities = useMemo(() => {
    type ActivityItem = {
      id: string;
      title: string;
      subtitle: string;
      amount: number;
      isPositive: boolean;
      dateText: string;
      sortTime: number;
    };
    const items: ActivityItem[] = [];

    for (const p of payments.slice(0, 8)) {
      items.push({
        id: p.id,
        title: `Payment · ${p.personName}`,
        subtitle: `${p.recordType === 'interest' ? 'Interest' : 'Udhar'} · ${p.paymentMethod.toUpperCase()}`,
        amount: p.amount,
        isPositive: true,
        dateText: formatDisplayDate(p.paymentDate),
        sortTime: p.createdAt?.toMillis() ?? 0,
      });
    }

    for (const r of financialRecords.slice(0, 6)) {
      items.push({
        id: r.id,
        title: `${r.direction === 'lent' ? 'Lent to' : 'Borrowed from'} ${r.personName}`,
        subtitle: r.recordType === 'interest' ? `Interest · ${r.interestRate}%` : 'Udhar Ledger',
        amount: r.principalAmount,
        isPositive: r.direction === 'borrowed',
        dateText: formatDisplayDate(r.startDate),
        sortTime: r.createdAt?.toMillis() ?? 0,
      });
    }

    items.sort((a, b) => b.sortTime - a.sortTime);
    return items.slice(0, 6);
  }, [payments, financialRecords]);

  const firstName = profile?.fullName.split(' ')[0] || 'Member';

  return (
    <div className="space-y-6 pb-8">
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl border border-[#E5EAF1] p-5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 rounded-2xl bg-[#F5F7FA] border-2 border-[#2563EB]/40 overflow-hidden flex items-center justify-center shadow-sm shrink-0">
            {profile?.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt={profile.fullName} className="h-full w-full object-cover" />
            ) : (
              <User className="h-6 w-6 text-[#64748B]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-[#2563EB]">{profile?.rikzenId}</span>
              <span className="h-1 w-1 rounded-full bg-[#64748B]" />
              <span className="text-xs font-semibold text-[#16A34A]">Active Safe</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#172033]">
              Welcome back, {firstName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Global Search */}
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search records..."
              className="w-full rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] py-3 pl-10 pr-4 text-xs font-medium text-[#172033] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none"
            />
            {searchQuery && (
              <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl p-3 z-30 max-h-60 overflow-y-auto space-y-2">
                {searchResults.length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-3">No records found matching "{searchQuery}"</p>
                ) : (
                  searchResults.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        onOpenHisaabTab(r.recordType);
                      }}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-[#F5F7FA] transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#172033]">{r.personName}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {r.recordType.toUpperCase()} · {r.direction === 'lent' ? 'Lent' : 'Borrowed'}
                        </p>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#172033]">
                        {formatCurrency(r.principalAmount, sym)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Notification Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((p) => !p)}
              className="relative h-11 w-11 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] flex items-center justify-center text-[#172033] hover:border-[#2563EB] cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {summary.overdueList.length > 0 && (
                <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {summary.overdueList.length}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl p-4 z-40 space-y-3 animate-fade-up">
                <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-2.5">
                  <span className="text-xs font-bold text-[#172033]">Notifications & Dues</span>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="p-1 text-[#64748B] hover:text-[#172033]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {summary.overdueList.length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-4">No overdue payments or alerts.</p>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto">
                    {summary.overdueList.map(({ record, calc }) => (
                      <div key={record.id} className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-1">
                        <div className="flex items-center justify-between font-semibold text-rose-900">
                          <span>{record.personName}</span>
                          <span className="font-mono-num">{formatCurrency(calc.totalOutstanding, sym)}</span>
                        </div>
                        <p className="text-[11px] text-rose-700">
                          Overdue since {formatDisplayDate(record.dueDate)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Overview Card (Clean White Surface with Blue & Gold accents) */}
      <section className="rounded-3xl bg-white border border-[#E5EAF1] p-7 shadow-sm relative overflow-hidden">
        <div className="absolute right-0 top-0 w-80 h-80 bg-[#2563EB]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs text-[#2563EB] font-bold tracking-wider uppercase">RIKZEN SAFE LEDGER</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#172033]">Total Outstanding</h2>
            <p className="font-mono-num text-3xl sm:text-4xl font-bold text-[#2563EB] pt-1">
              {formatCurrency(summary.totalOutstanding, sym)}
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs text-[#64748B] border-t sm:border-t-0 border-[#E5EAF1] pt-4 sm:pt-0">
            <div>
              <p className="text-[#64748B] font-medium">Passwords</p>
              <p className="font-mono-num text-lg font-bold text-[#172033] mt-0.5">{passwordEntries.length}</p>
            </div>
            <div className="h-8 w-px bg-[#E5EAF1]" />
            <div>
              <p className="text-[#64748B] font-medium">Documents</p>
              <p className="font-mono-num text-lg font-bold text-[#172033] mt-0.5">{documents.length}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Core Financial Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onOpenHisaabTab('interest')}
          className="rounded-2xl bg-white border border-[#E5EAF1] p-5 text-left hover:border-[#2563EB]/60 transition-all cursor-pointer shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Money Lent</span>
            <ArrowUpRight className="h-4 w-4 text-[#16A34A]" />
          </div>
          <p className="font-mono-num text-xl font-bold text-[#172033] mt-2 truncate">
            {formatCurrency(summary.totalLentPrincipal, sym)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1 truncate">
            Outstanding: {formatCurrency(summary.totalOutstandingLent, sym)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenHisaabTab('udhar')}
          className="rounded-2xl bg-white border border-[#E5EAF1] p-5 text-left hover:border-[#2563EB]/60 transition-all cursor-pointer shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Money Borrowed</span>
            <ArrowDownLeft className="h-4 w-4 text-[#DC2626]" />
          </div>
          <p className="font-mono-num text-xl font-bold text-[#172033] mt-2 truncate">
            {formatCurrency(summary.totalBorrowedPrincipal, sym)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1 truncate">
            Outstanding: {formatCurrency(summary.totalOutstandingBorrowed, sym)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenHisaabTab('interest')}
          className="rounded-2xl bg-white border border-[#E5EAF1] p-5 text-left hover:border-[#2563EB]/60 transition-all cursor-pointer shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Interest Accrued</span>
            <Percent className="h-4 w-4 text-[#C5A34A]" />
          </div>
          <p className="font-mono-num text-xl font-bold text-[#C5A34A] mt-2 truncate">
            {formatCurrency(summary.totalInterestAccrued, sym)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1 truncate">
            Remaining: {formatCurrency(summary.totalInterestRemaining, sym)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenHisaabTab('interest')}
          className="rounded-2xl bg-white border border-[#E5EAF1] p-5 text-left hover:border-[#2563EB]/60 transition-all cursor-pointer shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Total Repaid</span>
            <ReceiptIndianRupee className="h-4 w-4 text-[#16A34A]" />
          </div>
          <p className="font-mono-num text-xl font-bold text-[#16A34A] mt-2 truncate">
            {formatCurrency(summary.totalRepaid, sym)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1 truncate">
            {payments.length} receipts generated
          </p>
        </button>
      </section>

      {/* Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#172033]">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              label: 'Add Interest',
              icon: Percent,
              onClick: () => onQuickAddFinancial('interest'),
            },
            {
              label: 'Add Udhar',
              icon: HandCoins,
              onClick: () => onQuickAddFinancial('udhar'),
            },
            {
              label: 'Add Payment',
              icon: ReceiptIndianRupee,
              onClick: () => onQuickRecordPayment(),
            },
            {
              label: 'Password Vault',
              icon: KeyRound,
              onClick: () => onOpenVaultTab('passwords'),
            },
            {
              label: 'My ID Card',
              icon: CreditCard,
              onClick: () => onNavigate('id'),
            },
            {
              label: 'Add Document',
              icon: FilePlus2,
              onClick: () => onOpenVaultTab('documents'),
            },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className="min-h-[82px] rounded-2xl bg-white border border-[#E5EAF1] p-3.5 flex flex-col items-center justify-center gap-2 text-center hover:border-[#2563EB] hover:bg-[#F5F7FA] active:scale-[0.98] transition-all cursor-pointer shadow-sm"
              >
                <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-xs font-semibold text-[#172033] whitespace-nowrap">
                  {action.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Chart + Upcoming Payments Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chart */}
        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
          <div>
            <h2 className="text-sm font-bold text-[#172033]">Financial Summary</h2>
            <p className="text-xs text-[#64748B]">Principal, repayments, and accrued interest</p>
          </div>

          {financialRecords.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center space-y-2">
              <p className="text-sm text-[#64748B]">No financial records yet.</p>
              <button
                type="button"
                onClick={() => onQuickAddFinancial('interest')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Add your first Interest or Udhar record
              </button>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#64748B"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${sym}${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                  />
                  <Tooltip
                    cursor={{ fill: '#F5F7FA' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5EAF1',
                      borderRadius: '16px',
                      color: '#172033',
                      fontSize: '12px',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                    }}
                    formatter={(val: unknown) => [formatCurrency(Number(val) || 0, sym), 'Amount']}
                  />
                  <Bar dataKey="amount" radius={[8, 8, 0, 0]} maxBarSize={44}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Upcoming Payments */}
        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#172033]">Upcoming Payments</h2>
              <p className="text-xs text-[#64748B]">Active and overdue dues requiring attention</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('hisaab')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {summary.upcoming.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center space-y-2">
              <CalendarClock className="h-8 w-8 text-[#64748B]/60" />
              <p className="text-sm text-[#64748B]">No pending dues right now.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAF1]">
              {summary.upcoming.map(({ record, calc, status }) => (
                <div
                  key={record.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#172033] truncate">
                      {record.personName}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {record.recordType === 'interest' ? 'Interest' : 'Udhar'} ·{' '}
                      {record.direction === 'lent' ? 'Receive' : 'Pay'} ·{' '}
                      <span className={status === 'overdue' ? 'text-rose-600 font-semibold' : ''}>
                        {status === 'overdue'
                          ? `Overdue (${formatDisplayDate(record.dueDate)})`
                          : record.dueDate
                          ? `Due ${formatDisplayDate(record.dueDate)}`
                          : 'No due date'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="font-mono-num text-xs sm:text-sm font-bold text-[#172033]">
                        {formatCurrency(calc.totalOutstanding, sym)}
                      </p>
                      {record.recordType === 'interest' && calc.remainingInterest > 0 && (
                        <p className="font-mono-num text-[10px] text-[#C5A34A]">
                          +{formatCurrency(calc.remainingInterest, sym)} int
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickRecordPayment(record)}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#EFF6FF] text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors cursor-pointer"
                    >
                      Pay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Activities */}
      <section className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#172033]">Recent Activities</h2>
            <p className="text-xs text-[#64748B]">Latest financial entries and payment receipts</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('hisaab')}
            className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            Open Hisaab
          </button>
        </div>

        {recentActivities.length === 0 ? (
          <p className="text-sm text-[#64748B] py-6 text-center">
            Your recent lending, borrowing, and payment activities will appear here.
          </p>
        ) : (
          <div className="divide-y divide-[#E5EAF1]">
            {recentActivities.map((act) => (
              <div key={act.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#172033] truncate">{act.title}</p>
                  <p className="text-[11px] text-[#64748B] truncate">
                    {act.subtitle} · {act.dateText}
                  </p>
                </div>
                <p
                  className={`font-mono-num text-xs sm:text-sm font-bold shrink-0 ${
                    act.isPositive ? 'text-[#16A34A]' : 'text-[#172033]'
                  }`}
                >
                  {formatCurrency(act.amount, sym)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
