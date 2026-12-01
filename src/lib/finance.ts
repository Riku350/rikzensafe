import { jsPDF } from 'jspdf';
import type { FinancialRecord, PaymentRecord, UserProfile } from '../types';

export interface InterestCalculationResult {
  originalPrincipal: number;
  principalRepaid: number;
  remainingPrincipal: number;
  elapsedDays: number;
  elapsedPeriods: number;
  periodLabel: string;
  accruedInterest: number;
  interestPaid: number;
  remainingInterest: number;
  totalOutstanding: number;
  isOverdue: boolean;
  daysUntilDue: number | null;
  formulaSummary: string;
}

function parseIsoDate(dateStr: string): Date {
  if (!dateStr) return new Date();
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return 'No due date';
  const dt = parseIsoDate(dateStr);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? '-' : ''}${symbol}${absFormatted}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates accurate principal & interest breakdown without ever mutating original principal.
 * - Simple Interest: P_active * (rate / 100) * t
 * - Compound Interest: P_active * ((1 + rate / 100)^t - 1)
 *   where t is elapsed months (for monthly rate) or elapsed years (for annual rate).
 *   For active/partial interest records, accrued interest reflects time elapsed since startDate
 *   on the original principal until settled (or current active principal), minus interestPaid.
 */
export function calculateRecordFinancials(
  record: FinancialRecord,
  asOfDate: Date = new Date()
): InterestCalculationResult {
  const originalPrincipal = roundCurrency(Math.max(0, record.principalAmount || 0));
  const principalRepaid = roundCurrency(Math.max(0, record.principalRepaid || 0));
  const remainingPrincipal = roundCurrency(Math.max(0, originalPrincipal - principalRepaid));
  const interestPaid = roundCurrency(Math.max(0, record.interestPaid || 0));

  const start = parseIsoDate(record.startDate);
  const today = new Date(asOfDate.getFullYear(), asOfDate.getMonth(), asOfDate.getDate());
  const diffMs = Math.max(0, today.getTime() - start.getTime());
  const elapsedDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let daysUntilDue: number | null = null;
  let isOverdue = false;
  if (record.dueDate) {
    const due = parseIsoDate(record.dueDate);
    daysUntilDue = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntilDue < 0 && record.status !== 'paid') {
      isOverdue = true;
    }
  }

  if (record.recordType === 'udhar' || record.interestRate <= 0 || record.calcMethod === 'none') {
    const totalOutstanding = record.status === 'paid' ? 0 : remainingPrincipal;
    return {
      originalPrincipal,
      principalRepaid,
      remainingPrincipal: record.status === 'paid' ? 0 : remainingPrincipal,
      elapsedDays,
      elapsedPeriods: 0,
      periodLabel: 'days',
      accruedInterest: 0,
      interestPaid: 0,
      remainingInterest: 0,
      totalOutstanding,
      isOverdue,
      daysUntilDue,
      formulaSummary: 'Interest-free Udhar record. Remaining due equals Original Principal minus Amount Paid.',
    };
  }

  const rate = record.interestRate / 100;
  const isMonthly = record.ratePeriod === 'monthly';
  const elapsedPeriods = isMonthly ? elapsedDays / 30 : elapsedDays / 365;
  const periodLabel = isMonthly ? 'months' : 'years';

  // Use remainingPrincipal as active base for ongoing accrual if partially paid,
  // while never dropping below already paid interest
  const activeBase = record.status === 'paid' ? 0 : remainingPrincipal;

  let rawAccrued = 0;
  if (record.status === 'paid') {
    rawAccrued = interestPaid;
  } else if (record.calcMethod === 'compound') {
    // Compounded per period (monthly if monthly rate, annually if annual rate)
    rawAccrued = activeBase * (Math.pow(1 + rate, elapsedPeriods) - 1) + interestPaid;
    // If interest was already paid earlier, compute total accrued on original principal when principalRepaid === 0
    if (principalRepaid === 0) {
      rawAccrued = originalPrincipal * (Math.pow(1 + rate, elapsedPeriods) - 1);
    }
  } else {
    // Simple interest
    if (principalRepaid === 0) {
      rawAccrued = originalPrincipal * rate * elapsedPeriods;
    } else {
      rawAccrued = activeBase * rate * elapsedPeriods + interestPaid;
    }
  }

  const accruedInterest = roundCurrency(Math.max(interestPaid, rawAccrued));
  const remainingInterest = record.status === 'paid' ? 0 : roundCurrency(Math.max(0, accruedInterest - interestPaid));
  const totalOutstanding = record.status === 'paid' ? 0 : roundCurrency(remainingPrincipal + remainingInterest);

  const rateText = `${record.interestRate}% ${isMonthly ? 'per month' : 'per year'}`;
  const periodRounded = elapsedPeriods.toFixed(2);
  const formulaSummary =
    record.calcMethod === 'compound'
      ? `Compound Interest: Principal × ((1 + ${record.interestRate}%)^${periodRounded} ${periodLabel} − 1) at ${rateText}.`
      : `Simple Interest: Principal × ${record.interestRate}% × ${periodRounded} ${periodLabel} (${elapsedDays} days) at ${rateText}.`;

  return {
    originalPrincipal,
    principalRepaid,
    remainingPrincipal: record.status === 'paid' ? 0 : remainingPrincipal,
    elapsedDays,
    elapsedPeriods: roundCurrency(elapsedPeriods),
    periodLabel,
    accruedInterest,
    interestPaid,
    remainingInterest,
    totalOutstanding,
    isOverdue,
    daysUntilDue,
    formulaSummary,
  };
}

export function getEffectiveStatus(
  record: FinancialRecord,
  calc: InterestCalculationResult
): 'active' | 'partial' | 'paid' | 'overdue' {
  if (record.status === 'paid' || (calc.remainingPrincipal <= 0.01 && calc.remainingInterest <= 0.01)) {
    return 'paid';
  }
  if (calc.isOverdue) {
    return 'overdue';
  }
  if (record.totalRepaid > 0) {
    return 'partial';
  }
  return 'active';
}

export function generateReceiptNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RKZ-${y}${m}${d}-${rand}`;
}

export function exportFinancialRecordsCsv(
  records: FinancialRecord[],
  currencySymbol: string,
  filename: string
) {
  const headers = [
    'Type',
    'Direction',
    'Person Name',
    'Mobile',
    'Original Principal',
    'Interest Rate',
    'Rate Period',
    'Method',
    'Start Date',
    'Due Date',
    'Principal Repaid',
    'Remaining Principal',
    'Accrued Interest',
    'Interest Paid',
    'Remaining Interest',
    'Total Outstanding',
    'Status',
    'Notes',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => {
    const calc = calculateRecordFinancials(r);
    const status = getEffectiveStatus(r, calc);
    return [
      r.recordType,
      r.direction,
      r.personName,
      r.mobile,
      `${currencySymbol}${calc.originalPrincipal.toFixed(2)}`,
      r.recordType === 'interest' ? `${r.interestRate}%` : '0%',
      r.ratePeriod,
      r.calcMethod,
      r.startDate,
      r.dueDate || '',
      `${currencySymbol}${calc.principalRepaid.toFixed(2)}`,
      `${currencySymbol}${calc.remainingPrincipal.toFixed(2)}`,
      `${currencySymbol}${calc.accruedInterest.toFixed(2)}`,
      `${currencySymbol}${calc.interestPaid.toFixed(2)}`,
      `${currencySymbol}${calc.remainingInterest.toFixed(2)}`,
      `${currencySymbol}${calc.totalOutstanding.toFixed(2)}`,
      status,
      r.notes || '',
    ].map(escapeCsv);
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildWhatsAppReminderUrl(
  record: FinancialRecord,
  calc: InterestCalculationResult,
  currencySymbol = '₹'
): string | null {
  const digits = (record.mobile || '').replace(/\D/g, '');
  if (digits.length < 7) return null;
  const dueLine = record.dueDate ? ` (Due: ${formatDisplayDate(record.dueDate)})` : '';
  const typeLabel = record.recordType === 'interest' ? 'interest account' : 'udhar balance';
  const amountText = formatCurrency(calc.totalOutstanding, currencySymbol);
  const message =
    record.direction === 'lent'
      ? `Hello ${record.personName}, this is a polite reminder regarding your pending ${typeLabel} of ${amountText}${dueLine}. Thank you.`
      : `Hello ${record.personName}, checking in regarding my pending ${typeLabel} of ${amountText}${dueLine}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function downloadPaymentReceiptPdf(
  payment: PaymentRecord,
  record: FinancialRecord | undefined,
  profile: UserProfile | null,
  currencySymbol = '₹'
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a5' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Crisp pure white background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, w, h, 'F');

  // Subtle blue frame
  doc.setDrawColor(37, 99, 235);
  doc.setLineWidth(1.2);
  doc.roundedRect(24, 24, w - 48, h - 48, 12, 12, 'S');

  // Header
  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('RIKZEN SAFE', 44, 62);

  doc.setTextColor(37, 99, 235);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('PAYMENT RECEIPT', 44, 78);

  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(payment.receiptNumber, w - 44, 62, { align: 'right' });
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDisplayDate(payment.paymentDate), w - 44, 78, { align: 'right' });

  // Divider
  doc.setDrawColor(229, 234, 241);
  doc.setLineWidth(1);
  doc.line(44, 96, w - 44, 96);

  // Soft blue-tint amount highlight card
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(44, 114, w - 88, 72, 8, 8, 'F');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9);
  doc.text('TOTAL PAYMENT AMOUNT', 60, 136);
  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  const pdfSym = currencySymbol === '₹' ? 'INR ' : currencySymbol;
  doc.text(`${pdfSym}${payment.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 60, 166);

  // Details rows
  const rows: [string, string][] = [
    ['Person', payment.personName],
    ['Record Type', payment.recordType === 'interest' ? 'Interest Record' : 'Udhar Record'],
    ['Direction', record ? (record.direction === 'lent' ? 'Money Lent' : 'Money Borrowed') : '-'],
    ['Principal Portion', `${pdfSym}${payment.principalPortion.toFixed(2)}`],
    ['Interest Portion', `${pdfSym}${payment.interestPortion.toFixed(2)}`],
    ['Payment Method', payment.paymentMethod.toUpperCase()],
    ['Account Holder', profile ? `${profile.fullName} (${profile.rikzenId})` : 'RIKZEN SAFE User'],
  ];

  if (record) {
    const calc = calculateRecordFinancials(record);
    rows.push(['Original Principal', `${pdfSym}${calc.originalPrincipal.toFixed(2)}`]);
    rows.push(['Remaining Principal', `${pdfSym}${calc.remainingPrincipal.toFixed(2)}`]);
    if (record.recordType === 'interest') {
      rows.push(['Remaining Interest', `${pdfSym}${calc.remainingInterest.toFixed(2)}`]);
    }
  }

  let y = 216;
  doc.setFontSize(10);
  for (const [label, value] of rows) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text(label, 48, y);
    doc.setTextColor(23, 32, 51);
    doc.setFont('helvetica', 'bold');
    doc.text(value, w - 48, y, { align: 'right' });
    doc.setDrawColor(229, 234, 241);
    doc.line(48, y + 8, w - 48, y + 8);
    y += 28;
  }

  if (payment.notes) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Notes: ${payment.notes.slice(0, 120)}`, 48, y + 8);
  }

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('Generated securely by RIKZEN SAFE personal financial ledger.', w / 2, h - 42, {
    align: 'center',
  });

  doc.save(`RIKZEN-Receipt-${payment.receiptNumber}.pdf`);
}
