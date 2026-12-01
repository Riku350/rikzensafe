import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  FileDown,
  History,
  Info,
  Plus,
  ReceiptIndianRupee,
  Search,
  Trash2,
  User,
  X,
  MessageCircle,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import {
  calculateRecordFinancials,
  downloadPaymentReceiptPdf,
  exportFinancialRecordsCsv,
  formatCurrency,
  formatDisplayDate,
  getEffectiveStatus,
  roundCurrency,
  todayIsoDate,
  buildWhatsAppReminderUrl,
} from '../lib/finance';
import { compressImageToDataUrl } from '../lib/imageUtils';
import type {
  FinancialDirection,
  FinancialRecord,
  HisaabSubTab,
  InterestCalcMethod,
  PaymentRecord,
  RatePeriod,
} from '../types';

interface HisaabViewProps {
  activeSubTab: HisaabSubTab;
  onChangeSubTab: (sub: HisaabSubTab) => void;
  externalAddTrigger?: { type: 'interest' | 'udhar'; nonce: number } | null;
  externalPayRecord?: { record: FinancialRecord | null; nonce: number } | null;
}

type FilterStatus = 'all' | 'unpaid' | 'partial' | 'overdue' | 'paid';

export const HisaabView: React.FC<HisaabViewProps> = ({
  activeSubTab,
  onChangeSubTab,
  externalAddTrigger,
  externalPayRecord,
}) => {
  const {
    profile,
    settings,
    financialRecords,
    payments,
    createFinancialRecord,
    updateFinancialRecord,
    deleteFinancialRecord,
    recordPayment,
    pushToast,
  } = useSafe();

  const sym = settings?.currencySymbol || '₹';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'lent' | 'borrowed'>('all');

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FinancialRecord | null>(null);
  const [payingRecord, setPayingRecord] = useState<FinancialRecord | null>(null);
  const [detailRecord, setDetailRecord] = useState<FinancialRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<FinancialRecord | null>(null);
  const [lastReceipt, setLastReceipt] = useState<{
    payment: PaymentRecord;
    record: FinancialRecord;
  } | null>(null);

  // Add/Edit form fields
  const [formType, setFormType] = useState<'interest' | 'udhar'>(activeSubTab);
  const [direction, setDirection] = useState<FinancialDirection>('lent');
  const [personName, setPersonName] = useState('');
  const [mobile, setMobile] = useState('');
  const [personPhoto, setPersonPhoto] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [interestRate, setInterestRate] = useState('2');
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>('monthly');
  const [calcMethod, setCalcMethod] = useState<InterestCalcMethod>('simple');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Payment form fields
  const [payPrincipal, setPayPrincipal] = useState('');
  const [payInterest, setPayInterest] = useState('');
  const [payDate, setPayDate] = useState(todayIsoDate());
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'bank' | 'other'>('upi');
  const [payNotes, setPayNotes] = useState('');
  const [markSettled, setMarkSettled] = useState(false);

  const openAddModal = (type: 'interest' | 'udhar') => {
    setEditingRecord(null);
    setFormType(type);
    setDirection('lent');
    setPersonName('');
    setMobile('');
    setPersonPhoto('');
    setPrincipalAmount('');
    setInterestRate(type === 'interest' ? '2' : '0');
    setRatePeriod(type === 'interest' ? 'monthly' : 'none');
    setCalcMethod(
      type === 'interest' ? settings?.defaultInterestMethod || 'simple' : 'none'
    );
    setStartDate(todayIsoDate());
    setDueDate('');
    setNotes('');
    setShowFormModal(true);
  };

  const openEditModal = (record: FinancialRecord) => {
    setEditingRecord(record);
    setFormType(record.recordType);
    setDirection(record.direction);
    setPersonName(record.personName);
    setMobile(record.mobile);
    setPersonPhoto(record.personPhoto);
    setPrincipalAmount(String(record.principalAmount));
    setInterestRate(String(record.interestRate));
    setRatePeriod(record.ratePeriod);
    setCalcMethod(record.calcMethod);
    setStartDate(record.startDate);
    setDueDate(record.dueDate);
    setNotes(record.notes);
    setShowFormModal(true);
  };

  const openPaymentModal = (record: FinancialRecord) => {
    const calc = calculateRecordFinancials(record);
    setPayingRecord(record);
    setPayInterest(record.recordType === 'interest' && calc.remainingInterest > 0 ? String(calc.remainingInterest) : '0');
    setPayPrincipal(record.recordType === 'udhar' ? String(calc.remainingPrincipal) : '0');
    setPayDate(todayIsoDate());
    setPayMethod('upi');
    setPayNotes('');
    setMarkSettled(false);
  };

  useEffect(() => {
    if (externalAddTrigger) {
      onChangeSubTab(externalAddTrigger.type);
      openAddModal(externalAddTrigger.type);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalAddTrigger?.nonce]);

  useEffect(() => {
    if (externalPayRecord) {
      if (externalPayRecord.record) {
        onChangeSubTab(externalPayRecord.record.recordType);
        openPaymentModal(externalPayRecord.record);
      } else {
        const firstActive = financialRecords.find((r) => r.status !== 'paid');
        if (firstActive) {
          onChangeSubTab(firstActive.recordType);
          openPaymentModal(firstActive);
        } else {
          pushToast('info', 'Add an Interest or Udhar record before recording a payment.');
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPayRecord?.nonce]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return financialRecords
      .filter((r) => r.recordType === activeSubTab)
      .map((record) => {
        const calc = calculateRecordFinancials(record);
        const effStatus = getEffectiveStatus(record, calc);
        return { record, calc, effStatus };
      })
      .filter(({ record, effStatus }) => {
        if (directionFilter !== 'all' && record.direction !== directionFilter) return false;
        if (statusFilter === 'unpaid' && effStatus === 'paid') return false;
        if (statusFilter === 'partial' && effStatus !== 'partial') return false;
        if (statusFilter === 'overdue' && effStatus !== 'overdue') return false;
        if (statusFilter === 'paid' && effStatus !== 'paid') return false;
        if (q) {
          const hay = `${record.personName} ${record.mobile} ${record.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [financialRecords, activeSubTab, searchQuery, statusFilter, directionFilter]);

  const subTabStats = useMemo(() => {
    const list = financialRecords.filter((r) => r.recordType === activeSubTab);
    let totalPrincipal = 0;
    let totalRemainingPrincipal = 0;
    let totalAccruedInterest = 0;
    let totalRemainingInterest = 0;

    for (const r of list) {
      const c = calculateRecordFinancials(r);
      totalPrincipal += c.originalPrincipal;
      totalRemainingPrincipal += c.remainingPrincipal;
      totalAccruedInterest += c.accruedInterest;
      totalRemainingInterest += c.remainingInterest;
    }
    return {
      count: list.length,
      totalPrincipal,
      totalRemainingPrincipal,
      totalAccruedInterest,
      totalRemainingInterest,
    };
  }, [financialRecords, activeSubTab]);

  const handlePersonPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 220, 0.72);
      setPersonPhoto(url);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to upload photo.');
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(principalAmount);
    if (!personName.trim()) {
      pushToast('error', 'Person name is required.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      pushToast('error', 'Please enter a valid positive principal amount.');
      return;
    }
    const rate = formType === 'interest' ? Number(interestRate) : 0;
    if (formType === 'interest' && (!Number.isFinite(rate) || rate < 0 || rate > 500)) {
      pushToast('error', 'Interest percentage must be between 0 and 500.');
      return;
    }

    setSaving(true);
    try {
      if (editingRecord) {
        await updateFinancialRecord(editingRecord.id, {
          direction,
          personName: personName.trim(),
          mobile: mobile.trim(),
          personPhoto,
          principalAmount:
            editingRecord.totalRepaid > 0 ? editingRecord.principalAmount : amt,
          interestRate: rate,
          ratePeriod: formType === 'interest' ? ratePeriod : 'none',
          calcMethod: formType === 'interest' ? calcMethod : 'none',
          startDate,
          dueDate,
          notes: notes.trim(),
          status: editingRecord.status,
        });
      } else {
        await createFinancialRecord({
          recordType: formType,
          direction,
          personName: personName.trim(),
          mobile: mobile.trim(),
          personPhoto,
          principalAmount: amt,
          interestRate: rate,
          ratePeriod: formType === 'interest' ? ratePeriod : 'none',
          calcMethod: formType === 'interest' ? calcMethod : 'none',
          startDate,
          dueDate,
          notes: notes.trim(),
        });
      }
      setShowFormModal(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;
    const pPart = roundCurrency(Number(payPrincipal) || 0);
    const iPart = roundCurrency(Number(payInterest) || 0);
    if (pPart < 0 || iPart < 0 || pPart + iPart <= 0) {
      pushToast('error', 'Enter a payment amount greater than 0.');
      return;
    }
    const calc = calculateRecordFinancials(payingRecord);
    if (pPart > calc.remainingPrincipal + 0.01) {
      pushToast(
        'error',
        `Principal portion cannot exceed remaining principal (${formatCurrency(calc.remainingPrincipal, sym)}).`
      );
      return;
    }

    setSaving(true);
    try {
      const payment = await recordPayment({
        record: payingRecord,
        principalPortion: pPart,
        interestPortion: iPart,
        paymentDate: payDate,
        paymentMethod: payMethod,
        notes: payNotes,
        markSettled,
      });
      setLastReceipt({ payment, record: payingRecord });
      setPayingRecord(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingRecord) return;
    setSaving(true);
    try {
      await deleteFinancialRecord(deletingRecord.id);
      setDeletingRecord(null);
      setDetailRecord(null);
    } finally {
      setSaving(false);
    }
  };

  const detailPayments = useMemo(() => {
    if (!detailRecord) return [];
    return payments.filter((p) => p.recordId === detailRecord.id);
  }, [payments, detailRecord]);

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Segmented Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            {activeSubTab === 'interest' ? 'Interest Manager' : 'Udhar Manager'}
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {activeSubTab === 'interest'
              ? 'Original principal is preserved separately from accrued interest.'
              : 'Track interest-free lending, borrowing, partial repayments, and receipts.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportFinancialRecordsCsv(
                financialRecords.filter((r) => r.recordType === activeSubTab),
                sym,
                `RIKZEN-${activeSubTab}-ledger-${todayIsoDate()}.csv`
              )
            }
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#172033] hover:border-[#2563EB] whitespace-nowrap cursor-pointer shadow-sm"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => openAddModal(activeSubTab)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer shadow-md"
          >
            <Plus className="h-4 w-4" />
            {activeSubTab === 'interest' ? 'Add Interest' : 'Add Udhar'}
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex p-1 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1]">
        <button
          type="button"
          onClick={() => onChangeSubTab('interest')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'interest'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[#64748B] hover:text-[#172033]'
          }`}
        >
          Interest Manager
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab('udhar')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'udhar'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[#64748B] hover:text-[#172033]'
          }`}
        >
          Udhar Manager
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 shadow-sm">
          <p className="text-xs text-[#64748B]">Original Principal</p>
          <p className="font-mono-num text-lg font-bold text-[#172033] mt-1">
            {formatCurrency(subTabStats.totalPrincipal, sym)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 shadow-sm">
          <p className="text-xs text-[#64748B]">Remaining Principal</p>
          <p className="font-mono-num text-lg font-bold text-[#2563EB] mt-1">
            {formatCurrency(subTabStats.totalRemainingPrincipal, sym)}
          </p>
        </div>
        {activeSubTab === 'interest' ? (
          <>
            <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 shadow-sm">
              <p className="text-xs text-[#64748B]">Accrued Interest</p>
              <p className="font-mono-num text-lg font-bold text-[#C5A34A] mt-1">
                {formatCurrency(subTabStats.totalAccruedInterest, sym)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 shadow-sm">
              <p className="text-xs text-[#64748B]">Unpaid Interest</p>
              <p className="font-mono-num text-lg font-bold text-amber-600 mt-1">
                {formatCurrency(subTabStats.totalRemainingInterest, sym)}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 shadow-sm">
              <p className="text-xs text-[#64748B]">Total Paid</p>
              <p className="font-mono-num text-lg font-bold text-[#16A34A] mt-1">
                {formatCurrency(
                  Math.max(0, subTabStats.totalPrincipal - subTabStats.totalRemainingPrincipal),
                  sym
                )}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E5EAF1] p-4 shadow-sm">
              <p className="text-xs text-[#64748B]">Total Records</p>
              <p className="font-mono-num text-lg font-bold text-[#172033] mt-1">
                {subTabStats.count}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by person name, mobile number, or notes..."
            className="w-full min-h-[44px] rounded-xl bg-white border border-[#E5EAF1] pl-10 pr-4 text-sm text-[#172033] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none shadow-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(['all', 'unpaid', 'partial', 'overdue', 'paid'] as FilterStatus[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold capitalize whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === f
                  ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/40'
                  : 'bg-white text-[#64748B] border border-[#E5EAF1] hover:text-[#172033]'
              }`}
            >
              {f}
            </button>
          ))}
          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'lent' | 'borrowed')}
            aria-label="Filter by lending or borrowing"
            className="min-h-[40px] rounded-xl bg-white border border-[#E5EAF1] px-3 text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none shadow-sm"
          >
            <option value="all">Lent & Borrowed</option>
            <option value="lent">Lent Only</option>
            <option value="borrowed">Borrowed Only</option>
          </select>
        </div>
      </div>

      {/* Records List */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-10 text-center space-y-3 shadow-sm">
          <ReceiptIndianRupee className="h-10 w-10 text-[#2563EB]/60 mx-auto" />
          <p className="text-base font-bold text-[#172033]">
            No {activeSubTab === 'interest' ? 'interest' : 'udhar'} records found
          </p>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Create a new record to accurately track principal, interest accrual, partial repayments,
            and downloadable PDF receipts.
          </p>
          <button
            type="button"
            onClick={() => openAddModal(activeSubTab)}
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
          >
            <Plus className="h-4 w-4" />
            Add First {activeSubTab === 'interest' ? 'Interest' : 'Udhar'} Record
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRecords.map(({ record, calc, effStatus }) => {
            const countPayments = payments.filter((p) => p.recordId === record.id).length;
            const statusTextColor =
              effStatus === 'paid'
                ? 'text-[#16A34A]'
                : effStatus === 'overdue'
                ? 'text-rose-600'
                : effStatus === 'partial'
                ? 'text-amber-600'
                : 'text-[#2563EB]';

            const whatsappUrl = buildWhatsAppReminderUrl(record, calc, sym);

            return (
              <div
                key={record.id}
                className="rounded-2xl bg-white border border-[#E5EAF1] p-5 space-y-4 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="space-y-4">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-11 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] flex items-center justify-center overflow-hidden shrink-0">
                        {record.personPhoto ? (
                          <img
                            src={record.personPhoto}
                            alt={record.personName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="font-display text-base font-bold text-[#2563EB]">
                            {record.personName.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-[#172033] truncate">
                          {record.personName}
                        </h3>
                        <p className="text-xs text-[#64748B] truncate">
                          {record.mobile || 'No mobile'} ·{' '}
                          <span
                            className={
                              record.direction === 'lent' ? 'text-[#16A34A]' : 'text-rose-600'
                            }
                          >
                            {record.direction === 'lent' ? 'Money Lent' : 'Money Borrowed'}
                          </span>{' '}
                          · <span className={`font-semibold capitalize ${statusTextColor}`}>{effStatus}</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-[#64748B]">Total Due</p>
                      <p className="font-mono-num text-base sm:text-lg font-bold text-[#2563EB]">
                        {formatCurrency(calc.totalOutstanding, sym)}
                      </p>
                    </div>
                  </div>

                  {/* Separate Principal & Interest Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-[#E5EAF1] text-xs">
                    <div>
                      <p className="text-[#64748B]">Original Principal</p>
                      <p className="font-mono-num text-sm font-bold text-[#172033] mt-0.5">
                        {formatCurrency(calc.originalPrincipal, sym)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Remaining Principal</p>
                      <p className="font-mono-num text-sm font-bold text-[#172033] mt-0.5">
                        {formatCurrency(calc.remainingPrincipal, sym)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Principal Repaid</p>
                      <p className="font-mono-num text-sm font-bold text-[#16A34A] mt-0.5">
                        {formatCurrency(calc.principalRepaid, sym)}
                      </p>
                    </div>

                    {record.recordType === 'interest' && (
                      <>
                        <div>
                          <p className="text-[#64748B]">Accrued Interest</p>
                          <p className="font-mono-num text-sm font-bold text-[#C5A34A] mt-0.5">
                            {formatCurrency(calc.accruedInterest, sym)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Interest Paid</p>
                          <p className="font-mono-num text-sm font-bold text-[#16A34A] mt-0.5">
                            {formatCurrency(calc.interestPaid, sym)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Interest Due</p>
                          <p className="font-mono-num text-sm font-bold amber-600 mt-0.5 text-amber-600">
                            {formatCurrency(calc.remainingInterest, sym)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Calculation Explanation & Dates */}
                  <div className="space-y-1.5 text-xs text-[#64748B]">
                    <p>
                      Start {formatDisplayDate(record.startDate)} ·{' '}
                      {record.dueDate ? `Due ${formatDisplayDate(record.dueDate)}` : 'Open-ended'}
                    </p>
                    {record.recordType === 'interest' && (
                      <p className="flex items-start gap-1.5 text-[11px] text-[#64748B]">
                        <Info className="h-3.5 w-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                        <span>{calc.formulaSummary}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-3 border-t border-[#E5EAF1] flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {effStatus !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => openPaymentModal(record)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
                      >
                        Record Payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailRecord(record)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5 text-[#2563EB]" />
                      Details ({countPayments})
                    </button>
                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] w-9 h-9 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 flex items-center justify-center hover:bg-emerald-100 transition-colors cursor-pointer"
                        title="Send WhatsApp Reminder"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {effStatus !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => openEditModal(record)}
                        className="h-9 w-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
                        aria-label="Edit record"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeletingRecord(record)}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete record"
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

      {/* Add / Edit Record Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveRecord}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#172033]">
                {editingRecord ? 'Edit' : 'Add'}{' '}
                {formType === 'interest' ? 'Interest Record' : 'Udhar Record'}
              </h2>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Lent vs Borrowed */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1]">
              {(['lent', 'borrowed'] as FinancialDirection[]).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    direction === dir
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  {dir === 'lent' ? 'Money Lent (Given)' : 'Money Borrowed (Taken)'}
                </button>
              ))}
            </div>

            {/* Optional Person Photo */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="relative h-14 w-14 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
              >
                {personPhoto ? (
                  <img src={personPhoto} alt="Person" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-6 w-6 text-[#64748B]" />
                )}
                <span className="absolute bottom-0.5 right-0.5 h-5 w-5 rounded-md bg-[#2563EB] text-white flex items-center justify-center shadow">
                  <Camera className="h-3 w-3" />
                </span>
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePersonPhotoChange}
                className="hidden"
              />
              <div className="text-xs text-[#64748B]">
                <p className="text-[#172033] font-semibold">Person Photo (Optional)</p>
                <p>Upload a photo for quick identification.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Person Name *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="e.g. Rajesh Sharma"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Mobile Number</label>
                <input
                  type="tel"
                  maxLength={24}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">
                  Principal Amount ({sym}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  disabled={Boolean(editingRecord && editingRecord.totalRepaid > 0)}
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  placeholder="25000"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono-num text-[#172033] disabled:opacity-50 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              {formType === 'interest' && (
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Interest Rate (%) *</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="500"
                    required
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    placeholder="2"
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {formType === 'interest' && (
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Rate Period</label>
                  <select
                    value={ratePeriod}
                    onChange={(e) => setRatePeriod(e.target.value as RatePeriod)}
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="monthly">Monthly (% per month)</option>
                    <option value="annual">Annual (% per year)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Calculation Method</label>
                  <select
                    value={calcMethod}
                    onChange={(e) => setCalcMethod(e.target.value as InterestCalcMethod)}
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="simple">Simple Interest</option>
                    <option value="compound">Compound Interest</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Due Date (Optional)</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">Notes</label>
              <textarea
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Agreement terms, collateral, or payment reminders..."
                className="w-full rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-[#E5EAF1] text-sm font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-[2] min-h-[46px] rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
              >
                {saving ? 'Saving...' : editingRecord ? 'Save Changes' : 'Save Record'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Payment Modal */}
      {payingRecord && (() => {
        const calc = calculateRecordFinancials(payingRecord);
        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <form
              onSubmit={handleSavePayment}
              className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#172033]">
                    Record Payment
                  </h2>
                  <p className="text-xs text-[#64748B]">{payingRecord.personName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayingRecord(null)}
                  className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[#64748B]">Remaining Principal</span>
                  <p className="font-mono-num text-sm font-bold text-[#172033]">
                    {formatCurrency(calc.remainingPrincipal, sym)}
                  </p>
                </div>
                {payingRecord.recordType === 'interest' ? (
                  <div>
                    <span className="text-[#64748B]">Unpaid Interest</span>
                    <p className="font-mono-num text-sm font-bold text-[#C5A34A]">
                      {formatCurrency(calc.remainingInterest, sym)}
                    </p>
                  </div>
                ) : (
                  <div>
                    <span className="text-[#64748B]">Original Amount</span>
                    <p className="font-mono-num text-sm font-bold text-[#64748B]">
                      {formatCurrency(calc.originalPrincipal, sym)}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {payingRecord.recordType === 'interest' && calc.remainingInterest > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayPrincipal('0');
                      setPayInterest(String(calc.remainingInterest));
                      setMarkSettled(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#2563EB]/40 bg-[#EFF6FF] text-xs font-semibold text-[#2563EB] cursor-pointer"
                  >
                    Mark Interest Paid
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPayPrincipal(String(calc.remainingPrincipal));
                    setPayInterest(String(calc.remainingInterest));
                    setMarkSettled(true);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-50 text-xs font-semibold text-emerald-700 cursor-pointer"
                >
                  Full Settlement ({formatCurrency(calc.totalOutstanding, sym)})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">
                    Principal Portion ({sym})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={payPrincipal}
                    onChange={(e) => setPayPrincipal(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                {payingRecord.recordType === 'interest' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#64748B] mb-1">
                      Interest Portion ({sym})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={payInterest}
                      onChange={(e) => setPayInterest(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as 'cash' | 'upi' | 'bank' | 'other')
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none uppercase"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  maxLength={500}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Reference number or receipt notes..."
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#172033] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={markSettled}
                  onChange={(e) => setMarkSettled(e.target.checked)}
                  className="h-4 w-4 rounded border-[#E5EAF1] text-[#2563EB] focus:ring-[#2563EB]"
                />
                <span>Mark record as fully settled (Paid)</span>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingRecord(null)}
                  className="flex-1 min-h-[46px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-[2] min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
                >
                  {saving ? 'Recording...' : 'Save Payment Receipt'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Transaction Detail Drawer / Modal */}
      {detailRecord && (() => {
        const calc = calculateRecordFinancials(detailRecord);
        const effStatus = getEffectiveStatus(detailRecord, calc);
        const whatsappUrl = buildWhatsAppReminderUrl(detailRecord, calc, sym);

        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#172033]">
                    Transaction Details
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {detailRecord.personName} · {detailRecord.recordType.toUpperCase()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailRecord(null)}
                  className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Overview grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#F5F7FA] p-4 rounded-2xl border border-[#E5EAF1]">
                <div>
                  <span className="text-[#64748B]">Total Outstanding</span>
                  <p className="font-mono-num text-sm font-bold text-[#2563EB] mt-0.5">
                    {formatCurrency(calc.totalOutstanding, sym)}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B]">Original Principal</span>
                  <p className="font-mono-num text-sm font-bold text-[#172033] mt-0.5">
                    {formatCurrency(calc.originalPrincipal, sym)}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B]">Status</span>
                  <p className="font-semibold capitalize text-[#172033] mt-0.5">{effStatus}</p>
                </div>
                {detailRecord.recordType === 'interest' && (
                  <>
                    <div>
                      <span className="text-[#64748B]">Interest Rate</span>
                      <p className="font-mono-num text-sm font-bold text-[#C5A34A] mt-0.5">
                        {detailRecord.interestRate}% ({detailRecord.ratePeriod})
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Accrued Interest</span>
                      <p className="font-mono-num text-sm font-bold text-[#C5A34A] mt-0.5">
                        {formatCurrency(calc.accruedInterest, sym)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Method</span>
                      <p className="font-semibold capitalize text-[#172033] mt-0.5">{calcMethod}</p>
                    </div>
                  </>
                )}
              </div>

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-white font-semibold text-xs flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors shadow-sm"
                >
                  <MessageCircle className="h-4 w-4" />
                  Send WhatsApp Reminder ({detailRecord.mobile})
                </a>
              )}

              {/* Payment History Receipts Timeline */}
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-bold text-[#172033] uppercase tracking-wider">
                  Payment History ({detailPayments.length})
                </h3>

                {detailPayments.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-3 text-center bg-[#F5F7FA] rounded-xl border border-[#E5EAF1]">
                    No payments recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5EAF1] max-h-48 overflow-y-auto pr-1">
                    {detailPayments.map((p) => (
                      <div key={p.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {formatCurrency(p.amount, sym)} · {p.paymentMethod.toUpperCase()}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {formatDisplayDate(p.paymentDate)} · {p.receiptNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadPaymentReceiptPdf(p, detailRecord, profile, sym)}
                          className="min-h-[34px] px-3 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setDetailRecord(null)}
                  className="w-full min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
                >
                  Close Details
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Success Receipt Modal */}
      {lastReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4 text-center">
            <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#172033]">Payment Recorded</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Receipt #{lastReceipt.payment.receiptNumber}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] space-y-1">
              <p className="font-mono-num text-xl font-bold text-[#16A34A]">
                {formatCurrency(lastReceipt.payment.amount, sym)}
              </p>
              <p className="text-xs text-[#64748B]">
                {lastReceipt.payment.personName} · {lastReceipt.payment.paymentMethod.toUpperCase()}
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  downloadPaymentReceiptPdf(
                    lastReceipt.payment,
                    lastReceipt.record,
                    profile,
                    sym
                  );
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-md"
              >
                <FileDown className="h-4 w-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingRecord && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-600">Delete Record?</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Are you sure you want to delete the record for{' '}
              <span className="text-[#172033] font-semibold">{deletingRecord.personName}</span>? All
              linked payment receipts will also be removed.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingRecord(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmDelete()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer shadow-md"
              >
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
