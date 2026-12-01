import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  LogOut,
  Shield,
  ShieldCheck,
  Smartphone,
  Timer,
  Trash2,
  User,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import { PWAInstallButton } from './PWAInstallButton';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { exportFinancialRecordsCsv, todayIsoDate } from '../lib/finance';

export const SettingsView: React.FC = () => {
  const {
    profile,
    settings,
    devices,
    financialRecords,
    payments,
    passwordEntries,
    documents,
    securityEvents,
    currentDeviceKey,
    biometricSupported,
    updateProfileInfo,
    updateSettings,
    enableBiometricAuth,
    disableBiometricAuth,
    toggleDeviceTrust,
    removeDevice,
    rotateRecoveryKey,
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
      financialRecordsCount: financialRecords.length,
      paymentsCount: payments.length,
      financialRecords: financialRecords.map(({ id, ...rest }) => ({ id, ...rest })),
      payments: payments.map(({ id, ...rest }) => ({ id, ...rest })),
      encryptedPasswordVault: passwordEntries.map((e) => ({
        id: e.id,
        accountName: e.accountName,
        category: e.category,
        encryptedPayload: e.encryptedPayload,
        iv: e.iv,
      })),
      encryptedDocuments: documents.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        fileName: d.fileName,
        mimeType: d.mimeType,
        encryptedContent: d.encryptedContent,
        contentIv: d.contentIv,
      })),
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
    pushToast('success', 'Encrypted backup JSON downloaded (zero plaintext secrets).');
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
          <h1 className="font-display text-2xl font-bold text-[#171717]">Settings</h1>
          <p className="text-xs text-[#777777] mt-0.5">
            Profile, biometrics, auto-lock, trusted devices, backup, and account controls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] px-4 text-xs font-semibold text-[#171717] hover:border-rose-300 hover:text-rose-600 cursor-pointer shadow-sm"
          >
            <LogOut className="h-4 w-4 text-rose-600" />
            Logout Securely
          </button>
        </div>
      </div>

      {/* 1. Profile */}
      <form onSubmit={handleSaveProfile} className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <User className="h-4 w-4 text-[#C9A227]" />
          <h2 className="text-base font-bold text-[#171717]">Profile</h2>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => photoRef.current?.click()}
            className="relative h-16 w-16 rounded-2xl border-2 border-[#C9A227] bg-[#F7F8FA] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer shadow-sm"
          >
            {photoDataUrl ? (
              <img src={photoDataUrl} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              <span className="font-display text-xl text-[#171717]">
                {fullName.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="absolute bottom-0.5 right-0.5 h-5 w-5 rounded-md bg-[#171717] text-[#C9A227] flex items-center justify-center shadow">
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
          <div className="text-xs text-[#777777]">
            <p className="text-[#171717] font-semibold">{profile.email}</p>
            <p className="font-mono font-bold text-[#C9A227] mt-0.5">RIKZEN ID: {profile.rikzenId}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#777777] mb-1">Full Name</label>
            <input
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3.5 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#777777] mb-1">Mobile Number</label>
            <input
              type="tel"
              required
              maxLength={24}
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3.5 text-sm font-mono text-[#171717] focus:border-[#C9A227] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="min-h-[42px] px-5 rounded-xl bg-[#171717] text-xs font-semibold text-white hover:bg-[#333333] cursor-pointer shadow-md"
        >
          {savingProfile ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      {/* 2. Security: Biometrics & Auto-Lock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Timer className="h-4 w-4 text-[#C9A227]" />
            <h2 className="text-base font-bold text-[#171717]">Preferences</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#777777] mb-1">Auto-Lock Inactivity Timer</label>
              <select
                value={settings?.autoLockMinutes ?? 5}
                onChange={(e) => void updateSettings({ autoLockMinutes: Number(e.target.value) })}
                className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
              >
                <option value={1}>1 minute</option>
                <option value={2}>2 minutes</option>
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#777777] mb-1">
                Clipboard Auto-Clear (Vault Passwords)
              </label>
              <select
                value={settings?.clipboardClearSeconds ?? 30}
                onChange={(e) =>
                  void updateSettings({ clipboardClearSeconds: Number(e.target.value) })
                }
                className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
              >
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
                <option value={120}>2 minutes</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#777777] mb-1">Currency</label>
                <select
                  value={sym}
                  onChange={(e) => void updateSettings({ currencySymbol: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
                >
                  <option value="₹">₹ INR</option>
                  <option value="$">$ USD</option>
                  <option value="€">€ EUR</option>
                  <option value="£">£ GBP</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#777777] mb-1">Default Interest</label>
                <select
                  value={settings?.defaultInterestMethod ?? 'simple'}
                  onChange={(e) =>
                    void updateSettings({
                      defaultInterestMethod: e.target.value as 'simple' | 'compound',
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3 text-sm text-[#171717] focus:border-[#C9A227] focus:outline-none"
                >
                  <option value="simple">Simple</option>
                  <option value="compound">Compound</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Biometrics */}
        <div className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-5 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Fingerprint className="h-4 w-4 text-[#C9A227]" />
              <h2 className="text-base font-bold text-[#171717]">Biometric Authentication</h2>
            </div>
            <p className="text-xs text-[#777777] leading-relaxed">
              Use TouchID, FaceID, or Windows Hello for frictionless authentication on supported devices.
            </p>
            <div className="rounded-2xl bg-[#F7F8FA] border border-[#E8E8E8] p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-[#171717]">
                  {biometricSupported ? 'Biometrics Available' : 'Not Supported'}
                </p>
                <p className="text-xs text-[#777777]">
                  {profile.biometricEnabled ? 'Enabled on this device' : 'Disabled'}
                </p>
              </div>
              <button
                type="button"
                disabled={!biometricSupported || bioBusy}
                onClick={() => void handleToggleBiometric()}
                className="min-h-[40px] px-4 rounded-xl bg-[#171717] text-xs font-semibold text-white hover:bg-[#333333] disabled:opacity-40 cursor-pointer shadow-sm"
              >
                {bioBusy ? '...' : profile.biometricEnabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Devices Management */}
      <div className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-4 w-4 text-[#C9A227]" />
          <h2 className="text-base font-bold text-[#171717]">Registered Devices</h2>
        </div>

        {devices.length === 0 ? (
          <p className="text-xs text-[#777777]">No registered devices yet.</p>
        ) : (
          <div className="divide-y divide-[#E8E8E8]">
            {devices.map((dev) => {
              const isThisDevice = dev.deviceKey === currentDeviceKey;
              return (
                <div key={dev.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#171717] truncate">
                      {dev.deviceName} {isThisDevice ? '· This Device' : ''}
                    </p>
                    <p className="text-xs text-[#777777]">
                      {dev.platform} ·{' '}
                      <span className={dev.trusted ? 'text-emerald-600 font-medium' : 'text-amber-600'}>
                        {dev.trusted ? 'Trusted for QR Check' : 'Untrusted'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleDeviceTrust(dev)}
                      className="min-h-[36px] px-3.5 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] text-xs font-semibold text-[#171717] hover:border-[#C9A227] cursor-pointer"
                    >
                      {dev.trusted ? 'Revoke Trust' : 'Trust Device'}
                    </button>
                    {!isThisDevice && (
                      <button
                        type="button"
                        onClick={() => void removeDevice(dev.id)}
                        className="h-9 w-9 rounded-xl flex items-center justify-center text-[#777777] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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

      {/* 4. Backup, Recovery, Export & PWA Install */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#C9A227]" />
            <h2 className="text-base font-bold text-[#171717]">Backup & Recovery Key</h2>
          </div>
          <p className="text-xs text-[#777777] leading-relaxed">
            Rotate your offline Recovery Key at any time. If your Vault is currently unlocked, the
            new Recovery Key also links to your AES-256 Vault Master Key for recovery.
          </p>

          {freshRecoveryKey && (
            <div className="rounded-2xl bg-[#F7F8FA] border border-[#C9A227]/45 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#C9A227] font-bold">New Recovery Key (Save Now)</span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(freshRecoveryKey);
                    setCopiedKey(true);
                    window.setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-[#171717] font-semibold cursor-pointer"
                >
                  {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="font-mono text-sm font-bold text-[#171717] text-center select-all bg-white p-3 rounded-xl border border-[#E8E8E8]">
                {freshRecoveryKey}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={rotatingKey}
              onClick={() => void handleRotateRecovery()}
              className="min-h-[42px] px-4 rounded-xl bg-[#171717] text-xs font-semibold text-white hover:bg-[#333333] cursor-pointer shadow-sm"
            >
              {rotatingKey ? 'Generating...' : 'Generate New Recovery Key'}
            </button>
            <button
              type="button"
              onClick={handleExportEncryptedBackup}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] text-xs font-semibold text-[#171717] hover:border-[#C9A227] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#C9A227]" />
              Encrypted Backup JSON
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Download className="h-4 w-4 text-[#C9A227]" />
              <h2 className="text-base font-bold text-[#171717]">Export & Install App</h2>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  exportFinancialRecordsCsv(
                    financialRecords.filter((r) => r.recordType === 'interest'),
                    sym,
                    `RIKZEN-interest-${todayIsoDate()}.csv`
                  )
                }
                className="min-h-[40px] px-3.5 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] text-xs font-semibold text-[#171717] hover:border-[#C9A227] cursor-pointer"
              >
                Export Interest CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  exportFinancialRecordsCsv(
                    financialRecords.filter((r) => r.recordType === 'udhar'),
                    sym,
                    `RIKZEN-udhar-${todayIsoDate()}.csv`
                  )
                }
                className="min-h-[40px] px-3.5 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] text-xs font-semibold text-[#171717] hover:border-[#C9A227] cursor-pointer"
              >
                Export Udhar CSV
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E8E8E8] flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#171717]">Install RIKZEN SAFE</p>
              <p className="text-xs text-[#777777]">Install on Android, iOS, or Desktop</p>
            </div>
            <PWAInstallButton showAlwaysInSettings />
          </div>
        </div>
      </div>

      {/* 5. Privacy & Security Audit Log */}
      <div className="rounded-3xl bg-white border border-[#E8E8E8] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Shield className="h-4 w-4 text-[#C9A227]" />
          <h2 className="text-base font-bold text-[#171717]">Privacy & Security Activity</h2>
        </div>

        <p className="text-xs text-[#777777] leading-relaxed">
          All password entries and documents are encrypted locally in your browser with AES-256-GCM
          before Firestore storage. Plaintext passwords, PINs, and encryption keys are never saved
          remotely or cached by the service worker.
        </p>

        {securityEvents.length > 0 && (
          <div className="divide-y divide-[#E8E8E8] max-h-56 overflow-y-auto pr-1">
            {securityEvents.slice(0, 10).map((ev) => (
              <div key={ev.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[#171717] font-semibold truncate">{ev.details}</p>
                  <p className="text-[#777777] truncate">
                    {ev.deviceName} · {ev.eventType.replace(/_/g, ' ')}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#777777] shrink-0">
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

      {/* 6. Danger Zone: Delete Account */}
      <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Delete RIKZEN SAFE Account
          </h2>
          <p className="text-xs text-[#777777]">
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

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E8E8E8] shadow-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-700">
              Permanently Delete Account?
            </h3>
            <p className="text-xs text-[#777777] leading-relaxed">
              This action is irreversible and removes every record stored in your RIKZEN SAFE
              account. Type <span className="font-mono font-bold text-[#171717]">DELETE</span> to confirm.
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE"
              className="w-full min-h-[44px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] px-3.5 text-sm font-mono text-[#171717] focus:border-rose-500 focus:outline-none"
            />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E8E8E8] text-sm font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => void handleConfirmDeleteAccount()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer shadow-md"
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
