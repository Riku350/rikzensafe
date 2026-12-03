import React, { useState } from 'react';
import {
  Check,
  Download,
  FileJson,
  FileText,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSafe } from '../../context/SafeContext';
import {
  DEFAULT_PDF_OPTIONS,
  generateProjectReportPdf,
  type PdfSectionOptions,
} from '../../lib/projectPdf';
import type { Project } from '../../types';

interface ProjectExportModalProps {
  allProjects: Project[];
  initialSelectedIds?: string[];
  focusedProject?: Project | null;
  onClose: () => void;
  onOpenVault: () => void;
  onTriggerPrint: (projectsToPrint: Project[], options: PdfSectionOptions) => void;
}

export const ProjectExportModal: React.FC<ProjectExportModalProps> = ({
  allProjects,
  initialSelectedIds,
  focusedProject,
  onClose,
  onOpenVault,
  onTriggerPrint,
}) => {
  const { settings, isVaultUnlocked, exportEncryptedSensitiveBackup, pushToast } = useSafe();

  const [scope, setScope] = useState<'single' | 'selected' | 'all'>(() => {
    if (focusedProject) return 'single';
    if (initialSelectedIds && initialSelectedIds.length > 0) return 'selected';
    return 'all';
  });

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (focusedProject) return [focusedProject.id];
    if (initialSelectedIds && initialSelectedIds.length > 0) return initialSelectedIds;
    return allProjects.filter((p) => p.status !== 'archived').map((p) => p.id);
  });

  const [options, setOptions] = useState<PdfSectionOptions>(DEFAULT_PDF_OPTIONS);

  // Encrypted sensitive backup panel
  const [showEncryptedPanel, setShowEncryptedPanel] = useState(false);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [exportPassphraseConfirm, setExportPassphraseConfirm] = useState('');
  const [encryptBusy, setEncryptBusy] = useState(false);
  const [encryptError, setEncryptError] = useState('');

  const targetProjects: Project[] = (() => {
    if (scope === 'single' && focusedProject) return [focusedProject];
    if (scope === 'all') return allProjects;
    return allProjects.filter((p) => selectedIds.includes(p.id));
  })();

  const toggleProjectSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleOption = (key: keyof PdfSectionOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDownloadPdf = () => {
    if (targetProjects.length === 0) {
      pushToast('warning', 'Select at least one website project to generate a PDF.');
      return;
    }
    generateProjectReportPdf(targetProjects, options, settings);
    pushToast(
      'success',
      `Downloaded PDF report for ${targetProjects.length} ${targetProjects.length === 1 ? 'project' : 'projects'}.`
    );
  };

  const handleDownloadJson = () => {
    if (targetProjects.length === 0) {
      pushToast('warning', 'Select at least one website project to export JSON.');
      return;
    }
    // Strip any sensitive markers; JSON contains only non-secret project metadata & platform accounts
    const payload = {
      app: 'RIKZEN SAFE WORLD',
      reportTitle: 'MY WEBSITE & PROJECT INFORMATION REPORT',
      exportedAt: new Date().toISOString(),
      passwordsIncluded: false,
      ownerInfo: {
        ownerName: settings?.ownerName || '',
        companyName: settings?.companyName || '',
        contact: settings?.companyContact || '',
        email: settings?.companyEmail || '',
        website: settings?.companyWebsite || '',
      },
      projects: targetProjects.map((p) => ({
        id: p.id,
        projectName: p.projectName,
        websiteURL: p.websiteURL,
        description: p.description,
        category: p.category,
        status: p.status,
        hostingPlatform: p.hostingPlatform,
        creationDate: p.creationDate,
        lastUpdatedDate: p.lastUpdatedDate,
        notes: p.notes,
        netlify: options.includeNetlify ? p.netlify : undefined,
        aiStudio: options.includeAiStudio ? p.aiStudio : undefined,
        chatgpt: options.includeChatGpt ? p.chatgpt : undefined,
        firebase: options.includeFirebase ? p.firebase : undefined,
        github: options.includeGithub ? p.github : undefined,
        adminLogin: options.includeAdmin
          ? {
              loginUrl: p.adminLogin?.loginUrl || '',
              loginEmail: p.adminLogin?.loginEmail || '',
              username: p.adminLogin?.username || '',
              notes: p.adminLogin?.notes || '',
              hasVaultPasswordReference: Boolean(p.adminLogin?.vaultEntryId),
            }
          : undefined,
        otherPlatforms: options.includeOthers ? p.otherPlatforms : undefined,
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      targetProjects.length === 1
        ? `${targetProjects[0].projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_info.json`
        : `rikzen_safe_websites_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Project information JSON downloaded (secrets excluded).');
  };

  const handleEncryptedBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setEncryptError('');
    if (targetProjects.length === 0) {
      setEncryptError('Select at least one project first.');
      return;
    }
    if (exportPassphrase.trim().length < 10) {
      setEncryptError('Use a strong encryption passphrase of at least 10 characters.');
      return;
    }
    if (exportPassphrase !== exportPassphraseConfirm) {
      setEncryptError('Passphrases do not match.');
      return;
    }

    setEncryptBusy(true);
    try {
      const encryptedJson = await exportEncryptedSensitiveBackup(targetProjects, exportPassphrase);
      const blob = new Blob([encryptedJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rikzen_safe_ENCRYPTED_backup_${new Date().toISOString().split('T')[0]}.rikzen.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExportPassphrase('');
      setExportPassphraseConfirm('');
      setShowEncryptedPanel(false);
      pushToast('success', 'AES-256-GCM encrypted sensitive backup downloaded.');
    } catch (err) {
      setEncryptError(err instanceof Error ? err.message : 'Encrypted export failed.');
    } finally {
      setEncryptBusy(false);
    }
  };

  const handlePrint = () => {
    if (targetProjects.length === 0) {
      pushToast('warning', 'Select at least one website project to print.');
      return;
    }
    onTriggerPrint(targetProjects, options);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1] shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                PDF Report & Export Center
              </h2>
              <p className="text-xs text-[#64748B]">
                MY WEBSITE & PROJECT INFORMATION REPORT · RIKZEN SAFE WORLD
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
            aria-label="Close export center"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Scope Selector */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-[#172033]">1. Select Report Scope</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {focusedProject && (
                <button
                  type="button"
                  onClick={() => setScope('single')}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                    scope === 'single'
                      ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                      : 'bg-white border-[#E5EAF1] text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  Current Website
                  <span className="block text-[11px] font-normal truncate">
                    {focusedProject.projectName}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setScope('selected')}
                className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                  scope === 'selected'
                    ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                    : 'bg-white border-[#E5EAF1] text-[#64748B] hover:text-[#172033]'
                }`}
              >
                Selected Websites
                <span className="block text-[11px] font-normal tabular-nums">
                  {selectedIds.length} chosen
                </span>
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                  scope === 'all'
                    ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                    : 'bg-white border-[#E5EAF1] text-[#64748B] hover:text-[#172033]'
                }`}
              >
                All Websites
                <span className="block text-[11px] font-normal tabular-nums">
                  {allProjects.length} total projects
                </span>
              </button>
            </div>

            {scope === 'selected' && (
              <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 max-h-40 overflow-y-auto space-y-1.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-[#E5EAF1] text-[11px]">
                  <span className="font-semibold text-[#64748B]">Choose projects to include:</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(allProjects.map((p) => p.id))}
                      className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                {allProjects.map((proj) => (
                  <label
                    key={proj.id}
                    className="flex items-center justify-between gap-2 py-1 px-1.5 rounded-lg hover:bg-white cursor-pointer text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(proj.id)}
                        onChange={() => toggleProjectSelection(proj.id)}
                        className="rounded border-[#CBD5E1] text-[#2563EB]"
                      />
                      <span className="font-medium text-[#172033] truncate">{proj.projectName}</span>
                    </span>
                    <span className="text-[11px] text-[#64748B] capitalize shrink-0">
                      {proj.status}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Section Checkboxes */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-[#172033]">
              2. Select Platform Details to Include
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs">
              {(
                [
                  ['includeNetlify', 'Netlify Hosting Details'],
                  ['includeAiStudio', 'Google AI Studio Details'],
                  ['includeChatGpt', 'ChatGPT Details & Prompts'],
                  ['includeFirebase', 'Firebase Database & Storage'],
                  ['includeGithub', 'GitHub Repository Details'],
                  ['includeAdmin', 'Admin Login Info (No Passwords)'],
                  ['includeOthers', 'Other Additional Platforms'],
                  ['includeNotes', 'Project Notes & Architecture'],
                  ['includeHistory', 'Project Activity History'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 py-1 cursor-pointer text-[#172033]"
                >
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={() => toggleOption(key)}
                    className="rounded border-[#CBD5E1] text-[#2563EB]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Security Guarantee Notice */}
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FEFCE8] border border-[#C5A34A]/50 text-xs text-amber-900">
            <ShieldCheck className="h-4 w-4 text-[#C5A34A] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Strict Secret Protection:</strong> Ordinary PDF and JSON reports include
              account emails, URLs, usernames, and project metadata only. Passwords, API keys, and
              access tokens are never placed in ordinary PDFs.
            </p>
          </div>

          {/* Primary Download & Print Actions */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 rounded-xl bg-[#2563EB] text-sm font-bold text-white hover:bg-[#1D4ED8] shadow-sm cursor-pointer"
            >
              <Download className="h-4.5 w-4.5" />
              <span>
                {scope === 'all'
                  ? `DOWNLOAD ALL WEBSITES PDF (${targetProjects.length})`
                  : scope === 'single'
                  ? 'DOWNLOAD COMPLETE PROJECT PDF'
                  : `DOWNLOAD SELECTED WEBSITES PDF (${targetProjects.length})`}
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
              >
                <FileJson className="h-4 w-4" />
                <span>Download Project JSON</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Print Project Report</span>
              </button>
            </div>
          </div>

          {/* Separate Encrypted Sensitive Backup */}
          <div className="pt-3 border-t border-[#E5EAF1] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>Encrypted Sensitive Backup (AES-256-GCM)</span>
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Includes linked Secure Vault credentials inside a passphrase-encrypted archive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEncryptedPanel((v) => !v)}
                className="min-h-[34px] px-3 rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer shrink-0"
              >
                {showEncryptedPanel ? 'Hide' : 'Configure'}
              </button>
            </div>

            {showEncryptedPanel && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] p-4 space-y-3">
                {!isVaultUnlocked ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2 text-[#64748B]">
                      <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Unlock your RIKZEN Secure Vault first to authorize an encrypted backup of
                        sensitive credentials.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenVault();
                      }}
                      className="min-h-[36px] px-4 rounded-lg bg-[#172033] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      Unlock Vault
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleEncryptedBackup} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="password"
                        required
                        minLength={10}
                        placeholder="Backup Encryption Passphrase (10+ chars)"
                        value={exportPassphrase}
                        onChange={(e) => setExportPassphrase(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                      />
                      <input
                        type="password"
                        required
                        minLength={10}
                        placeholder="Confirm Encryption Passphrase"
                        value={exportPassphraseConfirm}
                        onChange={(e) => setExportPassphraseConfirm(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    {encryptError && (
                      <p className="text-xs font-semibold text-rose-600">{encryptError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={encryptBusy}
                      className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-lg bg-[#172033] text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        {encryptBusy
                          ? 'Encrypting Archive...'
                          : 'Export AES-256-GCM Encrypted Backup'}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
