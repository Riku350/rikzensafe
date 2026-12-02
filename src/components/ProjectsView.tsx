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
  Copy,
  Download,
  Printer,
  Archive,
  RotateCcw,
  CopyPlus,
  ChevronDown,
  ChevronUp,
  Check,
  Building2,
  Terminal,
  Database,
  GitBranch,
  Lock
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import type { Project, ProjectStatus, NetlifyDetails, AiStudioDetails, ChatGptDetails, FirebaseProjectDetails, GithubDetails, AdminLoginDetails, OtherPlatformEntry } from '../types';

export const ProjectsView: React.FC = () => {
  const {
    projects,
    settings,
    createProject,
    updateProject,
    deleteProject,
    pushToast,
  } = useSafe();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('active'); // 'active', 'live', 'development', 'archived', 'all'
  const [activeProject, setActiveProject] = useState<Project | null>(null);

  // Delete confirmation modal state
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  // Add / Edit Modal State (Multi-step / Multi-section)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [activeFormTab, setActiveFormTab] = useState<'basic' | 'netlify' | 'aistudio' | 'chatgpt' | 'firebase' | 'github' | 'admin' | 'others'>('basic');

  // PDF / Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [projectForExport, setProjectForExport] = useState<Project | null>(null);
  const [includeNetlify, setIncludeNetlify] = useState(true);
  const [includeAiStudio, setIncludeAiStudio] = useState(true);
  const [includeChatGpt, setIncludeChatGpt] = useState(true);
  const [includeFirebase, setIncludeFirebase] = useState(true);
  const [includeGithub, setIncludeGithub] = useState(true);
  const [includeAdmin, setIncludeAdmin] = useState(true);
  const [includeOthers, setIncludeOthers] = useState(true);

  // Form Fields
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [websiteURL, setWebsiteURL] = useState('');
  const [image, setImage] = useState('');
  const [category, setCategory] = useState('Web App');
  const [status, setStatus] = useState<ProjectStatus>('development');
  const [hostingPlatform, setHostingPlatform] = useState('Netlify');
  const [notes, setNotes] = useState('');

  // Netlify Form
  const [netlify, setNetlify] = useState<NetlifyDetails>({
    accountEmail: '', loginEmail: '', siteName: '', siteUrl: '', dashboardUrl: '', projectId: '', notes: ''
  });

  // AI Studio Form
  const [aiStudio, setAiStudio] = useState<AiStudioDetails>({
    accountEmail: '', loginEmail: '', projectName: '', projectLink: '', modelUsed: 'Gemini 2.5 Flash', notes: ''
  });

  // ChatGPT Form
  const [chatgpt, setChatgpt] = useState<ChatGptDetails>({
    accountEmail: '', loginEmail: '', modelUsed: 'GPT-4o', projectName: '', projectLink: '', promptsUsed: '', notes: ''
  });

  // Firebase Form
  const [firebase, setFirebase] = useState<FirebaseProjectDetails>({
    accountEmail: '', loginEmail: '', projectName: '', projectId: '', consoleLink: '', databaseType: 'Firestore', storageInfo: '', notes: ''
  });

  // GitHub Form
  const [github, setGithub] = useState<GithubDetails>({
    accountEmail: '', username: '', repoName: '', repoUrl: '', projectLink: '', notes: ''
  });

  // Admin Login Form
  const [adminLogin, setAdminLogin] = useState<AdminLoginDetails>({
    loginUrl: '', loginEmail: '', username: '', notes: ''
  });

  // Other Platforms
  const [otherPlatforms, setOtherPlatforms] = useState<OtherPlatformEntry[]>([]);

  const handleOpenAdd = () => {
    setEditingProject(null);
    setProjectName('');
    setDescription('');
    setWebsiteURL('');
    setImage('');
    setCategory('Web App');
    setStatus('development');
    setHostingPlatform('Netlify');
    setNotes('');
    setNetlify({ accountEmail: '', loginEmail: '', siteName: '', siteUrl: '', dashboardUrl: '', projectId: '', notes: '' });
    setAiStudio({ accountEmail: '', loginEmail: '', projectName: '', projectLink: '', modelUsed: 'Gemini 2.5 Flash', notes: '' });
    setChatgpt({ accountEmail: '', loginEmail: '', modelUsed: 'GPT-4o', projectName: '', projectLink: '', promptsUsed: '', notes: '' });
    setFirebase({ accountEmail: '', loginEmail: '', projectName: '', projectId: '', consoleLink: '', databaseType: 'Firestore', storageInfo: '', notes: '' });
    setGithub({ accountEmail: '', username: '', repoName: '', repoUrl: '', projectLink: '', notes: '' });
    setAdminLogin({ loginUrl: '', loginEmail: '', username: '', notes: '' });
    setOtherPlatforms([]);
    setActiveFormTab('basic');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: Project) => {
    setEditingProject(p);
    setProjectName(p.projectName);
    setDescription(p.description);
    setWebsiteURL(p.websiteURL);
    setImage(p.image);
    setCategory(p.category);
    setStatus(p.status);
    setHostingPlatform(p.hostingPlatform);
    setNotes(p.notes);
    setNetlify(p.netlify || { accountEmail: '', loginEmail: '', siteName: '', siteUrl: '', dashboardUrl: '', projectId: '', notes: '' });
    setAiStudio(p.aiStudio || { accountEmail: '', loginEmail: '', projectName: '', projectLink: '', modelUsed: 'Gemini 2.5 Flash', notes: '' });
    setChatgpt(p.chatgpt || { accountEmail: '', loginEmail: '', modelUsed: 'GPT-4o', projectName: '', projectLink: '', promptsUsed: '', notes: '' });
    setFirebase(p.firebase || { accountEmail: '', loginEmail: '', projectName: '', projectId: '', consoleLink: '', databaseType: 'Firestore', storageInfo: '', notes: '' });
    setGithub(p.github || { accountEmail: '', username: '', repoName: '', repoUrl: '', projectLink: '', notes: '' });
    setAdminLogin(p.adminLogin || { loginUrl: '', loginEmail: '', username: '', notes: '' });
    setOtherPlatforms(p.otherPlatforms || []);
    setActiveFormTab('basic');
    setIsModalOpen(true);
  };

  const handleDuplicateProject = async (p: Project) => {
    try {
      await createProject({
        projectName: `${p.projectName} (Copy)`,
        description: p.description,
        websiteURL: p.websiteURL,
        image: p.image,
        category: p.category,
        status: 'development',
        hostingPlatform: p.hostingPlatform,
        notes: p.notes,
        netlify: p.netlify,
        aiStudio: p.aiStudio,
        chatgpt: p.chatgpt,
        firebase: p.firebase,
        github: p.github,
        adminLogin: p.adminLogin,
        otherPlatforms: p.otherPlatforms,
      });
      pushToast('success', 'Project duplicated successfully.');
    } catch (err) {
      console.error('Failed to duplicate project:', err);
    }
  };

  const handleToggleArchive = async (p: Project) => {
    const newStatus: ProjectStatus = p.status === 'archived' ? 'development' : 'archived';
    await updateProject(p.id, { status: newStatus });
    pushToast('info', newStatus === 'archived' ? 'Project archived.' : 'Project restored.');
    if (activeProject?.id === p.id) {
      setActiveProject({ ...p, status: newStatus });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) return;

    try {
      const payload = {
        projectName: projectName.trim(),
        description: description.trim(),
        websiteURL: websiteURL.trim(),
        image,
        category,
        status,
        hostingPlatform,
        notes: notes.trim(),
        netlify,
        aiStudio,
        chatgpt,
        firebase,
        github,
        adminLogin,
        otherPlatforms,
      };

      if (editingProject) {
        await updateProject(editingProject.id, payload);
        if (activeProject?.id === editingProject.id) {
          setActiveProject({ ...editingProject, ...payload });
        }
      } else {
        await createProject(payload);
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Failed to save project:', err);
    }
  };

  // Add Other Platform item
  const handleAddOtherPlatform = () => {
    setOtherPlatforms((prev) => [
      ...prev,
      { id: Math.random().toString(36).substring(2, 9), name: '', url: '', accountEmail: '', loginEmail: '', username: '', projectId: '', notes: '' }
    ]);
  };

  const handleRemoveOtherPlatform = (id: string) => {
    setOtherPlatforms((prev) => prev.filter((o) => o.id !== id));
  };

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        p.projectName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.websiteURL.toLowerCase().includes(q) ||
        (p.netlify?.accountEmail || '').toLowerCase().includes(q) ||
        (p.aiStudio?.accountEmail || '').toLowerCase().includes(q) ||
        (p.chatgpt?.accountEmail || '').toLowerCase().includes(q) ||
        (p.firebase?.accountEmail || '').toLowerCase().includes(q) ||
        (p.github?.accountEmail || '').toLowerCase().includes(q) ||
        (p.github?.username || '').toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (statusFilter === 'active') return p.status !== 'archived';
      if (statusFilter === 'archived') return p.status === 'archived';
      if (statusFilter === 'live') return p.status === 'live';
      if (statusFilter === 'development') return p.status === 'development';
      return true; // 'all'
    });
  }, [projects, searchQuery, statusFilter]);

  // Connected platforms count helper
  const getConnectedPlatformsCount = (p: Project) => {
    let count = 0;
    if (p.netlify?.siteName || p.netlify?.accountEmail) count++;
    if (p.aiStudio?.projectName || p.aiStudio?.accountEmail) count++;
    if (p.chatgpt?.projectName || p.chatgpt?.accountEmail) count++;
    if (p.firebase?.projectId || p.firebase?.accountEmail) count++;
    if (p.github?.repoName || p.github?.accountEmail) count++;
    if (p.adminLogin?.loginUrl) count++;
    if (p.otherPlatforms && p.otherPlatforms.length > 0) count += p.otherPlatforms.length;
    return count;
  };

  // JSON Export
  const handleDownloadJson = (p?: Project) => {
    const data = p ? [p] : projects;
    const jsonStr = JSON.stringify({ app: 'RIKZEN SAFE WORLD', exportedAt: new Date().toISOString(), projects: data }, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = p ? `${p.projectName.toLowerCase().replace(/\s+/g, '_')}_backup.json` : 'rikzen_safe_all_projects_backup.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Project JSON backup downloaded.');
  };

  // Print / PDF Report
  const handlePrintReport = (p?: Project) => {
    setProjectForExport(p || null);
    setIsExportModalOpen(true);
  };

  const executePrintOrPdf = () => {
    window.print();
    setIsExportModalOpen(false);
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-up">
      {/* Top Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-[-20px] bottom-[-20px] opacity-10 pointer-events-none">
          <FolderGit2 className="h-64 w-64 text-white" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C5A34A]" />
              <span>Advanced Website & Project Manager</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              My Websites & Platform Vault
            </h1>
            <p className="text-sm text-blue-100 max-w-xl">
              Securely store website links, Netlify hosting, AI Studio, ChatGPT, Firebase, GitHub and Admin credentials with instant PDF reports.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => handleDownloadJson()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 backdrop-blur-md cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Export All JSON</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-6 rounded-2xl bg-white text-[#2563EB] hover:bg-blue-50 font-bold text-sm shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              <Plus className="h-5 w-5" />
              <span>Add New Website</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white border border-[#E5EAF1] p-4 rounded-2xl shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search by project name, URL, Netlify/AI Studio/Firebase Gmail or GitHub repo..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'active'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Active
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('live')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'live'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Live
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('development')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'development'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Development
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('archived')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'archived'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Archived
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              statusFilter === 'all'
                ? 'bg-[#172033] text-white shadow-sm'
                : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-12 text-center space-y-3 shadow-sm">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <FolderGit2 className="h-7 w-7" />
          </div>
          <h3 className="font-display text-base font-bold text-[#172033]">No Website Projects Found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {searchQuery
              ? 'No projects match your search criteria.'
              : 'Add your first website project to store Netlify, AI Studio, ChatGPT, Firebase, GitHub and login accounts.'}
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer shadow-md mt-2"
          >
            <Plus className="h-4 w-4" />
            <span>Add New Website</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((p) => {
            const platformCount = getConnectedPlatformsCount(p);
            return (
              <div
                key={p.id}
                className="rounded-3xl bg-white border border-[#E5EAF1] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4 group"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] border border-[#2563EB]/30 overflow-hidden flex items-center justify-center shrink-0">
                        {p.image ? (
                          <img src={p.image} alt={p.projectName} className="h-full w-full object-cover" />
                        ) : (
                          <Globe className="h-6 w-6 text-[#2563EB]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-[#172033] truncate group-hover:text-[#2563EB] transition-colors">
                          {p.projectName}
                        </h3>
                        <p className="text-[11px] text-[#64748B] truncate">{p.category || 'Web App'}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 ${
                        p.status === 'live'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.status === 'development'
                          ? 'bg-blue-100 text-blue-800'
                          : p.status === 'paused'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {p.status.toUpperCase()}
                    </span>
                  </div>

                  {p.description && (
                    <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                      {p.description}
                    </p>
                  )}

                  {p.websiteURL && (
                    <a
                      href={p.websiteURL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline truncate max-w-full"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{p.websiteURL}</span>
                    </a>
                  )}

                  <div className="flex items-center gap-2 pt-1 text-[11px] text-[#64748B]">
                    <Layers className="h-3.5 w-3.5 text-[#C5A34A]" />
                    <span>{platformCount} connected platforms</span>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#E5EAF1]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveProject(p)}
                      className="flex-1 min-h-[38px] rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>View Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintReport(p)}
                      aria-label="Generate PDF / Print"
                      className="p-2.5 rounded-xl bg-[#F5F7FA] text-[#64748B] hover:text-[#2563EB] hover:bg-white border border-[#E5EAF1] cursor-pointer"
                      title="Download PDF Report"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(p)}
                      className="text-[11px] font-semibold text-[#64748B] hover:text-[#2563EB] p-1 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicateProject(p)}
                      className="text-[11px] font-semibold text-[#64748B] hover:text-[#2563EB] p-1 cursor-pointer"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive(p)}
                      className="text-[11px] font-semibold text-[#64748B] hover:text-amber-700 p-1 cursor-pointer"
                    >
                      {p.status === 'archived' ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectToDelete(p)}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Complete Project Details Modal / Drawer View */}
      {activeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl border border-[#E5EAF1] p-6 sm:p-8 space-y-6 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] border border-[#2563EB]/30 overflow-hidden flex items-center justify-center">
                  {activeProject.image ? (
                    <img src={activeProject.image} alt={activeProject.projectName} className="h-full w-full object-cover" />
                  ) : (
                    <Globe className="h-6 w-6 text-[#2563EB]" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#172033]">
                    {activeProject.projectName}
                  </h2>
                  <p className="text-xs text-[#64748B]">Category: {activeProject.category || 'Web App'}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintReport(activeProject)}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer shadow-sm"
                >
                  <Download className="h-4 w-4" />
                  <span>Download PDF Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveProject(null)}
                  className="p-2 rounded-xl text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="space-y-6">
              {/* Section 1: Basic Info */}
              <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#2563EB]" />
                  <span>1. Website Information</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[#64748B]">Website URL:</span>
                    {activeProject.websiteURL ? (
                      <a href={activeProject.websiteURL} target="_blank" rel="noopener noreferrer" className="block font-semibold text-[#2563EB] hover:underline truncate">
                        {activeProject.websiteURL}
                      </a>
                    ) : (
                      <p className="font-semibold text-[#172033]">Not specified</p>
                    )}
                  </div>
                  <div>
                    <span className="text-[#64748B]">Status:</span>
                    <p className="font-semibold text-[#172033] uppercase">{activeProject.status}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#64748B]">Description:</span>
                    <p className="font-semibold text-[#172033]">{activeProject.description || 'No description provided.'}</p>
                  </div>
                </div>
              </div>

              {/* Section 2: Netlify Details */}
              {activeProject.netlify && (activeProject.netlify.siteName || activeProject.netlify.accountEmail) && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <Globe className="h-4 w-4 text-cyan-600" />
                    <span>2. Netlify Hosting Details</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div><span className="text-[#64748B]">Netlify Account Gmail:</span> <p className="font-semibold text-[#172033]">{activeProject.netlify.accountEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Login Email:</span> <p className="font-semibold text-[#172033]">{activeProject.netlify.loginEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Site Name:</span> <p className="font-semibold text-[#172033]">{activeProject.netlify.siteName || '-'}</p></div>
                    <div><span className="text-[#64748B]">Site URL:</span> <p className="font-semibold text-[#2563EB]">{activeProject.netlify.siteUrl || '-'}</p></div>
                    <div><span className="text-[#64748B]">Dashboard URL:</span> <p className="font-semibold text-[#2563EB]">{activeProject.netlify.dashboardUrl || '-'}</p></div>
                    <div><span className="text-[#64748B]">Project ID:</span> <p className="font-semibold text-[#172033] font-mono">{activeProject.netlify.projectId || '-'}</p></div>
                  </div>
                </div>
              )}

              {/* Section 3: AI Studio Details */}
              {activeProject.aiStudio && (activeProject.aiStudio.projectName || activeProject.aiStudio.accountEmail) && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#2563EB]" />
                    <span>3. Google AI Studio Details</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div><span className="text-[#64748B]">AI Studio Gmail:</span> <p className="font-semibold text-[#172033]">{activeProject.aiStudio.accountEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Project Name:</span> <p className="font-semibold text-[#172033]">{activeProject.aiStudio.projectName || '-'}</p></div>
                    <div><span className="text-[#64748B]">AI Model Used:</span> <p className="font-semibold text-[#2563EB]">{activeProject.aiStudio.modelUsed || '-'}</p></div>
                    <div><span className="text-[#64748B]">Project Link:</span> <p className="font-semibold text-[#2563EB]">{activeProject.aiStudio.projectLink || '-'}</p></div>
                  </div>
                </div>
              )}

              {/* Section 4: ChatGPT Details */}
              {activeProject.chatgpt && (activeProject.chatgpt.projectName || activeProject.chatgpt.accountEmail) && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-emerald-600" />
                    <span>4. ChatGPT Details</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div><span className="text-[#64748B]">ChatGPT Gmail:</span> <p className="font-semibold text-[#172033]">{activeProject.chatgpt.accountEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Model Used:</span> <p className="font-semibold text-[#172033]">{activeProject.chatgpt.modelUsed || '-'}</p></div>
                    <div><span className="text-[#64748B]">Project Name:</span> <p className="font-semibold text-[#172033]">{activeProject.chatgpt.projectName || '-'}</p></div>
                    <div className="sm:col-span-2"><span className="text-[#64748B]">Prompts Used:</span> <p className="font-semibold text-[#172033] whitespace-pre-wrap">{activeProject.chatgpt.promptsUsed || '-'}</p></div>
                  </div>
                </div>
              )}

              {/* Section 5: Firebase Details */}
              {activeProject.firebase && (activeProject.firebase.projectId || activeProject.firebase.accountEmail) && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <Database className="h-4 w-4 text-amber-600" />
                    <span>5. Firebase Database Details</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div><span className="text-[#64748B]">Firebase Gmail:</span> <p className="font-semibold text-[#172033]">{activeProject.firebase.accountEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Project ID:</span> <p className="font-semibold text-[#172033] font-mono">{activeProject.firebase.projectId || '-'}</p></div>
                    <div><span className="text-[#64748B]">Database Type:</span> <p className="font-semibold text-[#172033]">{activeProject.firebase.databaseType || '-'}</p></div>
                    <div><span className="text-[#64748B]">Storage Info:</span> <p className="font-semibold text-[#172033]">{activeProject.firebase.storageInfo || '-'}</p></div>
                  </div>
                </div>
              )}

              {/* Section 6: GitHub Details */}
              {activeProject.github && (activeProject.github.repoName || activeProject.github.accountEmail) && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-purple-600" />
                    <span>6. GitHub Repository Details</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div><span className="text-[#64748B]">GitHub Gmail:</span> <p className="font-semibold text-[#172033]">{activeProject.github.accountEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Username:</span> <p className="font-semibold text-[#172033]">{activeProject.github.username || '-'}</p></div>
                    <div><span className="text-[#64748B]">Repository Name:</span> <p className="font-semibold text-[#172033]">{activeProject.github.repoName || '-'}</p></div>
                    <div><span className="text-[#64748B]">Repository URL:</span> <p className="font-semibold text-[#2563EB]">{activeProject.github.repoUrl || '-'}</p></div>
                  </div>
                </div>
              )}

              {/* Section 7: Admin Login */}
              {activeProject.adminLogin && activeProject.adminLogin.loginUrl && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-rose-600" />
                    <span>7. Website Admin Login Information</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div><span className="text-[#64748B]">Admin Login URL:</span> <p className="font-semibold text-[#2563EB]">{activeProject.adminLogin.loginUrl || '-'}</p></div>
                    <div><span className="text-[#64748B]">Login Gmail:</span> <p className="font-semibold text-[#172033]">{activeProject.adminLogin.loginEmail || '-'}</p></div>
                    <div><span className="text-[#64748B]">Username:</span> <p className="font-semibold text-[#172033]">{activeProject.adminLogin.username || '-'}</p></div>
                  </div>
                </div>
              )}

              {/* Section 8: Other Platforms */}
              {activeProject.otherPlatforms && activeProject.otherPlatforms.length > 0 && (
                <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#172033] flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#C5A34A]" />
                    <span>8. Additional Platforms</span>
                  </h3>
                  <div className="space-y-3">
                    {activeProject.otherPlatforms.map((op, idx) => (
                      <div key={op.id || idx} className="p-3 bg-white rounded-xl border border-[#E5EAF1] text-xs space-y-1">
                        <div className="font-bold text-[#172033]">{op.name || 'Platform'}</div>
                        <div className="grid grid-cols-2 gap-2 text-[#64748B]">
                          <div>URL: <span className="text-[#2563EB]">{op.url || '-'}</span></div>
                          <div>Gmail: <span className="text-[#172033]">{op.accountEmail || '-'}</span></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeProject.notes && (
                <div className="rounded-2xl bg-white border border-[#E5EAF1] p-5 space-y-2">
                  <h3 className="font-display text-sm font-bold text-[#172033]">Project Notes</h3>
                  <p className="text-xs text-[#64748B] whitespace-pre-wrap">{activeProject.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Multi-Section Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-3xl rounded-3xl bg-white shadow-2xl border border-[#E5EAF1] p-6 sm:p-8 space-y-6 animate-scale-up max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-4">
              <h2 className="font-display text-lg font-bold text-[#172033]">
                {editingProject ? 'Edit Website Project' : 'Add New Website & Platform Project'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E5EAF1]">
              {(['basic', 'netlify', 'aistudio', 'chatgpt', 'firebase', 'github', 'admin', 'others'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFormTab(tab)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
                    activeFormTab === tab
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'bg-[#F5F7FA] text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  {tab === 'basic' ? '1. Basic Info' : tab === 'aistudio' ? 'AI Studio' : tab}
                </button>
              ))}
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {activeFormTab === 'basic' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Project / Website Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rikzen Safe World"
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Website URL</label>
                      <input
                        type="url"
                        placeholder="https://example.netlify.app"
                        value={websiteURL}
                        onChange={(e) => setWebsiteURL(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      >
                        <option value="development">Development</option>
                        <option value="live">Live</option>
                        <option value="paused">Paused</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Logo / Preview Image URL (optional)</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#172033]">Description</label>
                    <textarea
                      rows={3}
                      placeholder="Brief overview of the project..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full p-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                </div>
              )}

              {activeFormTab === 'netlify' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Netlify Account Gmail</label>
                      <input
                        type="email"
                        placeholder="email@gmail.com"
                        value={netlify.accountEmail}
                        onChange={(e) => setNetlify({ ...netlify, accountEmail: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Netlify Login Email</label>
                      <input
                        type="email"
                        placeholder="login@gmail.com"
                        value={netlify.loginEmail}
                        onChange={(e) => setNetlify({ ...netlify, loginEmail: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Netlify Site Name</label>
                      <input
                        type="text"
                        placeholder="my-site-123"
                        value={netlify.siteName}
                        onChange={(e) => setNetlify({ ...netlify, siteName: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Netlify Site URL</label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={netlify.siteUrl}
                        onChange={(e) => setNetlify({ ...netlify, siteUrl: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeFormTab === 'aistudio' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Google AI Studio Gmail</label>
                      <input
                        type="email"
                        placeholder="email@gmail.com"
                        value={aiStudio.accountEmail}
                        onChange={(e) => setAiStudio({ ...aiStudio, accountEmail: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">AI Model Used</label>
                      <input
                        type="text"
                        placeholder="Gemini 2.5 Flash"
                        value={aiStudio.modelUsed}
                        onChange={(e) => setAiStudio({ ...aiStudio, modelUsed: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeFormTab === 'chatgpt' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">ChatGPT Account Gmail</label>
                      <input
                        type="email"
                        placeholder="email@gmail.com"
                        value={chatgpt.accountEmail}
                        onChange={(e) => setChatgpt({ ...chatgpt, accountEmail: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Model Used</label>
                      <input
                        type="text"
                        placeholder="GPT-4o"
                        value={chatgpt.modelUsed}
                        onChange={(e) => setChatgpt({ ...chatgpt, modelUsed: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeFormTab === 'firebase' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Firebase Account Gmail</label>
                      <input
                        type="email"
                        placeholder="email@gmail.com"
                        value={firebase.accountEmail}
                        onChange={(e) => setFirebase({ ...firebase, accountEmail: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Firebase Project ID</label>
                      <input
                        type="text"
                        placeholder="ai-studio-xxx"
                        value={firebase.projectId}
                        onChange={(e) => setFirebase({ ...firebase, projectId: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] font-mono focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeFormTab === 'github' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">GitHub Account Email</label>
                      <input
                        type="email"
                        placeholder="email@gmail.com"
                        value={github.accountEmail}
                        onChange={(e) => setGithub({ ...github, accountEmail: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">GitHub Username</label>
                      <input
                        type="text"
                        placeholder="username"
                        value={github.username}
                        onChange={(e) => setGithub({ ...github, username: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeFormTab === 'admin' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Admin Login URL</label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={adminLogin.loginUrl}
                        onChange={(e) => setAdminLogin({ ...adminLogin, loginUrl: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#172033]">Admin Username / Email</label>
                      <input
                        type="text"
                        placeholder="admin"
                        value={adminLogin.username}
                        onChange={(e) => setAdminLogin({ ...adminLogin, username: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeFormTab === 'others' && (
                <div className="space-y-4 animate-fade-up">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172033]">Additional Platforms</span>
                    <button
                      type="button"
                      onClick={handleAddOtherPlatform}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold hover:bg-blue-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Platform</span>
                    </button>
                  </div>
                  <div className="space-y-3 max-h-64 overflow-y-auto">
                    {otherPlatforms.map((op, index) => (
                      <div key={op.id} className="p-4 bg-[#F5F7FA] rounded-2xl border border-[#E5EAF1] space-y-3 relative">
                        <button
                          type="button"
                          onClick={() => handleRemoveOtherPlatform(op.id)}
                          className="absolute right-3 top-3 text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            placeholder="Platform Name (e.g. Supabase)"
                            value={op.name}
                            onChange={(e) => {
                              const updated = [...otherPlatforms];
                              updated[index].name = e.target.value;
                              setOtherPlatforms(updated);
                            }}
                            className="min-h-[38px] px-3 rounded-xl bg-white border border-[#E5EAF1] text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Platform URL"
                            value={op.url}
                            onChange={(e) => {
                              const updated = [...otherPlatforms];
                              updated[index].url = e.target.value;
                              setOtherPlatforms(updated);
                            }}
                            className="min-h-[38px] px-3 rounded-xl bg-white border border-[#E5EAF1] text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-4 border-t border-[#E5EAF1]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shadow-md"
                >
                  {editingProject ? 'Update Website Project' : 'Save Website Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-[#E5EAF1] p-6 space-y-5 text-center animate-scale-up">
            <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
              <Trash2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#172033]">Confirm Permanent Deletion</h3>
              <p className="text-xs text-[#64748B] mt-1">
                Are you sure you want to delete <span className="font-semibold text-[#172033]">{projectToDelete.projectName}</span>? This action cannot be undone.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteProject(projectToDelete.id);
                  setProjectToDelete(null);
                  pushToast('info', 'Project deleted permanently.');
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer shadow-md"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF Export Preview Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-[#E5EAF1] p-6 sm:p-7 space-y-6 animate-scale-up text-center">
            <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <Printer className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#172033]">
                {projectForExport ? `Generate PDF for ${projectForExport.projectName}` : 'Generate PDF for All Websites'}
              </h3>
              <p className="text-xs text-[#64748B] mt-1">
                Professional RIKZEN SAFE report ready for print or saving as PDF.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] text-left text-xs space-y-2">
              <div className="font-semibold text-[#172033]">Report Inclusion Options:</div>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeNetlify} onChange={(e) => setIncludeNetlify(e.target.checked)} /> Netlify Hosting Info</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeAiStudio} onChange={(e) => setIncludeAiStudio(e.target.checked)} /> Google AI Studio Info</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeChatGpt} onChange={(e) => setIncludeChatGpt(e.target.checked)} /> ChatGPT Info</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeFirebase} onChange={(e) => setIncludeFirebase(e.target.checked)} /> Firebase Info</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeGithub} onChange={(e) => setIncludeGithub(e.target.checked)} /> GitHub Info</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeAdmin} onChange={(e) => setIncludeAdmin(e.target.checked)} /> Website Admin Login</label>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="flex-1 min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executePrintOrPdf}
                className="flex-1 min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shadow-md flex items-center justify-center gap-2"
              >
                <Printer className="h-4 w-4" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
