import React, { useState, useMemo } from 'react';
import {
  FolderGit2,
  Plus,
  Search,
  Globe,
  ExternalLink,
  Edit3,
  Trash2,
  KeyRound,
  ShieldCheck,
  X,
  Layers,
  CheckCircle2,
  Clock,
  Code,
  FileText,
  Sparkles,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import type { Project, ProjectAccount, ProjectStatus, PlatformType } from '../types';

interface ProjectsViewProps {
  // Can accept initial search or active drawer if needed
}

const PLATFORM_ICONS: Record<PlatformType, { label: string; icon: string }> = {
  google_aistudio: { label: 'Google AI Studio', icon: '✨' },
  chatgpt: { label: 'ChatGPT', icon: '🤖' },
  netlify: { label: 'Netlify', icon: '🌐' },
  firebase: { label: 'Firebase', icon: '🔥' },
  github: { label: 'GitHub', icon: '🐙' },
  godaddy: { label: 'GoDaddy', icon: '🏷️' },
  supabase: { label: 'Supabase', icon: '⚡' },
  google: { label: 'Google', icon: '🔍' },
  custom: { label: 'Custom Platform', icon: '🔗' },
};

const STATUS_CONFIG: Record<ProjectStatus, { label: string; bg: string; text: string }> = {
  live: { label: 'Live', bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  development: { label: 'Under Development', bg: 'bg-[#EFF6FF]', text: 'text-[#2563EB]' },
  paused: { label: 'Paused', bg: 'bg-amber-50', text: 'text-amber-700' },
  archived: { label: 'Archived', bg: 'bg-slate-100', text: 'text-slate-600' },
};

export const ProjectsView: React.FC<ProjectsViewProps> = () => {
  const {
    projects,
    projectAccounts,
    createProject,
    updateProject,
    deleteProject,
    createProjectAccount,
    updateProjectAccount,
    deleteProjectAccount,
  } = useSafe();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [activeProject, setActiveProject] = useState<Project | null>(null);

  // Modals state
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<ProjectAccount | null>(null);
  const [targetProjectId, setTargetProjectId] = useState<string>('');

  // Project Form State
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [websiteURL, setWebsiteURL] = useState('');
  const [projectImage, setProjectImage] = useState('');
  const [category, setCategory] = useState('Web App');
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>('development');
  const [hostingPlatform, setHostingPlatform] = useState('Netlify');
  const [projectNotes, setProjectNotes] = useState('');

  // Account Form State
  const [accountPlatform, setAccountPlatform] = useState<PlatformType>('google_aistudio');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountUsername, setAccountUsername] = useState('');
  const [platformURL, setPlatformURL] = useState('');
  const [projectURL, setProjectURL] = useState('');
  const [accountNotes, setAccountNotes] = useState('');

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesSearch =
        p.projectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.websiteURL.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.hostingPlatform.toLowerCase().includes(searchQuery.toLowerCase()) ||
        projectAccounts.some(
          (a) =>
            a.projectId === p.id &&
            (a.accountEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
              a.username.toLowerCase().includes(searchQuery.toLowerCase()))
        );

      const matchesStatus =
        selectedStatusFilter === 'all' || p.status === selectedStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projects, projectAccounts, searchQuery, selectedStatusFilter]);

  const stats = useMemo(() => {
    const total = projects.length;
    const live = projects.filter((p) => p.status === 'live').length;
    const dev = projects.filter((p) => p.status === 'development').length;
    return { total, live, dev };
  }, [projects]);

  const handleOpenNewProject = () => {
    setEditingProject(null);
    setProjectName('');
    setDescription('');
    setWebsiteURL('');
    setProjectImage('');
    setCategory('Web App');
    setProjectStatus('development');
    setHostingPlatform('Netlify');
    setProjectNotes('');
    setShowProjectModal(true);
  };

  const handleEditProject = (p: Project) => {
    setEditingProject(p);
    setProjectName(p.projectName);
    setDescription(p.description);
    setWebsiteURL(p.websiteURL);
    setProjectImage(p.image);
    setCategory(p.category);
    setProjectStatus(p.status);
    setHostingPlatform(p.hostingPlatform);
    setProjectNotes(p.notes);
    setShowProjectModal(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) return;

    if (editingProject) {
      await updateProject(editingProject.id, {
        projectName,
        description,
        websiteURL,
        image: projectImage,
        category,
        status: projectStatus,
        hostingPlatform,
        notes: projectNotes,
      });
      if (activeProject?.id === editingProject.id) {
        setActiveProject({
          ...editingProject,
          projectName,
          description,
          websiteURL,
          image: projectImage,
          category,
          status: projectStatus,
          hostingPlatform,
          notes: projectNotes,
        });
      }
    } else {
      await createProject({
        projectName,
        description,
        websiteURL,
        image: projectImage,
        category,
        status: projectStatus,
        hostingPlatform,
        notes: projectNotes,
      });
    }
    setShowProjectModal(false);
  };

  const handleOpenNewAccount = (projId: string) => {
    setTargetProjectId(projId);
    setEditingAccount(null);
    setAccountPlatform('google_aistudio');
    setAccountEmail('');
    setAccountUsername('');
    setPlatformURL('');
    setProjectURL('');
    setAccountNotes('');
    setShowAccountModal(true);
  };

  const handleEditAccount = (acc: ProjectAccount) => {
    setTargetProjectId(acc.projectId);
    setEditingAccount(acc);
    setAccountPlatform(acc.platform);
    setAccountEmail(acc.accountEmail);
    setAccountUsername(acc.username);
    setPlatformURL(acc.platformURL);
    setProjectURL(acc.projectURL);
    setAccountNotes(acc.notes);
    setShowAccountModal(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetProjectId) return;

    if (editingAccount) {
      await updateProjectAccount(editingAccount.id, {
        platform: accountPlatform,
        accountEmail,
        username: accountUsername,
        platformURL,
        projectURL,
        notes: accountNotes,
      });
    } else {
      await createProjectAccount({
        projectId: targetProjectId,
        platform: accountPlatform,
        accountEmail,
        username: accountUsername,
        platformURL,
        projectURL,
        notes: accountNotes,
      });
    }
    setShowAccountModal(false);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-[#E5EAF1] shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
              <FolderGit2 className="h-5 w-5" />
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#172033]">
              My Projects & Accounts
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#64748B]">
            Manage your websites, apps, repositories, and linked platform credentials in one secure vault.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenNewProject}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#1D4ED8] shadow-md shadow-blue-500/20 transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Project</span>
        </button>
      </div>

      {/* Stats Bar & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#E5EAF1] shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Total Projects</p>
            <p className="font-display text-2xl font-bold text-[#172033] mt-0.5">{stats.total}</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <Layers className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E5EAF1] shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Live Websites</p>
            <p className="font-display text-2xl font-bold text-[#16A34A] mt-0.5">{stats.live}</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E5EAF1] shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Under Development</p>
            <p className="font-display text-2xl font-bold text-[#2563EB] mt-0.5">{stats.dev}</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <Code className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search projects, websites, platforms, emails..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[46px] rounded-2xl bg-white border border-[#E5EAF1] pl-11 pr-4 text-xs sm:text-sm text-[#172033] placeholder-[#64748B] focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
          {['all', 'live', 'development', 'paused', 'archived'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setSelectedStatusFilter(status)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold capitalize whitespace-nowrap transition-colors cursor-pointer border ${
                selectedStatusFilter === status
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                  : 'bg-white text-[#64748B] border-[#E5EAF1] hover:text-[#172033]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E5EAF1] p-12 text-center space-y-4 shadow-sm">
          <div className="h-16 w-16 mx-auto rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <FolderGit2 className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-[#172033]">No Projects Found</h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              {searchQuery
                ? 'No projects match your search query.'
                : 'Start tracking your websites, apps, and accounts by adding your first project.'}
            </p>
          </div>
          {!searchQuery && (
            <button
              type="button"
              onClick={handleOpenNewProject}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Your First Project</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((proj) => {
            const accountsCount = projectAccounts.filter((a) => a.projectId === proj.id).length;
            const statusStyle = STATUS_CONFIG[proj.status] || STATUS_CONFIG.development;

            return (
              <div
                key={proj.id}
                onClick={() => setActiveProject(proj)}
                className="bg-white rounded-3xl border border-[#E5EAF1] p-6 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-12 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] flex items-center justify-center text-xl shrink-0 overflow-hidden">
                        {proj.image ? (
                          <img src={proj.image} alt={proj.projectName} className="w-full h-full object-cover" />
                        ) : (
                          <span>🚀</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-[#172033] truncate group-hover:text-[#2563EB] transition-colors">
                          {proj.projectName}
                        </h3>
                        <p className="text-[11px] font-semibold text-[#64748B]">{proj.category}</p>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${statusStyle.bg} ${statusStyle.text} shrink-0`}>
                      {statusStyle.label}
                    </span>
                  </div>

                  <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                    {proj.description || 'No description provided.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {proj.websiteURL && (
                      <a
                        href={proj.websiteURL.startsWith('http') ? proj.websiteURL : `https://${proj.websiteURL}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F7FA] hover:bg-[#EFF6FF] text-[11px] font-semibold text-[#2563EB] border border-[#E5EAF1] transition-colors"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span className="truncate max-w-[140px]">{proj.websiteURL.replace(/^https?:\/\//, '')}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {proj.hostingPlatform && (
                      <span className="px-2.5 py-1 rounded-xl bg-[#F5F7FA] text-[11px] font-semibold text-[#64748B] border border-[#E5EAF1]">
                        {proj.hostingPlatform}
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-5 mt-5 border-t border-[#E5EAF1] flex items-center justify-between text-xs text-[#64748B]">
                  <div className="flex items-center gap-1.5 font-medium">
                    <KeyRound className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>{accountsCount} Linked Account{accountsCount === 1 ? '' : 's'}</span>
                  </div>
                  <span className="text-[11px] text-[#64748B] group-hover:text-[#2563EB] font-semibold flex items-center gap-1">
                    View Details →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project Detail Drawer / Modal */}
      {activeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white sm:bg-[#172033]/40 sm:backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden animate-fade-up">
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#E5EAF1] flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] flex items-center justify-center text-xl shrink-0 overflow-hidden">
                  {activeProject.image ? (
                    <img src={activeProject.image} alt={activeProject.projectName} className="w-full h-full object-cover" />
                  ) : (
                    <span>🚀</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-[#172033] truncate">
                    {activeProject.projectName}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {activeProject.category} • Hosted on {activeProject.hostingPlatform || 'Custom'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleEditProject(activeProject)}
                  className="p-2.5 text-[#64748B] hover:text-[#2563EB] rounded-xl hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                  title="Edit Project"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Are you sure you want to delete this project and all its linked accounts?')) {
                      void deleteProject(activeProject.id);
                      setActiveProject(null);
                    }
                  }}
                  className="p-2.5 text-[#64748B] hover:text-[#DC2626] rounded-xl hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Delete Project"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveProject(null)}
                  className="p-2.5 text-[#64748B] hover:text-[#172033] rounded-xl hover:bg-[#F5F7FA] transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {/* Description & Website */}
              <div className="space-y-4">
                {activeProject.description && (
                  <p className="text-sm text-[#172033] leading-relaxed bg-[#F5F7FA] p-4 rounded-2xl border border-[#E5EAF1]">
                    {activeProject.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-3">
                  {activeProject.websiteURL && (
                    <a
                      href={activeProject.websiteURL.startsWith('http') ? activeProject.websiteURL : `https://${activeProject.websiteURL}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] shadow-sm transition-colors"
                    >
                      <Globe className="h-4 w-4" />
                      <span>Open Website</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* Linked Platform Accounts Section */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-[#2563EB]" />
                    <h3 className="font-display text-sm font-bold text-[#172033]">
                      Linked Platform Accounts
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenNewAccount(activeProject.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/20 text-xs font-semibold hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Link Account</span>
                  </button>
                </div>

                {projectAccounts.filter((a) => a.projectId === activeProject.id).length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] text-center space-y-2">
                    <p className="text-xs text-[#64748B]">No platform accounts linked to this project yet.</p>
                    <button
                      type="button"
                      onClick={() => handleOpenNewAccount(activeProject.id)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      + Link Google AI Studio, ChatGPT, Netlify, Firebase, etc.
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3">
                    {projectAccounts
                      .filter((a) => a.projectId === activeProject.id)
                      .map((acc) => {
                        const platInfo = PLATFORM_ICONS[acc.platform] || PLATFORM_ICONS.custom;
                        return (
                          <div
                            key={acc.id}
                            className="p-4 rounded-2xl bg-white border border-[#E5EAF1] shadow-sm space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <span className="text-xl">{platInfo.icon}</span>
                                <div>
                                  <h4 className="font-display text-sm font-bold text-[#172033]">
                                    {platInfo.label}
                                  </h4>
                                  {acc.accountEmail && (
                                    <p className="text-xs font-mono text-[#64748B]">{acc.accountEmail}</p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleEditAccount(acc)}
                                  className="p-1.5 text-[#64748B] hover:text-[#2563EB] rounded-lg hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                                  title="Edit Account"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteProjectAccount(acc.id)}
                                  className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Remove Account"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              {acc.username && (
                                <div className="p-2 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1]">
                                  <span className="text-[#64748B]">Username:</span>{' '}
                                  <span className="font-semibold text-[#172033]">{acc.username}</span>
                                </div>
                              )}
                              {acc.platformURL && (
                                <div className="p-2 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] truncate">
                                  <span className="text-[#64748B]">URL:</span>{' '}
                                  <a href={acc.platformURL} target="_blank" rel="noreferrer" className="text-[#2563EB] hover:underline truncate">
                                    {acc.platformURL}
                                  </a>
                                </div>
                              )}
                            </div>

                            {acc.notes && (
                              <p className="text-xs text-[#64748B] bg-[#F5F7FA] p-2.5 rounded-xl border border-[#E5EAF1]">
                                {acc.notes}
                              </p>
                            )}

                            </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Project Notes */}
              {activeProject.notes && (
                <div className="space-y-2 pt-2">
                  <h4 className="font-display text-xs font-bold text-[#64748B] uppercase tracking-wider">
                    Project Notes & Architecture
                  </h4>
                  <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] whitespace-pre-wrap leading-relaxed">
                    {activeProject.notes}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Project Modal */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white sm:bg-[#172033]/40 sm:backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden animate-fade-up">
            <div className="px-6 py-5 border-b border-[#E5EAF1] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#172033]">
                {editingProject ? 'Edit Project' : 'Add New Project'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="p-2 text-[#64748B] hover:text-[#172033] rounded-xl hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="p-6 space-y-4 overflow-y-auto max-h-[75vh]">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#172033]">Project Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. RIKZEN SAFE"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Category</label>
                  <input
                    type="text"
                    placeholder="e.g. Fintech, SaaS, AI App"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Status</label>
                  <select
                    value={projectStatus}
                    onChange={(e) => setProjectStatus(e.target.value as ProjectStatus)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="development">Under Development</option>
                    <option value="live">Live</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Website URL</label>
                  <input
                    type="text"
                    placeholder="https://example.com"
                    value={websiteURL}
                    onChange={(e) => setWebsiteURL(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Hosting Platform</label>
                  <input
                    type="text"
                    placeholder="e.g. Netlify, Firebase, Vercel"
                    value={hostingPlatform}
                    onChange={(e) => setHostingPlatform(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#172033]">Project Logo / Image URL</label>
                <input
                  type="text"
                  placeholder="https://... or data URL"
                  value={projectImage}
                  onChange={(e) => setProjectImage(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#172033]">Description</label>
                <textarea
                  rows={2}
                  placeholder="Short project summary..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#172033]">Architecture & Development Notes</label>
                <textarea
                  rows={3}
                  placeholder="Tech stack, deployment notes, or GitHub links..."
                  value={projectNotes}
                  onChange={(e) => setProjectNotes(e.target.value)}
                  className="w-full rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowProjectModal(false)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F5F7FA] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] shadow-md cursor-pointer"
                >
                  {editingProject ? 'Update Project' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Platform Account Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white sm:bg-[#172033]/40 sm:backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl flex flex-col overflow-hidden animate-fade-up">
            <div className="px-6 py-5 border-b border-[#E5EAF1] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#172033]">
                {editingAccount ? 'Edit Linked Account' : 'Link Platform Account'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="p-2 text-[#64748B] hover:text-[#172033] rounded-xl hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="p-6 space-y-4 overflow-y-auto max-h-[75vh]">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#172033]">Platform Template</label>
                <select
                  value={accountPlatform}
                  onChange={(e) => setAccountPlatform(e.target.value as PlatformType)}
                  className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                >
                  {Object.entries(PLATFORM_ICONS).map(([key, val]) => (
                    <option key={key} value={key}>
                      {val.icon} {val.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Login Email</label>
                  <input
                    type="email"
                    placeholder="account@gmail.com"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Username / Handle</label>
                  <input
                    type="text"
                    placeholder="e.g. username"
                    value={accountUsername}
                    onChange={(e) => setAccountUsername(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Platform URL / Console</label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={platformURL}
                    onChange={(e) => setPlatformURL(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#172033]">Project / Site URL</label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={projectURL}
                    onChange={(e) => setProjectURL(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>



              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#172033]">Account Notes</label>
                <textarea
                  rows={2}
                  placeholder="API references, deployment notes, or prompt details..."
                  value={accountNotes}
                  onChange={(e) => setAccountNotes(e.target.value)}
                  className="w-full rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3 text-xs sm:text-sm text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F5F7FA] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] shadow-md cursor-pointer"
                >
                  {editingAccount ? 'Update Account' : 'Link Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
