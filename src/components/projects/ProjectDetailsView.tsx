import React, { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Check,
  Clock,
  Cloud,
  Copy,
  CopyPlus,
  Database,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useSafe } from '../../context/SafeContext';
import { DEFAULT_PDF_OPTIONS, generateProjectReportPdf } from '../../lib/projectPdf';
import type { Project } from '../../types';
import type { WizardStep } from './ProjectFormModal';

interface ProjectDetailsViewProps {
  project: Project;
  onBack: () => void;
  onEdit: (project: Project, startStep?: WizardStep) => void;
  onDuplicate: (project: Project) => void;
  onToggleArchive: (project: Project) => void;
  onRequestDelete: (project: Project) => void;
  onOpenExportModal: (project: Project) => void;
  onOpenVault: (project: Project) => void;
  onQuickPrint: (project: Project) => void;
}

function isSafeExternalUrl(raw?: string): string | null {
  if (!raw?.trim()) return null;
  try {
    const normalized = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    const u = new URL(normalized);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

function formatDate(iso?: string): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

interface FieldItem {
  label: string;
  value?: string;
  isUrl?: boolean;
  isMono?: boolean;
  fullWidth?: boolean;
}

export const ProjectDetailsView: React.FC<ProjectDetailsViewProps> = ({
  project,
  onBack,
  onEdit,
  onDuplicate,
  onToggleArchive,
  onRequestDelete,
  onOpenExportModal,
  onOpenVault,
  onQuickPrint,
}) => {
  const { settings, vaultEntries, pushToast } = useSafe();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      pushToast('success', `${label} copied to clipboard.`);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      pushToast('error', 'Unable to copy to clipboard.');
    }
  };

  const handleInstantPdf = () => {
    generateProjectReportPdf([project], DEFAULT_PDF_OPTIONS, settings);
    pushToast('success', `Downloaded complete PDF report for ${project.projectName}.`);
  };

  const linkedVaultEntry = project.adminLogin?.vaultEntryId
    ? vaultEntries.find((v) => v.id === project.adminLogin?.vaultEntryId)
    : undefined;

  const safeWebsiteUrl = isSafeExternalUrl(project.websiteURL);

  const renderFieldGrid = (items: FieldItem[], sectionKey: string) => {
    return (
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
        {items.map((item, idx) => {
          const val = item.value?.trim();
          const safeHref = item.isUrl ? isSafeExternalUrl(val) : null;
          const copyId = `${sectionKey}_${idx}`;
          return (
            <div
              key={item.label}
              className={`min-w-0 space-y-1 ${item.fullWidth ? 'md:col-span-2' : ''}`}
            >
              <dt className="text-[11px] font-semibold text-[#64748B]">{item.label}</dt>
              <dd className="flex items-start justify-between gap-2 min-w-0">
                {!val ? (
                  <span className="text-xs text-[#94A3B8]">—</span>
                ) : safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[#2563EB] hover:underline break-all inline-flex items-center gap-1"
                  >
                    <span>{val}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <span
                    className={`text-xs text-[#172033] font-medium break-words whitespace-pre-wrap ${
                      item.isMono ? 'font-mono tabular-nums' : ''
                    }`}
                  >
                    {val}
                  </span>
                )}
                {val && (
                  <button
                    type="button"
                    onClick={() => void handleCopy(copyId, val, item.label)}
                    className="p-1 rounded-md text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] shrink-0 cursor-pointer"
                    title={`Copy ${item.label}`}
                    aria-label={`Copy ${item.label}`}
                  >
                    {copiedKey === copyId ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    );
  };

  const sectionShell = (
    numberLabel: string,
    title: string,
    icon: React.ReactNode,
    stepToEdit: WizardStep,
    body: React.ReactNode
  ) => (
    <section className="rounded-2xl bg-white border border-[#E5EAF1] overflow-hidden">
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E5EAF1]">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon}
          <h2 className="font-display text-sm font-bold text-[#172033] truncate">
            {numberLabel}. {title}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onEdit(project, stepToEdit)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span>Edit</span>
        </button>
      </div>
      <div className="p-5">{body}</div>
    </section>
  );

  const statusColor =
    project.status === 'live'
      ? 'text-[#16A34A]'
      : project.status === 'development'
      ? 'text-[#2563EB]'
      : project.status === 'paused'
      ? 'text-[#D97706]'
      : 'text-[#64748B]';

  return (
    <div className="space-y-6 pb-12 animate-fade-up no-print">
      {/* Top Navigation & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Websites</span>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onEdit(project, 1)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Edit Project</span>
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(project)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
          >
            <CopyPlus className="h-3.5 w-3.5 text-[#64748B]" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleArchive(project)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-amber-400 cursor-pointer"
          >
            {project.status === 'archived' ? (
              <>
                <RotateCcw className="h-3.5 w-3.5 text-emerald-600" />
                <span>Restore</span>
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5 text-amber-600" />
                <span>Archive</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(project)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Hero Summary Header Card */}
      <div className="rounded-2xl bg-white border border-[#E5EAF1] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="h-16 w-16 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] overflow-hidden flex items-center justify-center shrink-0">
              {project.logoImage || project.image ? (
                <img
                  src={project.logoImage || project.image}
                  alt={project.projectName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Globe className="h-7 w-7 text-[#2563EB]" />
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className={`font-bold capitalize ${statusColor}`}>{project.status}</span>
                <span aria-hidden="true">·</span>
                <span>{project.category || 'Web Application'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Created {formatDate(project.creationDate)}
                </span>
                {project.lastUpdatedDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Updated {formatDate(project.lastUpdatedDate)}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172033] tracking-tight">
                {project.projectName}
              </h1>

              {project.description && (
                <p className="text-sm text-[#64748B] max-w-2xl leading-relaxed">
                  {project.description}
                </p>
              )}

              {safeWebsiteUrl && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={safeWebsiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline break-all"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    <span>{project.websiteURL}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy('hero_url', project.websiteURL, 'Website URL')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                  >
                    {copiedKey === 'hero_url' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'hero_url' ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Primary PDF Download & Print Controls */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleInstantPdf}
              className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 rounded-xl bg-[#2563EB] text-xs sm:text-sm font-bold text-white hover:bg-[#1D4ED8] shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4.5 w-4.5" />
              <span>DOWNLOAD COMPLETE PROJECT PDF</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenExportModal(project)}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Custom PDF / JSON</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickPrint(project)}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Print Report</span>
              </button>
            </div>
          </div>
        </div>

        {/* Optional Website Preview Screenshot */}
        {project.image && project.image !== project.logoImage && (
          <div className="pt-4 border-t border-[#E5EAF1]">
            <p className="text-[11px] font-semibold text-[#64748B] mb-2">Website Preview Screenshot</p>
            <div className="rounded-xl overflow-hidden border border-[#E5EAF1] bg-[#F8FAFC] max-h-64 flex items-center justify-center">
              <img
                src={project.image}
                alt={`${project.projectName} screenshot`}
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-cover"
              />
            </div>
          </div>
        )}
      </div>

      {/* All 10 Structured Sections */}
      <div className="space-y-5">
        {/* Section 1: Website Info */}
        {sectionShell(
          '01',
          'Website Information',
          <Globe className="h-4 w-4 text-[#2563EB] shrink-0" />,
          1,
          renderFieldGrid(
            [
              { label: 'Website / Project Name', value: project.projectName },
              { label: 'Website URL', value: project.websiteURL, isUrl: true },
              { label: 'Category', value: project.category },
              { label: 'Primary Hosting Platform', value: project.hostingPlatform },
              { label: 'Creation Date', value: formatDate(project.creationDate), isMono: true },
              { label: 'Last Updated Date', value: formatDate(project.lastUpdatedDate), isMono: true },
              { label: 'Description', value: project.description, fullWidth: true },
            ],
            's1'
          )
        )}

        {/* Section 2: Netlify Details */}
        {sectionShell(
          '02',
          'Netlify Hosting Details',
          <Cloud className="h-4 w-4 text-[#2563EB] shrink-0" />,
          2,
          renderFieldGrid(
            [
              { label: 'Netlify Account Gmail', value: project.netlify?.accountEmail },
              { label: 'Netlify Login Email', value: project.netlify?.loginEmail },
              { label: 'Netlify Website Name', value: project.netlify?.siteName },
              { label: 'Netlify Site URL', value: project.netlify?.siteUrl, isUrl: true },
              { label: 'Netlify Dashboard URL', value: project.netlify?.dashboardUrl, isUrl: true },
              { label: 'Netlify Project ID', value: project.netlify?.projectId, isMono: true },
              { label: 'Netlify Notes', value: project.netlify?.notes, fullWidth: true },
            ],
            's2'
          )
        )}

        {/* Section 3: Google AI Studio Details */}
        {sectionShell(
          '03',
          'Google AI Studio Details',
          <Sparkles className="h-4 w-4 text-[#2563EB] shrink-0" />,
          3,
          renderFieldGrid(
            [
              { label: 'Google AI Studio Gmail', value: project.aiStudio?.accountEmail },
              { label: 'Google Account Email', value: project.aiStudio?.loginEmail },
              { label: 'AI Studio Project Name', value: project.aiStudio?.projectName },
              { label: 'AI Studio Project Link', value: project.aiStudio?.projectLink, isUrl: true },
              { label: 'AI Model Used', value: project.aiStudio?.modelUsed },
              { label: 'Development Notes', value: project.aiStudio?.notes, fullWidth: true },
            ],
            's3'
          )
        )}

        {/* Section 4: ChatGPT Details */}
        {sectionShell(
          '04',
          'ChatGPT Development Details',
          <Terminal className="h-4 w-4 text-emerald-700 shrink-0" />,
          3,
          renderFieldGrid(
            [
              { label: 'ChatGPT Account Gmail', value: project.chatgpt?.accountEmail },
              { label: 'ChatGPT Login Email', value: project.chatgpt?.loginEmail },
              { label: 'ChatGPT Model Used', value: project.chatgpt?.modelUsed },
              { label: 'ChatGPT Project Name', value: project.chatgpt?.projectName },
              { label: 'ChatGPT Project Link', value: project.chatgpt?.projectLink, isUrl: true },
              { label: 'Prompts Used', value: project.chatgpt?.promptsUsed, fullWidth: true },
              { label: 'Development Notes', value: project.chatgpt?.notes, fullWidth: true },
            ],
            's4'
          )
        )}

        {/* Section 5: Firebase Details */}
        {sectionShell(
          '05',
          'Firebase Project & Database Details',
          <Database className="h-4 w-4 text-[#D97706] shrink-0" />,
          4,
          renderFieldGrid(
            [
              { label: 'Firebase Account Gmail', value: project.firebase?.accountEmail },
              { label: 'Firebase Login Email', value: project.firebase?.loginEmail },
              { label: 'Firebase Project Name', value: project.firebase?.projectName },
              { label: 'Firebase Project ID', value: project.firebase?.projectId, isMono: true },
              { label: 'Firebase Console Link', value: project.firebase?.consoleLink, isUrl: true },
              { label: 'Firebase Database Type', value: project.firebase?.databaseType },
              { label: 'Firebase Storage Information', value: project.firebase?.storageInfo },
              { label: 'Firebase Notes', value: project.firebase?.notes, fullWidth: true },
            ],
            's5'
          )
        )}

        {/* Section 6: GitHub Details */}
        {sectionShell(
          '06',
          'GitHub Repository Details',
          <GitBranch className="h-4 w-4 text-[#172033] shrink-0" />,
          5,
          renderFieldGrid(
            [
              { label: 'GitHub Account Email', value: project.github?.accountEmail },
              { label: 'GitHub Username', value: project.github?.username },
              { label: 'GitHub Repository Name', value: project.github?.repoName },
              { label: 'GitHub Repository URL', value: project.github?.repoUrl, isUrl: true },
              { label: 'GitHub Project Link', value: project.github?.projectLink, isUrl: true },
              { label: 'GitHub Notes', value: project.github?.notes, fullWidth: true },
            ],
            's6'
          )
        )}

        {/* Section 7: Website Admin Login Details (with Encrypted Vault Reference) */}
        {sectionShell(
          '07',
          'Website Admin Login Details',
          <KeyRound className="h-4 w-4 text-[#2563EB] shrink-0" />,
          6,
          <div className="space-y-4">
            {renderFieldGrid(
              [
                { label: 'Website Admin Login URL', value: project.adminLogin?.loginUrl, isUrl: true },
                { label: 'Website Login Gmail / Email', value: project.adminLogin?.loginEmail },
                { label: 'Admin Username', value: project.adminLogin?.username },
                { label: 'Login Notes', value: project.adminLogin?.notes, fullWidth: true },
              ],
              's7'
            )}

            <div className="pt-4 border-t border-[#E5EAF1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#C5A34A]" />
                  <span>Encrypted Password Vault Reference</span>
                </p>
                <p className="text-xs text-[#64748B]">
                  {linkedVaultEntry
                    ? `Protected entry linked: "${linkedVaultEntry.accountName}" (AES-256-GCM encrypted, never exported to ordinary PDFs)`
                    : 'No password reference linked yet. Store credentials securely inside the encrypted vault.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenVault(project)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#172033] text-xs font-semibold text-white hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#C5A34A]" />
                <span>{linkedVaultEntry ? 'Open in Secure Vault' : 'Add / Link Password'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Section 8: Other Platforms */}
        {sectionShell(
          '08',
          `Other Platforms (${project.otherPlatforms?.length || 0})`,
          <Layers className="h-4 w-4 text-[#C5A34A] shrink-0" />,
          6,
          !project.otherPlatforms || project.otherPlatforms.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              No additional platforms added yet (e.g. Cloudflare, Vercel, Supabase, GoDaddy, Stripe).
            </p>
          ) : (
            <div className="divide-y divide-[#E5EAF1]">
              {project.otherPlatforms.map((op, idx) => (
                <div key={op.id || idx} className="py-4 first:pt-0 last:pb-0 space-y-3">
                  <h3 className="text-xs font-bold text-[#1D4ED8]">
                    {op.name || `Additional Platform #${idx + 1}`}
                  </h3>
                  {renderFieldGrid(
                    [
                      { label: 'Platform URL', value: op.url, isUrl: true },
                      { label: 'Account Gmail', value: op.accountEmail },
                      { label: 'Login Email', value: op.loginEmail },
                      { label: 'Username', value: op.username },
                      { label: 'Project ID', value: op.projectId, isMono: true },
                      { label: 'Notes', value: op.notes, fullWidth: true },
                    ],
                    `s8_${idx}`
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {/* Section 9: Project Notes */}
        {sectionShell(
          '09',
          'Project Notes',
          <FileText className="h-4 w-4 text-[#64748B] shrink-0" />,
          1,
          <p className="text-xs text-[#172033] whitespace-pre-wrap leading-relaxed">
            {project.notes?.trim() || 'No general project notes recorded yet.'}
          </p>
        )}

        {/* Section 10: Project History */}
        <section className="rounded-2xl bg-white border border-[#E5EAF1] overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E5EAF1]">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-[#64748B] shrink-0" />
              <h2 className="font-display text-sm font-bold text-[#172033]">
                10. Project History
              </h2>
            </div>
            <span className="text-xs text-[#64748B] tabular-nums">
              {project.history?.length || 0} entries
            </span>
          </div>
          <div className="p-5">
            {!project.history || project.history.length === 0 ? (
              <p className="text-xs text-[#64748B]">No activity history recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E5EAF1]">
                {project.history.slice(0, 12).map((h, i) => (
                  <div
                    key={`${h.timestamp}_${i}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#172033]">{h.action}</span>
                      <span className="text-[#64748B]"> · {h.summary}</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums shrink-0">
                      {formatDate(h.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
