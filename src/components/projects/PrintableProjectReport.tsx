import React from 'react';
import type { PdfSectionOptions } from '../../lib/projectPdf';
import type { Project, UserSettings } from '../../types';

interface PrintableProjectReportProps {
  projects: Project[];
  options: PdfSectionOptions;
  settings: UserSettings | null;
}

function formatDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const PrintableProjectReport: React.FC<PrintableProjectReportProps> = ({
  projects,
  options,
  settings,
}) => {
  if (!projects || projects.length === 0) return null;

  const companyName = settings?.companyName || 'RIKZEN SAFE WORLD';
  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const renderTable = (rows: Array<[string, string | undefined]>) => (
    <table className="w-full border-collapse text-xs mb-4">
      <tbody>
        {rows.map(([label, val]) => (
          <tr key={label} className="border border-slate-200">
            <td className="w-48 bg-slate-50 px-3 py-2 font-semibold text-slate-600 border-r border-slate-200 align-top">
              {label}
            </td>
            <td className="px-3 py-2 text-slate-900 break-all whitespace-pre-wrap">
              {val?.trim() || '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div className="print-only bg-white text-[#172033] p-6 space-y-6">
      {/* Banner */}
      <div className="border-b-2 border-[#C5A34A] pb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {settings?.companyLogo && (
            <img
              src={settings.companyLogo}
              alt="Company logo"
              referrerPolicy="no-referrer"
              className="h-12 w-12 object-cover rounded-lg border border-slate-200"
            />
          )}
          <div>
            <p className="text-xs font-bold tracking-wider text-[#2563EB]">RIKZEN SAFE WORLD</p>
            <h1 className="text-xl font-bold text-[#172033]">
              MY WEBSITE & PROJECT INFORMATION REPORT
            </h1>
            <p className="text-xs text-slate-500">
              {companyName}
              {settings?.ownerName ? ` · Owner: ${settings.ownerName}` : ''}
              {settings?.companyEmail ? ` · ${settings.companyEmail}` : ''}
              {settings?.companyContact ? ` · ${settings.companyContact}` : ''}
            </p>
          </div>
        </div>
        <div className="text-right text-xs text-slate-500">
          <p className="font-semibold text-slate-800">Generated {generatedOn}</p>
          <p>{projects.length} {projects.length === 1 ? 'Website Project' : 'Website Projects'}</p>
        </div>
      </div>

      <p className="text-[11px] bg-amber-50 border border-[#C5A34A]/60 text-amber-900 px-3 py-2 rounded">
        <strong>Security Notice:</strong> Passwords, API keys, access tokens, and encrypted vault
        secrets are excluded from this printed report.
      </p>

      {projects.map((p, idx) => (
        <div key={p.id} className={idx > 0 ? 'break-before-page pt-2' : ''}>
          <div className="mb-4 pb-2 border-b border-slate-200">
            <h2 className="text-lg font-bold text-[#1D4ED8]">
              {projects.length > 1 ? `${idx + 1}. ` : ''}
              {p.projectName}
            </h2>
            <p className="text-xs text-slate-600">
              {p.category || 'Web Application'} · Status: {p.status.toUpperCase()} · Created:{' '}
              {formatDate(p.creationDate)}
            </p>
          </div>

          <h3 className="text-xs font-bold text-[#172033] mb-1.5">1. Website Information</h3>
          {renderTable([
            ['Website Name', p.projectName],
            ['Website URL', p.websiteURL],
            ['Category', p.category],
            ['Status', p.status.toUpperCase()],
            ['Primary Hosting', p.hostingPlatform],
            ['Creation Date', formatDate(p.creationDate)],
            ['Last Updated', formatDate(p.lastUpdatedDate)],
            ['Description', p.description],
          ])}

          {options.includeNetlify && p.netlify && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">2. Netlify Details</h3>
              {renderTable([
                ['Account Gmail', p.netlify.accountEmail],
                ['Login Email', p.netlify.loginEmail],
                ['Site Name', p.netlify.siteName],
                ['Site URL', p.netlify.siteUrl],
                ['Dashboard URL', p.netlify.dashboardUrl],
                ['Project ID', p.netlify.projectId],
                ['Notes', p.netlify.notes],
              ])}
            </>
          )}

          {options.includeAiStudio && p.aiStudio && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">3. Google AI Studio</h3>
              {renderTable([
                ['AI Studio Gmail', p.aiStudio.accountEmail],
                ['Google Account Email', p.aiStudio.loginEmail],
                ['Project Name', p.aiStudio.projectName],
                ['Project Link', p.aiStudio.projectLink],
                ['AI Model Used', p.aiStudio.modelUsed],
                ['Notes', p.aiStudio.notes],
              ])}
            </>
          )}

          {options.includeChatGpt && p.chatgpt && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">4. ChatGPT Details</h3>
              {renderTable([
                ['Account Gmail', p.chatgpt.accountEmail],
                ['Login Email', p.chatgpt.loginEmail],
                ['Model Used', p.chatgpt.modelUsed],
                ['Project Name', p.chatgpt.projectName],
                ['Project Link', p.chatgpt.projectLink],
                ['Prompts Used', p.chatgpt.promptsUsed],
                ['Notes', p.chatgpt.notes],
              ])}
            </>
          )}

          {options.includeFirebase && p.firebase && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">5. Firebase Details</h3>
              {renderTable([
                ['Account Gmail', p.firebase.accountEmail],
                ['Login Email', p.firebase.loginEmail],
                ['Project Name', p.firebase.projectName],
                ['Project ID', p.firebase.projectId],
                ['Console Link', p.firebase.consoleLink],
                ['Database Type', p.firebase.databaseType],
                ['Storage Info', p.firebase.storageInfo],
                ['Notes', p.firebase.notes],
              ])}
            </>
          )}

          {options.includeGithub && p.github && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">6. GitHub Repository</h3>
              {renderTable([
                ['Account Email', p.github.accountEmail],
                ['Username', p.github.username],
                ['Repository Name', p.github.repoName],
                ['Repository URL', p.github.repoUrl],
                ['Project Link', p.github.projectLink],
                ['Notes', p.github.notes],
              ])}
            </>
          )}

          {options.includeAdmin && p.adminLogin && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">
                7. Website Admin Login (Passwords Excluded)
              </h3>
              {renderTable([
                ['Admin Login URL', p.adminLogin.loginUrl],
                ['Login Gmail', p.adminLogin.loginEmail],
                ['Admin Username', p.adminLogin.username],
                [
                  'Password Reference',
                  p.adminLogin.vaultEntryId
                    ? 'Stored Encrypted in RIKZEN Secure Vault'
                    : 'Not linked',
                ],
                ['Notes', p.adminLogin.notes],
              ])}
            </>
          )}

          {options.includeOthers && p.otherPlatforms && p.otherPlatforms.length > 0 && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">8. Other Platforms</h3>
              {p.otherPlatforms.map((op, opIdx) => (
                <div key={op.id || opIdx}>
                  {renderTable([
                    ['Platform Name', op.name],
                    ['Platform URL', op.url],
                    ['Account Gmail', op.accountEmail],
                    ['Login Email', op.loginEmail],
                    ['Username', op.username],
                    ['Project ID', op.projectId],
                    ['Notes', op.notes],
                  ])}
                </div>
              ))}
            </>
          )}

          {options.includeNotes && p.notes && (
            <>
              <h3 className="text-xs font-bold text-[#172033] mb-1.5">9. Project Notes</h3>
              <p className="text-xs border border-slate-200 bg-slate-50 p-3 whitespace-pre-wrap mb-4">
                {p.notes}
              </p>
            </>
          )}
        </div>
      ))}
    </div>
  );
};
