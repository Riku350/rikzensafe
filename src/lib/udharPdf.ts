import { jsPDF } from 'jspdf';
import type {
  ByaajPayment,
  ByaajRecord,
  UdharReminder,
  UdharTransaction,
  UserProfile,
  UserSettings,
} from '../types';

// Palette: Pure White, Royal Blue, Navy, Slate, Gold
const ROYAL_BLUE: [number, number, number] = [29, 78, 216]; // #1D4ED8
const NAVY: [number, number, number] = [23, 32, 51]; // #172033
const SLATE: [number, number, number] = [100, 116, 139]; // #64748B
const GOLD: [number, number, number] = [197, 163, 74]; // #C5A34A
const LIGHT_BLUE: [number, number, number] = [239, 246, 255]; // #EFF6FF
const SOFT_ROW: [number, number, number] = [248, 250, 252]; // #F8FAFC
const BORDER: [number, number, number] = [226, 232, 240]; // #E2E8F0
const EMERALD: [number, number, number] = [22, 163, 74]; // #16A34A
const ROSE: [number, number, number] = [220, 38, 38]; // #DC2626

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const BOTTOM_LIMIT = PAGE_H - 22;

export interface GeneratedPdfBundle {
  doc: jsPDF;
  fileName: string;
  blob: Blob;
  file: File;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safe * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    maximumFractionDigits: rounded % 1 === 0 ? 0 : 2,
  })}`;
}

/**
 * jsPDF built-in Helvetica font does not include the Unicode ₹ glyph;
 * using "Rs." with en-IN grouping guarantees crisp rendering everywhere.
 */
export function formatPdfINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safe * 100) / 100;
  return `Rs. ${rounded.toLocaleString('en-IN', {
    maximumFractionDigits: rounded % 1 === 0 ? 0 : 2,
  })}`;
}

export function formatDisplayDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDaysUntilReturn(returnDate?: string | null): number | null {
  if (!returnDate) return null;
  const target = new Date(`${returnDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getNormalizedUdharTransactions(record: UdharReminder): UdharTransaction[] {
  if (Array.isArray(record.transactions) && record.transactions.length > 0) {
    return [...record.transactions].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }

  // Synthesize chronological ledger entries for legacy records without explicit transactions
  const synthesized: UdharTransaction[] = [];
  if (record.amount > 0) {
    synthesized.push({
      id: `${record.id}_given_init`,
      date: record.dateGiven || new Date().toISOString().split('T')[0],
      type: 'given',
      amount: Number(record.amount) || 0,
      details: record.notes ? record.notes.slice(0, 120) : 'Initial Udhaar Given',
    });
  }

  const received =
    typeof record.amountReceived === 'number'
      ? record.amountReceived
      : record.status === 'settled'
      ? Number(record.amount) || 0
      : 0;

  if (received > 0) {
    synthesized.push({
      id: `${record.id}_recv_init`,
      date: record.returnDate || record.dateGiven || new Date().toISOString().split('T')[0],
      type: 'received',
      amount: received,
      details: record.status === 'settled' ? 'Full Payment Received' : 'Payment Received',
    });
  }

  return synthesized;
}

export interface UdharSummary {
  totalGiven: number;
  totalReceived: number;
  remainingBalance: number;
  transactions: UdharTransaction[];
  lastTransactionDate: string;
  isSettled: boolean;
}

export function computeUdharSummary(record: UdharReminder): UdharSummary {
  const transactions = getNormalizedUdharTransactions(record);
  let totalGiven = 0;
  let totalReceived = 0;

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (tx.type === 'received') {
      totalReceived += amt;
    } else {
      totalGiven += amt;
    }
  }

  if (transactions.length === 0) {
    totalGiven = Math.max(0, Number(record.amount) || 0);
    totalReceived = Math.max(0, Number(record.amountReceived) || 0);
  }

  const remainingBalance = Math.max(0, totalGiven - totalReceived);
  const isSettled = record.status === 'settled' || (totalGiven > 0 && remainingBalance === 0);
  const lastTx = transactions.length > 0 ? transactions[transactions.length - 1] : null;
  const lastTransactionDate = lastTx?.date || record.dateGiven || '';

  return {
    totalGiven,
    totalReceived,
    remainingBalance,
    transactions,
    lastTransactionDate,
    isSettled,
  };
}

export interface ByaajSummary {
  principal: number;
  agreedTotal: number;
  totalInterest: number;
  totalDays: number;
  dailyInterest: number;
  interestPercentage: number;
  totalReceived: number;
  remainingBalance: number;
  payments: ByaajPayment[];
  lastPaymentDate: string;
  isSettled: boolean;
}

export function computeByaajSummary(record: ByaajRecord): ByaajSummary {
  const principal = Math.max(0, Number(record.principalAmount) || 0);
  const agreedTotal = Math.max(principal, Number(record.agreedTotalCollection) || principal);
  const totalInterest = Math.max(0, agreedTotal - principal);

  let totalDays = 1;
  if (record.dateGiven && record.collectionDate) {
    const start = new Date(`${record.dateGiven}T00:00:00`);
    const end = new Date(`${record.collectionDate}T00:00:00`);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      totalDays = Math.max(1, diff);
    }
  }

  const dailyInterest = totalDays > 0 ? totalInterest / totalDays : 0;
  const interestPercentage = principal > 0 ? (totalInterest / principal) * 100 : 0;

  const payments = Array.isArray(record.payments)
    ? [...record.payments].sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    : [];

  const totalReceived = payments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0);
  const remainingBalance = Math.max(0, agreedTotal - totalReceived);
  const isSettled = record.status === 'settled' || (agreedTotal > 0 && remainingBalance === 0);
  const lastPayment = payments.length > 0 ? payments[payments.length - 1] : null;
  const lastPaymentDate = lastPayment?.date || record.dateGiven || '';

  return {
    principal,
    agreedTotal,
    totalInterest,
    totalDays,
    dailyInterest,
    interestPercentage,
    totalReceived,
    remainingBalance,
    payments,
    lastPaymentDate,
    isSettled,
  };
}

function sanitize(val?: string | null): string {
  if (!val) return '';
  return String(val).replace(/\r\n/g, '\n').replace(/\t/g, '  ').trim();
}

/**
 * Generates an automatic, respectful Hindi payment reminder for a Normal Udhaar account.
 * Strictly uses real saved figures and only mentions a return date when one exists.
 */
export function generateUdhaarHindiMessage(
  record: UdharReminder,
  settings: UserSettings | null
): string {
  const summary = computeUdharSummary(record);
  const company = sanitize(settings?.companyName) || 'RIKZEN SAFE';
  const name = sanitize(record.personName) || 'ग्राहक';

  const lines: string[] = [
    `नमस्ते ${name} जी,`,
    '',
    `${company} की तरफ से आपके उधार खाते का विवरण:`,
    '',
    `• कुल उधार दिया गया: ${formatINR(summary.totalGiven)}`,
    `• कुल भुगतान प्राप्त: ${formatINR(summary.totalReceived)}`,
    `• शेष बकाया राशि: ${formatINR(summary.remainingBalance)}`,
  ];

  if (record.returnDate) {
    lines.push(`• तय वापसी तारीख: ${formatDisplayDate(record.returnDate)}`);
  }

  lines.push('');

  if (summary.remainingBalance > 0) {
    lines.push(
      'कृपया शेष बकाया राशि का समय पर भुगतान करने का कष्ट करें। पूरा खाता विवरण (PDF) साथ में भेजा जा रहा है।'
    );
  } else {
    lines.push(
      'आपका उधार खाता पूर्ण रूप से चुकता (Settled) हो चुका है। पूरा खाता विवरण (PDF) आपके रिकॉर्ड के लिए भेजा जा रहा है।'
    );
  }

  lines.push('', 'धन्यवाद,', company);
  return lines.join('\n');
}

/**
 * Generates an automatic Hindi reminder specifically for a Byaaj account.
 * Completely separate from Normal Udhaar messages.
 */
export function generateByaajHindiMessage(
  record: ByaajRecord,
  settings: UserSettings | null
): string {
  const summary = computeByaajSummary(record);
  const company = sanitize(settings?.companyName) || 'RIKZEN SAFE';
  const name = sanitize(record.personName) || 'ग्राहक';

  const lines: string[] = [
    `नमस्ते ${name} जी,`,
    '',
    `${company} की तरफ से आपके ब्याज (Byaaj) खाते का विवरण:`,
    '',
    `• मूलधन (Principal): ${formatINR(summary.principal)}`,
    `• तय ब्याज (${summary.totalDays} दिन): ${formatINR(summary.totalInterest)}`,
    `• कुल तय राशि: ${formatINR(summary.agreedTotal)}`,
    `• कुल भुगतान प्राप्त: ${formatINR(summary.totalReceived)}`,
    `• शेष बकाया राशि: ${formatINR(summary.remainingBalance)}`,
  ];

  if (record.collectionDate) {
    lines.push(`• तय वसूली तारीख: ${formatDisplayDate(record.collectionDate)}`);
  }

  lines.push('');

  if (summary.remainingBalance > 0) {
    lines.push(
      'कृपया शेष बकाया राशि का समय पर भुगतान करने का कष्ट करें। पूरा ब्याज खाता विवरण (PDF) साथ में भेजा जा रहा है।'
    );
  } else {
    lines.push(
      'आपका ब्याज खाता पूर्ण रूप से चुकता (Settled) हो चुका है। पूरा ब्याज खाता विवरण (PDF) आपके रिकॉर्ड के लिए भेजा जा रहा है।'
    );
  }

  lines.push('', 'धन्यवाद,', company);
  return lines.join('\n');
}

/**
 * Builds a clean wa.me link with normalized Indian mobile formatting when available.
 */
export function buildWhatsAppShareUrl(mobile: string | undefined, message: string): string {
  const digits = (mobile || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  if (!digits) {
    return `https://wa.me/?text=${encoded}`;
  }
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encoded}`;
}

function wrapLines(doc: jsPDF, text: string, maxWidth: number): string[] {
  const clean = sanitize(text);
  if (!clean) return ['-'];
  const out: string[] = [];
  for (const para of clean.split('\n')) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const split = doc.splitTextToSize(para, maxWidth) as string[];
    for (const line of split) {
      if (doc.getTextWidth(line) <= maxWidth + 0.5) {
        out.push(line);
      } else {
        let cur = '';
        for (const ch of line) {
          if (doc.getTextWidth(cur + ch) > maxWidth) {
            if (cur) out.push(cur);
            cur = ch;
          } else {
            cur += ch;
          }
        }
        if (cur) out.push(cur);
      }
    }
  }
  return out.length > 0 ? out : ['-'];
}

function tryAddImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return false;
  try {
    const format = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
    doc.addImage(dataUrl, format, x, y, w, h, undefined, 'FAST');
    return true;
  } catch {
    return false;
  }
}

/**
 * Draws either the saved company logo or a crisp geometric RIKZEN SAFE monogram emblem.
 */
function drawBrandMark(doc: jsPDF, companyLogo: string | undefined, x: number, y: number): number {
  if (companyLogo && tryAddImage(doc, companyLogo, x, y, 22, 22)) {
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.45);
    doc.roundedRect(x, y, 22, 22, 2.2, 2.2, 'S');
    return x + 27;
  }

  // Fallback RIKZEN SAFE monogram badge in Royal Navy & Gold
  doc.setFillColor(...NAVY);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.roundedRect(x, y, 22, 22, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...GOLD);
  doc.text('RS', x + 11, y + 12.2, { align: 'center' });

  doc.setFontSize(5.4);
  doc.setTextColor(255, 255, 255);
  doc.text('SAFE', x + 11, y + 17.5, { align: 'center' });

  return x + 27;
}

function stampFooters(doc: jsPDF, companyName: string, generatedOn: string): void {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, PAGE_H - 14.5, PAGE_W - MARGIN_X, PAGE_H - 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(`${companyName}  |  RIKZEN SAFE WORLD`, MARGIN_X, PAGE_H - 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text(`Report Date: ${generatedOn}`, PAGE_W / 2, PAGE_H - 9.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...ROYAL_BLUE);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 9.5, { align: 'right' });
  }
}

function finalizeBundle(doc: jsPDF, fileName: string): GeneratedPdfBundle {
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });
  return { doc, fileName, blob, file };
}

/**
 * Builds a complete multi-page RIKZEN SAFE — UDHAAR ACCOUNT STATEMENT PDF bundle
 * used for direct download, live preview, and Web Share API sharing.
 */
export function buildPersonUdhaarPdf(
  record: UdharReminder,
  settings: UserSettings | null,
  profile: UserProfile | null
): GeneratedPdfBundle {
  const summary = computeUdharSummary(record);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const companyName = sanitize(settings?.companyName) || 'RIKZEN SAFE';
  const ownerName = sanitize(settings?.ownerName) || sanitize(profile?.fullName) || 'Account Owner';
  const contactNumber = sanitize(settings?.companyContact) || sanitize(profile?.mobile) || '-';
  const companyLogo = settings?.companyLogo;

  let y = 0;

  const drawContinuationHeader = () => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(0, 0, PAGE_W, 13, 'F');
    doc.setFillColor(...GOLD);
    doc.rect(0, 13, PAGE_W, 0.8, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`${companyName.toUpperCase()} — UDHAAR ACCOUNT STATEMENT`, MARGIN_X, 8.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(record.personName.slice(0, 34), PAGE_W - MARGIN_X, 8.3, { align: 'right' });

    y = 20;
  };

  const drawTableHeader = () => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(MARGIN_X, y, CONTENT_W, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text('Date', MARGIN_X + 3, y + 5.3);
    doc.text('Transaction Type', MARGIN_X + 32, y + 5.3);
    doc.text('Amount', MARGIN_X + 95, y + 5.3, { align: 'right' });
    doc.text('Details', MARGIN_X + 101, y + 5.3);

    y += 8;
  };

  const ensureSpace = (neededHeight: number, redrawTxHeader = false) => {
    if (y + neededHeight > BOTTOM_LIMIT) {
      doc.addPage();
      drawContinuationHeader();
      if (redrawTxHeader) {
        drawTableHeader();
      }
    }
  };

  // Pure white background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Top Royal Blue Banner + Gold Stripe
  doc.setFillColor(...ROYAL_BLUE);
  doc.rect(0, 0, PAGE_W, 38, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 38, PAGE_W, 1.4, 'F');

  const headerTextX = drawBrandMark(doc, companyLogo, MARGIN_X, 7.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(companyName.toUpperCase(), headerTextX, 13.5);

  doc.setFontSize(14.5);
  doc.text(`${companyName.toUpperCase()} — UDHAAR ACCOUNT STATEMENT`, headerTextX, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(219, 234, 254);
  doc.text(
    `Owner: ${ownerName}  |  Contact: ${contactNumber}  |  Report Date: ${generatedOn}`,
    headerTextX,
    30.2
  );

  y = 45;

  // Customer & Account Information Box
  const hasAddress = Boolean(sanitize(record.address));
  const boxHeight = hasAddress ? 36 : 30;
  doc.setFillColor(...SOFT_ROW);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, boxHeight, 2, 2, 'FD');

  let infoX = MARGIN_X + 4.5;
  if (record.photoDataUrl && tryAddImage(doc, record.photoDataUrl, MARGIN_X + 4, y + 4.5, 21, 21)) {
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X + 4, y + 4.5, 21, 21, 2, 2, 'S');
    infoX = MARGIN_X + 29;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...ROYAL_BLUE);
  doc.text('CUSTOMER ACCOUNT INFORMATION', infoX, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text(sanitize(record.personName) || 'Unnamed Person', infoX, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text(`Mobile: ${sanitize(record.mobile) || '-'}`, infoX, y + 19);
  doc.text(
    `Account Created: ${formatDisplayDate(record.dateGiven)}${
      record.returnDate ? `   |   Return Date: ${formatDisplayDate(record.returnDate)}` : ''
    }`,
    infoX,
    y + 24.8
  );

  if (hasAddress) {
    const addrLine = wrapLines(doc, `Address: ${sanitize(record.address)}`, 104)[0];
    doc.text(addrLine, infoX, y + 31);
  }

  // Right-side Account ID, Report Date & Status
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text('ACCOUNT ID', MARGIN_X + CONTENT_W - 4.5, y + 6.8, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(record.id.slice(0, 18), MARGIN_X + CONTENT_W - 4.5, y + 12.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text(`Generated: ${generatedOn}`, MARGIN_X + CONTENT_W - 4.5, y + 18, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  if (summary.isSettled) {
    doc.setTextColor(...EMERALD);
    doc.text('STATUS: SETTLED', MARGIN_X + CONTENT_W - 4.5, y + 24.5, { align: 'right' });
  } else {
    doc.setTextColor(...ROYAL_BLUE);
    doc.text('STATUS: ACTIVE PENDING', MARGIN_X + CONTENT_W - 4.5, y + 24.5, { align: 'right' });
  }

  y += boxHeight + 6;

  // 3-Column Financial Summary Cards
  const cardGap = 4;
  const cardW = (CONTENT_W - cardGap * 2) / 3;
  const cardH = 21;

  const summaryCards: Array<{
    label: string;
    value: string;
    color: [number, number, number];
    bg: [number, number, number];
  }> = [
    { label: 'TOTAL MONEY GIVEN', value: formatPdfINR(summary.totalGiven), color: NAVY, bg: SOFT_ROW },
    {
      label: 'TOTAL MONEY RECEIVED',
      value: formatPdfINR(summary.totalReceived),
      color: EMERALD,
      bg: [240, 253, 244],
    },
    {
      label: 'REMAINING BALANCE',
      value: formatPdfINR(summary.remainingBalance),
      color: summary.remainingBalance > 0 ? ROSE : EMERALD,
      bg: summary.remainingBalance > 0 ? LIGHT_BLUE : [240, 253, 244],
    },
  ];

  summaryCards.forEach((card, idx) => {
    const cx = MARGIN_X + idx * (cardW + cardGap);
    doc.setFillColor(...card.bg);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE);
    doc.text(card.label, cx + 4, y + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...card.color);
    doc.text(card.value, cx + 4, y + 15.5);
  });

  y += cardH + 7;

  // Section Title: Complete Transaction History
  doc.setFillColor(...LIGHT_BLUE);
  doc.rect(MARGIN_X, y, CONTENT_W, 8, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(MARGIN_X, y, 2.2, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(`COMPLETE TRANSACTION HISTORY (${summary.transactions.length} ENTRIES)`, MARGIN_X + 5.5, y + 5.5);
  y += 10;

  drawTableHeader();

  // Columns: Date (29mm) | Transaction Type (39mm) | Amount (29mm right-aligned) | Details (85mm)
  const colDateX = MARGIN_X + 3;
  const colTypeX = MARGIN_X + 32;
  const colAmtRightX = MARGIN_X + 95;
  const colDetailsX = MARGIN_X + 101;
  const detailsMaxW = CONTENT_W - 104;
  const lineH = 4.3;

  if (summary.transactions.length === 0) {
    doc.setDrawColor(...BORDER);
    doc.rect(MARGIN_X, y, CONTENT_W, 9, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text('No transactions recorded yet.', MARGIN_X + 4, y + 6);
    y += 9;
  } else {
    summary.transactions.forEach((tx, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      const detailLines = wrapLines(
        doc,
        tx.details || (tx.type === 'given' ? 'Money Given' : 'Payment Received'),
        detailsMaxW
      );
      const rowH = Math.max(7.6, detailLines.length * lineH + 3.2);

      ensureSpace(rowH + 1, true);

      if (idx % 2 === 1) {
        doc.setFillColor(...SOFT_ROW);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
      }

      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'S');
      doc.line(MARGIN_X + 29, y, MARGIN_X + 29, y + rowH);
      doc.line(MARGIN_X + 68, y, MARGIN_X + 68, y + rowH);
      doc.line(MARGIN_X + 98, y, MARGIN_X + 98, y + rowH);

      // Date
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(...NAVY);
      doc.text(formatDisplayDate(tx.date), colDateX, y + 5);

      // Transaction Type
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      if (tx.type === 'received') {
        doc.setTextColor(...EMERALD);
        doc.text('Payment Received', colTypeX, y + 5);
      } else {
        doc.setTextColor(...ROYAL_BLUE);
        doc.text('Money Given', colTypeX, y + 5);
      }

      // Amount
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...NAVY);
      doc.text(formatPdfINR(tx.amount), colAmtRightX, y + 5, { align: 'right' });

      // Details (wrapped cleanly, never cut off)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(...SLATE);
      detailLines.forEach((line, lIdx) => {
        doc.text(line, colDetailsX, y + 5 + lIdx * lineH);
      });

      y += rowH;
    });
  }

  y += 6;

  // Totals Summary Block
  ensureSpace(32);
  doc.setFillColor(...LIGHT_BLUE);
  doc.setDrawColor(...ROYAL_BLUE);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 27, 2, 2, 'FD');

  const drawTotalRow = (label: string, val: string, rowY: number, highlight = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(highlight ? 10 : 8.8);
    doc.setTextColor(...(highlight ? ROYAL_BLUE : NAVY));
    doc.text(label, MARGIN_X + 5, rowY);
    doc.text(val, MARGIN_X + CONTENT_W - 5, rowY, { align: 'right' });
  };

  drawTotalRow('TOTAL MONEY GIVEN', formatPdfINR(summary.totalGiven), y + 7.5);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_X + 4, y + 10.5, MARGIN_X + CONTENT_W - 4, y + 10.5);

  drawTotalRow('TOTAL MONEY RECEIVED', formatPdfINR(summary.totalReceived), y + 15.8);
  doc.line(MARGIN_X + 4, y + 18.8, MARGIN_X + CONTENT_W - 4, y + 18.8);

  drawTotalRow('FINAL OUTSTANDING BALANCE', formatPdfINR(summary.remainingBalance), y + 24.3, true);

  y += 33;

  // Notes & Remarks (if present)
  if (sanitize(record.notes)) {
    const noteLines = wrapLines(doc, record.notes, CONTENT_W - 8);
    const noteBoxH = Math.max(12, noteLines.length * 4.4 + 9);
    ensureSpace(noteBoxH + 6);

    doc.setFillColor(...SOFT_ROW);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, noteBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...ROYAL_BLUE);
    doc.text('NOTES & REMARKS', MARGIN_X + 4, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    noteLines.forEach((line, idx) => {
      doc.text(line, MARGIN_X + 4, y + 10.5 + idx * 4.4);
    });
    y += noteBoxH + 5;
  }

  // Agreement Details (if present)
  if (sanitize(record.agreementDetails)) {
    const agLines = wrapLines(doc, record.agreementDetails || '', CONTENT_W - 8);
    const agBoxH = Math.max(12, agLines.length * 4.4 + 9);
    ensureSpace(agBoxH + 6);

    doc.setFillColor(254, 252, 232);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, agBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(133, 77, 14);
    doc.text('AGREEMENT & SETTLEMENT TERMS', MARGIN_X + 4, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    agLines.forEach((line, idx) => {
      doc.text(line, MARGIN_X + 4, y + 10.5 + idx * 4.4);
    });
    y += agBoxH + 6;
  }

  // Signature & Acknowledgment Section
  ensureSpace(34);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 30, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE);
  doc.text('ACKNOWLEDGMENT & SIGNATURES', MARGIN_X + 4.5, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text(
    'Both parties confirm the above Udhaar statement and outstanding balance as of the report generation date.',
    MARGIN_X + 4.5,
    y + 10.5
  );

  // Left signature line
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X + 8, y + 22, MARGIN_X + 76, y + 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(ownerName.slice(0, 30), MARGIN_X + 8, y + 26.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE);
  doc.text('Lender / Account Owner Signature', MARGIN_X + 8, y + 29.3);

  // Right signature line
  doc.line(MARGIN_X + CONTENT_W - 76, y + 22, MARGIN_X + CONTENT_W - 8, y + 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(record.personName.slice(0, 30), MARGIN_X + CONTENT_W - 76, y + 26.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE);
  doc.text('Customer Acknowledgment & Signature', MARGIN_X + CONTENT_W - 76, y + 29.3);

  stampFooters(doc, companyName, generatedOn);

  const safePerson = record.personName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return finalizeBundle(doc, `${safePerson || 'customer'}_udhaar_statement.pdf`);
}

export function generatePersonUdhaarPdf(
  record: UdharReminder,
  settings: UserSettings | null,
  profile: UserProfile | null
): void {
  const bundle = buildPersonUdhaarPdf(record, settings, profile);
  bundle.doc.save(bundle.fileName);
}

/**
 * Builds a completely separate multi-page BYAAJ ACCOUNT STATEMENT PDF bundle.
 * Never mixed with Normal Udhaar reports.
 */
export function buildByaajPdf(
  record: ByaajRecord,
  settings: UserSettings | null,
  profile: UserProfile | null
): GeneratedPdfBundle {
  const summary = computeByaajSummary(record);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const companyName = sanitize(settings?.companyName) || 'RIKZEN SAFE';
  const ownerName = sanitize(settings?.ownerName) || sanitize(profile?.fullName) || 'Account Owner';
  const contactNumber = sanitize(settings?.companyContact) || sanitize(profile?.mobile) || '-';
  const companyLogo = settings?.companyLogo;

  let y = 0;

  const drawContinuationHeader = () => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(0, 0, PAGE_W, 13, 'F');
    doc.setFillColor(...GOLD);
    doc.rect(0, 13, PAGE_W, 0.8, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`${companyName.toUpperCase()} — BYAAJ ACCOUNT STATEMENT`, MARGIN_X, 8.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(record.personName.slice(0, 34), PAGE_W - MARGIN_X, 8.3, { align: 'right' });

    y = 20;
  };

  const drawPaymentTableHeader = () => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(MARGIN_X, y, CONTENT_W, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text('Date', MARGIN_X + 3, y + 5.3);
    doc.text('Transaction Type', MARGIN_X + 34, y + 5.3);
    doc.text('Amount Paid', MARGIN_X + 96, y + 5.3, { align: 'right' });
    doc.text('Details', MARGIN_X + 102, y + 5.3);
    y += 8;
  };

  const ensureSpace = (neededHeight: number, redrawPayHeader = false) => {
    if (y + neededHeight > BOTTOM_LIMIT) {
      doc.addPage();
      drawContinuationHeader();
      if (redrawPayHeader) drawPaymentTableHeader();
    }
  };

  // White background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Top Header
  doc.setFillColor(...ROYAL_BLUE);
  doc.rect(0, 0, PAGE_W, 38, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 38, PAGE_W, 1.4, 'F');

  const headerTextX = drawBrandMark(doc, companyLogo, MARGIN_X, 7.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(companyName.toUpperCase(), headerTextX, 13.5);

  doc.setFontSize(14.5);
  doc.text(`${companyName.toUpperCase()} — BYAAJ ACCOUNT STATEMENT`, headerTextX, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(219, 234, 254);
  doc.text(
    `Owner: ${ownerName}  |  Contact: ${contactNumber}  |  Report Date: ${generatedOn}`,
    headerTextX,
    30.2
  );

  y = 45;

  // Person Box
  doc.setFillColor(...SOFT_ROW);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...ROYAL_BLUE);
  doc.text('BYAAJ BORROWER DETAILS', MARGIN_X + 4.5, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text(sanitize(record.personName) || 'Unnamed Person', MARGIN_X + 4.5, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text(`Mobile: ${sanitize(record.mobile) || '-'}`, MARGIN_X + 4.5, y + 19);
  doc.text(
    `Given Date: ${formatDisplayDate(record.dateGiven)}   |   Collection Date: ${formatDisplayDate(
      record.collectionDate
    )}`,
    MARGIN_X + 4.5,
    y + 24.8
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text('ACCOUNT ID', MARGIN_X + CONTENT_W - 4.5, y + 6.8, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(record.id.slice(0, 18), MARGIN_X + CONTENT_W - 4.5, y + 12.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text(`Generated: ${generatedOn}`, MARGIN_X + CONTENT_W - 4.5, y + 18, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...(summary.isSettled ? EMERALD : ROYAL_BLUE));
  doc.text(
    summary.isSettled ? 'STATUS: SETTLED' : 'STATUS: ACTIVE BYAAJ',
    MARGIN_X + CONTENT_W - 4.5,
    y + 24.5,
    { align: 'right' }
  );

  y += 36;

  // Date-to-Date Interest Breakdown Table (2x4 grid)
  doc.setFillColor(...LIGHT_BLUE);
  doc.rect(MARGIN_X, y, CONTENT_W, 8, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(MARGIN_X, y, 2.2, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('DATE-TO-DATE INTEREST CALCULATION SUMMARY', MARGIN_X + 5.5, y + 5.5);
  y += 10;

  const metrics: Array<[string, string, string, string]> = [
    ['Principal Amount', formatPdfINR(summary.principal), 'Agreed Total Collection', formatPdfINR(summary.agreedTotal)],
    ['Total Interest', formatPdfINR(summary.totalInterest), 'Interest Percentage', `${summary.interestPercentage.toFixed(2)}%`],
    ['Total Duration', `${summary.totalDays} Days`, 'Daily Interest', `${formatPdfINR(summary.dailyInterest)} / day`],
    ['Total Received', formatPdfINR(summary.totalReceived), 'Remaining Balance', formatPdfINR(summary.remainingBalance)],
  ];

  const halfW = CONTENT_W / 2;
  metrics.forEach(([l1, v1, l2, v2], idx) => {
    const rowH = 8.5;
    if (idx % 2 === 1) {
      doc.setFillColor(...SOFT_ROW);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'S');
    doc.line(MARGIN_X + halfW, y, MARGIN_X + halfW, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE);
    doc.text(l1, MARGIN_X + 3.5, y + 5.5);
    doc.setTextColor(...NAVY);
    doc.text(v1, MARGIN_X + halfW - 4, y + 5.5, { align: 'right' });

    doc.setTextColor(...SLATE);
    doc.text(l2, MARGIN_X + halfW + 3.5, y + 5.5);
    doc.setTextColor(
      ...(idx === 3 ? (summary.remainingBalance > 0 ? ROSE : EMERALD) : ROYAL_BLUE)
    );
    doc.text(v2, MARGIN_X + CONTENT_W - 4, y + 5.5, { align: 'right' });

    y += rowH;
  });

  y += 7;

  // Partial Payment History
  ensureSpace(22);
  doc.setFillColor(...LIGHT_BLUE);
  doc.rect(MARGIN_X, y, CONTENT_W, 8, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(MARGIN_X, y, 2.2, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(`PARTIAL PAYMENT HISTORY (${summary.payments.length} ENTRIES)`, MARGIN_X + 5.5, y + 5.5);
  y += 10;

  drawPaymentTableHeader();

  const detailsMaxW = CONTENT_W - 105;
  const lineH = 4.3;

  if (summary.payments.length === 0) {
    doc.setDrawColor(...BORDER);
    doc.rect(MARGIN_X, y, CONTENT_W, 9, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...SLATE);
    doc.text('No partial payments recorded yet.', MARGIN_X + 4, y + 6);
    y += 9;
  } else {
    summary.payments.forEach((p, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      const dLines = wrapLines(doc, p.details || 'Partial Payment Received', detailsMaxW);
      const rowH = Math.max(7.6, dLines.length * lineH + 3.2);

      ensureSpace(rowH + 1, true);

      if (idx % 2 === 1) {
        doc.setFillColor(...SOFT_ROW);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
      }

      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'S');
      doc.line(MARGIN_X + 31, y, MARGIN_X + 31, y + rowH);
      doc.line(MARGIN_X + 68, y, MARGIN_X + 68, y + rowH);
      doc.line(MARGIN_X + 99, y, MARGIN_X + 99, y + rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(...NAVY);
      doc.text(formatDisplayDate(p.date), MARGIN_X + 3, y + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...EMERALD);
      doc.text(`Payment #${idx + 1}`, MARGIN_X + 34, y + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...NAVY);
      doc.text(formatPdfINR(p.amount), MARGIN_X + 96, y + 5, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(...SLATE);
      dLines.forEach((line, lIdx) => {
        doc.text(line, MARGIN_X + 102, y + 5 + lIdx * lineH);
      });

      y += rowH;
    });
  }

  y += 6;

  // Final Totals Box
  ensureSpace(32);
  doc.setFillColor(...LIGHT_BLUE);
  doc.setDrawColor(...ROYAL_BLUE);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 27, 2, 2, 'FD');

  const drawRow = (label: string, val: string, ry: number, accent = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(accent ? 10 : 8.8);
    doc.setTextColor(...(accent ? ROYAL_BLUE : NAVY));
    doc.text(label, MARGIN_X + 5, ry);
    doc.text(val, MARGIN_X + CONTENT_W - 5, ry, { align: 'right' });
  };

  drawRow('AGREED TOTAL COLLECTION (PRINCIPAL + INTEREST)', formatPdfINR(summary.agreedTotal), y + 7.5);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_X + 4, y + 10.5, MARGIN_X + CONTENT_W - 4, y + 10.5);

  drawRow('TOTAL MONEY RECEIVED', formatPdfINR(summary.totalReceived), y + 15.8);
  doc.line(MARGIN_X + 4, y + 18.8, MARGIN_X + CONTENT_W - 4, y + 18.8);

  drawRow('FINAL OUTSTANDING BALANCE', formatPdfINR(summary.remainingBalance), y + 24.3, true);

  y += 33;

  // Notes
  if (sanitize(record.notes)) {
    const nLines = wrapLines(doc, record.notes, CONTENT_W - 8);
    const nBoxH = Math.max(12, nLines.length * 4.4 + 9);
    ensureSpace(nBoxH + 6);
    doc.setFillColor(...SOFT_ROW);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, nBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...ROYAL_BLUE);
    doc.text('BYAAJ NOTES & REMARKS', MARGIN_X + 4, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    nLines.forEach((line, i) => doc.text(line, MARGIN_X + 4, y + 10.5 + i * 4.4));
    y += nBoxH + 6;
  }

  // Signature Section
  ensureSpace(34);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 30, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE);
  doc.text('ACKNOWLEDGMENT & SIGNATURES', MARGIN_X + 4.5, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(
    'Confirmed agreed Byaaj terms, partial payment history, and outstanding balance as of report date.',
    MARGIN_X + 4.5,
    y + 10.5
  );

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X + 8, y + 22, MARGIN_X + 76, y + 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(ownerName.slice(0, 30), MARGIN_X + 8, y + 26.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE);
  doc.text('Lender / Account Owner Signature', MARGIN_X + 8, y + 29.3);

  doc.line(MARGIN_X + CONTENT_W - 76, y + 22, MARGIN_X + CONTENT_W - 8, y + 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(record.personName.slice(0, 30), MARGIN_X + CONTENT_W - 76, y + 26.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE);
  doc.text('Customer Acknowledgment & Signature', MARGIN_X + CONTENT_W - 76, y + 29.3);

  stampFooters(doc, companyName, generatedOn);

  const safePerson = record.personName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return finalizeBundle(doc, `${safePerson || 'customer'}_byaaj_statement.pdf`);
}

export function generateByaajPdf(
  record: ByaajRecord,
  settings: UserSettings | null,
  profile: UserProfile | null
): void {
  const bundle = buildByaajPdf(record, settings, profile);
  bundle.doc.save(bundle.fileName);
}
