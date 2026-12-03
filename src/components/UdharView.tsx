import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Printer,
  Edit3,
  Trash2,
  Eye,
  X,
  Phone,
  Calendar,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
  AlertCircle,
  Upload,
  User,
  MapPin,
  FileText,
  MessageCircle,
  Clock,
  Percent,
  Wallet,
  Copy,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import {
  computeByaajSummary,
  computeUdharSummary,
  formatDisplayDate,
  formatINR,
  generateByaajHindiMessage,
  generateByaajPdf,
  generatePersonUdhaarPdf,
  generateUdhaarHindiMessage,
  getDaysUntilReturn,
} from '../lib/udharPdf';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { CompanyBrandingModal } from './projects/CompanyBrandingModal';
import { UdharShareModal, type ShareModalTarget } from './UdharShareModal';
import type { ByaajRecord, UdharReminder } from '../types';

type LedgerSection = 'normal' | 'byaaj';
type FilterMode = 'all' | 'pending' | 'settled';
const HISTORY_PAGE_SIZE = 20;

function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export const UdharView: React.FC = () => {
  const {
    profile,
    settings,
    udharReminders,
    byaajRecords,
    createUdharReminder,
    updateUdharReminder,
    addUdharTransaction,
    deleteUdharTransaction,
    deleteUdharReminder,
    createByaajRecord,
    updateByaajRecord,
    addByaajPayment,
    deleteByaajPayment,
    deleteByaajRecord,
    pushToast,
  } = useSafe();

  const [section, setSection] = useState<LedgerSection>('normal');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [showBrandingModal, setShowBrandingModal] = useState(false);

  // Normal Udhaar Modals
  const [showUdhaarForm, setShowUdhaarForm] = useState(false);
  const [editingUdhaar, setEditingUdhaar] = useState<UdharReminder | null>(null);
  const [viewingUdhaarId, setViewingUdhaarId] = useState<string | null>(null);
  const [txModalTarget, setTxModalTarget] = useState<{
    record: UdharReminder;
    defaultType: 'received' | 'given';
  } | null>(null);
  const [deletingUdhaar, setDeletingUdhaar] = useState<UdharReminder | null>(null);

  // Byaaj Modals
  const [showByaajForm, setShowByaajForm] = useState(false);
  const [editingByaaj, setEditingByaaj] = useState<ByaajRecord | null>(null);
  const [viewingByaajId, setViewingByaajId] = useState<string | null>(null);
  const [byaajPaymentTarget, setByaajPaymentTarget] = useState<ByaajRecord | null>(null);
  const [deletingByaaj, setDeletingByaaj] = useState<ByaajRecord | null>(null);

  // Printable statement & PDF/Hindi Share modal target
  const [printTarget, setPrintTarget] = useState<
    { kind: 'udhaar'; record: UdharReminder } | { kind: 'byaaj'; record: ByaajRecord } | null
  >(null);
  const [shareTarget, setShareTarget] = useState<ShareModalTarget | null>(null);
  const [udhaarTxPage, setUdhaarTxPage] = useState(1);
  const [byaajPayPage, setByaajPayPage] = useState(1);

  useEffect(() => {
    setUdhaarTxPage(1);
  }, [viewingUdhaarId]);

  useEffect(() => {
    setByaajPayPage(1);
  }, [viewingByaajId]);

  // Normal Udhaar Form State
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [uName, setUName] = useState('');
  const [uMobile, setUMobile] = useState('');
  const [uPhoto, setUPhoto] = useState('');
  const [uAddress, setUAddress] = useState('');
  const [uAmountGiven, setUAmountGiven] = useState('');
  const [uAmountReceived, setUAmountReceived] = useState('');
  const [uDateGiven, setUDateGiven] = useState(todayIso());
  const [uReturnDate, setUReturnDate] = useState('');
  const [uNotes, setUNotes] = useState('');
  const [uAgreement, setUAgreement] = useState('');
  const [uSaving, setUSaving] = useState(false);

  // Quick Udhaar Transaction State
  const [txType, setTxType] = useState<'received' | 'given'>('received');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(todayIso());
  const [txDetails, setTxDetails] = useState('');
  const [txSaving, setTxSaving] = useState(false);

  // Byaaj Form State
  const [bName, setBName] = useState('');
  const [bMobile, setBMobile] = useState('');
  const [bPrincipal, setBPrincipal] = useState('');
  const [bDateGiven, setBDateGiven] = useState(todayIso());
  const [bCollectionDate, setBCollectionDate] = useState(addDaysIso(30));
  const [bAgreedTotal, setBAgreedTotal] = useState('');
  const [bNotes, setBNotes] = useState('');
  const [bSaving, setBSaving] = useState(false);

  // Byaaj Partial Payment State
  const [bpAmount, setBpAmount] = useState('');
  const [bpDate, setBpDate] = useState(todayIso());
  const [bpDetails, setBpDetails] = useState('');
  const [bpSaving, setBpSaving] = useState(false);

  const viewingUdhaar = useMemo(
    () => udharReminders.find((r) => r.id === viewingUdhaarId) || null,
    [udharReminders, viewingUdhaarId]
  );

  const viewingByaaj = useMemo(
    () => byaajRecords.find((r) => r.id === viewingByaajId) || null,
    [byaajRecords, viewingByaajId]
  );

  // Normal Udhaar Aggregate Metrics
  const normalStats = useMemo(() => {
    let totalGiven = 0;
    let totalReceived = 0;
    let totalRemaining = 0;
    let activeCount = 0;
    const dueSoon: Array<{ record: UdharReminder; daysLeft: number; remaining: number }> = [];

    for (const r of udharReminders) {
      const s = computeUdharSummary(r);
      totalGiven += s.totalGiven;
      totalReceived += s.totalReceived;
      totalRemaining += s.remainingBalance;
      if (!s.isSettled) {
        activeCount++;
        const daysLeft = getDaysUntilReturn(r.returnDate);
        if (daysLeft !== null && daysLeft <= 5) {
          dueSoon.push({ record: r, daysLeft, remaining: s.remainingBalance });
        }
      }
    }

    dueSoon.sort((a, b) => a.daysLeft - b.daysLeft);
    return { totalGiven, totalReceived, totalRemaining, activeCount, dueSoon };
  }, [udharReminders]);

  // Byaaj Aggregate Metrics (completely isolated from Normal Udhaar)
  const byaajStats = useMemo(() => {
    let totalPrincipal = 0;
    let totalInterest = 0;
    let totalReceived = 0;
    let totalRemaining = 0;
    let activeCount = 0;
    const dueSoon: Array<{ record: ByaajRecord; daysLeft: number; remaining: number }> = [];

    for (const r of byaajRecords) {
      const s = computeByaajSummary(r);
      totalPrincipal += s.principal;
      totalInterest += s.totalInterest;
      totalReceived += s.totalReceived;
      totalRemaining += s.remainingBalance;
      if (!s.isSettled) {
        activeCount++;
        const daysLeft = getDaysUntilReturn(r.collectionDate);
        if (daysLeft !== null && daysLeft <= 5) {
          dueSoon.push({ record: r, daysLeft, remaining: s.remainingBalance });
        }
      }
    }

    dueSoon.sort((a, b) => a.daysLeft - b.daysLeft);
    return { totalPrincipal, totalInterest, totalReceived, totalRemaining, activeCount, dueSoon };
  }, [byaajRecords]);

  // Filtered Lists
  const filteredUdhaar = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return udharReminders.filter((r) => {
      const s = computeUdharSummary(r);
      if (filterMode === 'pending' && s.isSettled) return false;
      if (filterMode === 'settled' && !s.isSettled) return false;
      if (!q) return true;
      return (
        r.personName.toLowerCase().includes(q) ||
        (r.mobile || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    });
  }, [udharReminders, searchQuery, filterMode]);

  const filteredByaaj = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return byaajRecords.filter((r) => {
      const s = computeByaajSummary(r);
      if (filterMode === 'pending' && s.isSettled) return false;
      if (filterMode === 'settled' && !s.isSettled) return false;
      if (!q) return true;
      return (
        r.personName.toLowerCase().includes(q) ||
        (r.mobile || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    });
  }, [byaajRecords, searchQuery, filterMode]);

  // Live Byaaj Form Calculation Preview
  const liveByaajPreview = useMemo(() => {
    const principal = Math.max(0, Number(bPrincipal) || 0);
    const agreed = Math.max(principal, Number(bAgreedTotal) || principal);
    const interest = Math.max(0, agreed - principal);
    let days = 1;
    if (bDateGiven && bCollectionDate) {
      const s = new Date(`${bDateGiven}T00:00:00`);
      const e = new Date(`${bCollectionDate}T00:00:00`);
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
        days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
      }
    }
    const daily = days > 0 ? interest / days : 0;
    const pct = principal > 0 ? (interest / principal) * 100 : 0;
    return { principal, agreed, interest, days, daily, pct };
  }, [bPrincipal, bAgreedTotal, bDateGiven, bCollectionDate]);

  // Trigger clean in-app print statement (no window.open)
  const handlePrintStatement = (
    target: { kind: 'udhaar'; record: UdharReminder } | { kind: 'byaaj'; record: ByaajRecord }
  ) => {
    setPrintTarget(target);
    window.setTimeout(() => {
      window.print();
    }, 120);
  };

  // --- Normal Udhaar Handlers ---
  const openAddUdhaar = () => {
    setEditingUdhaar(null);
    setUName('');
    setUMobile('');
    setUPhoto('');
    setUAddress('');
    setUAmountGiven('');
    setUAmountReceived('');
    setUDateGiven(todayIso());
    setUReturnDate('');
    setUNotes('');
    setUAgreement('');
    setShowUdhaarForm(true);
  };

  const openEditUdhaar = (record: UdharReminder) => {
    const s = computeUdharSummary(record);
    setEditingUdhaar(record);
    setUName(record.personName);
    setUMobile(record.mobile || '');
    setUPhoto(record.photoDataUrl || '');
    setUAddress(record.address || '');
    setUAmountGiven(String(s.totalGiven));
    setUAmountReceived(String(s.totalReceived));
    setUDateGiven(record.dateGiven || todayIso());
    setUReturnDate(record.returnDate || '');
    setUNotes(record.notes || '');
    setUAgreement(record.agreementDetails || '');
    setShowUdhaarForm(true);
  };

  const handlePersonPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const compressed = await compressImageToDataUrl(file, 240, 0.8);
      setUPhoto(compressed);
    } catch {
      pushToast('error', 'Could not process the selected photo.');
    }
  };

  const handleSaveUdhaar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim()) {
      pushToast('error', 'Please enter the person name.');
      return;
    }

    const givenNum = Math.max(0, Number(uAmountGiven) || 0);
    const receivedNum = Math.max(0, Number(uAmountReceived) || 0);

    if (!editingUdhaar && givenNum <= 0) {
      pushToast('error', 'Please enter a valid Amount Given.');
      return;
    }

    setUSaving(true);
    try {
      if (editingUdhaar) {
        await updateUdharReminder(editingUdhaar.id, {
          personName: uName.trim(),
          mobile: uMobile.trim(),
          photoDataUrl: uPhoto,
          address: uAddress.trim(),
          dateGiven: uDateGiven || todayIso(),
          returnDate: uReturnDate,
          notes: uNotes.trim(),
          agreementDetails: uAgreement.trim(),
        });
      } else {
        const transactions = [];
        transactions.push({
          id: `utx_init_g_${Date.now()}`,
          date: uDateGiven || todayIso(),
          type: 'given' as const,
          amount: givenNum,
          details: uNotes.trim() || 'Initial Money Given',
        });
        if (receivedNum > 0) {
          transactions.push({
            id: `utx_init_r_${Date.now() + 1}`,
            date: todayIso(),
            type: 'received' as const,
            amount: receivedNum,
            details: 'Initial Payment Received',
          });
        }
        await createUdharReminder({
          personName: uName.trim(),
          mobile: uMobile.trim(),
          photoDataUrl: uPhoto,
          address: uAddress.trim(),
          amount: givenNum,
          amountReceived: receivedNum,
          dateGiven: uDateGiven || todayIso(),
          returnDate: uReturnDate,
          notes: uNotes.trim(),
          agreementDetails: uAgreement.trim(),
          transactions,
          status: givenNum > 0 && receivedNum >= givenNum ? 'settled' : 'pending',
        });
      }
      setShowUdhaarForm(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save Udhaar record.');
    } finally {
      setUSaving(false);
    }
  };

  const openTxModal = (record: UdharReminder, defaultType: 'received' | 'given') => {
    setTxModalTarget({ record, defaultType });
    setTxType(defaultType);
    setTxAmount('');
    setTxDate(todayIso());
    setTxDetails('');
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModalTarget) return;
    const amt = Number(txAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      pushToast('error', 'Please enter an amount greater than 0.');
      return;
    }
    setTxSaving(true);
    try {
      await addUdharTransaction(txModalTarget.record.id, {
        date: txDate || todayIso(),
        type: txType,
        amount: amt,
        details: txDetails.trim() || (txType === 'received' ? 'Payment Received' : 'Additional Money Given'),
      });
      setTxModalTarget(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to record transaction.');
    } finally {
      setTxSaving(false);
    }
  };

  const handleConfirmDeleteUdhaar = async () => {
    if (!deletingUdhaar) return;
    try {
      const id = deletingUdhaar.id;
      await deleteUdharReminder(id);
      if (viewingUdhaarId === id) setViewingUdhaarId(null);
      setDeletingUdhaar(null);
    } catch {
      pushToast('error', 'Failed to delete Udhaar record.');
    }
  };

  // --- Byaaj Handlers ---
  const openAddByaaj = () => {
    setEditingByaaj(null);
    setBName('');
    setBMobile('');
    setBPrincipal('');
    setBDateGiven(todayIso());
    setBCollectionDate(addDaysIso(30));
    setBAgreedTotal('');
    setBNotes('');
    setShowByaajForm(true);
  };

  const openEditByaaj = (record: ByaajRecord) => {
    setEditingByaaj(record);
    setBName(record.personName);
    setBMobile(record.mobile || '');
    setBPrincipal(String(record.principalAmount));
    setBDateGiven(record.dateGiven || todayIso());
    setBCollectionDate(record.collectionDate || addDaysIso(30));
    setBAgreedTotal(String(record.agreedTotalCollection));
    setBNotes(record.notes || '');
    setShowByaajForm(true);
  };

  const handleSaveByaaj = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) {
      pushToast('error', 'Please enter the person name.');
      return;
    }
    const principal = Math.max(0, Number(bPrincipal) || 0);
    const agreed = Math.max(principal, Number(bAgreedTotal) || principal);
    if (principal <= 0) {
      pushToast('error', 'Please enter a valid Principal Amount.');
      return;
    }

    setBSaving(true);
    try {
      if (editingByaaj) {
        const s = computeByaajSummary({
          ...editingByaaj,
          principalAmount: principal,
          agreedTotalCollection: agreed,
        });
        await updateByaajRecord(editingByaaj.id, {
          personName: bName.trim(),
          mobile: bMobile.trim(),
          principalAmount: principal,
          dateGiven: bDateGiven || todayIso(),
          collectionDate: bCollectionDate || addDaysIso(30),
          agreedTotalCollection: agreed,
          notes: bNotes.trim(),
          status: s.totalReceived >= agreed ? 'settled' : 'active',
        });
      } else {
        await createByaajRecord({
          personName: bName.trim(),
          mobile: bMobile.trim(),
          principalAmount: principal,
          dateGiven: bDateGiven || todayIso(),
          collectionDate: bCollectionDate || addDaysIso(30),
          agreedTotalCollection: agreed,
          notes: bNotes.trim(),
          status: 'active',
          payments: [],
        });
      }
      setShowByaajForm(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save Byaaj record.');
    } finally {
      setBSaving(false);
    }
  };

  const openByaajPaymentModal = (record: ByaajRecord) => {
    setByaajPaymentTarget(record);
    setBpAmount('');
    setBpDate(todayIso());
    setBpDetails('');
  };

  const handleSaveByaajPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!byaajPaymentTarget) return;
    const amt = Number(bpAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      pushToast('error', 'Please enter a valid payment amount.');
      return;
    }
    setBpSaving(true);
    try {
      await addByaajPayment(byaajPaymentTarget.id, {
        date: bpDate || todayIso(),
        amount: amt,
        details: bpDetails.trim() || 'Partial Payment Received',
      });
      setByaajPaymentTarget(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save partial payment.');
    } finally {
      setBpSaving(false);
    }
  };

  const handleConfirmDeleteByaaj = async () => {
    if (!deletingByaaj) return;
    try {
      const id = deletingByaaj.id;
      await deleteByaajRecord(id);
      if (viewingByaajId === id) setViewingByaajId(null);
      setDeletingByaaj(null);
    } catch {
      pushToast('error', 'Failed to delete Byaaj record.');
    }
  };

  const handleCopyHindiReminder = async (target: ShareModalTarget) => {
    const msg =
      target.kind === 'udhaar'
        ? generateUdhaarHindiMessage(target.record, settings)
        : generateByaajHindiMessage(target.record, settings);
    try {
      await navigator.clipboard.writeText(msg);
      pushToast('success', `Copied Hindi reminder for ${target.record.personName}.`);
    } catch {
      setShareTarget(target);
      pushToast('info', 'Opened message preview so you can copy or share directly.');
    }
  };

  return (
    <>
      <div className="no-print space-y-6 pb-8 min-w-0">
        {/* Top Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5EAF1]">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-[#172033] tracking-tight">
              Udhaar &amp; Byaaj Ledger
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Separate Normal Udhaar and Byaaj accounts with complete transaction history and multi-page PDF reports.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setShowBrandingModal(true)}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 transition-colors cursor-pointer"
            >
              <Building2 className="h-4 w-4 text-[#2563EB]" />
              <span>PDF Company Info</span>
            </button>

            {section === 'normal' ? (
              <button
                type="button"
                onClick={openAddUdhaar}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Udhaar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openAddByaaj}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Byaaj Record</span>
              </button>
            )}
          </div>
        </div>

        {/* Strict Section Switcher: Normal Udhaar vs Byaaj Records */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setSection('normal');
                setFilterMode('all');
              }}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                section === 'normal'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#172033]'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>1. Normal Udhaar ({udharReminders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSection('byaaj');
                setFilterMode('all');
              }}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                section === 'byaaj'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#172033]'
              }`}
            >
              <Percent className="h-3.5 w-3.5" />
              <span>2. Byaaj Records ({byaajRecords.length})</span>
            </button>
          </div>

          {/* Search & Status Filter */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:w-56 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search person or mobile..."
                className="w-full min-h-[40px] rounded-xl border border-[#E5EAF1] bg-white pl-9 pr-3 text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl border border-[#E5EAF1] bg-white p-0.5">
              {(['all', 'pending', 'settled'] as FilterMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    filterMode === mode
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  {mode === 'pending' ? (section === 'byaaj' ? 'Active' : 'Pending') : mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ==================================================================== */}
        {/* SECTION 1: NORMAL UDHAAR                                             */}
        {/* ==================================================================== */}
        {section === 'normal' && (
          <div className="space-y-5">
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5">
                <p className="text-xs font-medium text-[#64748B]">Total Given</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#172033] tabular-nums mt-1">
                  {formatINR(normalStats.totalGiven)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5">
                <p className="text-xs font-medium text-[#64748B]">Total Received</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
                  {formatINR(normalStats.totalReceived)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#2563EB]/25 bg-[#EFF6FF]/60 p-4 sm:p-5">
                <p className="text-xs font-medium text-[#1D4ED8]">Remaining Balance</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#2563EB] tabular-nums mt-1">
                  {formatINR(normalStats.totalRemaining)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5">
                <p className="text-xs font-medium text-[#64748B]">Active Accounts</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#172033] tabular-nums mt-1">
                  {normalStats.activeCount}
                </p>
              </div>
            </div>

            {/* 5-Day Advance Due Alert Panel */}
            {normalStats.dueSoon.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    Upcoming &amp; Overdue Udhaar Reminders ({normalStats.dueSoon.length})
                  </span>
                </div>
                <div className="divide-y divide-amber-200/70">
                  {normalStats.dueSoon.slice(0, 4).map(({ record, daysLeft, remaining }) => (
                    <div
                      key={record.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#172033]">{record.personName}</span>
                        <span className="text-[#64748B]"> · {formatDisplayDate(record.returnDate)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums text-[#172033]">
                          {formatINR(remaining)}
                        </span>
                        <span
                          className={`font-semibold ${
                            daysLeft < 0 ? 'text-rose-600' : 'text-amber-700'
                          }`}
                        >
                          {daysLeft < 0
                            ? `${Math.abs(daysLeft)}d overdue`
                            : daysLeft === 0
                            ? 'Due today'
                            : `Due in ${daysLeft}d`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewingUdhaarId(record.id)}
                          className="text-[#2563EB] font-semibold hover:underline cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Normal Udhaar Accounts List */}
            {filteredUdhaar.length === 0 ? (
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-10 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] mx-auto flex items-center justify-center">
                  <Wallet className="h-6 w-6" />
                </div>
                <h3 className="font-display text-base font-bold text-[#172033]">
                  {searchQuery ? 'No matching Udhaar accounts found' : 'No Normal Udhaar records yet'}
                </h3>
                <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                  Record money given and partial payments separately with automatic balance tracking and instant PDF statements.
                </p>
                {!searchQuery && (
                  <button
                    type="button"
                    onClick={openAddUdhaar}
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add First Udhaar</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredUdhaar.map((record) => {
                  const summary = computeUdharSummary(record);
                  const daysLeft = !summary.isSettled ? getDaysUntilReturn(record.returnDate) : null;

                  return (
                    <div
                      key={record.id}
                      className="rounded-2xl border border-[#E5EAF1] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#2563EB]/35 transition-colors"
                    >
                      {/* Top Person Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-12 w-12 rounded-xl bg-[#EFF6FF] border border-[#E5EAF1] overflow-hidden flex items-center justify-center shrink-0">
                            {record.photoDataUrl ? (
                              <img
                                src={record.photoDataUrl}
                                alt={record.personName}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="font-display text-base font-bold text-[#2563EB]">
                                {record.personName.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-bold text-[#172033] truncate">
                              {record.personName}
                            </h3>
                            <p className="text-xs text-[#64748B] truncate font-mono-num">
                              {record.mobile || 'No mobile'} · {summary.transactions.length}{' '}
                              {summary.transactions.length === 1 ? 'entry' : 'entries'}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            summary.isSettled ? 'text-[#16A34A]' : 'text-[#2563EB]'
                          }`}
                        >
                          {summary.isSettled ? 'Settled' : 'Pending'}
                        </span>
                      </div>

                      {/* Clean 3-column Figures Strip */}
                      <div className="grid grid-cols-3 gap-2 py-3 border-y border-[#E5EAF1]">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Given</p>
                          <p className="text-sm sm:text-base font-bold text-[#172033] tabular-nums truncate">
                            {formatINR(summary.totalGiven)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Received</p>
                          <p className="text-sm sm:text-base font-bold text-[#16A34A] tabular-nums truncate">
                            {formatINR(summary.totalReceived)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Remaining</p>
                          <p
                            className={`text-sm sm:text-base font-bold tabular-nums truncate ${
                              summary.remainingBalance > 0 ? 'text-[#2563EB]' : 'text-[#16A34A]'
                            }`}
                          >
                            {formatINR(summary.remainingBalance)}
                          </p>
                        </div>
                      </div>

                      {/* Dates, Last Transaction & Due Info */}
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#64748B]">
                        <span>Last Tx: {formatDisplayDate(summary.lastTransactionDate)}</span>
                        {record.returnDate ? (
                          <span
                            className={
                              daysLeft !== null && daysLeft <= 5
                                ? daysLeft < 0
                                  ? 'text-rose-600 font-semibold'
                                  : 'text-amber-700 font-semibold'
                                : ''
                            }
                          >
                            Return: {formatDisplayDate(record.returnDate)}
                            {daysLeft !== null && daysLeft <= 5
                              ? daysLeft < 0
                                ? ` (${Math.abs(daysLeft)}d overdue)`
                                : daysLeft === 0
                                ? ' (Today)'
                                : ` (${daysLeft}d left)`
                              : ''}
                          </span>
                        ) : (
                          <span>Given: {formatDisplayDate(record.dateGiven)}</span>
                        )}
                      </div>

                      {/* Action Buttons: Prominent Download PDF + Share on WhatsApp + Quick Actions */}
                      <div className="space-y-2 pt-1">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => openTxModal(record, 'received')}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                            <span>Add Payment</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareTarget({ kind: 'udhaar', record })}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-2.5 text-xs font-semibold text-white hover:bg-[#15803D] transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Share on WhatsApp</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingUdhaarId(record.id)}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5EAF1] bg-white px-2 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>View Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              generatePersonUdhaarPdf(record, settings, profile);
                              pushToast('success', `Downloaded Udhaar PDF for ${record.personName}.`);
                            }}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF]/60 px-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>Download PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyHindiReminder({ kind: 'udhaar', record })}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5EAF1] bg-white px-2 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                            title="Copy Hindi payment reminder"
                          >
                            <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>Copy Hindi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditUdhaar(record)}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5EAF1] bg-white px-2 text-xs font-semibold text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 2: BYAAJ RECORDS (COMPLETELY SEPARATE)                       */}
        {/* ==================================================================== */}
        {section === 'byaaj' && (
          <div className="space-y-5">
            {/* Byaaj Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5">
                <p className="text-xs font-medium text-[#64748B]">Total Principal</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#172033] tabular-nums mt-1">
                  {formatINR(byaajStats.totalPrincipal)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5">
                <p className="text-xs font-medium text-[#64748B]">Total Interest</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#C5A34A] tabular-nums mt-1">
                  {formatINR(byaajStats.totalInterest)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5">
                <p className="text-xs font-medium text-[#64748B]">Total Received</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
                  {formatINR(byaajStats.totalReceived)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#2563EB]/25 bg-[#EFF6FF]/60 p-4 sm:p-5">
                <p className="text-xs font-medium text-[#1D4ED8]">Remaining Amount</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#2563EB] tabular-nums mt-1">
                  {formatINR(byaajStats.totalRemaining)}
                </p>
              </div>
            </div>

            {/* 5-Day Byaaj Collection Reminder */}
            {byaajStats.dueSoon.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Upcoming &amp; Overdue Byaaj Collections ({byaajStats.dueSoon.length})</span>
                </div>
                <div className="divide-y divide-amber-200/70">
                  {byaajStats.dueSoon.slice(0, 4).map(({ record, daysLeft, remaining }) => (
                    <div
                      key={record.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#172033]">{record.personName}</span>
                        <span className="text-[#64748B]"> · {formatDisplayDate(record.collectionDate)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums text-[#172033]">
                          {formatINR(remaining)}
                        </span>
                        <span className={daysLeft < 0 ? 'text-rose-600 font-semibold' : 'text-amber-700 font-semibold'}>
                          {daysLeft < 0
                            ? `${Math.abs(daysLeft)}d overdue`
                            : daysLeft === 0
                            ? 'Due today'
                            : `Due in ${daysLeft}d`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewingByaajId(record.id)}
                          className="text-[#2563EB] font-semibold hover:underline cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Byaaj Accounts List */}
            {filteredByaaj.length === 0 ? (
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-10 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] mx-auto flex items-center justify-center">
                  <Percent className="h-6 w-6" />
                </div>
                <h3 className="font-display text-base font-bold text-[#172033]">
                  {searchQuery ? 'No matching Byaaj records found' : 'No Byaaj records yet'}
                </h3>
                <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                  Track date-to-date principal, agreed total collection, daily interest, interest percentage, partial payments, and separate Byaaj PDF statements.
                </p>
                {!searchQuery && (
                  <button
                    type="button"
                    onClick={openAddByaaj}
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add First Byaaj Record</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredByaaj.map((record) => {
                  const s = computeByaajSummary(record);
                  return (
                    <div
                      key={record.id}
                      className="rounded-2xl border border-[#E5EAF1] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#2563EB]/35 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold text-[#172033] truncate">
                            {record.personName}
                          </h3>
                          <p className="text-xs text-[#64748B] truncate">
                            {record.mobile || 'No mobile'} · {s.totalDays} days ·{' '}
                            {s.interestPercentage.toFixed(1)}% ({formatINR(s.dailyInterest)}/day)
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            s.isSettled ? 'text-[#16A34A]' : 'text-[#2563EB]'
                          }`}
                        >
                          {s.isSettled ? 'Settled' : 'Active'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-3 border-y border-[#E5EAF1]">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Principal</p>
                          <p className="text-sm font-bold text-[#172033] tabular-nums truncate">
                            {formatINR(s.principal)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Interest</p>
                          <p className="text-sm font-bold text-[#C5A34A] tabular-nums truncate">
                            {formatINR(s.totalInterest)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Received</p>
                          <p className="text-sm font-bold text-[#16A34A] tabular-nums truncate">
                            {formatINR(s.totalReceived)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#64748B]">Remaining</p>
                          <p className="text-sm font-bold text-[#2563EB] tabular-nums truncate">
                            {formatINR(s.remainingBalance)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#64748B]">
                        <span>Last Activity: {formatDisplayDate(s.lastPaymentDate)}</span>
                        <span>Collect: {formatDisplayDate(record.collectionDate)}</span>
                      </div>

                      <div className="space-y-2 pt-1">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => openByaajPaymentModal(record)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                            <span>Add Payment</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareTarget({ kind: 'byaaj', record })}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-2.5 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Share on WhatsApp</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingByaajId(record.id)}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5EAF1] bg-white px-2 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>View Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              generateByaajPdf(record, settings, profile);
                              pushToast('success', `Downloaded Byaaj PDF for ${record.personName}.`);
                            }}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF]/60 px-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>Byaaj PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyHindiReminder({ kind: 'byaaj', record })}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5EAF1] bg-white px-2 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>Copy Hindi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditByaaj(record)}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5EAF1] bg-white px-2 text-xs font-semibold text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODAL: ADD / EDIT NORMAL UDHAAR                                      */}
        {/* ==================================================================== */}
        {showUdhaarForm && (
          <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="my-auto w-full max-w-xl max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1]">
                <h2 className="font-display text-base font-bold text-[#172033]">
                  {editingUdhaar ? 'Edit Normal Udhaar Account' : 'Add Normal Udhaar'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowUdhaarForm(false)}
                  className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveUdhaar} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4">
                {/* Optional Person Photo */}
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] overflow-hidden flex items-center justify-center shrink-0">
                    {uPhoto ? (
                      <img src={uPhoto} alt="Person" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-6 w-6 text-[#64748B]" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#2563EB]" />
                      <span>Upload Person Photo (Optional)</span>
                    </button>
                    {uPhoto && (
                      <button
                        type="button"
                        onClick={() => setUPhoto('')}
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePersonPhotoUpload}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Person Name *</label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="e.g. Rahul Sharma"
                      value={uName}
                      onChange={(e) => setUName(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Mobile Number</label>
                    <input
                      type="tel"
                      maxLength={30}
                      placeholder="+91 98765 43210"
                      value={uMobile}
                      onChange={(e) => setUMobile(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {!editingUdhaar && (
                    <>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#172033]">Amount Given (₹) *</label>
                        <input
                          type="number"
                          required
                          min={1}
                          step="any"
                          placeholder="10000"
                          value={uAmountGiven}
                          onChange={(e) => setUAmountGiven(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#172033]">
                          Amount Received Initially (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder="0"
                          value={uAmountReceived}
                          onChange={(e) => setUAmountReceived(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Given Date</label>
                    <input
                      type="date"
                      value={uDateGiven}
                      onChange={(e) => setUDateGiven(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">
                      Expected Return Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={uReturnDate}
                      onChange={(e) => setUReturnDate(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {!editingUdhaar && (Number(uAmountGiven) > 0 || Number(uAmountReceived) > 0) && (
                  <div className="rounded-xl bg-[#EFF6FF] border border-[#2563EB]/20 p-3.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1D4ED8]">Auto-Calculated Remaining Balance</span>
                    <span className="font-display text-base font-bold text-[#2563EB] tabular-nums">
                      {formatINR(
                        Math.max(0, (Number(uAmountGiven) || 0) - (Number(uAmountReceived) || 0))
                      )}
                    </span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Address (Optional)</label>
                  <input
                    type="text"
                    maxLength={240}
                    placeholder="House / Street / City"
                    value={uAddress}
                    onChange={(e) => setUAddress(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Notes</label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="Reason, UPI/Cash mode, or payment notes..."
                    value={uNotes}
                    onChange={(e) => setUNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">
                    Agreement Details (Optional — Printed on PDF Statement)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="Any mutual repayment terms or witness details..."
                    value={uAgreement}
                    onChange={(e) => setUAgreement(e.target.value)}
                    className="w-full rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-[#E5EAF1]">
                  <button
                    type="button"
                    onClick={() => setShowUdhaarForm(false)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uSaving}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    {uSaving ? 'Saving...' : editingUdhaar ? 'Save Changes' : 'Save Udhaar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODAL: RECORD NORMAL UDHAAR TRANSACTION (PAYMENT OR MORE GIVEN)      */}
        {/* ==================================================================== */}
        {txModalTarget && (
          <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="my-auto w-full max-w-md max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1]">
                <div>
                  <h2 className="font-display text-base font-bold text-[#172033]">
                    Record Transaction
                  </h2>
                  <p className="text-xs text-[#64748B]">{txModalTarget.record.personName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTxModalTarget(null)}
                  className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveTransaction} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-1">
                  <button
                    type="button"
                    onClick={() => setTxType('received')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      txType === 'received'
                        ? 'bg-[#16A34A] text-white'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    <span>Payment Received</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxType('given')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      txType === 'given'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>Money Given</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="any"
                    placeholder="3000"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-base font-bold font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Transaction Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Details / Reference</label>
                  <input
                    type="text"
                    maxLength={240}
                    placeholder="e.g. Received via UPI / Cash"
                    value={txDetails}
                    onChange={(e) => setTxDetails(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setTxModalTarget(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={txSaving}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    {txSaving ? 'Saving...' : 'Save Transaction'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODAL: COMPLETE NORMAL UDHAAR DETAILS + FULL TRANSACTION HISTORY     */}
        {/* ==================================================================== */}
        {viewingUdhaar && (() => {
          const summary = computeUdharSummary(viewingUdhaar);
          const totalTxPages = Math.max(1, Math.ceil(summary.transactions.length / HISTORY_PAGE_SIZE));
          const safeTxPage = Math.min(udhaarTxPage, totalTxPages);
          const paginatedTxs = summary.transactions.slice(
            (safeTxPage - 1) * HISTORY_PAGE_SIZE,
            safeTxPage * HISTORY_PAGE_SIZE
          );

          return (
            <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
              <div className="my-auto w-full max-w-3xl max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
                {/* Modal Header */}
                <div className="shrink-0 flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E5EAF1]">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-14 w-14 rounded-2xl bg-[#EFF6FF] border border-[#E5EAF1] overflow-hidden flex items-center justify-center shrink-0">
                      {viewingUdhaar.photoDataUrl ? (
                        <img
                          src={viewingUdhaar.photoDataUrl}
                          alt={viewingUdhaar.personName}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="font-display text-lg font-bold text-[#2563EB]">
                          {viewingUdhaar.personName.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-xl font-bold text-[#172033] truncate">
                        {viewingUdhaar.personName}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] mt-0.5">
                        {viewingUdhaar.mobile && (
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Phone className="h-3.5 w-3.5 text-[#2563EB]" />
                            {viewingUdhaar.mobile}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#2563EB]" />
                          Given {formatDisplayDate(viewingUdhaar.dateGiven)}
                        </span>
                        <span>Last Tx: {formatDisplayDate(summary.lastTransactionDate)}</span>
                        <span className="font-mono text-[11px]">ID: {viewingUdhaar.id.slice(0, 14)}</span>
                      </div>
                      {viewingUdhaar.address && (
                        <p className="text-xs text-[#64748B] mt-1 inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>{viewingUdhaar.address}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingUdhaarId(null)}
                    className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-6">
                  {/* Large Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4">
                      <p className="text-xs font-medium text-[#64748B]">Total Given</p>
                      <p className="font-display text-2xl font-bold text-[#172033] tabular-nums mt-1">
                        {formatINR(summary.totalGiven)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                      <p className="text-xs font-medium text-emerald-700">Total Received</p>
                      <p className="font-display text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
                        {formatINR(summary.totalReceived)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#2563EB]/25 bg-[#EFF6FF] p-4">
                      <p className="text-xs font-medium text-[#1D4ED8]">Remaining Balance</p>
                      <p className="font-display text-2xl font-bold text-[#2563EB] tabular-nums mt-1">
                        {formatINR(summary.remainingBalance)}
                      </p>
                    </div>
                  </div>

                  {/* Primary Action Bar */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openTxModal(viewingUdhaar, 'received')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                    >
                      <ArrowDownLeft className="h-4 w-4" />
                      <span>Add Payment Received</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openTxModal(viewingUdhaar, 'given')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#2563EB]/40 bg-[#EFF6FF] px-3.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                      <span>Add Money Given</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        generatePersonUdhaarPdf(viewingUdhaar, settings, profile);
                        pushToast('success', `Downloaded complete Udhaar PDF for ${viewingUdhaar.personName}.`);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Download className="h-4 w-4 text-[#2563EB]" />
                      <span>Download PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareTarget({ kind: 'udhaar', record: viewingUdhaar })}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Share PDF on WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintStatement({ kind: 'udhaar', record: viewingUdhaar })}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Printer className="h-4 w-4 text-[#2563EB]" />
                      <span>Print</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditUdhaar(viewingUdhaar)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingUdhaar(viewingUdhaar)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer ml-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  {/* Complete Transaction History Table (Paginated for performance) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-[#172033]">
                        Complete Transaction History ({summary.transactions.length})
                      </h3>
                      {totalTxPages > 1 && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[#64748B] tabular-nums">
                            Page {safeTxPage} of {totalTxPages}
                          </span>
                          <button
                            type="button"
                            disabled={safeTxPage <= 1}
                            onClick={() => setUdhaarTxPage((p) => Math.max(1, p - 1))}
                            className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-[#F8FAFC] cursor-pointer"
                            aria-label="Previous transactions page"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={safeTxPage >= totalTxPages}
                            onClick={() => setUdhaarTxPage((p) => Math.min(totalTxPages, p + 1))}
                            className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-[#F8FAFC] cursor-pointer"
                            aria-label="Next transactions page"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-[#E5EAF1]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[#64748B]">
                            <th className="py-2.5 px-3 font-semibold">Date</th>
                            <th className="py-2.5 px-3 font-semibold">Transaction Type</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                            <th className="py-2.5 px-3 font-semibold">Details</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5EAF1]">
                          {paginatedTxs.map((tx) => (
                            <tr key={tx.id} className="hover:bg-[#F8FAFC]/70">
                              <td className="py-2.5 px-3 whitespace-nowrap text-[#172033]">
                                {formatDisplayDate(tx.date)}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap font-semibold">
                                <span
                                  className={
                                    tx.type === 'received' ? 'text-[#16A34A]' : 'text-[#2563EB]'
                                  }
                                >
                                  {tx.type === 'received' ? 'Payment Received' : 'Money Given'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-right font-bold tabular-nums text-[#172033]">
                                {formatINR(tx.amount)}
                              </td>
                              <td className="py-2.5 px-3 text-[#64748B] max-w-[260px] break-words">
                                {tx.details || '-'}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {Array.isArray(viewingUdhaar.transactions) &&
                                  viewingUdhaar.transactions.some((real) => real.id === tx.id) && (
                                    <button
                                      type="button"
                                      onClick={() => void deleteUdharTransaction(viewingUdhaar.id, tx.id)}
                                      className="text-rose-600 hover:underline text-[11px] font-semibold cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Notes & Agreement Details */}
                  {(viewingUdhaar.notes || viewingUdhaar.agreementDetails) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {viewingUdhaar.notes && (
                        <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 space-y-1">
                          <p className="text-xs font-bold text-[#172033] inline-flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>Notes</span>
                          </p>
                          <p className="text-xs text-[#64748B] whitespace-pre-wrap">
                            {viewingUdhaar.notes}
                          </p>
                        </div>
                      )}
                      {viewingUdhaar.agreementDetails && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-1">
                          <p className="text-xs font-bold text-amber-900">Agreement Details</p>
                          <p className="text-xs text-[#172033] whitespace-pre-wrap">
                            {viewingUdhaar.agreementDetails}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ==================================================================== */}
        {/* MODAL: ADD / EDIT BYAAJ RECORD                                       */}
        {/* ==================================================================== */}
        {showByaajForm && (
          <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="my-auto w-full max-w-xl max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1]">
                <h2 className="font-display text-base font-bold text-[#172033]">
                  {editingByaaj ? 'Edit Byaaj Record' : 'Add Byaaj Record (Date-to-Date)'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowByaajForm(false)}
                  className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveByaaj} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Person Name *</label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="e.g. Suresh Verma"
                      value={bName}
                      onChange={(e) => setBName(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Mobile Number</label>
                    <input
                      type="tel"
                      maxLength={30}
                      placeholder="+91 98765 43210"
                      value={bMobile}
                      onChange={(e) => setBMobile(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Principal Amount (₹) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      step="any"
                      placeholder="50000"
                      value={bPrincipal}
                      onChange={(e) => setBPrincipal(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">
                      Agreed Total Collection (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      step="any"
                      placeholder="55000"
                      value={bAgreedTotal}
                      onChange={(e) => setBAgreedTotal(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Money Given Date</label>
                    <input
                      type="date"
                      value={bDateGiven}
                      onChange={(e) => setBDateGiven(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Collection Date</label>
                    <input
                      type="date"
                      value={bCollectionDate}
                      onChange={(e) => setBCollectionDate(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Live Date-to-Date Calculation Preview */}
                <div className="rounded-xl border border-[#2563EB]/25 bg-[#EFF6FF]/70 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <p className="text-[#64748B]">Total Interest</p>
                    <p className="font-bold text-[#172033] tabular-nums mt-0.5">
                      {formatINR(liveByaajPreview.interest)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Total Days</p>
                    <p className="font-bold text-[#172033] tabular-nums mt-0.5">
                      {liveByaajPreview.days} Days
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Daily Interest</p>
                    <p className="font-bold text-[#2563EB] tabular-nums mt-0.5">
                      {formatINR(liveByaajPreview.daily)}/day
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Interest %</p>
                    <p className="font-bold text-[#C5A34A] tabular-nums mt-0.5">
                      {liveByaajPreview.pct.toFixed(2)}%
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Notes</label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="Agreement terms or notes..."
                    value={bNotes}
                    onChange={(e) => setBNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-[#E5EAF1]">
                  <button
                    type="button"
                    onClick={() => setShowByaajForm(false)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bSaving}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    {bSaving ? 'Saving...' : editingByaaj ? 'Save Changes' : 'Save Byaaj Record'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODAL: ADD BYAAJ PARTIAL PAYMENT                                     */}
        {/* ==================================================================== */}
        {byaajPaymentTarget && (
          <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="my-auto w-full max-w-md max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1]">
                <div>
                  <h2 className="font-display text-base font-bold text-[#172033]">
                    Add Byaaj Partial Payment
                  </h2>
                  <p className="text-xs text-[#64748B]">{byaajPaymentTarget.personName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setByaajPaymentTarget(null)}
                  className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveByaajPayment} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Amount Received (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="any"
                    placeholder="5000"
                    value={bpAmount}
                    onChange={(e) => setBpAmount(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-base font-bold font-mono-num text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Payment Date</label>
                  <input
                    type="date"
                    value={bpDate}
                    onChange={(e) => setBpDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Details</label>
                  <input
                    type="text"
                    maxLength={240}
                    placeholder="e.g. Partial settlement via Cash / UPI"
                    value={bpDetails}
                    onChange={(e) => setBpDetails(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setByaajPaymentTarget(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bpSaving}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    {bpSaving ? 'Saving...' : 'Save Payment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODAL: BYAAJ ACCOUNT DETAILS + PARTIAL PAYMENT HISTORY               */}
        {/* ==================================================================== */}
        {viewingByaaj && (() => {
          const s = computeByaajSummary(viewingByaaj);
          const totalPayPages = Math.max(1, Math.ceil(s.payments.length / HISTORY_PAGE_SIZE));
          const safePayPage = Math.min(byaajPayPage, totalPayPages);
          const paginatedPayments = s.payments.slice(
            (safePayPage - 1) * HISTORY_PAGE_SIZE,
            safePayPage * HISTORY_PAGE_SIZE
          );

          return (
            <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
              <div className="my-auto w-full max-w-3xl max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
                <div className="shrink-0 flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E5EAF1]">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold text-[#172033] truncate">
                      {viewingByaaj.personName}
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {viewingByaaj.mobile || 'No mobile'} · {formatDisplayDate(viewingByaaj.dateGiven)} →{' '}
                      {formatDisplayDate(viewingByaaj.collectionDate)} ({s.totalDays} days)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingByaajId(null)}
                    className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-6">
                  {/* Date-to-Date Calculation Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5">
                      <p className="text-[11px] text-[#64748B]">Principal Amount</p>
                      <p className="font-display text-lg font-bold text-[#172033] tabular-nums mt-0.5">
                        {formatINR(s.principal)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5">
                      <p className="text-[11px] text-[#64748B]">Agreed Collection</p>
                      <p className="font-display text-lg font-bold text-[#172033] tabular-nums mt-0.5">
                        {formatINR(s.agreedTotal)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5">
                      <p className="text-[11px] text-[#64748B]">Total Interest ({s.interestPercentage.toFixed(2)}%)</p>
                      <p className="font-display text-lg font-bold text-[#C5A34A] tabular-nums mt-0.5">
                        {formatINR(s.totalInterest)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5">
                      <p className="text-[11px] text-[#64748B]">Daily Interest ({s.totalDays} Days)</p>
                      <p className="font-display text-lg font-bold text-[#172033] tabular-nums mt-0.5">
                        {formatINR(s.dailyInterest)}/day
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                      <p className="text-[11px] text-emerald-700">Total Received</p>
                      <p className="font-display text-lg font-bold text-[#16A34A] tabular-nums mt-0.5">
                        {formatINR(s.totalReceived)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#2563EB]/25 bg-[#EFF6FF] p-3.5">
                      <p className="text-[11px] text-[#1D4ED8]">Remaining Amount</p>
                      <p className="font-display text-lg font-bold text-[#2563EB] tabular-nums mt-0.5">
                        {formatINR(s.remainingBalance)}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openByaajPaymentModal(viewingByaaj)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                    >
                      <ArrowDownLeft className="h-4 w-4" />
                      <span>Add Partial Payment</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        generateByaajPdf(viewingByaaj, settings, profile);
                        pushToast('success', `Downloaded Byaaj Account Statement PDF for ${viewingByaaj.personName}.`);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Download className="h-4 w-4 text-[#2563EB]" />
                      <span>Download Byaaj PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareTarget({ kind: 'byaaj', record: viewingByaaj })}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Share PDF on WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintStatement({ kind: 'byaaj', record: viewingByaaj })}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Printer className="h-4 w-4 text-[#2563EB]" />
                      <span>Print</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditByaaj(viewingByaaj)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingByaaj(viewingByaaj)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer ml-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  {/* Partial Payment History Table (Paginated) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-[#172033]">
                        Partial Payment History ({s.payments.length})
                      </h3>
                      {totalPayPages > 1 && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[#64748B] tabular-nums">
                            Page {safePayPage} of {totalPayPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePayPage <= 1}
                            onClick={() => setByaajPayPage((p) => Math.max(1, p - 1))}
                            className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-[#F8FAFC] cursor-pointer"
                            aria-label="Previous payments page"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={safePayPage >= totalPayPages}
                            onClick={() => setByaajPayPage((p) => Math.min(totalPayPages, p + 1))}
                            className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-[#F8FAFC] cursor-pointer"
                            aria-label="Next payments page"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    {s.payments.length === 0 ? (
                      <div className="rounded-xl border border-[#E5EAF1] p-6 text-center text-xs text-[#64748B]">
                        No partial payments recorded yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-[#E5EAF1]">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[#64748B]">
                              <th className="py-2.5 px-3 font-semibold">Date</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Amount Paid</th>
                              <th className="py-2.5 px-3 font-semibold">Details</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5EAF1]">
                            {paginatedPayments.map((p) => (
                              <tr key={p.id}>
                                <td className="py-2.5 px-3 whitespace-nowrap text-[#172033]">
                                  {formatDisplayDate(p.date)}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap text-right font-bold tabular-nums text-[#16A34A]">
                                  {formatINR(p.amount)}
                                </td>
                                <td className="py-2.5 px-3 text-[#64748B]">{p.details || '-'}</td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void deleteByaajPayment(viewingByaaj.id, p.id)}
                                    className="text-rose-600 hover:underline text-[11px] font-semibold cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {viewingByaaj.notes && (
                    <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 space-y-1">
                      <p className="text-xs font-bold text-[#172033]">Notes</p>
                      <p className="text-xs text-[#64748B] whitespace-pre-wrap">{viewingByaaj.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Delete Confirmations */}
        {(deletingUdhaar || deletingByaaj) && (
          <div className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="my-auto w-full max-w-sm rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
              <div className="h-11 w-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[#172033]">
                  Delete {deletingUdhaar ? 'Udhaar Account' : 'Byaaj Record'}?
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  This permanently deletes{' '}
                  <span className="font-semibold text-[#172033]">
                    {(deletingUdhaar || deletingByaaj)?.personName}
                  </span>{' '}
                  and all associated payment history. This action cannot be undone.
                </p>
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeletingUdhaar(null);
                    setDeletingByaaj(null);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void (deletingUdhaar ? handleConfirmDeleteUdhaar() : handleConfirmDeleteByaaj())
                  }
                  className="flex-1 min-h-[40px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          </div>
        )}

        {shareTarget && (
          <UdharShareModal
            target={shareTarget}
            settings={settings}
            profile={profile}
            onClose={() => setShareTarget(null)}
            onToast={pushToast}
          />
        )}

        {showBrandingModal && <CompanyBrandingModal onClose={() => setShowBrandingModal(false)} />}
      </div>

      {/* ==================================================================== */}
      {/* PRINT-ONLY STATEMENT VIEW (Triggers cleanly on window.print())       */}
      {/* ==================================================================== */}
      {printTarget && (
        <div className="print-only bg-white text-[#172033] p-6 space-y-5">
          <div className="border-b-2 border-[#1D4ED8] pb-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#2563EB] uppercase">
                {settings?.companyName || 'RIKZEN SAFE WORLD'}
              </p>
              <h1 className="font-display text-2xl font-bold text-[#172033]">
                {printTarget.kind === 'udhaar' ? 'UDHAAR ACCOUNT STATEMENT' : 'BYAAJ ACCOUNT STATEMENT'}
              </h1>
              <p className="text-xs text-[#64748B] mt-1">
                Owner: {settings?.ownerName || profile?.fullName || 'Account Owner'} · Contact:{' '}
                {settings?.companyContact || profile?.mobile || '-'} · Date:{' '}
                {formatDisplayDate(todayIso())}
              </p>
            </div>
            {settings?.companyLogo && (
              <img
                src={settings.companyLogo}
                alt="Company Logo"
                className="h-14 w-14 object-contain rounded-lg border border-[#E5EAF1]"
              />
            )}
          </div>

          {printTarget.kind === 'udhaar' ? (() => {
            const r = printTarget.record;
            const s = computeUdharSummary(r);
            return (
              <div className="space-y-5">
                <div className="flex justify-between text-xs border border-[#E5EAF1] rounded-xl p-4">
                  <div className="space-y-1">
                    <p className="text-base font-bold text-[#172033]">{r.personName}</p>
                    <p>Mobile: {r.mobile || '-'}</p>
                    {r.address && <p>Address: {r.address}</p>}
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-mono">Record ID: {r.id}</p>
                    <p>Status: {s.isSettled ? 'SETTLED' : 'PENDING'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="border border-[#E5EAF1] rounded-lg p-3">
                    <p className="text-[11px] text-[#64748B]">TOTAL GIVEN</p>
                    <p className="text-lg font-bold tabular-nums">{formatINR(s.totalGiven)}</p>
                  </div>
                  <div className="border border-[#E5EAF1] rounded-lg p-3">
                    <p className="text-[11px] text-[#64748B]">TOTAL RECEIVED</p>
                    <p className="text-lg font-bold text-[#16A34A] tabular-nums">
                      {formatINR(s.totalReceived)}
                    </p>
                  </div>
                  <div className="border border-[#2563EB] rounded-lg p-3 bg-[#EFF6FF]">
                    <p className="text-[11px] text-[#1D4ED8]">REMAINING BALANCE</p>
                    <p className="text-lg font-bold text-[#2563EB] tabular-nums">
                      {formatINR(s.remainingBalance)}
                    </p>
                  </div>
                </div>

                <table className="w-full text-xs border-collapse border border-[#E5EAF1]">
                  <thead>
                    <tr className="bg-[#1D4ED8] text-white">
                      <th className="p-2 text-left border border-[#1D4ED8]">Date</th>
                      <th className="p-2 text-left border border-[#1D4ED8]">Transaction</th>
                      <th className="p-2 text-right border border-[#1D4ED8]">Amount</th>
                      <th className="p-2 text-left border border-[#1D4ED8]">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="p-2 border border-[#E5EAF1]">{formatDisplayDate(tx.date)}</td>
                        <td className="p-2 border border-[#E5EAF1] font-semibold">
                          {tx.type === 'received' ? 'Payment Received' : 'Money Given'}
                        </td>
                        <td className="p-2 border border-[#E5EAF1] text-right font-bold tabular-nums">
                          {formatINR(tx.amount)}
                        </td>
                        <td className="p-2 border border-[#E5EAF1]">{tx.details || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {r.notes && (
                  <p className="text-xs">
                    <strong>Notes:</strong> {r.notes}
                  </p>
                )}
                {r.agreementDetails && (
                  <p className="text-xs">
                    <strong>Agreement Details:</strong> {r.agreementDetails}
                  </p>
                )}

                <div className="pt-10 grid grid-cols-2 gap-12 text-xs">
                  <div className="border-t border-[#172033] pt-2">
                    <p className="font-bold">{settings?.ownerName || profile?.fullName || 'Owner'}</p>
                    <p className="text-[#64748B]">Lender Signature</p>
                  </div>
                  <div className="border-t border-[#172033] pt-2">
                    <p className="font-bold">{r.personName}</p>
                    <p className="text-[#64748B]">Borrower Acknowledgment &amp; Signature</p>
                  </div>
                </div>
              </div>
            );
          })() : (() => {
            const r = printTarget.record;
            const s = computeByaajSummary(r);
            return (
              <div className="space-y-5">
                <div className="flex justify-between text-xs border border-[#E5EAF1] rounded-xl p-4">
                  <div className="space-y-1">
                    <p className="text-base font-bold text-[#172033]">{r.personName}</p>
                    <p>Mobile: {r.mobile || '-'}</p>
                    <p>
                      Duration: {formatDisplayDate(r.dateGiven)} → {formatDisplayDate(r.collectionDate)} (
                      {s.totalDays} Days)
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-mono">Record ID: {r.id}</p>
                    <p>Interest: {s.interestPercentage.toFixed(2)}% ({formatINR(s.dailyInterest)}/day)</p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3 text-center">
                  <div className="border border-[#E5EAF1] rounded-lg p-3">
                    <p className="text-[11px] text-[#64748B]">PRINCIPAL</p>
                    <p className="text-base font-bold tabular-nums">{formatINR(s.principal)}</p>
                  </div>
                  <div className="border border-[#E5EAF1] rounded-lg p-3">
                    <p className="text-[11px] text-[#64748B]">TOTAL INTEREST</p>
                    <p className="text-base font-bold tabular-nums">{formatINR(s.totalInterest)}</p>
                  </div>
                  <div className="border border-[#E5EAF1] rounded-lg p-3">
                    <p className="text-[11px] text-[#64748B]">RECEIVED</p>
                    <p className="text-base font-bold text-[#16A34A] tabular-nums">
                      {formatINR(s.totalReceived)}
                    </p>
                  </div>
                  <div className="border border-[#2563EB] rounded-lg p-3 bg-[#EFF6FF]">
                    <p className="text-[11px] text-[#1D4ED8]">REMAINING</p>
                    <p className="text-base font-bold text-[#2563EB] tabular-nums">
                      {formatINR(s.remainingBalance)}
                    </p>
                  </div>
                </div>

                <table className="w-full text-xs border-collapse border border-[#E5EAF1]">
                  <thead>
                    <tr className="bg-[#1D4ED8] text-white">
                      <th className="p-2 text-left border border-[#1D4ED8]">Date</th>
                      <th className="p-2 text-right border border-[#1D4ED8]">Amount Paid</th>
                      <th className="p-2 text-left border border-[#1D4ED8]">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.payments.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-3 text-center text-[#64748B]">
                          No partial payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      s.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="p-2 border border-[#E5EAF1]">{formatDisplayDate(p.date)}</td>
                          <td className="p-2 border border-[#E5EAF1] text-right font-bold tabular-nums">
                            {formatINR(p.amount)}
                          </td>
                          <td className="p-2 border border-[#E5EAF1]">{p.details || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <div className="pt-10 grid grid-cols-2 gap-12 text-xs">
                  <div className="border-t border-[#172033] pt-2">
                    <p className="font-bold">{settings?.ownerName || profile?.fullName || 'Owner'}</p>
                    <p className="text-[#64748B]">Lender Signature</p>
                  </div>
                  <div className="border-t border-[#172033] pt-2">
                    <p className="font-bold">{r.personName}</p>
                    <p className="text-[#64748B]">Borrower Acknowledgment &amp; Signature</p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </>
  );
};
