import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderLock,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSafe } from '../context/SafeContext';
import {
  detectProhibitedVaultData,
  evaluatePasswordStrength,
  generateStrongPassword,
} from '../lib/crypto';
import { formatDisplayDate, todayIsoDate } from '../lib/finance';
import { compressImageToDataUrl } from '../lib/imageUtils';
import type {
  DecryptedPasswordSecret,
  EncryptedDocument,
  PasswordVaultEntry,
  VaultSubTab,
} from '../types';

interface VaultViewProps {
  activeSubTab: VaultSubTab;
  onChangeSubTab: (sub: VaultSubTab) => void;
}

const DEFAULT_PWD_CATEGORIES = [
  'Gmail',
  'Social Media',
  'Applications',
  'Websites',
  'Personal Accounts',
];

const DEFAULT_DOC_CATEGORIES = [
  'Identity',
  'Financial',
  'Legal',
  'Medical',
  'Personal Note',
  'Other',
];

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const VaultView: React.FC<VaultViewProps> = ({ activeSubTab, onChangeSubTab }) => {
  const {
    profile,
    settings,
    isVaultUnlocked,
    setupVaultPassphrase,
    unlockVault,
    lockVault,
    resetVaultPassphraseWithRecovery,
    passwordEntries,
    addPasswordEntry,
    updatePasswordEntry,
    toggleFavoritePassword,
    deletePasswordEntry,
    decryptPasswordEntry,
    documents,
    addEncryptedDocument,
    updateDocumentMetadata,
    deleteEncryptedDocument,
    decryptDocumentFile,
    decryptDocumentDescription,
    pushToast,
  } = useSafe();

  // Separate Vault Gate State
  const [vaultPassInput, setVaultPassInput] = useState('');
  const [vaultConfirmInput, setVaultConfirmInput] = useState('');
  const [vaultRecoveryInput, setVaultRecoveryInput] = useState('');
  const [showVaultRecoveryMode, setShowVaultRecoveryMode] = useState(false);
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState('');

  // Password Vault State
  const [pwdSearch, setPwdSearch] = useState('');
  const [pwdCategoryFilter, setPwdCategoryFilter] = useState('All');
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DecryptedPasswordSecret>>({});
  const [revealedPwdIds, setRevealedPwdIds] = useState<Record<string, boolean>>({});
  const [clipboardTimer, setClipboardTimer] = useState<number>(0);
  const clipboardIntervalRef = useRef<number | null>(null);

  // Add/Edit Password Modal
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [editingPwdEntry, setEditingPwdEntry] = useState<PasswordVaultEntry | null>(null);
  const [accName, setAccName] = useState('');
  const [accCategory, setAccCategory] = useState('Gmail');
  const [customCategory, setCustomCategory] = useState('');
  const [accUsername, setAccUsername] = useState('');
  const [accEmail, setAccEmail] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [accUrl, setAccUrl] = useState('');
  const [accNotes, setAccNotes] = useState('');
  const [accFavorite, setAccFavorite] = useState(false);
  const [showModalPwd, setShowModalPwd] = useState(false);
  const [genLength, setGenLength] = useState(16);
  const [pwdFormError, setPwdFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingPwd, setDeletingPwd] = useState<PasswordVaultEntry | null>(null);

  // Document Safe State
  const [docSearch, setDocSearch] = useState('');
  const [docCategoryFilter, setDocCategoryFilter] = useState('All');
  const [showDocModal, setShowDocModal] = useState(false);
  const [docUploadMode, setDocUploadMode] = useState<'file' | 'note'>('file');
  const [editingDoc, setEditingDoc] = useState<EncryptedDocument | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Personal Note');
  const [docCustomCategory, setDocCustomCategory] = useState('');
  const [docDate, setDocDate] = useState(todayIsoDate());
  const [docDescription, setDocDescription] = useState('');
  const [docNoteContent, setDocNoteContent] = useState('');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    bytes: Uint8Array;
  } | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<EncryptedDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    item: EncryptedDocument;
    description: string;
    blobUrl?: string;
    textContent?: string;
  } | null>(null);

  useEffect(() => {
    if (!isVaultUnlocked) {
      setDecryptedMap({});
      setRevealedPwdIds({});
      if (previewDoc?.blobUrl) {
        URL.revokeObjectURL(previewDoc.blobUrl);
      }
      setPreviewDoc(null);
    }
  }, [isVaultUnlocked, previewDoc?.blobUrl]);

  useEffect(() => {
    if (!isVaultUnlocked) return;
    let cancelled = false;
    const run = async () => {
      const next: Record<string, DecryptedPasswordSecret> = {};
      for (const entry of passwordEntries) {
        try {
          next[entry.id] = await decryptPasswordEntry(entry);
        } catch {
          // skip
        }
      }
      if (!cancelled) setDecryptedMap(next);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [isVaultUnlocked, passwordEntries, decryptPasswordEntry]);

  useEffect(() => {
    return () => {
      if (clipboardIntervalRef.current) window.clearInterval(clipboardIntervalRef.current);
      if (previewDoc?.blobUrl) URL.revokeObjectURL(previewDoc.blobUrl);
    };
  }, [previewDoc?.blobUrl]);

  const copyWithAutoClear = async (value: string, label: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    const seconds = settings?.clipboardClearSeconds ?? 30;
    pushToast('success', `${label} copied. Auto-clears in ${seconds}s.`);

    if (clipboardIntervalRef.current) window.clearInterval(clipboardIntervalRef.current);
    let remaining = seconds;
    setClipboardTimer(remaining);

    clipboardIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      setClipboardTimer(remaining);
      if (remaining <= 0) {
        if (clipboardIntervalRef.current) window.clearInterval(clipboardIntervalRef.current);
        clipboardIntervalRef.current = null;
        void navigator.clipboard.writeText('').catch(() => {});
      }
    }, 1000);
  };

  const handleSetupVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    if (vaultPassInput.length < 6) {
      setGateError('Vault Master Password must be at least 6 characters.');
      return;
    }
    if (vaultPassInput !== vaultConfirmInput) {
      setGateError('Passwords do not match.');
      return;
    }
    setGateBusy(true);
    try {
      await setupVaultPassphrase(vaultPassInput, vaultRecoveryInput || undefined);
      setVaultPassInput('');
      setVaultConfirmInput('');
      setVaultRecoveryInput('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to configure vault.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    setGateBusy(true);
    const res = await unlockVault(vaultPassInput);
    setGateBusy(false);
    if (!res.ok) {
      setGateError(res.error || 'Incorrect Vault Password.');
    } else {
      setVaultPassInput('');
    }
  };

  const handleRecoverVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    if (vaultPassInput.length < 6) {
      setGateError('New Vault Master Password must be at least 6 characters.');
      return;
    }
    setGateBusy(true);
    const res = await resetVaultPassphraseWithRecovery(vaultRecoveryInput, vaultPassInput);
    setGateBusy(false);
    if (!res.ok) {
      setGateError(res.error || 'Vault recovery failed.');
    } else {
      setShowVaultRecoveryMode(false);
      setVaultPassInput('');
      setVaultRecoveryInput('');
    }
  };

  if (!profile) return null;

  if (!profile.vaultConfigured) {
    return (
      <div className="max-w-lg mx-auto py-6">
        <form onSubmit={handleSetupVault} className="rounded-3xl bg-white border border-[#E5EAF1] p-6 sm:p-7 space-y-5 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#172033]">
                Activate Encrypted Vault
              </h1>
              <p className="text-xs text-[#64748B] mt-0.5">
                Client-side AES-256-GCM Zero-Knowledge Security
              </p>
            </div>
          </div>

          <p className="text-sm text-[#64748B] leading-relaxed">
            Create a dedicated <span className="text-[#172033] font-semibold">Vault Master Password</span>{' '}
            separate from your Google sign-in. Your passwords and private documents are encrypted
            locally on your device before saving to Firestore.
          </p>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">
                New Vault Master Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={vaultPassInput}
                onChange={(e) => setVaultPassInput(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">
                Confirm Vault Master Password *
              </label>
              <input
                type="password"
                required
                value={vaultConfirmInput}
                onChange={(e) => setVaultConfirmInput(e.target.value)}
                placeholder="Re-enter vault password"
                className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">
                Link Account Recovery Key (Optional)
              </label>
              <input
                type="text"
                value={vaultRecoveryInput}
                onChange={(e) => setVaultRecoveryInput(e.target.value.toUpperCase())}
                placeholder="RKZ-XXXX-XXXX-XXXX-XXXX"
                className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {gateError && <p className="text-xs text-rose-600">{gateError}</p>}

          <button
            type="submit"
            disabled={gateBusy}
            className="w-full min-h-[48px] rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
          >
            {gateBusy ? 'Generating AES-256 Key...' : 'Activate Encrypted Vault'}
          </button>
        </form>
      </div>
    );
  }

  if (!isVaultUnlocked) {
    return (
      <div className="max-w-md mx-auto py-8">
        {!showVaultRecoveryMode ? (
          <form onSubmit={handleUnlockVault} className="rounded-3xl bg-white border border-[#E5EAF1] p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="text-center space-y-2">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <Lock className="h-7 w-7" />
              </div>
              <h1 className="font-display text-xl font-bold text-[#172033]">
                Vault Authentication Required
              </h1>
              <p className="text-xs text-[#64748B]">
                Enter your Vault Master Password to decrypt your passwords and private documents.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1.5">Vault Master Password</label>
              <input
                type="password"
                required
                autoFocus
                value={vaultPassInput}
                onChange={(e) => setVaultPassInput(e.target.value)}
                placeholder="Enter Vault Master Password"
                className="w-full min-h-[48px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {gateError && <p className="text-xs text-rose-600">{gateError}</p>}

            <button
              type="submit"
              disabled={gateBusy}
              className="w-full min-h-[48px] rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
            >
              {gateBusy ? 'Decrypting Vault Key...' : 'Unlock Vault'}
            </button>

            {profile.recoveryWrappedMek && (
              <button
                type="button"
                onClick={() => {
                  setGateError('');
                  setVaultPassInput('');
                  setShowVaultRecoveryMode(true);
                }}
                className="w-full text-xs text-[#64748B] hover:text-[#2563EB] py-1 cursor-pointer"
              >
                Forgot Vault Password? Recover with Recovery Key
              </button>
            )}
          </form>
        ) : (
          <form onSubmit={handleRecoverVault} className="rounded-3xl bg-white border border-[#E5EAF1] p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#172033]">
                Recover Vault Access
              </h2>
              <button
                type="button"
                onClick={() => setShowVaultRecoveryMode(false)}
                className="p-2 text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Account Recovery Key</label>
                <input
                  type="text"
                  required
                  value={vaultRecoveryInput}
                  onChange={(e) => setVaultRecoveryInput(e.target.value.toUpperCase())}
                  placeholder="RKZ-XXXX-XXXX-XXXX-XXXX"
                  className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">
                  New Vault Master Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={vaultPassInput}
                  onChange={(e) => setVaultPassInput(e.target.value)}
                  placeholder="Enter new vault password"
                  className="w-full min-h-[46px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            {gateError && <p className="text-xs text-rose-600">{gateError}</p>}

            <button
              type="submit"
              disabled={gateBusy}
              className="w-full min-h-[46px] rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
            >
              {gateBusy ? 'Recovering...' : 'Reset Vault Password & Unlock'}
            </button>
          </form>
        )}
      </div>
    );
  }

  const allPwdCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_PWD_CATEGORIES);
    passwordEntries.forEach((e) => set.add(e.category));
    return ['All', 'Favorites', ...Array.from(set)];
  }, [passwordEntries]);

  const allDocCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_DOC_CATEGORIES);
    documents.forEach((d) => set.add(d.category));
    return ['All', ...Array.from(set)];
  }, [documents]);

  const filteredPasswords = useMemo(() => {
    const q = pwdSearch.trim().toLowerCase();
    return passwordEntries.filter((entry) => {
      if (pwdCategoryFilter === 'Favorites' && !entry.isFavorite) return false;
      if (
        pwdCategoryFilter !== 'All' &&
        pwdCategoryFilter !== 'Favorites' &&
        entry.category !== pwdCategoryFilter
      ) {
        return false;
      }
      if (q) {
        const dec = decryptedMap[entry.id];
        const hay = `${entry.accountName} ${entry.category} ${dec?.username || ''} ${dec?.email || ''} ${dec?.websiteUrl || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [passwordEntries, pwdCategoryFilter, pwdSearch, decryptedMap]);

  const filteredDocuments = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (docCategoryFilter !== 'All' && d.category !== docCategoryFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.fileName} ${d.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, docCategoryFilter, docSearch]);

  const openAddPasswordModal = () => {
    setEditingPwdEntry(null);
    setAccName('');
    setAccCategory('Gmail');
    setCustomCategory('');
    setAccUsername('');
    setAccEmail('');
    setAccPassword('');
    setAccUrl('');
    setAccNotes('');
    setAccFavorite(false);
    setShowModalPwd(false);
    setPwdFormError('');
    setShowPwdModal(true);
  };

  const openEditPasswordModal = (entry: PasswordVaultEntry) => {
    const dec = decryptedMap[entry.id];
    setEditingPwdEntry(entry);
    setAccName(entry.accountName);
    if (DEFAULT_PWD_CATEGORIES.includes(entry.category)) {
      setAccCategory(entry.category);
      setCustomCategory('');
    } else {
      setAccCategory('Custom');
      setCustomCategory(entry.category);
    }
    setAccUsername(dec?.username || '');
    setAccEmail(dec?.email || '');
    setAccPassword(dec?.password || '');
    setAccUrl(dec?.websiteUrl || '');
    setAccNotes(dec?.notes || '');
    setAccFavorite(entry.isFavorite);
    setShowModalPwd(false);
    setPwdFormError('');
    setShowPwdModal(true);
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFormError('');
    const finalCat =
      accCategory === 'Custom' ? customCategory.trim() || 'Personal Accounts' : accCategory;
    const blocked = detectProhibitedVaultData([
      accName,
      accUsername,
      accEmail,
      accPassword,
      accNotes,
    ]);
    if (blocked) {
      setPwdFormError(blocked);
      return;
    }
    if (!accName.trim() || !accPassword) {
      setPwdFormError('Account name and password are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        accountName: accName.trim(),
        category: finalCat,
        isFavorite: accFavorite,
        secret: {
          username: accUsername.trim(),
          email: accEmail.trim(),
          password: accPassword,
          websiteUrl: accUrl.trim(),
          notes: accNotes.trim(),
        },
      };
      if (editingPwdEntry) {
        await updatePasswordEntry(editingPwdEntry.id, payload);
      } else {
        await addPasswordEntry(payload);
      }
      setShowPwdModal(false);
    } catch (err) {
      setPwdFormError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const openAddDocModal = (mode: 'file' | 'note' = 'file') => {
    setEditingDoc(null);
    setDocUploadMode(mode);
    setDocTitle('');
    setDocCategory(mode === 'note' ? 'Personal Note' : 'Identity');
    setDocCustomCategory('');
    setDocDate(todayIsoDate());
    setDocDescription('');
    setDocNoteContent('');
    setSelectedFile(null);
    setShowDocModal(true);
  };

  const openEditDocModal = async (item: EncryptedDocument) => {
    const desc = await decryptDocumentDescription(item);
    setEditingDoc(item);
    setDocTitle(item.title);
    if (DEFAULT_DOC_CATEGORIES.includes(item.category)) {
      setDocCategory(item.category);
      setDocCustomCategory('');
    } else {
      setDocCategory('Custom');
      setDocCustomCategory(item.category);
    }
    setDocDate(item.docDate);
    setDocDescription(desc);
    setShowDocModal(true);
  };

  const handleDocumentFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.type.startsWith('image/') && file.size > 450000) {
        const dataUrl = await compressImageToDataUrl(file, 1280, 0.8);
        const base64 = dataUrl.split(',')[1] || '';
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        setSelectedFile({
          name: file.name,
          mimeType: 'image/jpeg',
          bytes,
        });
      } else {
        if (file.size > 640000) {
          pushToast('error', 'Encrypted private document limit is 625 KB per file.');
          return;
        }
        const buf = await file.arrayBuffer();
        setSelectedFile({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          bytes: new Uint8Array(buf),
        });
      }
      if (!docTitle) {
        setDocTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    } catch {
      pushToast('error', 'Unable to read selected file.');
    }
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) {
      pushToast('error', 'Document title is required.');
      return;
    }
    const finalCat =
      docCategory === 'Custom' ? docCustomCategory.trim() || 'Personal Note' : docCategory;

    setSaving(true);
    try {
      if (editingDoc) {
        await updateDocumentMetadata(editingDoc.id, {
          title: docTitle.trim(),
          category: finalCat,
          docDate,
          description: docDescription,
        });
      } else if (docUploadMode === 'note') {
        if (!docNoteContent.trim()) {
          pushToast('error', 'Please enter note content.');
          setSaving(false);
          return;
        }
        const bytes = new TextEncoder().encode(docNoteContent);
        await addEncryptedDocument({
          title: docTitle.trim(),
          category: finalCat,
          fileName: `${docTitle.trim().slice(0, 40).replace(/\s+/g, '_')}.txt`,
          mimeType: 'text/plain',
          docDate,
          description: docDescription,
          contentBytes: bytes,
        });
      } else {
        if (!selectedFile) {
          pushToast('error', 'Please choose a file to encrypt.');
          setSaving(false);
          return;
        }
        await addEncryptedDocument({
          title: docTitle.trim(),
          category: finalCat,
          fileName: selectedFile.name,
          mimeType: selectedFile.mimeType,
          docDate,
          description: docDescription,
          contentBytes: selectedFile.bytes,
        });
      }
      setShowDocModal(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save encrypted document.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenDocumentPreview = async (item: EncryptedDocument) => {
    try {
      const [bytes, desc] = await Promise.all([
        decryptDocumentFile(item),
        decryptDocumentDescription(item),
      ]);
      if (item.mimeType.startsWith('text/')) {
        const textContent = new TextDecoder().decode(bytes);
        setPreviewDoc({ item, description: desc, textContent });
      } else {
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: item.mimeType });
        const blobUrl = URL.createObjectURL(blob);
        setPreviewDoc({ item, description: desc, blobUrl });
      }
    } catch {
      pushToast('error', 'Unable to decrypt document.');
    }
  };

  const handleDownloadDecryptedDoc = async (item: EncryptedDocument) => {
    try {
      const bytes = await decryptDocumentFile(item);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: item.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushToast('success', `Decrypted and downloaded ${item.fileName}`);
    } catch {
      pushToast('error', 'Decryption failed.');
    }
  };

  const pwdStrength = evaluatePasswordStrength(accPassword);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            {activeSubTab === 'passwords' ? 'Password Vault' : 'Document Safe'}
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            AES-256-GCM encrypted on-device · Unlocked in memory only
            {clipboardTimer > 0 ? ` · Clipboard clears in ${clipboardTimer}s` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={lockVault}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#172033] hover:border-[#2563EB] whitespace-nowrap cursor-pointer shadow-sm"
          >
            <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
            Lock Vault
          </button>
          <button
            type="button"
            onClick={() =>
              activeSubTab === 'passwords' ? openAddPasswordModal() : openAddDocModal('file')
            }
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer shadow-md"
          >
            <Plus className="h-4 w-4" />
            {activeSubTab === 'passwords' ? 'Add Login' : 'Add Document'}
          </button>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1]">
        <button
          type="button"
          onClick={() => onChangeSubTab('passwords')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'passwords'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[#64748B] hover:text-[#172033]'
          }`}
        >
          Password Vault ({passwordEntries.length})
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab('documents')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'documents'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[#64748B] hover:text-[#172033]'
          }`}
        >
          Document Safe ({documents.length})
        </button>
      </div>

      {activeSubTab === 'passwords' ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-4 py-3 flex items-center gap-2.5 text-xs text-[#64748B]">
            <ShieldCheck className="h-4 w-4 text-[#2563EB] shrink-0" />
            <span>
              Store Gmail, app, website, and personal account logins. Never store OTPs, ATM PINs,
              or card CVV codes.
            </span>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pwdSearch}
                onChange={(e) => setPwdSearch(e.target.value)}
                placeholder="Search accounts, emails, usernames, or categories..."
                className="w-full min-h-[44px] rounded-xl bg-white border border-[#E5EAF1] pl-10 pr-4 text-sm text-[#172033] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none shadow-sm"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {allPwdCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPwdCategoryFilter(cat)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    pwdCategoryFilter === cat
                      ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/40'
                      : 'bg-white text-[#64748B] border border-[#E5EAF1] hover:text-[#172033]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredPasswords.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E5EAF1] p-10 text-center space-y-3 shadow-sm">
              <KeyRound className="h-10 w-10 text-[#2563EB]/60 mx-auto" />
              <p className="text-base font-bold text-[#172033]">No saved credentials yet</p>
              <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                Add your Gmail, social media, app, and website logins. Everything is encrypted
                client-side with AES-256-GCM.
              </p>
              <button
                type="button"
                onClick={openAddPasswordModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
              >
                <Plus className="h-4 w-4" />
                Add First Credential
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredPasswords.map((entry) => {
                const dec = decryptedMap[entry.id];
                const isRevealed = Boolean(revealedPwdIds[entry.id]);
                const strength = evaluatePasswordStrength(dec?.password || '');

                return (
                  <div
                    key={entry.id}
                    className="rounded-2xl bg-white border border-[#E5EAF1] p-5 space-y-3.5 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-[#172033] truncate">
                            {entry.accountName}
                          </h3>
                          <p className="text-xs text-[#64748B]">
                            {entry.category} · Strength: {strength.label}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void toggleFavoritePassword(entry)}
                            className={`h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer ${
                              entry.isFavorite
                                ? 'text-[#C5A34A]'
                                : 'text-[#64748B] hover:text-[#172033]'
                            }`}
                            aria-label="Toggle favorite"
                          >
                            <Star
                              className="h-4 w-4"
                              fill={entry.isFavorite ? '#C5A34A' : 'none'}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPasswordModal(entry)}
                            className="h-9 w-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#172033] cursor-pointer"
                            aria-label="Edit login"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPwd(entry)}
                            className="h-9 w-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-rose-600 cursor-pointer"
                            aria-label="Delete login"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {dec ? (
                        <div className="space-y-2.5 pt-2 border-t border-[#E5EAF1] text-xs">
                          {(dec.username || dec.email) && (
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-[#64748B]">Login ID</span>
                                <p className="text-sm font-semibold text-[#172033] truncate">
                                  {dec.email || dec.username}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void copyWithAutoClear(dec.email || dec.username, 'Username')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#E5EAF1] text-[#64748B] hover:text-[#172033] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                Copy
                              </button>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[#64748B]">Password</span>
                              <p className="font-mono-num text-sm font-bold text-[#172033] truncate">
                                {isRevealed ? dec.password : '••••••••••••'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPwdIds((prev) => ({
                                    ...prev,
                                    [entry.id]: !prev[entry.id],
                                  }))
                                }
                                className="h-9 w-9 rounded-lg border border-[#E5EAF1] flex items-center justify-center text-[#64748B] hover:text-[#172033] cursor-pointer"
                                aria-label={isRevealed ? 'Hide password' : 'Show password'}
                              >
                                {isRevealed ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyWithAutoClear(dec.password, 'Password')}
                                className="min-h-[36px] px-3 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-semibold hover:bg-[#2563EB] hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                Copy
                              </button>
                            </div>
                          </div>

                          {dec.websiteUrl && isSafeExternalUrl(dec.websiteUrl) && (
                            <a
                              href={
                                dec.websiteUrl.startsWith('http')
                                  ? dec.websiteUrl
                                  : `https://${dec.websiteUrl}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#2563EB] hover:underline truncate max-w-full font-medium"
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              <span className="truncate">{dec.websiteUrl}</span>
                            </a>
                          )}

                          {dec.notes && (
                            <p className="text-[11px] text-[#64748B] line-clamp-2">{dec.notes}</p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-[#64748B]">Decrypting...</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Document Safe Section */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search encrypted PDFs, images, and notes..."
                className="w-full min-h-[44px] rounded-xl bg-white border border-[#E5EAF1] pl-10 pr-4 text-sm text-[#172033] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none shadow-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => openAddDocModal('note')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2563EB]/40 bg-[#EFF6FF] px-4 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors whitespace-nowrap cursor-pointer shadow-sm"
            >
              <FileText className="h-4 w-4" />
              New Secure Note
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {allDocCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setDocCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  docCategoryFilter === cat
                    ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/40'
                    : 'bg-white text-[#64748B] border border-[#E5EAF1] hover:text-[#172033]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E5EAF1] p-10 text-center space-y-3 shadow-sm">
              <FolderLock className="h-10 w-10 text-[#2563EB]/60 mx-auto" />
              <p className="text-base font-bold text-[#172033]">No private documents yet</p>
              <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                Upload PDFs, ID photos, or write encrypted personal notes. Files are encrypted
                before storage with zero public links.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => openAddDocModal('file')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
                >
                  <Upload className="h-4 w-4" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => openAddDocModal('note')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] px-4 py-2.5 text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
                >
                  <FileText className="h-4 w-4 text-[#2563EB]" />
                  Write Note
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredDocuments.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#E5EAF1] p-5 flex flex-col justify-between gap-4 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#172033] truncate">{item.title}</h3>
                        <p className="text-xs text-[#64748B]">
                          {item.category} · {formatDisplayDate(item.docDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void openEditDocModal(item)}
                          className="h-9 w-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#172033] cursor-pointer"
                          aria-label="Edit document"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingDoc(item)}
                          className="h-9 w-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-rose-600 cursor-pointer"
                          aria-label="Delete document"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-mono text-[#64748B] truncate">
                      {item.fileName} ({formatBytes(item.originalSize)})
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#E5EAF1]">
                    <button
                      type="button"
                      onClick={() => void handleOpenDocumentPreview(item)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-sm"
                    >
                      Decrypt & View
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadDecryptedDoc(item)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[#E5EAF1] bg-[#F5F7FA] text-xs font-semibold text-[#172033] hover:bg-[#EEEEEE] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Password Modal */}
      {showPwdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSavePassword}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#172033]">
                {editingPwdEntry ? 'Edit Login Credential' : 'Add Login Credential'}
              </h2>
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pwdFormError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-rose-800 text-xs leading-relaxed">
                {pwdFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Account Title *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="e.g. Personal Gmail, Netflix, HDFC Netbanking"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Category</label>
                <select
                  value={accCategory}
                  onChange={(e) => setAccCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                >
                  {DEFAULT_PWD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="Custom">Custom Category...</option>
                </select>
              </div>
            </div>

            {accCategory === 'Custom' && (
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Custom Category Name</label>
                <input
                  type="text"
                  maxLength={40}
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. Crypto Wallets, Hosting"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Email ID</label>
                <input
                  type="email"
                  value={accEmail}
                  onChange={(e) => setAccEmail(e.target.value)}
                  placeholder="user@gmail.com"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Username (Optional)</label>
                <input
                  type="text"
                  value={accUsername}
                  onChange={(e) => setAccUsername(e.target.value)}
                  placeholder="username123"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-[#64748B]">Password *</label>
                <button
                  type="button"
                  onClick={() => {
                    const generated = generateStrongPassword({ length: genLength });
                    setAccPassword(generated);
                    setShowModalPwd(true);
                  }}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Generate Strong Password
                </button>
              </div>
              <div className="relative">
                <input
                  type={showModalPwd ? 'text' : 'password'}
                  required
                  value={accPassword}
                  onChange={(e) => setAccPassword(e.target.value)}
                  placeholder="Secret password"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] pl-3.5 pr-12 text-sm font-mono text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowModalPwd((p) => !p)}
                  className="absolute right-3 top-3 text-[#64748B] hover:text-[#172033]"
                  aria-label="Toggle password visibility"
                >
                  {showModalPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {accPassword && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>Strength: <strong className="text-[#172033]">{pwdStrength.label}</strong></span>
                    <span>{pwdStrength.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-[#E5EAF1] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${pwdStrength.colorClass}`}
                      style={{ width: `${pwdStrength.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">Website URL (Optional)</label>
              <input
                type="text"
                value={accUrl}
                onChange={(e) => setAccUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">Notes (Optional)</label>
              <textarea
                rows={2}
                maxLength={500}
                value={accNotes}
                onChange={(e) => setAccNotes(e.target.value)}
                placeholder="Security questions, backup codes..."
                className="w-full rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#172033] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={accFavorite}
                onChange={(e) => setAccFavorite(e.target.checked)}
                className="h-4 w-4 rounded border-[#E5EAF1] text-[#2563EB] focus:ring-[#2563EB]"
              />
              <span>Mark as Favorite</span>
            </label>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-[2] min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
              >
                {saving ? 'Encrypting & Saving...' : 'Save Credential'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Document Modal */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveDocument}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#172033]">
                {editingDoc ? 'Edit Document' : docUploadMode === 'note' ? 'New Secure Note' : 'Upload Private Document'}
              </h2>
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Passport Copy, Property Deed"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                >
                  {DEFAULT_DOC_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="Custom">Custom Folder / Category...</option>
                </select>
              </div>
            </div>

            {docCategory === 'Custom' && (
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Custom Folder / Category Name</label>
                <input
                  type="text"
                  maxLength={40}
                  value={docCustomCategory}
                  onChange={(e) => setDocCustomCategory(e.target.value)}
                  placeholder="e.g. Insurance Policies, Tax Filings"
                  className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">Date</label>
              <input
                type="date"
                required
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3 text-sm font-mono-num text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {docUploadMode === 'note' ? (
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Secure Note Content *</label>
                <textarea
                  rows={5}
                  required
                  value={docNoteContent}
                  onChange={(e) => setDocNoteContent(e.target.value)}
                  placeholder="Write confidential private notes, recovery codes, or instructions..."
                  className="w-full rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] p-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            ) : !editingDoc ? (
              <div>
                <label className="block text-xs font-semibold text-[#64748B] mb-1">Select File (PDF, Image, Docs ≤ 625 KB)</label>
                <input
                  type="file"
                  onChange={handleDocumentFileSelect}
                  className="w-full text-xs text-[#64748B] file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#EFF6FF] file:text-[#2563EB] hover:file:bg-[#2563EB] hover:file:text-white cursor-pointer"
                />
                {selectedFile && (
                  <p className="text-xs text-emerald-600 font-medium mt-1">
                    Selected: {selectedFile.name} ({formatBytes(selectedFile.bytes.length)})
                  </p>
                )}
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">Description (Optional)</label>
              <input
                type="text"
                maxLength={300}
                value={docDescription}
                onChange={(e) => setDocDescription(e.target.value)}
                placeholder="Brief notes about this document..."
                className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] px-3.5 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-[2] min-h-[46px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-md"
              >
                {saving ? 'Encrypting & Saving...' : 'Save Encrypted Document'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#172033]">{previewDoc.item.title}</h3>
                <p className="text-xs text-[#64748B]">
                  {previewDoc.item.category} · {previewDoc.item.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewDoc.description && (
              <p className="text-xs text-[#64748B] bg-[#F5F7FA] p-3 rounded-xl border border-[#E5EAF1]">
                {previewDoc.description}
              </p>
            )}

            <div className="rounded-2xl bg-[#F5F7FA] border border-[#E5EAF1] p-4 min-h-[220px] flex items-center justify-center overflow-auto max-h-[50vh]">
              {previewDoc.textContent !== undefined ? (
                <pre className="text-xs font-mono text-[#172033] whitespace-pre-wrap w-full text-left">
                  {previewDoc.textContent}
                </pre>
              ) : previewDoc.blobUrl && previewDoc.item.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.blobUrl}
                  alt={previewDoc.item.title}
                  className="max-h-[45vh] object-contain rounded-xl shadow-md"
                />
              ) : previewDoc.blobUrl ? (
                <iframe
                  src={previewDoc.blobUrl}
                  title={previewDoc.item.title}
                  className="w-full h-[45vh] rounded-xl border border-[#E5EAF1]"
                />
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleDownloadDecryptedDoc(previewDoc.item)}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer shadow-md"
              >
                <Download className="h-4 w-4" />
                Download Decrypted File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Password Confirmation Modal */}
      {deletingPwd && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-600">Delete Login Credential?</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Are you sure you want to delete <span className="text-[#172033] font-semibold">{deletingPwd.accountName}</span>? This action cannot be undone.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingPwd(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deletePasswordEntry(deletingPwd.id);
                  setDeletingPwd(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer shadow-md"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Document Confirmation Modal */}
      {deletingDoc && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E5EAF1] shadow-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-600">Delete Private Document?</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Are you sure you want to delete <span className="text-[#172033] font-semibold">{deletingDoc.title}</span>?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingDoc(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF1] text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteEncryptedDocument(deletingDoc.id);
                  setDeletingDoc(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer shadow-md"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
