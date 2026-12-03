import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  Share2,
  Edit3,
  Copy,
  Check,
  RotateCcw,
  FileText,
  MessageCircle,
  Phone,
  ExternalLink,
  Info,
} from 'lucide-react';
import {
  buildByaajPdf,
  buildPersonUdhaarPdf,
  buildWhatsAppShareUrl,
  computeByaajSummary,
  computeUdharSummary,
  formatDisplayDate,
  formatINR,
  generateByaajHindiMessage,
  generateUdhaarHindiMessage,
  type GeneratedPdfBundle,
} from '../lib/udharPdf';
import type { ByaajRecord, UdharReminder, UserProfile, UserSettings } from '../types';

export type ShareModalTarget =
  | { kind: 'udhaar'; record: UdharReminder }
  | { kind: 'byaaj'; record: ByaajRecord };

interface UdharShareModalProps {
  target: ShareModalTarget;
  settings: UserSettings | null;
  profile: UserProfile | null;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const UdharShareModal: React.FC<UdharShareModalProps> = ({
  target,
  settings,
  profile,
  onClose,
  onToast,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const defaultMessage = useMemo(() => {
    if (target.kind === 'udhaar') {
      return generateUdhaarHindiMessage(target.record, settings);
    }
    return generateByaajHindiMessage(target.record, settings);
  }, [target, settings]);

  const [messageText, setMessageText] = useState(defaultMessage);
  const [isEditingMessage, setIsEditingMessage] = useState(false);
  const [copied, setCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState<'summary' | 'pdf'>('summary');
  const [sharing, setSharing] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);

  // Reset message when target changes
  useEffect(() => {
    setMessageText(defaultMessage);
    setFallbackActive(false);
    setIsEditingMessage(false);
  }, [defaultMessage]);

  // Build actual PDF bundle once per target/settings/profile
  const pdfBundle: GeneratedPdfBundle = useMemo(() => {
    if (target.kind === 'udhaar') {
      return buildPersonUdhaarPdf(target.record, settings, profile);
    }
    return buildByaajPdf(target.record, settings, profile);
  }, [target, settings, profile]);

  // Create and cleanly revoke object URL for embedded PDF preview
  const [pdfUrl, setPdfUrl] = useState<string>('');
  useEffect(() => {
    const url = URL.createObjectURL(pdfBundle.blob);
    setPdfUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pdfBundle.blob]);

  const udhaarSummary = useMemo(
    () => (target.kind === 'udhaar' ? computeUdharSummary(target.record) : null),
    [target]
  );

  const byaajSummary = useMemo(
    () => (target.kind === 'byaaj' ? computeByaajSummary(target.record) : null),
    [target]
  );

  const customerName = target.record.personName;
  const customerMobile = target.record.mobile || '';
  const outstandingBalance = udhaarSummary
    ? udhaarSummary.remainingBalance
    : byaajSummary?.remainingBalance || 0;
  const waUrl = useMemo(
    () => buildWhatsAppShareUrl(customerMobile, messageText),
    [customerMobile, messageText]
  );

  const handleDownloadPdf = () => {
    pdfBundle.doc.save(pdfBundle.fileName);
    onToast('success', `Downloaded ${pdfBundle.fileName}`);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      onToast('success', 'Hindi reminder copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('error', 'Could not copy message automatically. Select and copy manually.');
    }
  };

  const handleEditMessageClick = () => {
    setIsEditingMessage(true);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  };

  /**
   * Direct PDF + Hindi Message Sharing:
   * - Uses Web Share API with actual PDF File when supported by device/browser.
   * - Falls back honestly when file sharing isn't supported: downloads the PDF,
   *   shows a clear manual attachment instruction, and provides a direct WhatsApp link.
   */
  const handleSharePdfAndMessage = async () => {
    setSharing(true);
    try {
      const shareData: ShareData = {
        files: [pdfBundle.file],
        title:
          target.kind === 'udhaar'
            ? `${customerName} — Udhaar Account Statement`
            : `${customerName} — Byaaj Account Statement`,
        text: messageText,
      };

      const canShareFiles =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pdfBundle.file] });

      if (canShareFiles) {
        await navigator.share(shareData);
        onToast('success', 'Opened share sheet with PDF statement and Hindi message.');
        return;
      }

      // Honest browser fallback: auto-download PDF and show direct WhatsApp link + manual attach note
      pdfBundle.doc.save(pdfBundle.fileName);
      try {
        await navigator.clipboard.writeText(messageText);
      } catch {
        // Clipboard permission optional
      }
      setFallbackActive(true);
      onToast(
        'info',
        'PDF downloaded. Open WhatsApp below and attach the downloaded PDF manually.'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        // User dismissed native share sheet cleanly
        return;
      }
      // Fallback if Web Share API rejected in iframe/desktop environment
      pdfBundle.doc.save(pdfBundle.fileName);
      setFallbackActive(true);
      onToast(
        'info',
        'Direct file sharing is unavailable here. PDF downloaded — attach it manually in WhatsApp below.'
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
      <div className="my-auto w-full max-w-4xl max-h-[calc(100dvh-2rem)] rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#E5EAF1] bg-white">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#172033] truncate">
              PDF Preview &amp; Hindi WhatsApp Share
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Review the statement and Hindi reminder before downloading or sharing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer shrink-0"
            aria-label="Close share preview"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {/* Customer & Outstanding Balance Banner */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-[#2563EB]">
                {target.kind === 'udhaar' ? 'NORMAL UDHAAR ACCOUNT' : 'BYAAJ ACCOUNT'}
              </p>
              <h3 className="font-display text-lg font-bold text-[#172033] truncate">
                {customerName}
              </h3>
              <p className="text-xs text-[#64748B] inline-flex items-center gap-1.5 font-mono-num">
                <Phone className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>{customerMobile || 'No mobile number saved'}</span>
              </p>
            </div>

            <div className="sm:text-right rounded-xl bg-white border border-[#2563EB]/25 px-4 py-3 shrink-0">
              <p className="text-[11px] font-semibold text-[#1D4ED8] uppercase tracking-wide">
                Total Outstanding Balance
              </p>
              <p className="font-display text-2xl font-bold text-[#2563EB] tabular-nums mt-0.5">
                {formatINR(outstandingBalance)}
              </p>
            </div>
          </div>

          {/* Two-Column Preview Grid: Left = PDF Preview, Right = Hindi Message Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left: Statement / PDF Preview */}
            <div className="rounded-2xl border border-[#E5EAF1] bg-white overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-[#E5EAF1] bg-[#F8FAFC] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-4 w-4 text-[#2563EB] shrink-0" />
                  <span className="text-xs font-bold text-[#172033] truncate">
                    PDF Statement Preview
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-[#E5EAF1] bg-white p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('summary')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      previewMode === 'summary'
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    Statement
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('pdf')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      previewMode === 'pdf'
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    Live PDF
                  </button>
                </div>
              </div>

              {previewMode === 'pdf' && pdfUrl ? (
                <div className="p-3 bg-[#F8FAFC] flex-1 flex flex-col gap-2">
                  <iframe
                    src={pdfUrl}
                    title={`PDF Preview for ${customerName}`}
                    className="w-full h-[300px] rounded-xl border border-[#E5EAF1] bg-white"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#64748B] px-1">
                    <span className="truncate">{pdfBundle.fileName}</span>
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline shrink-0"
                    >
                      <span>Open Full PDF</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-4 space-y-3.5 text-xs flex-1">
                  <div className="rounded-xl bg-[#1D4ED8] text-white p-3.5 border-b-2 border-[#C5A34A]">
                    <p className="text-[10px] font-bold tracking-wider uppercase text-blue-100">
                      {settings?.companyName || 'RIKZEN SAFE'}
                    </p>
                    <p className="font-display text-sm font-bold mt-0.5">
                      {target.kind === 'udhaar'
                        ? 'UDHAAR ACCOUNT STATEMENT'
                        : 'BYAAJ ACCOUNT STATEMENT'}
                    </p>
                    <p className="text-[11px] text-blue-100 mt-1">
                      File: {pdfBundle.fileName}
                    </p>
                  </div>

                  {udhaarSummary && (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-2.5">
                          <p className="text-[10px] text-[#64748B]">Given</p>
                          <p className="font-bold text-[#172033] tabular-nums mt-0.5">
                            {formatINR(udhaarSummary.totalGiven)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                          <p className="text-[10px] text-emerald-700">Received</p>
                          <p className="font-bold text-[#16A34A] tabular-nums mt-0.5">
                            {formatINR(udhaarSummary.totalReceived)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#2563EB]/25 bg-[#EFF6FF] p-2.5">
                          <p className="text-[10px] text-[#1D4ED8]">Balance</p>
                          <p className="font-bold text-[#2563EB] tabular-nums mt-0.5">
                            {formatINR(udhaarSummary.remainingBalance)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-semibold text-[#172033]">
                          Included Transactions ({udhaarSummary.transactions.length})
                        </p>
                        <div className="rounded-xl border border-[#E5EAF1] divide-y divide-[#E5EAF1] max-h-40 overflow-y-auto overscroll-contain">
                          {udhaarSummary.transactions.map((tx) => (
                            <div
                              key={tx.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <span className="font-medium text-[#172033]">
                                  {formatDisplayDate(tx.date)}
                                </span>
                                <span className="text-[#64748B]">
                                  {' '}
                                  · {tx.type === 'received' ? 'Payment Received' : 'Money Given'}
                                </span>
                              </div>
                              <span
                                className={`font-bold tabular-nums shrink-0 ${
                                  tx.type === 'received' ? 'text-[#16A34A]' : 'text-[#2563EB]'
                                }`}
                              >
                                {formatINR(tx.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {byaajSummary && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-2.5">
                          <p className="text-[10px] text-[#64748B]">Principal</p>
                          <p className="font-bold text-[#172033] tabular-nums mt-0.5">
                            {formatINR(byaajSummary.principal)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-2.5">
                          <p className="text-[10px] text-[#64748B]">
                            Interest ({byaajSummary.totalDays}d)
                          </p>
                          <p className="font-bold text-[#C5A34A] tabular-nums mt-0.5">
                            {formatINR(byaajSummary.totalInterest)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                          <p className="text-[10px] text-emerald-700">Received</p>
                          <p className="font-bold text-[#16A34A] tabular-nums mt-0.5">
                            {formatINR(byaajSummary.totalReceived)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#2563EB]/25 bg-[#EFF6FF] p-2.5">
                          <p className="text-[10px] text-[#1D4ED8]">Remaining</p>
                          <p className="font-bold text-[#2563EB] tabular-nums mt-0.5">
                            {formatINR(byaajSummary.remainingBalance)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-semibold text-[#172033]">
                          Included Partial Payments ({byaajSummary.payments.length})
                        </p>
                        {byaajSummary.payments.length === 0 ? (
                          <p className="text-[11px] text-[#64748B] rounded-xl border border-[#E5EAF1] p-3">
                            No partial payments recorded yet.
                          </p>
                        ) : (
                          <div className="rounded-xl border border-[#E5EAF1] divide-y divide-[#E5EAF1] max-h-36 overflow-y-auto overscroll-contain">
                            {byaajSummary.payments.map((p, idx) => (
                              <div
                                key={p.id}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="text-[#172033]">
                                  {formatDisplayDate(p.date)} · Payment #{idx + 1}
                                </span>
                                <span className="font-bold text-[#16A34A] tabular-nums">
                                  {formatINR(p.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right: Editable Hindi Message Preview */}
            <div className="rounded-2xl border border-[#E5EAF1] bg-white overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-[#E5EAF1] bg-[#F8FAFC] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageCircle className="h-4 w-4 text-[#16A34A] shrink-0" />
                  <span className="text-xs font-bold text-[#172033] truncate">
                    Hindi Payment Reminder
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage()}
                    className="min-h-[30px] inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2.5 text-[11px] font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  {messageText !== defaultMessage && (
                    <button
                      type="button"
                      onClick={() => setMessageText(defaultMessage)}
                      className="min-h-[30px] inline-flex items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2 text-[11px] font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                      title="Reset to auto-generated Hindi reminder"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col gap-2.5">
                <textarea
                  ref={textareaRef}
                  rows={11}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  readOnly={!isEditingMessage}
                  className={`w-full flex-1 rounded-xl border p-3.5 text-sm leading-relaxed text-[#172033] focus:outline-none resize-y ${
                    isEditingMessage
                      ? 'border-[#2563EB] bg-white ring-2 ring-[#2563EB]/15'
                      : 'border-[#E5EAF1] bg-[#F8FAFC]'
                  }`}
                />
                <p className="text-[11px] text-[#64748B]">
                  {isEditingMessage
                    ? 'Editing enabled — customize your Hindi message freely before sharing.'
                    : 'Click "EDIT MESSAGE" below if you want to customize this Hindi reminder.'}
                </p>
              </div>
            </div>
          </div>

          {/* Honest Fallback Panel (when browser does not support Web Share API file attachment) */}
          {fallbackActive && (
            <div className="rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Info className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div className="text-xs text-[#172033] space-y-0.5">
                  <p className="font-bold text-[#1D4ED8]">
                    PDF downloaded: {pdfBundle.fileName}
                  </p>
                  <p className="text-[#475569] leading-relaxed">
                    This browser cannot auto-attach PDF files into WhatsApp. Click the button to open WhatsApp with your Hindi message pre-filled, then attach the downloaded PDF file manually.
                  </p>
                </div>
              </div>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-semibold text-white hover:bg-[#15803D] transition-colors shrink-0 shadow-sm"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Open WhatsApp</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Sticky Footer Action Bar: DOWNLOAD PDF | SHARE PDF + MESSAGE | EDIT MESSAGE */}
        <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-[#E5EAF1] bg-[#F8FAFC] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF1] bg-white px-4 text-xs font-semibold text-[#172033] hover:border-[#2563EB]/40 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4 text-[#2563EB]" />
              <span>DOWNLOAD PDF</span>
            </button>

            <button
              type="button"
              onClick={handleEditMessageClick}
              className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors cursor-pointer ${
                isEditingMessage
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E5EAF1] bg-white text-[#172033] hover:border-[#2563EB]/40'
              }`}
            >
              <Edit3 className="h-4 w-4 text-[#2563EB]" />
              <span>{isEditingMessage ? 'EDITING MESSAGE' : 'EDIT MESSAGE'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={sharing}
            onClick={() => void handleSharePdfAndMessage()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer shadow-sm"
          >
            <Share2 className="h-4 w-4" />
            <span>{sharing ? 'Preparing Share...' : 'SHARE PDF + MESSAGE'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
