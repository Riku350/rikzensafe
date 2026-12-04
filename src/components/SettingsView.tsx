import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  Smartphone,
  Timer,
  Trash2,
  User,
  Upload,
  Info,
  ExternalLink,
  Edit3,
  X,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { PWAInstallButton } from './PWAInstallButton';
import { compressImageToDataUrl } from '../lib/imageUtils';
function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSafeUrl(raw: string): boolean {
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export const SettingsView: React.FC = () => {
  const {
    profile,
    settings,
    devices,
    securityEvents,
    currentDeviceKey,
    biometricSupported,
    updateProfileInfo,
    updateSettings,
    lockApp,
    enableBiometricAuth,
    disableBiometricAuth,
    toggleDeviceTrust,
    removeDevice,
    rotateRecoveryKey,
    restoreFromEncryptedBackup,
    logout,
    deleteEntireAccount,
    pushToast,
  } = useSafe();

  // Profile form
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [mobile, setMobile] = useState(profile?.mobile || '');
  const [photoDataUrl, setPhotoDataUrl] = useState(profile?.photoDataUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  // Recovery key rotation
  const [freshRecoveryKey, setFreshRecoveryKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);

  // Biometric state
  const [bioBusy, setBioBusy] = useState(false);

  // Restore backup state
  const [restoringBackup, setRestoringBackup] = useState(false);
  const restoreFileRef = useRef<HTMLInputElement>(null);

  // About App info editing state
  const [showEditAboutModal, setShowEditAboutModal] = useState(false);
  const [aboutCreator, setAboutCreator] = useState(settings?.aboutCreator || '');
  const [aboutWebsite, setAboutWebsite] = useState(settings?.aboutWebsite || '');
  const [aboutContact, setAboutContact] = useState(settings?.aboutContact || '');
  const [aboutAiModel, setAboutAiModel] = useState(settings?.aboutAiModel || 'models/gemini-4-neon');
  const [aboutPromptSource, setAboutPromptSource] = useState(settings?.aboutPromptSource || 'ChatGPT');
  const [aboutPromptInfo, setAboutPromptInfo] = useState(settings?.aboutPromptInfo || '');
  const [aboutVersion, setAboutVersion] = useState(settings?.aboutVersion || '2.5.0');
  const [savingAbout, setSavingAbout] = useState(false);

  // Delete account confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  if (!profile) return null;

  const sym = settings?.currencySymbol || '₹';

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 300, 0.78);
      setPhotoDataUrl(compressed);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to upload photo.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2 || mobile.trim().length < 7) {
      pushToast('error', 'Enter a valid full name and mobile number.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfileInfo({ fullName, mobile, photoDataUrl });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleBiometric = async () => {
    setBioBusy(true);
    try {
      if (profile.biometricEnabled) {
        await disableBiometricAuth();
      } else {
        await enableBiometricAuth();
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Biometric update failed.');
    } finally {
      setBioBusy(false);
    }
  };

  const handleRotateRecovery = async () => {
    setRotatingKey(true);
    try {
      const key = await rotateRecoveryKey();
      setFreshRecoveryKey(key);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to rotate recovery key.');
    } finally {
      setRotatingKey(false);
    }
  };

  const handleExportEncryptedBackup = () => {
    const backup = {
      app: 'RIKZEN SAFE',
      exportedAt: new Date().toISOString(),
      rikzenId: profile.rikzenId,
      profileName: profile.fullName,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RIKZEN-SAFE-encrypted-backup-${todayIsoDate()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('success', 'Encrypted backup JSON downloaded.');
  };

  const handleRestoreBackupFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setRestoringBackup(true);
    try {
      const text = await file.text();
      const res = await restoreFromEncryptedBackup(text);
      pushToast(
        'success',
        `Restored successfully: ${res.importedRecords} financial records imported.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Invalid backup JSON file.');
    } finally {
      setRestoringBackup(false);
    }
  };

  const handleSaveAboutInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aboutWebsite && !isSafeUrl(aboutWebsite)) {
      pushToast('error', 'Please enter a valid website URL (https://...).');
      return;
    }
    if (aboutContact && !isSafeUrl(aboutContact)) {
      pushToast('error', 'Please enter a valid contact URL or email (mailto:...).');
      return;
    }

    setSavingAbout(true);
    try {
      await updateSettings({
        aboutCreator: aboutCreator.trim(),
        aboutWebsite: aboutWebsite.trim(),
        aboutContact: aboutContact.trim(),
        aboutAiModel: aboutAiModel.trim(),
        aboutPromptSource: aboutPromptSource.trim(),
        aboutPromptInfo: aboutPromptInfo.trim(),
        aboutVersion: aboutVersion.trim(),
      });
      setShowEditAboutModal(false);
      pushToast('success', 'About app configuration updated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update app info.');
    } finally {
      setSavingAbout(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      pushToast('error', 'Type DELETE to confirm permanent account deletion.');
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteEntireAccount();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Account deletion failed.');
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-6 pb-10 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">Settings</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Profile, biometrics, auto-lock, trusted devices, backup, and account controls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#172033] hover:border-rose-300 hover:text-rose-600 cursor-pointer shadow-sm"
          >
            <LogOut className="h-4 w-4 text-rose-600" />
            Logout Securely
          </button>
        </div>
      </div>

      {/* 1. Profile */}
      <form onSubmit={handleSaveProfile} className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <User className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-base font-bold text-[#172033]">Profile</h2>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => photoRef.current?.click()}
            className="relative h-16 w-16 rounded-2xl border-2 border-[#2563EB]/40 bg-[#F5F7FA] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer shadow-sm"
          >
            {photoDataUrl ? (
              <img src={photoDataUrl} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              <span className="font-display text-xl text-[#172033]">
                {fullName.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="absolute bottom-0.5 right-0.5 h-5 w-5 rounded-md bg-[#2563EB] text-white flex items-center justify-center shadow">
              <Camera className="h-3 w-3" />
            </span>
          </button>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <div className="text-xs text-[#64748B]">
            <p className="text-[#172033] font-semibold">{profile.email}</p>
            <p className="font-mono font-bold text-[#C5A34A] mt-0.5">RIKZEN ID: {profile.rikzenId}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#64748B] mb-1">Full Name</label>
            <input
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#64748B] mb-1">Mobile Number</label>
            <input
              type="tel"
              required
              maxLength={24}
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
        >
          {savingProfile ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      {/* 2. Preferences & Appearance & Biometrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Timer className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#172033]">Preferences & Appearance</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">Auto-Lock Inactivity Timer</label>
              <select
                value={settings?.autoLockMinutes ?? 10}
                onChange={(e) => void updateSettings({ autoLockMinutes: Number(e.target.value) })}
                className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              >
                <option value={0}>Immediately (On Leave / Close)</option>
                <option value={0.5}>30 seconds</option>
                <option value={1}>1 minute</option>
                <option value={2}>2 minutes</option>
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour</option>
              </select>
              <p className="text-[11px] text-[#64748B] mt-1.5 leading-relaxed">
                Safe stays unlocked for this exact duration even if you briefly close and reopen the website, then locks automatically once the timer expires or your phone sleeps.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E5EAF1]">
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#172033]">
                  Instant Lock on Phone Screen Off / Background
                </span>
                <p className="text-[11px] text-[#64748B] leading-snug">
                  Lock immediately whenever your phone screen turns off or you switch away (overrides timer)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void updateSettings({ lockOnBackground: !(settings?.lockOnBackground ?? false) })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  settings?.lockOnBackground ? 'bg-[#2563EB]' : 'bg-[#E5EAF1]'
                }`}
                role="switch"
                aria-checked={Boolean(settings?.lockOnBackground)}
                aria-label="Instant Lock on Phone Screen Off or Background"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    settings?.lockOnBackground ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={lockApp}
              className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-[#EFF6FF] border border-[#2563EB]/25 text-xs font-semibold text-[#2563EB] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock Safe Now</span>
            </button>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">UI Density</label>
              <select
                value={settings?.uiDensity ?? 'comfortable'}
                onChange={(e) =>
                  void updateSettings({ uiDensity: e.target.value as 'comfortable' | 'compact' })
                }
                className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="comfortable">Comfortable Spacing</option>
                <option value="compact">Compact Density</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Currency</label>
                <select
                  value={sym}
                  onChange={(e) => void updateSettings({ currencySymbol: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="₹">₹ INR</option>
                  <option value="$">$ USD</option>
                  <option value="€">€ EUR</option>
                  <option value="£">£ GBP</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Default Interest</label>
                <select
                  value={settings?.defaultInterestMethod ?? 'simple'}
                  onChange={(e) =>
                    void updateSettings({
                      defaultInterestMethod: e.target.value as 'simple' | 'compound',
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="simple">Simple</option>
                  <option value="compound">Compound</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#E5EAF1]">
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#172033]">Hindi Voice Welcome</span>
                <p className="text-[11px] text-[#64748B]">Speak personalized Hindi welcome on QR unlock</p>
              </div>
              <button
                type="button"
                onClick={() => void updateSettings({ voiceWelcomeEnabled: !(settings?.voiceWelcomeEnabled ?? true) })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  (settings?.voiceWelcomeEnabled ?? true) ? 'bg-[#2563EB]' : 'bg-[#E5EAF1]'
                }`}
                role="switch"
                aria-checked={settings?.voiceWelcomeEnabled ?? true}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    (settings?.voiceWelcomeEnabled ?? true) ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Biometrics */}
        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-5 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Fingerprint className="h-4 w-4 text-[#2563EB]" />
              <h2 className="text-base font-bold text-[#172033]">Biometric Authentication</h2>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Use TouchID, FaceID, or Windows Hello for frictionless authentication on supported devices.
            </p>
            <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-[#172033]">
                  {biometricSupported ? 'Biometrics Available' : 'Not Supported'}
                </p>
                <p className="text-xs text-[#64748B]">
                  {profile.biometricEnabled ? 'Enabled on this device' : 'Disabled'}
                </p>
              </div>
              <button
                type="button"
                disabled={!biometricSupported || bioBusy}
                onClick={() => void handleToggleBiometric()}
                className="min-h-[40px] px-4 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40 cursor-pointer shadow-sm"
              >
                {bioBusy ? '...' : profile.biometricEnabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Devices Management */}
      <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-base font-bold text-[#172033]">Registered Devices</h2>
        </div>

        {devices.length === 0 ? (
          <p className="text-xs text-[#64748B]">No registered devices yet.</p>
        ) : (
          <div className="divide-y divide-[#E5EAF1]">
            {devices.map((dev) => {
              const isThisDevice = dev.deviceKey === currentDeviceKey;
              return (
                <div key={dev.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#172033] truncate">
                      {dev.deviceName} {isThisDevice ? '· This Device' : ''}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {dev.platform} ·{' '}
                      <span className={dev.trusted ? 'text-[#16A34A] font-medium' : 'text-amber-600'}>
                        {dev.trusted ? 'Trusted for QR Check' : 'Untrusted'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleDeviceTrust(dev)}
                      className="min-h-[36px] px-3.5 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
                    >
                      {dev.trusted ? 'Revoke Trust' : 'Trust Device'}
                    </button>
                    {!isThisDevice && (
                      <button
                        type="button"
                        onClick={() => void removeDevice(dev.id)}
                        className="h-9 w-9 rounded-xl flex items-center justify-center text-[#64748B] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Remove device"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Backup, Recovery & Restore */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#172033]">Backup & Recovery Key</h2>
          </div>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Rotate your offline Recovery Key at any time. If your Vault is currently unlocked, the
            new Recovery Key also links to your AES-256 Vault Master Key for recovery.
          </p>

          {freshRecoveryKey && (
            <div className="rounded-2xl bg-[#F5F7FA] border border-[#2563EB]/45 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#2563EB] font-bold">New Recovery Key (Save Now)</span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(freshRecoveryKey);
                    setCopiedKey(true);
                    window.setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-[#172033] font-semibold cursor-pointer"
                >
                  {copiedKey ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="font-mono text-sm font-bold text-[#172033] text-center select-all bg-white p-3 rounded-xl border border-[#E5EAF1]">
                {freshRecoveryKey}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={rotatingKey}
              onClick={() => void handleRotateRecovery()}
              className="min-h-[42px] px-4 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-sm"
            >
              {rotatingKey ? 'Generating...' : 'Generate New Recovery Key'}
            </button>
            <button
              type="button"
              onClick={handleExportEncryptedBackup}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#2563EB]" />
              Backup JSON
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-[#2563EB]" />
              <h2 className="text-base font-bold text-[#172033]">Restore & CSV Export</h2>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Restore your financial records and vault entries from a previously exported encrypted backup JSON file.
            </p>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => restoreFileRef.current?.click()}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#172033] text-xs font-semibold text-white hover:bg-[#333333] cursor-pointer shadow-sm"
              >
                <Upload className="h-3.5 w-3.5 text-white" />
                {restoringBackup ? 'Restoring...' : 'Restore from Backup JSON'}
              </button>
              <input
                ref={restoreFileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreBackupFileSelect}
                className="hidden"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5EAF1] flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#172033]">Install RIKZEN SAFE</p>
              <p className="text-xs text-[#64748B]">Install on Android, iOS, or Desktop</p>
            </div>
            <PWAInstallButton showAlwaysInSettings />
          </div>
        </div>
      </div>

      {/* 5. ABOUT RIKZEN SAFE (Configurable Creator, Website, AI Model, Prompt Source, Version) */}
      <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#172033]">About RIKZEN SAFE</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setAboutCreator(settings?.aboutCreator || '');
              setAboutWebsite(settings?.aboutWebsite || '');
              setAboutContact(settings?.aboutContact || '');
              setAboutAiModel(settings?.aboutAiModel || 'models/gemini-4-neon');
              setAboutPromptSource(settings?.aboutPromptSource || 'ChatGPT');
              setAboutPromptInfo(settings?.aboutPromptInfo || '');
              setAboutVersion(settings?.aboutVersion || '2.5.0');
              setShowEditAboutModal(true);
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#2563EB]" />
            Edit App Info
          </button>
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          Your personal digital safe, designed to keep your important records organized with absolute privacy.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 text-xs">
          <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 space-y-1">
            <span className="text-[#64748B]">App Creator</span>
            <p className="font-semibold text-[#172033]">
              {settings?.aboutCreator?.trim() ? settings.aboutCreator : 'Not configured'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 space-y-1">
            <span className="text-[#64748B]">Official Website</span>
            {settings?.aboutWebsite && isSafeUrl(settings.aboutWebsite) ? (
              <a
                href={settings.aboutWebsite.startsWith('http') ? settings.aboutWebsite : `https://${settings.aboutWebsite}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#2563EB] font-semibold hover:underline truncate max-w-full"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">{settings.aboutWebsite}</span>
              </a>
            ) : (
              <p className="font-semibold text-[#172033]">Not configured</p>
            )}
          </div>

          <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 space-y-1">
            <span className="text-[#64748B]">Developed With</span>
            <p className="font-semibold text-[#172033]">Google AI Studio</p>
          </div>

          <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 space-y-1">
            <span className="text-[#64748B]">AI Model Used</span>
            <p className="font-mono text-xs font-semibold text-[#172033]">
              {settings?.aboutAiModel || 'models/gemini-4-neon'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 space-y-1">
            <span className="text-[#64748B]">Development Prompt Source</span>
            <p className="font-semibold text-[#172033]">{settings?.aboutPromptSource || 'ChatGPT'}</p>
            {settings?.aboutPromptInfo && (
              <p className="text-[11px] text-[#64748B] truncate">{settings.aboutPromptInfo}</p>
            )}
          </div>

          <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-3.5 space-y-1">
            <span className="text-[#64748B]">Version</span>
            <p className="font-mono font-semibold text-[#172033]">{settings?.aboutVersion || '2.5.0'}</p>
          </div>
        </div>
      </div>

      {/* 6. Privacy & Security Audit Log */}
      <div className="rounded-3xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Shield className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-base font-bold text-[#172033]">Privacy & Security Activity</h2>
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          All password entries and documents are encrypted locally in your browser with AES-256-GCM
          before Firestore storage. Plaintext passwords, PINs, and encryption keys are never saved
          remotely or cached by the service worker.
        </p>

        {securityEvents.length > 0 && (
          <div className="divide-y divide-[#E5EAF1] max-h-56 overflow-y-auto pr-1">
            {securityEvents.slice(0, 10).map((ev) => (
              <div key={ev.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[#172033] font-semibold truncate">{ev.details}</p>
                  <p className="text-[#64748B] truncate">
                    {ev.deviceName} · {ev.eventType.replace(/_/g, ' ')}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                  {ev.createdAt?.toDate
                    ? ev.createdAt.toDate().toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })
                    : 'Now'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 7. Danger Zone: Delete Account */}
      <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Delete RIKZEN SAFE Account
          </h2>
          <p className="text-xs text-[#64748B]">
            Permanently erases your profile, financial records, payment receipts, encrypted vault,
            documents, devices, and security logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDeleteConfirm(true)}
          className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap transition-colors cursor-pointer shadow-sm"
        >
          Delete Account
        </button>
      </div>

      {/* Edit About Modal */}
      {showEditAboutModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSaveAboutInfo}
            className="w-full max-w-md my-auto rounded-2xl bg-white border border-[#E5EAF1] shadow-xl p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-3">
              <h3 className="font-display text-lg font-bold text-[#172033]">Edit App Information</h3>
              <button
                type="button"
                onClick={() => setShowEditAboutModal(false)}
                className="p-2 text-[#64748B] hover:text-[#172033]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#64748B] mb-1">App Creator Name</label>
                <input
                  type="text"
                  maxLength={100}
                  value={aboutCreator}
                  onChange={(e) => setAboutCreator(e.target.value)}
                  placeholder="e.g. Rikzen Technologies"
                  className="w-full min-h-[42px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Official Website URL</label>
                <input
                  type="url"
                  maxLength={200}
                  value={aboutWebsite}
                  onChange={(e) => setAboutWebsite(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full min-h-[42px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Contact Link / Email</label>
                <input
                  type="text"
                  maxLength={200}
                  value={aboutContact}
                  onChange={(e) => setAboutContact(e.target.value)}
                  placeholder="mailto:support@example.com"
                  className="w-full min-h-[42px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">AI Model Used</label>
                <input
                  type="text"
                  maxLength={80}
                  value={aboutAiModel}
                  onChange={(e) => setAboutAiModel(e.target.value)}
                  placeholder="models/gemini-4-neon"
                  className="w-full min-h-[42px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Development Prompt Source</label>
                <input
                  type="text"
                  maxLength={80}
                  value={aboutPromptSource}
                  onChange={(e) => setAboutPromptSource(e.target.value)}
                  placeholder="ChatGPT"
                  className="w-full min-h-[42px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#64748B] mb-1">Version</label>
                <input
                  type="text"
                  maxLength={20}
                  value={aboutVersion}
                  onChange={(e) => setAboutVersion(e.target.value)}
                  placeholder="2.5.0"
                  className="w-full min-h-[42px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEditAboutModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAbout}
                className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
              >
                {savingAbout ? 'Saving...' : 'Save App Info'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Account Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-600">
              Permanently Delete Account?
            </h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              This action is irreversible and removes every record stored in your RIKZEN SAFE
              account. Type <span className="font-mono font-bold text-[#172033]">DELETE</span> to confirm.
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE"
              className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm font-mono text-[#172033] focus:border-rose-500 focus:outline-none"
            />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => void handleConfirmDeleteAccount()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer shadow-md"
              >
                {deletingAccount ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
