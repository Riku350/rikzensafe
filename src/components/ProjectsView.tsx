import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Globe,
  ExternalLink,
  Copy,
  Edit3,
  Trash2,
  Download,
  Building2,
  X,
  Mail,
  Check,
  FileDown,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import {
  extractProjectPlatforms,
  generateSimpleWebsitePdf,
  type SimplePlatformAccount,
} from '../lib/projectPdf';
import { CompanyBrandingModal } from './projects/CompanyBrandingModal';
import type { OtherPlatformEntry, Project } from '../types';

const PLATFORM_PRESETS = [
  'Netlify',
  'Google AI Studio',
  'ChatGPT',
  'Firebase',
  'GitHub',
  'Website Admin',
  'Domain / GoDaddy',
  'Vercel',
];

function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const ProjectsView: React.FC = () => {
  const {
    profile,
    settings,
    projects,
    createProject,
    updateProject,
    deleteProject,
    pushToast,
  } = useSafe();

  const [searchQuery, setSearchQuery] = useState('');
  const [showBrandingModal, setShowBrandingModal] = useState(false);

  // Add / Edit Simple Website Form State
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [platformRows, setPlatformRows] = useState<SimplePlatformAccount[]>([]);
  const [saving, setSaving] = useState(false);

  // Delete Confirmation Modal
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      if (!q) return true;
      const platforms = extractProjectPlatforms(project);
      return (
        project.projectName.toLowerCase().includes(q) ||
        (project.websiteURL || '').toLowerCase().includes(q) ||
        (project.notes || '').toLowerCase().includes(q) ||
        platforms.some(
          (p) =>
            p.platformName.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)
        )
      );
    });
  }, [projects, searchQuery]);

  const handleCopy = (text: string, key: string, label: string) => {
    if (!text) return;
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    pushToast('success', `${label} copied.`);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const openAddWebsite = () => {
    setEditingProject(null);
    setSiteName('');
    setSiteUrl('');
    setNotes('');
    setPlatformRows([
      { id: `row_${Date.now()}_1`, platformName: 'Netlify', email: '' },
      { id: `row_${Date.now()}_2`, platformName: 'Google AI Studio', email: '' },
      { id: `row_${Date.now()}_3`, platformName: 'Firebase', email: '' },
    ]);
    setShowFormModal(true);
  };

  const openEditWebsite = (project: Project) => {
    const existing = extractProjectPlatforms(project);
    setEditingProject(project);
    setSiteName(project.projectName);
    setSiteUrl(project.websiteURL || '');
    setNotes(project.notes || '');
    setPlatformRows(
      existing.length > 0
        ? existing
        : [{ id: `row_${Date.now()}`, platformName: 'Netlify', email: '' }]
    );
    setShowFormModal(true);
  };

  const addPlatformRow = (presetName = '') => {
    setPlatformRows((prev) => [
      ...prev,
      {
        id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        platformName: presetName,
        email: '',
      },
    ]);
  };

  const updatePlatformRow = (id: string, field: 'platformName' | 'email', value: string) => {
    setPlatformRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const removePlatformRow = (id: string) => {
    setPlatformRows((prev) => prev.filter((row) => row.id !== id));
  };

  const handleSaveWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) {
      pushToast('error', 'Please enter the App / Website Name.');
      return;
    }

    const cleanedPlatforms: OtherPlatformEntry[] = platformRows
      .filter((r) => r.platformName.trim() || r.email.trim())
      .map((r, idx) => ({
        id: r.id || `plat_${Date.now()}_${idx}`,
        name: r.platformName.trim() || 'Platform',
        url: '',
        accountEmail: r.email.trim(),
        loginEmail: '',
        username: '',
        projectId: '',
        notes: '',
      }));

    setSaving(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const formattedUrl = siteUrl.trim() ? normalizeUrl(siteUrl) : '';

      if (editingProject) {
        await updateProject(
          editingProject.id,
          {
            projectName: siteName.trim(),
            websiteURL: formattedUrl,
            notes: notes.trim(),
            lastUpdatedDate: today,
            otherPlatforms: cleanedPlatforms,
            // Clear legacy platform sub-maps so removed/updated accounts never reappear as duplicates
            netlify: {
              accountEmail: '',
              loginEmail: '',
              siteName: '',
              siteUrl: '',
              dashboardUrl: '',
              projectId: '',
              notes: '',
            },
            aiStudio: {
              accountEmail: '',
              loginEmail: '',
              projectName: '',
              projectLink: '',
              modelUsed: '',
              notes: '',
            },
            chatgpt: {
              accountEmail: '',
              loginEmail: '',
              modelUsed: '',
              projectName: '',
              projectLink: '',
              promptsUsed: '',
              notes: '',
            },
            firebase: {
              accountEmail: '',
              loginEmail: '',
              projectName: '',
              projectId: '',
              consoleLink: '',
              databaseType: '',
              storageInfo: '',
              notes: '',
            },
            github: {
              accountEmail: '',
              username: '',
              repoName: '',
              repoUrl: '',
              projectLink: '',
              notes: '',
            },
            adminLogin: {
              loginUrl: '',
              loginEmail: '',
              username: '',
              notes: '',
            },
          },
          'Updated website details & platform accounts'
        );
      } else {
        await createProject({
          projectName: siteName.trim(),
          description: '',
          websiteURL: formattedUrl,
          image: '',
          category: 'Website',
          status: 'live',
          hostingPlatform: cleanedPlatforms[0]?.name || 'Web',
          creationDate: today,
          lastUpdatedDate: today,
          notes: notes.trim(),
          otherPlatforms: cleanedPlatforms,
        });
      }

      setShowFormModal(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save website.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject) return;
    try {
      await deleteProject(deletingProject.id);
      setDeletingProject(null);
    } catch {
      pushToast('error', 'Failed to delete website.');
    }
  };

  return (
    <div className="space-y-6 pb-8 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5EAF1]">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#172033] tracking-tight">
            My Websites
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Save your website URLs and the Gmail accounts used for each platform in one clean place.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowBrandingModal(true)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 transition-colors cursor-pointer"
          >
            <Building2 className="h-4 w-4 text-[#2563EB]" />
            <span>PDF Info</span>
          </button>

          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                generateSimpleWebsitePdf(projects, settings, profile?.fullName);
                pushToast('success', 'Downloaded All Websites PDF.');
              }}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] hover:border-[#2563EB]/40 transition-colors cursor-pointer"
            >
              <FileDown className="h-4 w-4 text-[#2563EB]" />
              <span>Download All PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddWebsite}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Add Website</span>
          </button>
        </div>
      </div>

      {/* Search & Count Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by website name, URL, platform, or Gmail..."
            className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-white pl-10 pr-4 text-xs sm:text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <p className="text-xs text-[#64748B] shrink-0 tabular-nums">
          Showing <span className="font-semibold text-[#172033]">{filteredProjects.length}</span> of{' '}
          <span className="font-semibold text-[#172033]">{projects.length}</span> websites
        </p>
      </div>

      {/* Websites Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] mx-auto flex items-center justify-center">
            <Globe className="h-6 w-6" />
          </div>
          <h3 className="font-display text-base font-bold text-[#172033]">
            {searchQuery ? 'No matching websites found' : 'No websites saved yet'}
          </h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Add your website name, link, and the Gmail accounts used for Netlify, Google AI Studio, Firebase, GitHub, ChatGPT, and more.
          </p>
          {!searchQuery && (
            <button
              type="button"
              onClick={openAddWebsite}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Your First Website</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => {
            const platforms = extractProjectPlatforms(project);
            const cleanHref = project.websiteURL ? normalizeUrl(project.websiteURL) : '';

            return (
              <div
                key={project.id}
                className="rounded-2xl border border-[#E5EAF1] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#2563EB]/35 transition-colors min-w-0"
              >
                {/* Website Title & URL */}
                <div className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] border border-[#E5EAF1] flex items-center justify-center shrink-0 overflow-hidden">
                        {project.logoImage || project.image ? (
                          <img
                            src={project.logoImage || project.image}
                            alt={project.projectName}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Globe className="h-5 w-5 text-[#2563EB]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-[#172033] truncate">
                          {project.projectName}
                        </h3>
                        {cleanHref ? (
                          <a
                            href={cleanHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-mono text-[#2563EB] hover:underline block truncate"
                          >
                            {project.websiteURL}
                          </a>
                        ) : (
                          <p className="text-xs text-[#64748B]">No URL added</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeletingProject(project)}
                      className="p-2 rounded-lg text-[#64748B] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      aria-label={`Delete ${project.projectName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Platform Accounts List */}
                  <div className="pt-2 border-t border-[#E5EAF1] space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                      Platform Accounts ({platforms.length})
                    </p>

                    {platforms.length === 0 ? (
                      <p className="text-xs text-[#64748B] py-1">
                        No platform Gmail accounts added yet. Click Edit to add them.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#F1F5F9]">
                        {platforms.map((plat) => {
                          const copyId = `${project.id}_${plat.id}`;
                          return (
                            <div
                              key={plat.id}
                              className="py-1.5 flex items-center justify-between gap-2 text-xs min-w-0"
                            >
                              <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-1.5">
                                <span className="font-semibold text-[#172033]">
                                  {plat.platformName}
                                </span>
                                <span className="text-[#94A3B8]">—</span>
                                <span className="text-[#2563EB] font-mono break-all">
                                  {plat.email || 'Not set'}
                                </span>
                              </div>
                              {plat.email && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(plat.email, copyId, `${plat.platformName} email`)
                                  }
                                  className="p-1.5 rounded-lg text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] shrink-0 cursor-pointer"
                                  title={`Copy ${plat.platformName} email`}
                                >
                                  {copiedKey === copyId ? (
                                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {project.notes && (
                    <p className="text-xs text-[#64748B] pt-2 border-t border-[#F1F5F9] line-clamp-2">
                      {project.notes}
                    </p>
                  )}
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E5EAF1]">
                  {cleanHref ? (
                    <a
                      href={cleanHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Site</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F1F5F9] px-2.5 text-xs font-semibold text-[#94A3B8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>No URL</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!project.websiteURL}
                    onClick={() =>
                      handleCopy(project.websiteURL, `url_${project.id}`, 'Website URL')
                    }
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-2.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                  >
                    {copiedKey === `url_${project.id}` ? (
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
                    )}
                    <span>Copy URL</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      generateSimpleWebsitePdf([project], settings, profile?.fullName);
                      pushToast('success', `Downloaded PDF for ${project.projectName}.`);
                    }}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-2.5 text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditWebsite(project)}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-2.5 text-xs font-semibold text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* SIMPLE ADD / EDIT WEBSITE MODAL                                      */}
      {/* ==================================================================== */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-xl my-auto rounded-2xl bg-white border border-[#E5EAF1] shadow-xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1] shrink-0">
              <div>
                <h2 className="font-display text-base font-bold text-[#172033]">
                  {editingProject ? 'Edit Website' : 'Add Website'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Enter the website name, link, and platform Gmail accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveWebsite}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-5"
            >
              {/* 1. App / Website Name */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#172033]">
                  1. App / Website Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="e.g. RIKZEN SAFE"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              {/* 2. Website URL */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#172033]">
                  2. Website URL
                </label>
                <input
                  type="text"
                  maxLength={320}
                  placeholder="https://example.netlify.app"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              {/* 3. Simple Platform Accounts Section */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#172033]">
                    3. Platform Accounts (Platform Name &amp; Gmail)
                  </label>
                  <button
                    type="button"
                    onClick={() => addPlatformRow('')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Row</span>
                  </button>
                </div>

                {/* Quick-add common platform buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {PLATFORM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => addPlatformRow(preset)}
                      className="px-2.5 py-1 rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] text-[11px] font-semibold text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                {/* Dynamic Platform Rows */}
                <div className="space-y-2.5">
                  {platformRows.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-2">
                      Click a quick platform button above or &quot;Add Row&quot; to attach an account email.
                    </p>
                  ) : (
                    platformRows.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-1 sm:grid-cols-[1fr_1.3fr_auto] gap-2 items-center"
                      >
                        <input
                          type="text"
                          maxLength={80}
                          placeholder="Platform (e.g. Netlify)"
                          value={row.platformName}
                          onChange={(e) =>
                            updatePlatformRow(row.id, 'platformName', e.target.value)
                          }
                          className="min-h-[40px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
                          <input
                            type="text"
                            maxLength={160}
                            placeholder="account@gmail.com"
                            value={row.email}
                            onChange={(e) => updatePlatformRow(row.id, 'email', e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] pl-8 pr-3 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removePlatformRow(row.id)}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E5EAF1] text-[#64748B] hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                          aria-label="Remove platform row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 4. Optional Notes */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#172033]">
                  4. Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Any helpful reminder about this website..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 text-xs sm:text-sm text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#E5EAF1]">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProject ? 'Save Website' : 'Add Website'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingProject && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <div className="h-11 w-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Trash2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-[#172033]">
                Delete Website?
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <span className="font-semibold text-[#172033]">{deletingProject.projectName}</span>?
              </p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingProject(null)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="flex-1 min-h-[40px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {showBrandingModal && <CompanyBrandingModal onClose={() => setShowBrandingModal(false)} />}
    </div>
  );
};
