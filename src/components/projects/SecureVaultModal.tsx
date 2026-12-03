import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useSafe } from '../../context/SafeContext';
import {
  detectProhibitedVaultData,
  evaluatePasswordStrength,
  generateStrongPassword,
} from '../../lib/crypto';
import type { DecryptedVaultPayload, PasswordVaultRecord } from '../../types';

interface SecureVaultModalProps {
  onClose: () => void;
  filterProjectId?: string;
  defaultProjectName?: string;
  defaultLoginEmail?: string;
  defaultUsername?: string;
  defaultUrl?: string;
  onSelectEntry?: (entryId: string, accountName: string) => void;
}

export const SecureVaultModal: React.FC<SecureVaultModalProps> = ({
  onClose,
  filterProjectId,
  defaultProjectName,
  defaultLoginEmail,
  defaultUsername,
  defaultUrl,
  onSelectEntry,
}) => {
  const {
    vaultEntries,
    settings,
    isVaultConfigured,
    isVaultUnlocked,
    setupVaultMasterPassword,
    unlockVault,
    lockVault,
    saveVaultEntry,
    updateVaultEntry,
    deleteVaultEntry,
    decryptVaultEntry,
    pushToast,
  } = useSafe();

  const [masterInput, setMasterInput] = useState('');
  const [masterConfirm, setMasterConfirm] = useState('');
  const [showMaster, setShowMaster] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Decrypted cache in memory ONLY while modal is open & vault unlocked
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DecryptedVaultPayload>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, number>>({});
  const [historyOpenId, setHistoryOpenId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Add / Edit form
  const [showForm, setShowForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PasswordVaultRecord | null>(null);
  const [accountName, setAccountName] = useState('');
  const [category, setCategory] = useState('Website Admin');
  const [loginEmail, setLoginEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [url, setUrl] = useState('');
  const [platform, setPlatform] = useState('Website Admin');
  const [notes, setNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  // Decrypt all entries when unlocked
  useEffect(() => {
    if (!isVaultUnlocked) {
      setDecryptedMap({});
      setRevealedIds({});
      return;
    }
    let active = true;
    void (async () => {
      const next: Record<string, DecryptedVaultPayload> = {};
      for (const entry of vaultEntries) {
        try {
          next[entry.id] = await decryptVaultEntry(entry);
        } catch {
          // Ignore unreadable entry
        }
      }
      if (active) setDecryptedMap(next);
    })();
    return () => {
      active = false;
    };
  }, [isVaultUnlocked, vaultEntries, decryptVaultEntry]);

  // Auto-hide revealed passwords countdown tick (1s interval)
  useEffect(() => {
    const ids = Object.keys(revealedIds);
    if (ids.length === 0) return;
    const timer = window.setInterval(() => {
      setRevealedIds((prev) => {
        const updated: Record<string, number> = {};
        for (const [id, secs] of Object.entries(prev)) {
          if (secs > 1) updated[id] = secs - 1;
        }
        return updated;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [revealedIds]);

  const handleSetupMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (masterInput.trim().length < 8) {
      setAuthError('Master password must be at least 8 characters.');
      return;
    }
    if (masterInput !== masterConfirm) {
      setAuthError('Master passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      await setupVaultMasterPassword(masterInput);
      setMasterInput('');
      setMasterConfirm('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Vault setup failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await unlockVault(masterInput);
      if (!res.ok) {
        setAuthError(res.error || 'Invalid master password.');
      } else {
        setMasterInput('');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const openAddForm = () => {
    setEditingEntry(null);
    setAccountName(defaultProjectName ? `${defaultProjectName} Admin` : '');
    setCategory('Website Admin');
    setLoginEmail(defaultLoginEmail || '');
    setUsername(defaultUsername || '');
    setPassword('');
    setUrl(defaultUrl || '');
    setPlatform('Website Admin');
    setNotes('');
    setShowForm(true);
  };

  const openEditForm = (entry: PasswordVaultRecord) => {
    const dec = decryptedMap[entry.id];
    setEditingEntry(entry);
    setAccountName(entry.accountName);
    setCategory(entry.category);
    setLoginEmail(dec?.loginEmail || '');
    setUsername(dec?.username || '');
    setPassword(dec?.password || '');
    setUrl(dec?.url || '');
    setPlatform(dec?.platform || entry.category);
    setNotes(dec?.notes || '');
    setShowForm(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim() || !password) {
      pushToast('error', 'Account label and password are required.');
      return;
    }
    const prohibited = detectProhibitedVaultData([accountName, notes, username]);
    if (prohibited) {
      pushToast('error', prohibited);
      return;
    }

    setSavingEntry(true);
    try {
      if (editingEntry) {
        await updateVaultEntry(editingEntry.id, {
          accountName: accountName.trim(),
          category,
          payload: {
            loginEmail: loginEmail.trim(),
            username: username.trim(),
            password,
            url: url.trim(),
            platform,
            projectId: decryptedMap[editingEntry.id]?.projectId || filterProjectId,
            notes: notes.trim(),
          },
        });
      } else {
        const newId = await saveVaultEntry({
          accountName: accountName.trim(),
          category,
          payload: {
            loginEmail: loginEmail.trim(),
            username: username.trim(),
            password,
            url: url.trim(),
            platform,
            projectId: filterProjectId,
            notes: notes.trim(),
          },
        });
        if (onSelectEntry) {
          onSelectEntry(newId, accountName.trim());
        }
      }
      setShowForm(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save encrypted credential.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleRevealToggle = (id: string) => {
    if (revealedIds[id]) {
      setRevealedIds((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    } else {
      setRevealedIds((prev) => ({ ...prev, [id]: 20 }));
    }
  };

  const handleCopyPassword = async (id: string, secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedId(id);
      const clearSecs = settings?.clipboardClearSeconds ?? 30;
      pushToast('success', `Password copied. Clipboard auto-clears in ${clearSecs}s.`);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 2500);
      window.setTimeout(() => {
        void navigator.clipboard.writeText('').catch(() => {});
      }, clearSecs * 1000);
    } catch {
      pushToast('error', 'Clipboard copy failed.');
    }
  };

  const visibleEntries = vaultEntries.filter((entry) => {
    if (!filterProjectId) return true;
    const dec = decryptedMap[entry.id];
    if (!dec?.projectId) return true;
    return dec.projectId === filterProjectId;
  });

  const strength = evaluatePasswordStrength(showForm ? password : masterInput);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E5EAF1] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1] shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                RIKZEN Secure Password Vault
              </h2>
              <p className="text-xs text-[#64748B]">
                AES-256-GCM client-side encryption · Zero plaintext storage in Firebase
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isVaultUnlocked && (
              <button
                type="button"
                onClick={lockVault}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] text-xs font-semibold text-[#172033] hover:border-amber-400 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-amber-600" />
                <span>Lock Vault</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
              aria-label="Close vault"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {!isVaultConfigured ? (
            <form onSubmit={handleSetupMaster} className="space-y-4 max-w-md mx-auto py-3">
              <div className="text-center space-y-1.5">
                <div className="h-12 w-12 mx-auto rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#172033]">
                  Create Vault Master Password
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Derives your local AES-256-GCM encryption key via PBKDF2-SHA256 (200,000 iterations).
                  Your master password is never stored in Firebase.
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Master Password</label>
                  <div className="relative">
                    <input
                      type={showMaster ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={masterInput}
                      onChange={(e) => setMasterInput(e.target.value)}
                      placeholder="Minimum 8 strong characters"
                      className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMaster((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                    >
                      {showMaster ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {masterInput && (
                    <div className="space-y-1 pt-1">
                      <div className="h-1.5 w-full rounded-full bg-[#E5EAF1] overflow-hidden">
                        <div
                          className={`h-full transition-all ${strength.colorClass}`}
                          style={{ width: `${strength.percent}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#64748B]">Strength: {strength.label}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Confirm Master Password</label>
                  <input
                    type={showMaster ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={masterConfirm}
                    onChange={(e) => setMasterConfirm(e.target.value)}
                    placeholder="Re-enter master password"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {authError && (
                <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? 'Generating AES-256 Key...' : 'Initialize Encrypted Secure Vault'}
              </button>
            </form>
          ) : !isVaultUnlocked ? (
            <form onSubmit={handleUnlock} className="space-y-4 max-w-md mx-auto py-4">
              <div className="text-center space-y-1.5">
                <div className="h-12 w-12 mx-auto rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Lock className="h-6 w-6" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#172033]">
                  Unlock Secure Vault
                </h3>
                <p className="text-xs text-[#64748B]">
                  Enter your master password to decrypt and manage saved platform credentials.
                </p>
              </div>

              <div className="relative">
                <input
                  type={showMaster ? 'text' : 'password'}
                  required
                  value={masterInput}
                  onChange={(e) => setMasterInput(e.target.value)}
                  placeholder="Enter Vault Master Password"
                  className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowMaster((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                >
                  {showMaster ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {authError && (
                <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
              >
                <Unlock className="h-4 w-4" />
                <span>{authBusy ? 'Verifying Key...' : 'Unlock Secure Vault'}</span>
              </button>
            </form>
          ) : showForm ? (
            <form onSubmit={handleSaveEntry} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#172033]">
                  {editingEntry ? 'Update Encrypted Credential' : 'Add Encrypted Platform Credential'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                >
                  Back to Vault List
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Credential Label *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Portfolio WP Admin"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Platform Category</label>
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setPlatform(e.target.value);
                    }}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="Website Admin">Website Admin</option>
                    <option value="Netlify">Netlify</option>
                    <option value="Firebase">Firebase</option>
                    <option value="GitHub">GitHub</option>
                    <option value="Hosting / cPanel">Hosting / cPanel</option>
                    <option value="Other Platform">Other Platform</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Login Email</label>
                  <input
                    type="email"
                    placeholder="admin@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Username</label>
                  <input
                    type="text"
                    placeholder="admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#172033]">Password *</label>
                    <button
                      type="button"
                      onClick={() => setPassword(generateStrongPassword({ length: 18 }))}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Generate Strong Password</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Enter or generate strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs font-mono text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                  {password && (
                    <div className="flex items-center gap-2 pt-1">
                      <div className="flex-1 h-1.5 rounded-full bg-[#E5EAF1] overflow-hidden">
                        <div
                          className={`h-full transition-all ${strength.colorClass}`}
                          style={{ width: `${strength.percent}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-[#64748B]">{strength.label}</span>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Login URL</label>
                  <input
                    type="url"
                    placeholder="https://example.com/admin"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#172033]">Encrypted Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Recovery hints or 2FA notes (never store CVV/ATM PIN/OTP)..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E5EAF1]">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                >
                  {savingEntry ? 'Encrypting...' : editingEntry ? 'Update Encrypted Entry' : 'Encrypt & Save'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-[#64748B]">
                  {visibleEntries.length} encrypted {visibleEntries.length === 1 ? 'credential' : 'credentials'} · Passwords auto-hide after 20s
                </p>
                <button
                  type="button"
                  onClick={openAddForm}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Credential</span>
                </button>
              </div>

              {visibleEntries.length === 0 ? (
                <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-8 text-center space-y-2">
                  <KeyRound className="h-7 w-7 mx-auto text-[#64748B]" />
                  <p className="text-sm font-semibold text-[#172033]">No Encrypted Passwords Yet</p>
                  <p className="text-xs text-[#64748B]">
                    Store website admin or platform passwords encrypted with AES-256-GCM and link them by reference.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E5EAF1] border border-[#E5EAF1] rounded-xl overflow-hidden">
                  {visibleEntries.map((entry) => {
                    const dec = decryptedMap[entry.id];
                    const remainingSecs = revealedIds[entry.id];
                    const isRevealed = Boolean(remainingSecs);
                    return (
                      <div key={entry.id} className="p-4 bg-white space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#172033] truncate">{entry.accountName}</p>
                            <p className="text-xs text-[#64748B] truncate">
                              {entry.category}
                              {dec?.loginEmail ? ` · ${dec.loginEmail}` : ''}
                              {dec?.username ? ` · @${dec.username}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {onSelectEntry && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectEntry(entry.id, entry.accountName);
                                  onClose();
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-[#2563EB] text-[11px] font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                              >
                                Link Reference
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditForm(entry)}
                              className="p-2 rounded-lg text-[#64748B] hover:text-[#2563EB] hover:bg-[#F5F7FA] cursor-pointer"
                              title="Edit credential"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(entry.id)}
                              className="p-2 rounded-lg text-[#64748B] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Securely delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {dec && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] border border-[#E5EAF1] px-3 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-xs text-[#172033] select-all truncate">
                                {isRevealed ? dec.password : '••••••••••••••'}
                              </span>
                              {isRevealed && (
                                <span className="text-[11px] font-mono text-amber-700 tabular-nums shrink-0">
                                  ({remainingSecs}s)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleRevealToggle(entry.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#172033] hover:text-[#2563EB] cursor-pointer"
                              >
                                {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                <span>{isRevealed ? 'Hide' : 'Reveal'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyPassword(entry.id, dec.password)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                              >
                                {copiedId === entry.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>{copiedId === entry.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryOpenId(historyOpenId === entry.id ? null : entry.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                <span>History ({dec.history?.length || 1})</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {historyOpenId === entry.id && dec?.history && (
                          <div className="rounded-lg bg-[#F8FAFC] border border-[#E5EAF1] p-3 space-y-1.5 text-[11px]">
                            <p className="font-semibold text-[#172033]">Password Update History</p>
                            {dec.history.map((h, i) => (
                              <div key={i} className="flex items-center justify-between gap-2 text-[#64748B]">
                                <span>{h.note}</span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {new Date(h.changedAt).toLocaleDateString('en-GB', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {deleteConfirmId === entry.id && (
                          <div className="flex items-center justify-between gap-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs">
                            <span className="font-semibold text-rose-800">
                              Permanently wipe this encrypted credential?
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(null)}
                                className="px-2.5 py-1 rounded-md bg-white border border-[#E5EAF1] text-xs font-semibold text-[#64748B] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteVaultEntry(entry.id);
                                  setDeleteConfirmId(null);
                                }}
                                className="px-2.5 py-1 rounded-md bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
