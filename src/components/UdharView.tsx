import React, { useState, useMemo } from 'react';
import {
  HandCoins,
  Plus,
  Search,
  Calendar,
  Phone,
  CheckCircle2,
  Clock,
  AlertCircle,
  Trash2,
  Edit3,
  X,
  Bell,
  Wallet,
  Share2,
  Printer,
  CalendarPlus,
  ShieldCheck
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { generateUdharPdfStatement } from '../lib/udharPdf';
import type { UdharReminder } from '../types';

export const UdharView: React.FC = () => {
  const { udharReminders, createUdharReminder, updateUdharReminder, deleteUdharReminder, pushToast } = useSafe();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'due_soon' | 'settled'>('pending');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<UdharReminder | null>(null);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);

  // Form state
  const [personName, setPersonName] = useState('');
  const [mobile, setMobile] = useState('');
  const [amount, setAmount] = useState('');
  const [dateGiven, setDateGiven] = useState(() => new Date().toISOString().split('T')[0]);
  const [returnDate, setReturnDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().split('T')[0];
  });
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];

  const handleOpenAdd = () => {
    setEditingReminder(null);
    setPersonName('');
    setMobile('');
    setAmount('');
    setDateGiven(new Date().toISOString().split('T')[0]);
    const d = new Date();
    d.setDate(d.getDate() + 15);
    setReturnDate(d.toISOString().split('T')[0]);
    setNotes('');
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (r: UdharReminder) => {
    setEditingReminder(r);
    setPersonName(r.personName);
    setMobile(r.mobile);
    setAmount(String(r.amount));
    setDateGiven(r.dateGiven);
    setReturnDate(r.returnDate);
    setNotes(r.notes);
    setIsAddModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim() || !amount) {
      pushToast('error', 'Please enter person name and amount.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingReminder) {
        await updateUdharReminder(editingReminder.id, {
          personName: personName.trim(),
          mobile: mobile.trim(),
          amount: Number(amount) || 0,
          dateGiven,
          returnDate,
          notes: notes.trim(),
        });
        pushToast('success', 'Udhar reminder updated successfully.');
      } else {
        await createUdharReminder({
          personName: personName.trim(),
          mobile: mobile.trim(),
          amount: Number(amount) || 0,
          dateGiven,
          returnDate,
          notes: notes.trim(),
          status: 'pending',
        });
        pushToast('success', 'Udhar reminder saved successfully!');
      }
      setIsAddModalOpen(false);
    } catch (err) {
      console.error('Failed to save udhar reminder:', err);
      pushToast('error', err instanceof Error ? err.message : 'Failed to save Udhar record.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSettle = async (r: UdharReminder) => {
    const newStatus = r.status === 'pending' ? 'settled' : 'pending';
    await updateUdharReminder(r.id, { status: newStatus });
    pushToast('info', newStatus === 'settled' ? 'Marked as settled.' : 'Marked as pending.');
  };

  const extendDate = async (r: UdharReminder, days: number) => {
    try {
      const current = new Date(r.returnDate || todayStr);
      current.setDate(current.getDate() + days);
      const newDateStr = current.toISOString().split('T')[0];
      await updateUdharReminder(r.id, { returnDate: newDateStr });
      pushToast('success', `Return date extended by ${days} days to ${newDateStr}.`);
    } catch (err) {
      pushToast('error', 'Failed to extend date.');
    }
  };

  const shareOnWhatsApp = (r: UdharReminder) => {
    const cleanMobile = (r.mobile || '').replace(/\D/g, '');
    const msg = `Hello ${r.personName},\n\nReminder regarding your pending Udhar amount of ₹${r.amount.toLocaleString('en-IN')} due on ${r.returnDate}.\nPlease settle at your earliest convenience.\n\n- RIKZEN SAFE`;
    const url = `https://wa.me/${cleanMobile ? `91${cleanMobile.slice(-10)}` : ''}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handlePrintReport = () => {
    generateUdharPdfStatement(udharReminders);
    pushToast('success', 'Udhar PDF statement downloaded successfully.');
  };

  // Calculations with 5 Days Advance Notification Rule
  const stats = useMemo(() => {
    let totalPending = 0;
    let dueTodayCount = 0;
    let overdueCount = 0;
    let upcomingReminders: { item: UdharReminder; diffDays: number }[] = [];

    const todayObj = new Date();
    todayObj.setHours(0, 0, 0, 0);

    for (const r of udharReminders) {
      if (r.status === 'pending') {
        totalPending += r.amount;
        const dueObj = new Date(r.returnDate);
        dueObj.setHours(0, 0, 0, 0);
        const diffDays = Math.round((dueObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === 0) {
          dueTodayCount++;
          upcomingReminders.push({ item: r, diffDays });
        } else if (diffDays < 0) {
          overdueCount++;
          upcomingReminders.push({ item: r, diffDays });
        } else if (diffDays <= 5) {
          // 5 Days advance notification rule!
          upcomingReminders.push({ item: r, diffDays });
        }
      }
    }
    return { totalPending, dueTodayCount, overdueCount, upcomingReminders };
  }, [udharReminders]);

  // Filtered list
  const filteredList = useMemo(() => {
    const todayObj = new Date();
    todayObj.setHours(0, 0, 0, 0);

    return udharReminders.filter((r) => {
      const matchesSearch =
        r.personName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.mobile.includes(searchQuery) ||
        r.notes.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (statusFilter === 'pending') return r.status === 'pending';
      if (statusFilter === 'settled') return r.status === 'settled';
      if (statusFilter === 'due_soon') {
        const dueObj = new Date(r.returnDate);
        dueObj.setHours(0, 0, 0, 0);
        const diffDays = Math.round((dueObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
        return r.status === 'pending' && diffDays <= 5;
      }
      return true;
    });
  }, [udharReminders, searchQuery, statusFilter]);

  return (
    <div className="space-y-6 pb-12 animate-fade-up max-w-6xl mx-auto">
      {/* Top Banner with Notification Bell */}
      <div className="rounded-3xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-[-20px] bottom-[-20px] opacity-10 pointer-events-none">
          <HandCoins className="h-64 w-64 text-white" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-semibold">
                <Bell className="h-3.5 w-3.5 text-[#C5A34A]" />
                <span>5-Day Advance Return Reminders</span>
              </div>

              {/* Notification Bell Badge Button */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNotificationsDropdown(!showNotificationsDropdown)}
                  className="relative p-2 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white transition-colors cursor-pointer"
                  title="Due Notifications (5 days advance)"
                >
                  <Bell className="h-5 w-5" />
                  {stats.upcomingReminders.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-md animate-bounce">
                      {stats.upcomingReminders.length}
                    </span>
                  )}
                </button>

                {/* Notifications Dropdown */}
                {showNotificationsDropdown && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white text-[#172033] shadow-2xl border border-[#E5EAF1] p-4 z-50 space-y-3 animate-fade-in">
                    <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-2">
                      <span className="font-display text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        Advance Reminders ({stats.upcomingReminders.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNotificationsDropdown(false)}
                        className="text-[#64748B] hover:text-[#172033]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {stats.upcomingReminders.length === 0 ? (
                      <p className="text-xs text-[#64748B] text-center py-4">No due or upcoming collections in the next 5 days!</p>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {stats.upcomingReminders.map(({ item: rem, diffDays }) => (
                          <div key={rem.id} className="p-3 rounded-xl bg-[#EFF6FF] border border-blue-100 text-xs space-y-1">
                            <div className="flex items-center justify-between font-bold text-[#172033]">
                              <span>{rem.personName}</span>
                              <span className="text-[#2563EB]">₹{rem.amount.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                              <span>
                                {diffDays < 0 ? `Overdue by ${Math.abs(diffDays)}d` : diffDays === 0 ? 'Due Today!' : `Due in ${diffDays} days`}
                              </span>
                              {rem.mobile && (
                                <button
                                  type="button"
                                  onClick={() => shareOnWhatsApp(rem)}
                                  className="text-emerald-600 font-semibold hover:underline"
                                >
                                  WhatsApp
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Normal Udhar & Collection Tracker
            </h1>
            <p className="text-sm text-blue-100 max-w-xl">
              Record amounts given, track return dates with 5-day advance alerts, extend dates anytime, and share via WhatsApp or print PDF.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 backdrop-blur-md cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print PDF Report</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-6 rounded-2xl bg-white text-[#2563EB] hover:bg-blue-50 font-bold text-sm shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              <Plus className="h-5 w-5" />
              <span>Add New Udhar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-[#64748B]">
            <span className="text-xs font-medium">Total Pending Udhar</span>
            <Wallet className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#172033]">
            ₹{stats.totalPending.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-[#64748B]">Active amount given</div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-[#64748B]">
            <span className="text-xs font-medium">Due Today</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-bold text-amber-600">
            {stats.dueTodayCount}
          </div>
          <div className="text-[11px] text-[#64748B]">Collection expected today</div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-[#64748B]">
            <span className="text-xs font-medium">Overdue</span>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-bold text-rose-600">
            {stats.overdueCount}
          </div>
          <div className="text-[11px] text-[#64748B]">Past return date</div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-[#64748B]">
            <span className="text-xs font-medium">Total Records</span>
            <HandCoins className="h-4 w-4 text-[#C5A34A]" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#172033]">
            {udharReminders.length}
          </div>
          <div className="text-[11px] text-[#64748B]">All recorded entries</div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white border border-[#E5EAF1] p-4 rounded-2xl shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search by person name, mobile or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'pending'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Pending
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('due_soon')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'due_soon'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Due in 5 Days / Overdue
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('settled')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'settled'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Settled
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'all'
                ? 'bg-[#172033] text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {/* Udhar List */}
      {filteredList.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-12 text-center space-y-3 shadow-sm">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <HandCoins className="h-7 w-7" />
          </div>
          <h3 className="font-display text-base font-bold text-[#172033]">No Udhar Records Found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {searchQuery
              ? 'No records match your search criteria.'
              : 'Add your first Udhar record to track amounts given and collection return dates with 5-day advance reminders.'}
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer shadow-md mt-2"
          >
            <Plus className="h-4 w-4" />
            <span>Add New Udhar</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredList.map((item) => {
            const todayObj = new Date();
            todayObj.setHours(0, 0, 0, 0);
            const dueObj = new Date(item.returnDate);
            dueObj.setHours(0, 0, 0, 0);
            const diffDays = Math.round((dueObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));

            const isOverdue = item.status === 'pending' && diffDays < 0;
            const isDueToday = item.status === 'pending' && diffDays === 0;
            const isDueSoon = item.status === 'pending' && diffDays > 0 && diffDays <= 5;

            return (
              <div
                key={item.id}
                className={`rounded-3xl bg-white border p-5 sm:p-6 shadow-sm transition-all hover:shadow-md space-y-4 ${
                  isOverdue
                    ? 'border-rose-300 bg-rose-50/30'
                    : isDueToday
                    ? 'border-amber-300 bg-amber-50/30'
                    : isDueSoon
                    ? 'border-blue-300 bg-blue-50/20'
                    : item.status === 'settled'
                    ? 'border-emerald-200 bg-emerald-50/20 opacity-90'
                    : 'border-[#E5EAF1]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-base font-bold text-[#172033] truncate">
                        {item.personName}
                      </span>
                      {item.status === 'settled' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                          <CheckCircle2 className="h-3 w-3" />
                          Settled
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-semibold animate-pulse">
                          <AlertCircle className="h-3 w-3" />
                          Overdue ({Math.abs(diffDays)}d)
                        </span>
                      ) : isDueToday ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold animate-pulse">
                          <Bell className="h-3 w-3" />
                          Due Today!
                        </span>
                      ) : isDueSoon ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-semibold">
                          <Clock className="h-3 w-3" />
                          Due in {diffDays} days
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                          <Clock className="h-3 w-3" />
                          Pending
                        </span>
                      )}
                    </div>

                    {item.mobile && (
                      <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                        <Phone className="h-3.5 w-3.5 text-[#2563EB]" />
                        <span>{item.mobile}</span>
                        <button
                          type="button"
                          onClick={() => shareOnWhatsApp(item)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[10px] ml-2 cursor-pointer"
                        >
                          <Share2 className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-display text-xl font-bold text-[#172033]">
                      ₹{item.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-[#64748B]">Amount Given</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E5EAF1] text-xs">
                  <div className="space-y-0.5">
                    <span className="text-[#64748B] text-[11px]">Given Date</span>
                    <div className="font-semibold text-[#172033]">{item.dateGiven}</div>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[#64748B] text-[11px]">Return Date (Wapas Lena)</span>
                    <div
                      className={`font-semibold flex items-center gap-1.5 ${
                        isOverdue || isDueToday ? 'text-rose-600 font-bold' : isDueSoon ? 'text-blue-600 font-bold' : 'text-[#2563EB]'
                      }`}
                    >
                      <span>{item.returnDate}</span>
                    </div>
                  </div>
                </div>

                {/* Quick Date Extension Buttons for Pending Items */}
                {item.status === 'pending' && (
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <span className="text-[11px] text-[#64748B] font-medium">Extend Date:</span>
                    <button
                      type="button"
                      onClick={() => void extendDate(item, 7)}
                      className="px-2 py-1 rounded-lg bg-[#F5F7FA] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[11px] font-semibold text-[#64748B] border border-[#E5EAF1] cursor-pointer"
                    >
                      +7 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => void extendDate(item, 15)}
                      className="px-2 py-1 rounded-lg bg-[#F5F7FA] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[11px] font-semibold text-[#64748B] border border-[#E5EAF1] cursor-pointer"
                    >
                      +15 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => void extendDate(item, 30)}
                      className="px-2 py-1 rounded-lg bg-[#F5F7FA] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[11px] font-semibold text-[#64748B] border border-[#E5EAF1] cursor-pointer"
                    >
                      +30 Days
                    </button>
                  </div>
                )}

                {item.notes && (
                  <p className="text-xs text-[#64748B] bg-[#F5F7FA] p-3 rounded-xl border border-[#E5EAF1]">
                    {item.notes}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5EAF1]">
                  <button
                    type="button"
                    onClick={() => void toggleSettle(item)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      item.status === 'settled'
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{item.status === 'settled' ? 'Mark Pending' : 'Mark Settled'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(item)}
                      aria-label="Edit Udhar"
                      className="p-2 rounded-xl text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer"
                      title="Edit Date & Amount"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteUdharReminder(item.id)}
                      aria-label="Delete Udhar"
                      className="p-2 rounded-xl text-[#64748B] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete Record"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-[#E5EAF1] p-6 sm:p-7 space-y-6 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                  <HandCoins className="h-5 w-5" />
                </div>
                <h2 className="font-display text-lg font-bold text-[#172033]">
                  {editingReminder ? 'Edit Udhar Entry' : 'Add New Udhar Record'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#172033]">Person Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Monu Sharma"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Mobile Number</label>
                  <input
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Amount Given (₹) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="e.g. 2000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Given Date</label>
                  <input
                    type="date"
                    value={dateGiven}
                    onChange={(e) => setDateGiven(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Return Date (Wapas Lena Date) *</label>
                  <input
                    type="date"
                    required
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#172033]">Notes / Description</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Emergency medical help, agreed to return on this date..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shadow-md disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingReminder ? 'Update Record' : 'Save Udhar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
