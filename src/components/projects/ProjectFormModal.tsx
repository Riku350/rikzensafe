import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Database,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSafe } from '../../context/SafeContext';
import { compressImageToDataUrl } from '../../lib/imageUtils';
import type {
  AdminLoginDetails,
  AiStudioDetails,
  ChatGptDetails,
  FirebaseProjectDetails,
  GithubDetails,
  NetlifyDetails,
  OtherPlatformEntry,
  Project,
  ProjectStatus,
} from '../../types';

export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface ProjectFormModalProps {
  editingProject: Project | null;
  initialStep?: WizardStep;
  onClose: () => void;
  onSaved: (projectId: string) => void;
  onOpenVaultForLink: (opts: {
    projectId?: string;
    projectName: string;
    loginEmail: string;
    username: string;
    url: string;
    onSelect: (entryId: string, label: string) => void;
  }) => void;
}

const STEPS: Array<{ step: WizardStep; short: string; title: string }> = [
  { step: 1, short: '1. Website', title: 'Website Details' },
  { step: 2, short: '2. Hosting', title: 'Hosting Details (Netlify)' },
  { step: 3, short: '3. AI Dev', title: 'AI Development Details' },
  { step: 4, short: '4. Database', title: 'Database Details (Firebase)' },
  { step: 5, short: '5. Repo', title: 'Repository Details (GitHub)' },
  { step: 6, short: '6. Login', title: 'Login & Other Platforms' },
  { step: 7, short: '7. Review', title: 'Review and Save' },
];

const EMPTY_NETLIFY: NetlifyDetails = {
  accountEmail: '',
  loginEmail: '',
  siteName: '',
  siteUrl: '',
  dashboardUrl: '',
  projectId: '',
  notes: '',
};

const EMPTY_AISTUDIO: AiStudioDetails = {
  accountEmail: '',
  loginEmail: '',
  projectName: '',
  projectLink: '',
  modelUsed: '',
  notes: '',
};

const EMPTY_CHATGPT: ChatGptDetails = {
  accountEmail: '',
  loginEmail: '',
  modelUsed: '',
  projectName: '',
  projectLink: '',
  promptsUsed: '',
  notes: '',
};

const EMPTY_FIREBASE: FirebaseProjectDetails = {
  accountEmail: '',
  loginEmail: '',
  projectName: '',
  projectId: '',
  consoleLink: '',
  databaseType: 'Cloud Firestore',
  storageInfo: '',
  notes: '',
};

const EMPTY_GITHUB: GithubDetails = {
  accountEmail: '',
  username: '',
  repoName: '',
  repoUrl: '',
  projectLink: '',
  notes: '',
};

const EMPTY_ADMIN: AdminLoginDetails = {
  loginUrl: '',
  loginEmail: '',
  username: '',
  notes: '',
  vaultEntryId: '',
  hasPassword: false,
};

function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  editingProject,
  initialStep = 1,
  onClose,
  onSaved,
  onOpenVaultForLink,
}) => {
  const { createProject, updateProject, vaultEntries, pushToast } = useSafe();

  const [step, setStep] = useState<WizardStep>(initialStep);
  const [saving, setSaving] = useState(false);

  // Collapsible states for AI Development & Login/Others
  const [openAiStudio, setOpenAiStudio] = useState(true);
  const [openChatGpt, setOpenChatGpt] = useState(true);
  const [openAdminBox, setOpenAdminBox] = useState(true);
  const [openOthersBox, setOpenOthersBox] = useState(true);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const previewInputRef = useRef<HTMLInputElement>(null);

  // Step 1: Basic Website Information
  const [projectName, setProjectName] = useState(editingProject?.projectName || '');
  const [websiteURL, setWebsiteURL] = useState(editingProject?.websiteURL || '');
  const [description, setDescription] = useState(editingProject?.description || '');
  const [category, setCategory] = useState(editingProject?.category || 'Web Application');
  const [logoImage, setLogoImage] = useState(editingProject?.logoImage || '');
  const [image, setImage] = useState(editingProject?.image || '');
  const [status, setStatus] = useState<ProjectStatus>(editingProject?.status || 'development');
  const [hostingPlatform, setHostingPlatform] = useState(
    editingProject?.hostingPlatform || 'Netlify'
  );
  const [creationDate, setCreationDate] = useState(editingProject?.creationDate || todayIso());
  const [lastUpdatedDate, setLastUpdatedDate] = useState(
    editingProject?.lastUpdatedDate || todayIso()
  );
  const [notes, setNotes] = useState(editingProject?.notes || '');

  // Step 2: Netlify
  const [netlify, setNetlify] = useState<NetlifyDetails>({
    ...EMPTY_NETLIFY,
    ...(editingProject?.netlify || {}),
  });

  // Step 3: Google AI Studio & ChatGPT
  const [aiStudio, setAiStudio] = useState<AiStudioDetails>({
    ...EMPTY_AISTUDIO,
    ...(editingProject?.aiStudio || {}),
  });
  const [chatgpt, setChatgpt] = useState<ChatGptDetails>({
    ...EMPTY_CHATGPT,
    ...(editingProject?.chatgpt || {}),
  });

  // Step 4: Firebase
  const [firebase, setFirebase] = useState<FirebaseProjectDetails>({
    ...EMPTY_FIREBASE,
    ...(editingProject?.firebase || {}),
  });

  // Step 5: GitHub
  const [github, setGithub] = useState<GithubDetails>({
    ...EMPTY_GITHUB,
    ...(editingProject?.github || {}),
  });

  // Step 6: Website Admin Login & Other Platforms
  const [adminLogin, setAdminLogin] = useState<AdminLoginDetails>({
    ...EMPTY_ADMIN,
    ...(editingProject?.adminLogin || {}),
  });
  const [otherPlatforms, setOtherPlatforms] = useState<OtherPlatformEntry[]>(
    editingProject?.otherPlatforms ? editingProject.otherPlatforms.map((o) => ({ ...o })) : []
  );

  const handleImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'preview'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(
        file,
        target === 'logo' ? 240 : 640,
        target === 'logo' ? 0.82 : 0.72
      );
      if (target === 'logo') setLogoImage(compressed);
      else setImage(compressed);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleAddOtherPlatform = () => {
    setOtherPlatforms((prev) => [
      ...prev,
      {
        id: `plat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        url: '',
        accountEmail: '',
        loginEmail: '',
        username: '',
        projectId: '',
        notes: '',
      },
    ]);
    setOpenOthersBox(true);
  };

  const updateOtherPlatform = (
    idx: number,
    field: keyof OtherPlatformEntry,
    value: string
  ) => {
    setOtherPlatforms((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const removeOtherPlatform = (id: string) => {
    setOtherPlatforms((prev) => prev.filter((item) => item.id !== id));
  };

  const persistProject = async () => {
    if (!projectName.trim()) {
      setStep(1);
      pushToast('error', 'Please enter a Website / Project Name before saving.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        projectName: projectName.trim(),
        websiteURL: websiteURL.trim(),
        description: description.trim(),
        category: category.trim() || 'Web Application',
        logoImage: logoImage.trim(),
        image: image.trim(),
        status,
        hostingPlatform: hostingPlatform.trim() || 'Netlify',
        creationDate: creationDate || todayIso(),
        lastUpdatedDate: lastUpdatedDate || todayIso(),
        notes: notes.trim(),
        netlify,
        aiStudio,
        chatgpt,
        firebase,
        github,
        adminLogin: {
          ...adminLogin,
          hasPassword: Boolean(adminLogin.vaultEntryId),
        },
        otherPlatforms: otherPlatforms.filter(
          (o) => o.name.trim() || o.url.trim() || o.accountEmail.trim()
        ),
      };

      if (editingProject) {
        await updateProject(
          editingProject.id,
          payload,
          `Updated details (saved at Step ${step})`
        );
        onSaved(editingProject.id);
      } else {
        const createdId = await createProject(payload);
        onSaved(createdId);
      }
      onClose();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save website project.');
    } finally {
      setSaving(false);
    }
  };

  const linkedVaultEntry = adminLogin.vaultEntryId
    ? vaultEntries.find((v) => v.id === adminLogin.vaultEntryId)
    : undefined;

  const filledPlatformNames: string[] = [];
  if (netlify.siteName || netlify.accountEmail || netlify.siteUrl) filledPlatformNames.push('Netlify');
  if (aiStudio.projectName || aiStudio.accountEmail || aiStudio.projectLink) filledPlatformNames.push('Google AI Studio');
  if (chatgpt.projectName || chatgpt.accountEmail || chatgpt.promptsUsed) filledPlatformNames.push('ChatGPT');
  if (firebase.projectId || firebase.accountEmail || firebase.projectName) filledPlatformNames.push('Firebase');
  if (github.repoName || github.accountEmail || github.repoUrl) filledPlatformNames.push('GitHub');
  if (adminLogin.loginUrl || adminLogin.loginEmail || adminLogin.username) filledPlatformNames.push('Website Admin');
  otherPlatforms.forEach((op) => {
    if (op.name.trim()) filledPlatformNames.push(op.name.trim());
  });

  const inputClass =
    'w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] placeholder-[#94A3B8] focus:outline-none focus:border-[#2563EB] focus:bg-white transition-colors';
  const labelClass = 'block text-xs font-semibold text-[#172033] mb-1';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-4xl rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1] shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-[#172033]">
              {editingProject ? `Edit: ${editingProject.projectName}` : 'Add New Website & Project'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Step {step} of 7 · {STEPS[step - 1].title} · You can save partial progress anytime
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistProject()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Progress'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
              aria-label="Close form"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 7-Step Horizontal Stepper */}
        <div className="px-6 py-3 bg-[#F8FAFC] border-b border-[#E5EAF1] overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5 min-w-max">
            {STEPS.map((s) => {
              const active = step === s.step;
              const completed = step > s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setStep(s.step)}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : completed
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                      : 'bg-white text-[#64748B] border border-[#E5EAF1] hover:text-[#172033]'
                  }`}
                >
                  {completed && <Check className="h-3 w-3 shrink-0" />}
                  <span>{s.short}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step Content Area */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* STEP 1: WEBSITE DETAILS */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className={labelClass}>Website / Project Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. Rikzen Safe World"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Website URL</label>
                  <input
                    type="url"
                    maxLength={320}
                    placeholder="https://mywebsite.com"
                    value={websiteURL}
                    onChange={(e) => setWebsiteURL(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Website Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Web Application">Web Application</option>
                    <option value="SaaS Platform">SaaS Platform</option>
                    <option value="E-Commerce Store">E-Commerce Store</option>
                    <option value="Business Website">Business Website</option>
                    <option value="Portfolio / Blog">Portfolio / Blog</option>
                    <option value="AI Tool / App">AI Tool / App</option>
                    <option value="Client Project">Client Project</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Website Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className={inputClass}
                  >
                    <option value="live">Live</option>
                    <option value="development">Development</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Primary Hosting Platform</label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="Netlify, Vercel, Firebase Hosting..."
                    value={hostingPlatform}
                    onChange={(e) => setHostingPlatform(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Creation Date</label>
                  <input
                    type="date"
                    value={creationDate}
                    onChange={(e) => setCreationDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className={labelClass}>Last Updated Date</label>
                  <input
                    type="date"
                    value={lastUpdatedDate}
                    onChange={(e) => setLastUpdatedDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Website Description</label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  placeholder="Purpose, target users, key features, and tech stack summary..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>

              {/* Website Logo & Screenshot / Preview Image */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#172033]">Website Logo</span>
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload</span>
                    </button>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageFile(e, 'logo')}
                      className="hidden"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-white border border-[#E5EAF1] overflow-hidden flex items-center justify-center shrink-0">
                      {logoImage ? (
                        <img
                          src={logoImage}
                          alt="Website logo"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Globe className="h-5 w-5 text-[#64748B]" />
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Or paste logo image URL"
                      value={logoImage.startsWith('data:') ? '(Uploaded image)' : logoImage}
                      onChange={(e) => setLogoImage(e.target.value)}
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                    />
                    {logoImage && (
                      <button
                        type="button"
                        onClick={() => setLogoImage('')}
                        className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                        title="Remove logo"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#172033]">
                      Website Screenshot / Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => previewInputRef.current?.click()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload</span>
                    </button>
                    <input
                      ref={previewInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageFile(e, 'preview')}
                      className="hidden"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-16 rounded-lg bg-white border border-[#E5EAF1] overflow-hidden flex items-center justify-center shrink-0">
                      {image ? (
                        <img
                          src={image}
                          alt="Website preview"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Layers className="h-5 w-5 text-[#64748B]" />
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Or paste preview image URL"
                      value={image.startsWith('data:') ? '(Uploaded screenshot)' : image}
                      onChange={(e) => setImage(e.target.value)}
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                    />
                    {image && (
                      <button
                        type="button"
                        onClick={() => setImage('')}
                        className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                        title="Remove screenshot"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className={labelClass}>Project Notes</label>
                <textarea
                  rows={3}
                  maxLength={4000}
                  placeholder="Deployment checklist, custom domains, DNS records, client notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>
            </div>
          )}

          {/* STEP 2: NETLIFY HOSTING DETAILS */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 pb-2 border-b border-[#E5EAF1]">
                <Cloud className="h-4.5 w-4.5 text-[#2563EB]" />
                <h3 className="font-display text-sm font-bold text-[#172033]">
                  Netlify Hosting & Deployment Details
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Netlify Account Gmail</label>
                  <input
                    type="email"
                    placeholder="account@gmail.com"
                    value={netlify.accountEmail}
                    onChange={(e) => setNetlify({ ...netlify, accountEmail: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Netlify Login Email</label>
                  <input
                    type="email"
                    placeholder="login@gmail.com"
                    value={netlify.loginEmail}
                    onChange={(e) => setNetlify({ ...netlify, loginEmail: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Netlify Website Name</label>
                  <input
                    type="text"
                    placeholder="rikzen-safe-world"
                    value={netlify.siteName}
                    onChange={(e) => setNetlify({ ...netlify, siteName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Netlify Site URL</label>
                  <input
                    type="url"
                    placeholder="https://rikzen-safe-world.netlify.app"
                    value={netlify.siteUrl}
                    onChange={(e) => setNetlify({ ...netlify, siteUrl: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Netlify Dashboard URL</label>
                  <input
                    type="url"
                    placeholder="https://app.netlify.com/sites/..."
                    value={netlify.dashboardUrl}
                    onChange={(e) => setNetlify({ ...netlify, dashboardUrl: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Netlify Project ID (optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. 9f2a4c1d-..."
                    value={netlify.projectId}
                    onChange={(e) => setNetlify({ ...netlify, projectId: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Netlify Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Build commands, environment variable names (never paste secret values), custom domain DNS..."
                    value={netlify.notes}
                    onChange={(e) => setNetlify({ ...netlify, notes: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: AI DEVELOPMENT DETAILS (GOOGLE AI STUDIO + CHATGPT COLLAPSIBLE) */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Collapsible Google AI Studio */}
              <div className="rounded-xl border border-[#E5EAF1] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenAiStudio((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3.5 bg-[#EFF6FF] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-display text-sm font-bold text-[#172033]">
                    <Sparkles className="h-4 w-4 text-[#2563EB]" />
                    <span>Google AI Studio Details</span>
                  </span>
                  {openAiStudio ? (
                    <ChevronUp className="h-4 w-4 text-[#2563EB]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#64748B]" />
                  )}
                </button>

                {openAiStudio && (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white">
                    <div>
                      <label className={labelClass}>Google AI Studio Gmail</label>
                      <input
                        type="email"
                        placeholder="developer@gmail.com"
                        value={aiStudio.accountEmail}
                        onChange={(e) =>
                          setAiStudio({ ...aiStudio, accountEmail: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Google Account Email</label>
                      <input
                        type="email"
                        placeholder="account@gmail.com"
                        value={aiStudio.loginEmail}
                        onChange={(e) => setAiStudio({ ...aiStudio, loginEmail: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>AI Studio Project Name</label>
                      <input
                        type="text"
                        placeholder="Rikzen Safe Applet"
                        value={aiStudio.projectName}
                        onChange={(e) => setAiStudio({ ...aiStudio, projectName: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>AI Studio Project Link</label>
                      <input
                        type="url"
                        placeholder="https://aistudio.google.com/..."
                        value={aiStudio.projectLink}
                        onChange={(e) => setAiStudio({ ...aiStudio, projectLink: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>AI Model Used</label>
                      <input
                        type="text"
                        placeholder="e.g. Gemini 2.5 Pro, Gemini 2.5 Flash"
                        value={aiStudio.modelUsed}
                        onChange={(e) => setAiStudio({ ...aiStudio, modelUsed: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Development Notes</label>
                      <textarea
                        rows={2}
                        placeholder="Workspace details, iteration notes, deployment workflow..."
                        value={aiStudio.notes}
                        onChange={(e) => setAiStudio({ ...aiStudio, notes: e.target.value })}
                        className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Collapsible ChatGPT */}
              <div className="rounded-xl border border-[#E5EAF1] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenChatGpt((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3.5 bg-[#EFF6FF] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-display text-sm font-bold text-[#172033]">
                    <Terminal className="h-4 w-4 text-emerald-700" />
                    <span>ChatGPT Development Details</span>
                  </span>
                  {openChatGpt ? (
                    <ChevronUp className="h-4 w-4 text-[#2563EB]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#64748B]" />
                  )}
                </button>

                {openChatGpt && (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white">
                    <div>
                      <label className={labelClass}>ChatGPT Account Gmail</label>
                      <input
                        type="email"
                        placeholder="account@gmail.com"
                        value={chatgpt.accountEmail}
                        onChange={(e) => setChatgpt({ ...chatgpt, accountEmail: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>ChatGPT Login Email</label>
                      <input
                        type="email"
                        placeholder="login@gmail.com"
                        value={chatgpt.loginEmail}
                        onChange={(e) => setChatgpt({ ...chatgpt, loginEmail: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>ChatGPT Model Used</label>
                      <input
                        type="text"
                        placeholder="e.g. GPT-4o, o3-mini"
                        value={chatgpt.modelUsed}
                        onChange={(e) => setChatgpt({ ...chatgpt, modelUsed: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>ChatGPT Project Name</label>
                      <input
                        type="text"
                        placeholder="Architecture & Prompt Workspace"
                        value={chatgpt.projectName}
                        onChange={(e) => setChatgpt({ ...chatgpt, projectName: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>ChatGPT Project Link (optional)</label>
                      <input
                        type="url"
                        placeholder="https://chatgpt.com/g/..."
                        value={chatgpt.projectLink}
                        onChange={(e) => setChatgpt({ ...chatgpt, projectLink: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Prompts Used</label>
                      <textarea
                        rows={3}
                        placeholder="Key prompts, spec briefs, or system instructions used to build this website..."
                        value={chatgpt.promptsUsed}
                        onChange={(e) => setChatgpt({ ...chatgpt, promptsUsed: e.target.value })}
                        className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Development Notes</label>
                      <textarea
                        rows={2}
                        placeholder="Additional ChatGPT workflow notes..."
                        value={chatgpt.notes}
                        onChange={(e) => setChatgpt({ ...chatgpt, notes: e.target.value })}
                        className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: FIREBASE DATABASE DETAILS */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 pb-2 border-b border-[#E5EAF1]">
                <Database className="h-4.5 w-4.5 text-amber-600" />
                <h3 className="font-display text-sm font-bold text-[#172033]">
                  Firebase Project & Database Details
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Firebase Account Gmail</label>
                  <input
                    type="email"
                    placeholder="firebase@gmail.com"
                    value={firebase.accountEmail}
                    onChange={(e) => setFirebase({ ...firebase, accountEmail: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Firebase Login Email</label>
                  <input
                    type="email"
                    placeholder="login@gmail.com"
                    value={firebase.loginEmail}
                    onChange={(e) => setFirebase({ ...firebase, loginEmail: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Firebase Project Name</label>
                  <input
                    type="text"
                    placeholder="Rikzen Safe Prod"
                    value={firebase.projectName}
                    onChange={(e) => setFirebase({ ...firebase, projectName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Firebase Project ID</label>
                  <input
                    type="text"
                    placeholder="rikzen-safe-prod-123"
                    value={firebase.projectId}
                    onChange={(e) => setFirebase({ ...firebase, projectId: e.target.value })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Firebase Console Link</label>
                  <input
                    type="url"
                    placeholder="https://console.firebase.google.com/project/..."
                    value={firebase.consoleLink}
                    onChange={(e) => setFirebase({ ...firebase, consoleLink: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Firebase Database Type</label>
                  <select
                    value={firebase.databaseType}
                    onChange={(e) => setFirebase({ ...firebase, databaseType: e.target.value })}
                    className={inputClass}
                  >
                    <option value="Cloud Firestore">Cloud Firestore</option>
                    <option value="Realtime Database">Realtime Database</option>
                    <option value="Firestore + Realtime DB">Firestore + Realtime DB</option>
                    <option value="Auth Only">Auth Only</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Firebase Storage Information</label>
                  <input
                    type="text"
                    placeholder="e.g. gs://my-bucket.appspot.com (Spark/Blaze)"
                    value={firebase.storageInfo}
                    onChange={(e) => setFirebase({ ...firebase, storageInfo: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Firebase Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Collections, security rules version, region, billing tier..."
                    value={firebase.notes}
                    onChange={(e) => setFirebase({ ...firebase, notes: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: GITHUB REPOSITORY DETAILS */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 pb-2 border-b border-[#E5EAF1]">
                <GitBranch className="h-4.5 w-4.5 text-[#172033]" />
                <h3 className="font-display text-sm font-bold text-[#172033]">
                  GitHub Repository Details
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>GitHub Account Email</label>
                  <input
                    type="email"
                    placeholder="github@gmail.com"
                    value={github.accountEmail}
                    onChange={(e) => setGithub({ ...github, accountEmail: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>GitHub Username</label>
                  <input
                    type="text"
                    placeholder="rikzen-dev"
                    value={github.username}
                    onChange={(e) => setGithub({ ...github, username: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>GitHub Repository Name</label>
                  <input
                    type="text"
                    placeholder="rikzen-safe-world"
                    value={github.repoName}
                    onChange={(e) => setGithub({ ...github, repoName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>GitHub Repository URL</label>
                  <input
                    type="url"
                    placeholder="https://github.com/username/repo"
                    value={github.repoUrl}
                    onChange={(e) => setGithub({ ...github, repoUrl: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>GitHub Project Link</label>
                  <input
                    type="url"
                    placeholder="https://github.com/users/username/projects/1"
                    value={github.projectLink}
                    onChange={(e) => setGithub({ ...github, projectLink: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>GitHub Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Default branch, deployment hooks, CI/CD actions..."
                    value={github.notes}
                    onChange={(e) => setGithub({ ...github, notes: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: ADMIN LOGIN + UNLIMITED OTHER PLATFORMS */}
          {step === 6 && (
            <div className="space-y-4">
              {/* Collapsible Admin Login */}
              <div className="rounded-xl border border-[#E5EAF1] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenAdminBox((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3.5 bg-[#EFF6FF] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-display text-sm font-bold text-[#172033]">
                    <KeyRound className="h-4 w-4 text-[#2563EB]" />
                    <span>Website Admin Login Details</span>
                  </span>
                  {openAdminBox ? (
                    <ChevronUp className="h-4 w-4 text-[#2563EB]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#64748B]" />
                  )}
                </button>

                {openAdminBox && (
                  <div className="p-4 space-y-4 bg-white">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Website Admin Login URL</label>
                        <input
                          type="url"
                          placeholder="https://example.com/admin"
                          value={adminLogin.loginUrl}
                          onChange={(e) =>
                            setAdminLogin({ ...adminLogin, loginUrl: e.target.value })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Website Login Gmail / Email</label>
                        <input
                          type="email"
                          placeholder="admin@gmail.com"
                          value={adminLogin.loginEmail}
                          onChange={(e) =>
                            setAdminLogin({ ...adminLogin, loginEmail: e.target.value })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Admin Username</label>
                        <input
                          type="text"
                          placeholder="superadmin"
                          value={adminLogin.username}
                          onChange={(e) =>
                            setAdminLogin({ ...adminLogin, username: e.target.value })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Login Notes</label>
                        <textarea
                          rows={2}
                          placeholder="2FA method, role permissions, backup login instructions (never enter raw passwords here)..."
                          value={adminLogin.notes}
                          onChange={(e) => setAdminLogin({ ...adminLogin, notes: e.target.value })}
                          className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                        />
                      </div>
                    </div>

                    {/* Secure Vault Password Reference */}
                    <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5 text-[#C5A34A]" />
                          <span>Password Reference (AES-256-GCM Secure Vault)</span>
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {linkedVaultEntry
                            ? `Linked encrypted entry: "${linkedVaultEntry.accountName}"`
                            : 'No password linked yet. Passwords are encrypted locally and never stored in plain text.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {adminLogin.vaultEntryId && (
                          <button
                            type="button"
                            onClick={() =>
                              setAdminLogin({ ...adminLogin, vaultEntryId: '', hasPassword: false })
                            }
                            className="min-h-[36px] px-3 rounded-lg border border-[#E5EAF1] bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Unlink
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenVaultForLink({
                              projectId: editingProject?.id,
                              projectName: projectName || 'Website',
                              loginEmail: adminLogin.loginEmail,
                              username: adminLogin.username,
                              url: adminLogin.loginUrl || websiteURL,
                              onSelect: (entryId) => {
                                setAdminLogin((prev) => ({
                                  ...prev,
                                  vaultEntryId: entryId,
                                  hasPassword: true,
                                }));
                              },
                            })
                          }
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#172033] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-[#C5A34A]" />
                          <span>
                            {linkedVaultEntry ? 'Change Vault Entry' : 'Store / Link in Vault'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Collapsible Unlimited Other Platforms */}
              <div className="rounded-xl border border-[#E5EAF1] overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-[#EFF6FF]">
                  <button
                    type="button"
                    onClick={() => setOpenOthersBox((v) => !v)}
                    className="flex items-center gap-2 font-display text-sm font-bold text-[#172033] cursor-pointer"
                  >
                    <Layers className="h-4 w-4 text-[#C5A34A]" />
                    <span>Other Connected Platforms ({otherPlatforms.length})</span>
                    {openOthersBox ? (
                      <ChevronUp className="h-4 w-4 text-[#2563EB]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#64748B]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddOtherPlatform}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Platform</span>
                  </button>
                </div>

                {openOthersBox && (
                  <div className="p-4 bg-white space-y-4">
                    {otherPlatforms.length === 0 ? (
                      <p className="text-xs text-[#64748B] text-center py-4">
                        Add unlimited extra platforms like Vercel, Supabase, Cloudflare, GoDaddy,
                        Stripe, or Hostinger.
                      </p>
                    ) : (
                      otherPlatforms.map((op, idx) => (
                        <div
                          key={op.id}
                          className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#172033]">
                              Additional Platform #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeOtherPlatform(op.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              placeholder="Platform Name (e.g. Cloudflare, Vercel, GoDaddy)"
                              value={op.name}
                              onChange={(e) => updateOtherPlatform(idx, 'name', e.target.value)}
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                            />
                            <input
                              type="url"
                              placeholder="Platform URL (https://...)"
                              value={op.url}
                              onChange={(e) => updateOtherPlatform(idx, 'url', e.target.value)}
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                            />
                            <input
                              type="email"
                              placeholder="Account Gmail"
                              value={op.accountEmail}
                              onChange={(e) =>
                                updateOtherPlatform(idx, 'accountEmail', e.target.value)
                              }
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                            />
                            <input
                              type="email"
                              placeholder="Login Email"
                              value={op.loginEmail}
                              onChange={(e) =>
                                updateOtherPlatform(idx, 'loginEmail', e.target.value)
                              }
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                            />
                            <input
                              type="text"
                              placeholder="Username"
                              value={op.username}
                              onChange={(e) => updateOtherPlatform(idx, 'username', e.target.value)}
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                            />
                            <input
                              type="text"
                              placeholder="Project ID"
                              value={op.projectId}
                              onChange={(e) =>
                                updateOtherPlatform(idx, 'projectId', e.target.value)
                              }
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-[#E5EAF1] text-xs font-mono text-[#172033]"
                            />
                            <textarea
                              rows={2}
                              placeholder="Platform notes..."
                              value={op.notes}
                              onChange={(e) => updateOtherPlatform(idx, 'notes', e.target.value)}
                              className="sm:col-span-2 p-2.5 rounded-lg bg-white border border-[#E5EAF1] text-xs text-[#172033]"
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 7: REVIEW & SAVE */}
          {step === 7 && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-5 space-y-2">
                <p className="text-xs font-bold text-[#1D4ED8]">Ready to Save Project Record</p>
                <h3 className="font-display text-lg font-bold text-[#172033]">
                  {projectName || 'Untitled Project'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {websiteURL || 'No primary URL set'} · {category} · Status:{' '}
                  <span className="font-semibold text-[#172033] capitalize">{status}</span> ·
                  Created: <span className="font-mono">{creationDate}</span>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl border border-[#E5EAF1] bg-white space-y-1">
                  <p className="font-bold text-[#172033]">Connected Platforms ({filledPlatformNames.length})</p>
                  <p className="text-[#64748B]">
                    {filledPlatformNames.length > 0
                      ? filledPlatformNames.join(' · ')
                      : 'No platform accounts entered yet (you can add them anytime)'}
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-[#E5EAF1] bg-white space-y-1">
                  <p className="font-bold text-[#172033]">Associated Gmail Accounts</p>
                  <p className="text-[#64748B] break-all">
                    {Array.from(
                      new Set(
                        [
                          netlify.accountEmail,
                          aiStudio.accountEmail,
                          chatgpt.accountEmail,
                          firebase.accountEmail,
                          github.accountEmail,
                          adminLogin.loginEmail,
                          ...otherPlatforms.map((o) => o.accountEmail),
                        ].filter(Boolean)
                      )
                    ).join(' · ') || 'None specified'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {STEPS.slice(0, 6).map((s) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setStep(s.step)}
                    className="px-3 py-1.5 rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] text-xs font-semibold text-[#64748B] hover:text-[#2563EB] hover:border-[#2563EB] cursor-pointer"
                  >
                    Edit {s.short}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Wizard Controls */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[#E5EAF1] bg-[#F8FAFC] shrink-0">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1) as WizardStep)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#172033] hover:border-[#2563EB] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2.5">
            {step < 7 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(7, s + 1) as WizardStep)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <span>Next Step</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void persistProject()}
                className="min-h-[44px] inline-flex items-center gap-2 px-6 rounded-xl bg-[#2563EB] text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50 shadow-sm cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>
                  {saving
                    ? 'Saving to Firebase...'
                    : editingProject
                    ? 'Update Website Project'
                    : 'Save Website Project'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
