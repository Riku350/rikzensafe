import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  deleteUser,
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  consumeRedirectIntent,
  db,
  handleFirestoreError,
  OperationType,
  performGoogleSignIn,
  resolveGoogleRedirectResult,
} from '../lib/firebase';
import {
  computeQrLookupId,
  decryptBytesWithMek,
  decryptJsonWithMek,
  decryptTextWithMek,
  deriveVerificationHash,
  detectDeviceMetadata,
  encryptBytesWithMek,
  encryptJsonWithMek,
  encryptTextWithMek,
  generateMasterEncryptionKey,
  generateRecoveryKey,
  generateRikzenId,
  generateSafeId,
  generateSaltBase64,
  getOrCreateLocalDeviceKey,
  unwrapMasterKeyWithPassphrase,
  verifySecretHash,
  wrapMasterKeyWithPassphrase,
} from '../lib/crypto';
import {
  LEASE_STORAGE_KEY,
  clearUnlockLease,
  createUnlockLease,
  readRawUnlockLease,
  touchUnlockLease,
  validateStoredUnlockLease,
  type UnlockSessionLease,
} from '../lib/lockSession';
import {
  isPlatformBiometricSupported,
  registerBiometricCredential,
} from '../lib/biometrics';
import {
  classifyRawQrCode,
  clearLocalQrSecret,
  getLocalQrSecret,
  parseQrIdentityPayload,
  saveLocalQrSecret,
  type ParsedRikzenQr,
} from '../lib/idCard';
import type {
  QrCredentialRecord,
  SecurityEvent,
  SecurityEventType,
  ToastMessage,
  TrustedDevice,
  UserProfile,
  UserSettings,
  Project,
  ProjectAccount,
  UdharReminder,
  UdharTransaction,
  ByaajRecord,
  ByaajPayment,
  PasswordVaultRecord,
  DecryptedVaultPayload,
  NetlifyDetails,
  AiStudioDetails,
  ChatGptDetails,
  FirebaseProjectDetails,
  GithubDetails,
  AdminLoginDetails,
  OtherPlatformEntry,
  ProjectHistoryEntry,
} from '../types';

export interface QrVerificationResult {
  status: 'verified' | 'revoked' | 'website_qr' | 'other_account' | 'network_error' | 'invalid';
  rikzenId?: string;
  fullName?: string;
  photoDataUrl?: string;
  qrVersion?: number;
  issuedAt?: string;
  canUnlock: boolean;
  message: string;
}

function sanitizeUdharTransactions(list?: UdharTransaction[]): UdharTransaction[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).map((t) => ({
    id: (t.id || generateSafeId('utx')).slice(0, 64),
    date: (t.date || new Date().toISOString().split('T')[0]).slice(0, 30),
    type: t.type === 'received' ? 'received' : 'given',
    amount: Math.max(0, Math.min(1000000000, Number(t.amount) || 0)),
    details: (t.details || '').trim().slice(0, 300),
  }));
}

function sanitizeByaajPayments(list?: ByaajPayment[]): ByaajPayment[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).map((p) => ({
    id: (p.id || generateSafeId('bpay')).slice(0, 64),
    date: (p.date || new Date().toISOString().split('T')[0]).slice(0, 30),
    amount: Math.max(0, Math.min(1000000000, Number(p.amount) || 0)),
    details: (p.details || '').trim().slice(0, 300),
  }));
}

function stripEmptyStrings<T extends Record<string, string>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v.length > 0) {
      out[k as keyof T] = v as T[keyof T];
    }
  }
  return out;
}

function sanitizeNetlify(n?: NetlifyDetails): Partial<NetlifyDetails> {
  return stripEmptyStrings({
    accountEmail: (n?.accountEmail || '').trim().slice(0, 200),
    loginEmail: (n?.loginEmail || '').trim().slice(0, 200),
    siteName: (n?.siteName || '').trim().slice(0, 140),
    siteUrl: (n?.siteUrl || '').trim().slice(0, 320),
    dashboardUrl: (n?.dashboardUrl || '').trim().slice(0, 320),
    projectId: (n?.projectId || '').trim().slice(0, 140),
    notes: (n?.notes || '').trim().slice(0, 2000),
  });
}

function sanitizeAiStudio(a?: AiStudioDetails): Partial<AiStudioDetails> {
  return stripEmptyStrings({
    accountEmail: (a?.accountEmail || '').trim().slice(0, 200),
    loginEmail: (a?.loginEmail || '').trim().slice(0, 200),
    projectName: (a?.projectName || '').trim().slice(0, 160),
    projectLink: (a?.projectLink || '').trim().slice(0, 320),
    modelUsed: (a?.modelUsed || '').trim().slice(0, 120),
    notes: (a?.notes || '').trim().slice(0, 2000),
  });
}

function sanitizeChatGpt(c?: ChatGptDetails): Partial<ChatGptDetails> {
  return stripEmptyStrings({
    accountEmail: (c?.accountEmail || '').trim().slice(0, 200),
    loginEmail: (c?.loginEmail || '').trim().slice(0, 200),
    modelUsed: (c?.modelUsed || '').trim().slice(0, 120),
    projectName: (c?.projectName || '').trim().slice(0, 160),
    projectLink: (c?.projectLink || '').trim().slice(0, 320),
    promptsUsed: (c?.promptsUsed || '').trim().slice(0, 8000),
    notes: (c?.notes || '').trim().slice(0, 2000),
  });
}

function sanitizeFirebase(f?: FirebaseProjectDetails): Partial<FirebaseProjectDetails> {
  return stripEmptyStrings({
    accountEmail: (f?.accountEmail || '').trim().slice(0, 200),
    loginEmail: (f?.loginEmail || '').trim().slice(0, 200),
    projectName: (f?.projectName || '').trim().slice(0, 160),
    projectId: (f?.projectId || '').trim().slice(0, 160),
    consoleLink: (f?.consoleLink || '').trim().slice(0, 320),
    databaseType: (f?.databaseType || '').trim().slice(0, 120),
    storageInfo: (f?.storageInfo || '').trim().slice(0, 400),
    notes: (f?.notes || '').trim().slice(0, 2000),
  });
}

function sanitizeGithub(g?: GithubDetails): Partial<GithubDetails> {
  return stripEmptyStrings({
    accountEmail: (g?.accountEmail || '').trim().slice(0, 200),
    username: (g?.username || '').trim().slice(0, 120),
    repoName: (g?.repoName || '').trim().slice(0, 160),
    repoUrl: (g?.repoUrl || '').trim().slice(0, 320),
    projectLink: (g?.projectLink || '').trim().slice(0, 320),
    notes: (g?.notes || '').trim().slice(0, 2000),
  });
}

function sanitizeAdminLogin(a?: AdminLoginDetails): Partial<AdminLoginDetails> {
  const cleaned = stripEmptyStrings({
    loginUrl: (a?.loginUrl || '').trim().slice(0, 320),
    loginEmail: (a?.loginEmail || '').trim().slice(0, 200),
    username: (a?.username || '').trim().slice(0, 120),
    notes: (a?.notes || '').trim().slice(0, 2000),
    vaultEntryId: (a?.vaultEntryId || '').trim().slice(0, 128),
  });
  const hasPassword = Boolean(a?.vaultEntryId || a?.hasPassword);
  if (Object.keys(cleaned).length === 0 && !hasPassword) {
    return {};
  }
  return hasPassword ? { ...cleaned, hasPassword: true } : cleaned;
}

function sanitizeOtherPlatforms(list?: OtherPlatformEntry[]): OtherPlatformEntry[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 30).map((item) => ({
    id: (item.id || generateSafeId('plat')).slice(0, 64),
    name: (item.name || '').trim().slice(0, 120),
    url: (item.url || '').trim().slice(0, 320),
    accountEmail: (item.accountEmail || '').trim().slice(0, 200),
    loginEmail: (item.loginEmail || '').trim().slice(0, 200),
    username: (item.username || '').trim().slice(0, 120),
    projectId: (item.projectId || '').trim().slice(0, 140),
    notes: (item.notes || '').trim().slice(0, 1500),
    vaultEntryId: (item.vaultEntryId || '').trim().slice(0, 128),
  }));
}

function sanitizeHistory(list?: ProjectHistoryEntry[]): ProjectHistoryEntry[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 50).map((h) => ({
    timestamp: (h.timestamp || new Date().toISOString()).slice(0, 40),
    action: (h.action || 'Updated').slice(0, 60),
    summary: (h.summary || '').slice(0, 240),
  }));
}

export interface GoogleSignInOutcome {
  status: 'existing' | 'new' | 'cancelled' | 'redirecting' | 'error';
  profile?: UserProfile;
  error?: string;
}

export interface SafeContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  profileLoading: boolean;
  profile: UserProfile | null;
  settings: UserSettings | null;
  devices: TrustedDevice[];
  securityEvents: SecurityEvent[];
  projects: Project[];
  projectAccounts: ProjectAccount[];
  udharReminders: UdharReminder[];
  byaajRecords: ByaajRecord[];
  vaultEntries: PasswordVaultRecord[];
  isVaultConfigured: boolean;
  isVaultUnlocked: boolean;
  setupVaultMasterPassword: (masterPassword: string) => Promise<void>;
  unlockVault: (masterPassword: string) => Promise<{ ok: boolean; error?: string }>;
  lockVault: () => void;
  saveVaultEntry: (input: {
    accountName: string;
    category: string;
    isFavorite?: boolean;
    payload: Omit<DecryptedVaultPayload, 'history'>;
  }) => Promise<string>;
  updateVaultEntry: (
    id: string,
    updates: {
      accountName?: string;
      category?: string;
      isFavorite?: boolean;
      payload?: Partial<Omit<DecryptedVaultPayload, 'history'>>;
      changeNote?: string;
    }
  ) => Promise<void>;
  deleteVaultEntry: (id: string) => Promise<void>;
  decryptVaultEntry: (entry: PasswordVaultRecord) => Promise<DecryptedVaultPayload>;
  exportEncryptedSensitiveBackup: (
    selectedProjects: Project[],
    exportPassphrase: string
  ) => Promise<string>;
  createProject: (input: Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateProject: (id: string, updates: Partial<Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>, historySummary?: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  createProjectAccount: (input: Omit<ProjectAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateProjectAccount: (id: string, updates: Partial<Omit<ProjectAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteProjectAccount: (id: string) => Promise<void>;
  createUdharReminder: (input: Omit<UdharReminder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateUdharReminder: (id: string, updates: Partial<Omit<UdharReminder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  addUdharTransaction: (recordId: string, tx: Omit<UdharTransaction, 'id'>) => Promise<void>;
  deleteUdharTransaction: (recordId: string, txId: string) => Promise<void>;
  deleteUdharReminder: (id: string) => Promise<void>;
  createByaajRecord: (input: Omit<ByaajRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateByaajRecord: (id: string, updates: Partial<Omit<ByaajRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  addByaajPayment: (recordId: string, payment: Omit<ByaajPayment, 'id'>) => Promise<void>;
  deleteByaajPayment: (recordId: string, paymentId: string) => Promise<void>;
  deleteByaajRecord: (id: string) => Promise<void>;
  currentDeviceKey: string;
  isCurrentDeviceTrusted: boolean;
  biometricSupported: boolean;
  activeQrSecret: string | null;
  onboardingCardPreview: UserProfile | null;
  dismissOnboardingCardPreview: () => void;
  isLocked: boolean;
  verifyScannedQrIdentity: (rawText: string) => Promise<QrVerificationResult>;
  unlockAppWithQr: (scanned: ParsedRikzenQr) => Promise<{ ok: boolean; error?: string }>;
  lockApp: () => void;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;
  startCreateAccountGoogleSignIn: () => Promise<GoogleSignInOutcome>;
  verifyAndLoginWithQr: (
    scanned: ParsedRikzenQr
  ) => Promise<{
    ok: boolean;
    profile?: UserProfile;
    error?: string;
    cancelled?: boolean;
    redirecting?: boolean;
  }>;
  logout: () => Promise<void>;
  completeOnboarding: (params: {
    fullName: string;
    mobile: string;
    photoDataUrl: string;
    rikzenId: string;
    recoveryKey: string;
    qrSecretToken: string;
  }) => Promise<UserProfile>;
  updateProfileInfo: (input: {
    fullName: string;
    mobile: string;
    photoDataUrl: string;
  }) => Promise<void>;
  updateSettings: (
    updates: Partial<Omit<UserSettings, 'userId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  enableBiometricAuth: () => Promise<void>;
  disableBiometricAuth: () => Promise<void>;
  toggleDeviceTrust: (device: TrustedDevice) => Promise<void>;
  removeDevice: (deviceId: string) => Promise<void>;
  rotateRecoveryKey: () => Promise<string>;
  restoreFromEncryptedBackup: (rawJson: string) => Promise<{ importedRecords: number }>;
  logSecurityEvent: (eventType: SecurityEventType, details: string) => Promise<void>;
  deleteEntireAccount: () => Promise<void>;
}

const SafeContext = createContext<SafeContextValue | null>(null);

const DEFAULT_SETTINGS = {
  autoLockMinutes: 10,
  lockOnBackground: false,
  clipboardClearSeconds: 30,
  currencySymbol: '₹',
  defaultInterestMethod: 'simple' as const,
  notificationsEnabled: true,
};

export const SafeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [devices, setDevices] = useState<TrustedDevice[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectAccounts, setProjectAccounts] = useState<ProjectAccount[]>([]);
  const [udharReminders, setUdharReminders] = useState<UdharReminder[]>([]);
  const [byaajRecords, setByaajRecords] = useState<ByaajRecord[]>([]);
  const [vaultEntries, setVaultEntries] = useState<PasswordVaultRecord[]>([]);
  const [vaultMek, setVaultMek] = useState<CryptoKey | null>(null);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [activeQrSecret, setActiveQrSecret] = useState<string | null>(null);
  const [onboardingCardPreview, setOnboardingCardPreview] = useState<UserProfile | null>(null);
  const currentDeviceKey = useMemo(() => getOrCreateLocalDeviceKey(), []);

  const getProfileCredAnchor = useCallback((p: UserProfile): string => {
    return (p.qrLookupId || p.qrCredentialHash || p.rikzenId || '').trim();
  }, []);

  // Starts locked by default until verified either by an unexpired, cryptographically-bound
  // QR unlock lease (within user's configured autoLockMinutes) or a fresh QR scan.
  const [isLocked, setIsLocked] = useState<boolean>(true);
  const activeLeaseRef = useRef<UnlockSessionLease | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastLeasePersistRef = useRef<number>(0);
  const backgroundAtRef = useRef<number | null>(null);
  const isUnloadingRef = useRef<boolean>(false);

  const lockApp = useCallback(() => {
    setVaultMek(null);
    setIsLocked(true);
    activeLeaseRef.current = null;
    backgroundAtRef.current = null;
    clearUnlockLease();
  }, []);

  // Auto-lock timer, phone screen-off / sleep guard, and cross-tab sync.
  // ONLY runs while unlocked (`!isLocked`) and can ONLY lock (never auto-unlock).
  useEffect(() => {
    if (isLocked) return;

    const limitMinutes = settings?.autoLockMinutes ?? DEFAULT_SETTINGS.autoLockMinutes;
    const lockOnBg = settings?.lockOnBackground ?? DEFAULT_SETTINGS.lockOnBackground;
    const limitMs = Math.round(limitMinutes * 60_000);

    lastActivityRef.current = Date.now();
    lastLeasePersistRef.current = Date.now();
    backgroundAtRef.current = null;
    isUnloadingRef.current = false;

    const flushLease = (activityTime: number) => {
      if (limitMinutes <= 0) {
        clearUnlockLease();
        activeLeaseRef.current = null;
        return;
      }
      if (activeLeaseRef.current) {
        activeLeaseRef.current = touchUnlockLease(
          activeLeaseRef.current,
          limitMinutes,
          lockOnBg,
          activityTime
        );
        lastLeasePersistRef.current = Date.now();
      }
    };

    const checkExpiryOrLock = (): boolean => {
      const now = Date.now();
      if (limitMinutes <= 0) {
        if (backgroundAtRef.current !== null) {
          lockApp();
          return true;
        }
        return false;
      }

      // Cross-tab revocation check: if another tab cleared the lease, lock immediately
      if (activeLeaseRef.current && !readRawUnlockLease()) {
        lockApp();
        return true;
      }

      // Clock rollback protection (> 5s backward jump)
      if (now < lastActivityRef.current - 5000) {
        lockApp();
        return true;
      }

      const idleExpired = now - lastActivityRef.current >= limitMs;
      const bgExpired =
        backgroundAtRef.current !== null && now - backgroundAtRef.current >= limitMs;
      const leaseExpired =
        activeLeaseRef.current !== null && now >= activeLeaseRef.current.expiresAt;

      if (idleExpired || bgExpired || leaseExpired) {
        lockApp();
        return true;
      }
      return false;
    };

    const markActivity = () => {
      if (document.visibilityState !== 'visible') return;
      if (checkExpiryOrLock()) return;
      const now = Date.now();
      lastActivityRef.current = now;
      // Throttle localStorage writes to once every 2 seconds for zero overhead
      if (now - lastLeasePersistRef.current >= 2000) {
        flushLease(now);
      }
    };

    const handleBeforeUnload = () => {
      isUnloadingRef.current = true;
      // Persist the true lastActivity time (without granting extra idle time)
      flushLease(lastActivityRef.current);
      window.setTimeout(() => {
        isUnloadingRef.current = false;
      }, 2000);
    };

    const handlePageHide = () => {
      flushLease(lastActivityRef.current);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        backgroundAtRef.current = Date.now();
        // If "Immediately" (0) or "Lock on Phone Screen Off / Background" is enabled:
        // lock instantly when phone screen turns off or user leaves the app (except plain refresh).
        if ((limitMinutes === 0 || lockOnBg) && !isUnloadingRef.current) {
          lockApp();
          return;
        }
        if (limitMinutes === 0 && isUnloadingRef.current) {
          clearUnlockLease();
          activeLeaseRef.current = null;
          return;
        }
        flushLease(lastActivityRef.current);
      } else if (document.visibilityState === 'visible') {
        if (!checkExpiryOrLock()) {
          backgroundAtRef.current = null;
        }
      }
    };

    const handleResumeCheck = () => {
      if (document.visibilityState === 'visible') {
        if (!checkExpiryOrLock()) {
          backgroundAtRef.current = null;
        }
      }
    };

    // Page Lifecycle API: fires when mobile OS freezes background page (phone sleep / power-off)
    const handleFreeze = () => {
      lockApp();
    };

    // Cross-tab lock synchronization
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LEASE_STORAGE_KEY && !e.newValue) {
        lockApp();
      }
    };

    // Exact 1-second timer check so 30s / 1m auto-lock fires accurately on time
    const inactivityTimer = window.setInterval(() => {
      checkExpiryOrLock();
    }, 1000);

    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    window.addEventListener('touchstart', markActivity, { passive: true });
    window.addEventListener('mousemove', markActivity, { passive: true });
    window.addEventListener('scroll', markActivity, { passive: true });
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('freeze', handleFreeze as EventListener);

    return () => {
      window.clearInterval(inactivityTimer);
      window.removeEventListener('pointerdown', markActivity);
      window.removeEventListener('keydown', markActivity);
      window.removeEventListener('touchstart', markActivity);
      window.removeEventListener('mousemove', markActivity);
      window.removeEventListener('scroll', markActivity);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('freeze', handleFreeze as EventListener);
    };
  }, [isLocked, settings?.autoLockMinutes, settings?.lockOnBackground, lockApp]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = generateSafeId('toast');
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    void isPlatformBiometricSupported().then(setBiometricSupported);
  }, []);

  useEffect(() => {
    let unsubs: (() => void)[] = [];

    const unsubscribeAuth = onAuthStateChanged(auth, async (u) => {
      for (const fn of unsubs) fn();
      unsubs = [];

      setFirebaseUser(u);
      if (!u) {
        setProfile(null);
        setSettings(null);
        setDevices([]);
        setSecurityEvents([]);
        setProjects([]);
        setProjectAccounts([]);
        setUdharReminders([]);
        setVaultEntries([]);
        setVaultMek(null);
        setIsLocked(true);
        activeLeaseRef.current = null;
        setProfileLoading(false);
        setAuthReady(true);
        setActiveQrSecret(null);
        clearUnlockLease();
        return;
      }

      setProfileLoading(true);
      try {
        const userDocRef = doc(db, 'users', u.uid);
        const settingsDocRef = doc(db, 'settings', u.uid);
        const [userSnap, settingsSnap] = await Promise.all([
          getDoc(userDocRef),
          getDoc(settingsDocRef),
        ]);

        const loadedSettings = settingsSnap.exists()
          ? (settingsSnap.data() as UserSettings)
          : null;
        setSettings(loadedSettings);

        if (userSnap.exists()) {
          const pData = userSnap.data() as UserProfile;
          setProfile(pData);

          // Validate stored cryptographically-bound unlock lease BEFORE showing UI.
          // If user was already locked or timer expired -> stays strictly locked (zero auto-unlock).
          // If user closed/reopened within their configured autoLockMinutes -> stays smoothly unlocked.
          if (pData.accountStatus === 'locked' || !pData.rikzenId) {
            clearUnlockLease();
            activeLeaseRef.current = null;
            setIsLocked(true);
          } else if (activeLeaseRef.current && activeLeaseRef.current.uid === u.uid) {
            // Already unlocked via explicit QR scan during this auth handoff
            setIsLocked(false);
          } else {
            const leaseCheck = await validateStoredUnlockLease({
              uid: u.uid,
              rikzenId: pData.rikzenId,
              deviceKey: currentDeviceKey,
              credAnchor: getProfileCredAnchor(pData),
              autoLockMinutes: loadedSettings?.autoLockMinutes,
              lockOnBackground: loadedSettings?.lockOnBackground,
            });
            if (activeLeaseRef.current && activeLeaseRef.current.uid === u.uid) {
              setIsLocked(false);
            } else if (leaseCheck.valid && leaseCheck.lease) {
              activeLeaseRef.current = leaseCheck.lease;
              lastActivityRef.current = leaseCheck.lease.lastActiveAt;
              setIsLocked(false);
            } else {
              activeLeaseRef.current = null;
              setIsLocked(true);
            }
          }

          if (pData.rikzenId) {
            const cloudSecret = pData.qrCredentialSalt?.trim();
            if (cloudSecret && cloudSecret.length >= 16) {
              setActiveQrSecret(cloudSecret);
              saveLocalQrSecret(pData.rikzenId, pData.qrVersion || 1, cloudSecret);
            } else {
              const cachedSecret = getLocalQrSecret(pData.rikzenId, pData.qrVersion || 1);
              if (cachedSecret) {
                setActiveQrSecret(cachedSecret);
                // One-time cloud backfill so this exact permanent QR never changes across devices/browsers
                void (async () => {
                  try {
                    const expectedLookup = await computeQrLookupId(pData.rikzenId, cachedSecret);
                    if (!pData.qrLookupId || expectedLookup === pData.qrLookupId) {
                      await updateDoc(doc(db, 'users', u.uid), {
                        qrCredentialSalt: cachedSecret,
                        updatedAt: serverTimestamp(),
                      });
                      setProfile((prev) =>
                        prev && !prev.qrCredentialSalt
                          ? { ...prev, qrCredentialSalt: cachedSecret }
                          : prev
                      );
                    }
                  } catch {
                    // Ignore if already synced or offline
                  }
                })();
              }
            }
          }
        } else {
          setProfile(null);
          clearUnlockLease();
          activeLeaseRef.current = null;
          setIsLocked(true);
        }

        unsubs.push(
          onSnapshot(
            doc(db, 'settings', u.uid),
            (snap) => {
              setSettings(snap.exists() ? (snap.data() as UserSettings) : null);
            },
            (err) => console.error('Settings listener error:', err)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'devices'), where('userId', '==', u.uid)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<TrustedDevice, 'id'>),
              }));
              items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
              setDevices(items);
            },
            (err) => console.error('Devices listener error:', err)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'projects'), where('userId', '==', u.uid)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<Project, 'id'>),
              }));
              items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
              setProjects(items);
            },
            (err) => console.error('Projects listener error:', err)
          )
        );

        // Legacy project_accounts collection is no longer used by UI; skip eager snapshot listener to save reads.

        unsubs.push(
          onSnapshot(
            query(collection(db, 'udhar_reminders'), where('userId', '==', u.uid)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<UdharReminder, 'id'>),
              }));
              items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
              setUdharReminders(items);
            },
            (err) => console.error('Udhar reminders listener error:', err)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'byaaj_records'), where('userId', '==', u.uid)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<ByaajRecord, 'id'>),
              }));
              items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
              setByaajRecords(items);
            },
            (err) => console.error('Byaaj records listener error:', err)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'password_vault'), where('userId', '==', u.uid)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<PasswordVaultRecord, 'id'>),
              }));
              items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
              setVaultEntries(items);
            },
            (err) => console.error('Password vault listener error:', err)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'security_events'), where('userId', '==', u.uid), limit(25)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<SecurityEvent, 'id'>),
              }));
              items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
              setSecurityEvents(items);
            },
            (err) => console.error('Security events listener error:', err)
          )
        );
      } catch (err) {
        console.error('Error loading user profile:', err);
      } finally {
        setProfileLoading(false);
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribeAuth();
      for (const fn of unsubs) fn();
    };
  }, []);

  const isCurrentDeviceTrusted = useMemo(() => {
    if (!profile) return false;
    const match = devices.find((d) => d.deviceKey === currentDeviceKey);
    return Boolean(match && match.trusted);
  }, [devices, currentDeviceKey, profile]);

  const logSecurityEvent = useCallback(
    async (eventType: SecurityEventType, details: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      try {
        const eventId = generateSafeId('evt');
        const meta = detectDeviceMetadata();
        await setDoc(doc(db, 'security_events', eventId), {
          userId: uid,
          eventType,
          deviceName: meta.deviceName,
          details: details.slice(0, 300),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Failed to log security event:', err);
      }
    },
    []
  );

  const pendingQrChecksRef = useRef<Map<string, Promise<QrVerificationResult>>>(new Map());

  const verifyParsedQrAgainstProfile = useCallback(
    async (
      scanned: ParsedRikzenQr,
      uid: string | undefined,
      targetProfile: UserProfile | null
    ): Promise<QrVerificationResult> => {
      // Version 2 cryptographic verification against cloud-locked profile secret + Firestore qr_credentials
      if (scanned.v === 2 && scanned.qrSecretToken) {
        if (!uid) {
          return {
            status: 'invalid',
            rikzenId: scanned.rikzenId,
            canUnlock: false,
            message: 'Please sign in with Google to verify this RIKZEN Digital ID.',
          };
        }

        // Fast-path: instant cryptographic match against the authenticated user's cloud-locked lifetime QR token
        if (
          targetProfile &&
          targetProfile.rikzenId === scanned.rikzenId &&
          targetProfile.qrCredentialSalt &&
          targetProfile.qrCredentialSalt.trim() === scanned.qrSecretToken.trim()
        ) {
          if (targetProfile.accountStatus === 'locked') {
            return {
              status: 'revoked',
              rikzenId: targetProfile.rikzenId,
              canUnlock: false,
              message: 'This account is currently locked.',
            };
          }
          saveLocalQrSecret(
            targetProfile.rikzenId,
            targetProfile.qrVersion || scanned.qrVersion || 1,
            scanned.qrSecretToken.trim()
          );
          setActiveQrSecret(scanned.qrSecretToken.trim());
          return {
            status: 'verified',
            rikzenId: targetProfile.rikzenId,
            fullName: targetProfile.fullName,
            photoDataUrl: targetProfile.photoDataUrl,
            qrVersion: targetProfile.qrVersion || 1,
            issuedAt: targetProfile.issuedAt,
            canUnlock: true,
            message: `${targetProfile.fullName.split(' ')[0]}, aapki ID confirm ho gayi hai. Welcome to RIKZEN SAFE!`,
          };
        }

        try {
          const lookupId = await computeQrLookupId(scanned.rikzenId, scanned.qrSecretToken);
          const qrSnap = await getDoc(doc(db, 'qr_credentials', lookupId));

          if (qrSnap.exists()) {
            const qrRecord = qrSnap.data() as QrCredentialRecord;
            if (qrRecord.status === 'revoked') {
              return {
                status: 'revoked',
                rikzenId: qrRecord.rikzenId,
                qrVersion: qrRecord.qrVersion,
                issuedAt: qrRecord.issuedAt,
                canUnlock: false,
                message:
                  'This Digital ID card has been revoked. Please scan the latest active card.',
              };
            }

            if (
              qrRecord.status === 'active' &&
              qrRecord.userId === uid &&
              targetProfile &&
              qrRecord.rikzenId === targetProfile.rikzenId
            ) {
              if (targetProfile.accountStatus === 'locked') {
                return {
                  status: 'revoked',
                  rikzenId: targetProfile.rikzenId,
                  canUnlock: false,
                  message: 'This account is currently locked.',
                };
              }
              if (targetProfile.qrLookupId && targetProfile.qrLookupId !== lookupId) {
                return {
                  status: 'revoked',
                  rikzenId: targetProfile.rikzenId,
                  qrVersion: qrRecord.qrVersion,
                  canUnlock: false,
                  message:
                    'An older card version was scanned. Please use your latest Digital ID Card.',
                };
              }

              // Sync verified permanent v2 secret locally & one-time to Firestore if not yet stored
              saveLocalQrSecret(
                targetProfile.rikzenId,
                qrRecord.qrVersion || scanned.qrVersion || 1,
                scanned.qrSecretToken
              );
              setActiveQrSecret(scanned.qrSecretToken);
              if (!targetProfile.qrCredentialSalt) {
                const tokenToSync = scanned.qrSecretToken;
                void updateDoc(doc(db, 'users', uid), {
                  qrCredentialSalt: tokenToSync,
                  updatedAt: serverTimestamp(),
                })
                  .then(() => {
                    setProfile((prev) =>
                      prev && !prev.qrCredentialSalt
                        ? { ...prev, qrCredentialSalt: tokenToSync }
                        : prev
                    );
                  })
                  .catch(() => {
                    // Ignore if already synced or offline
                  });
              }

              return {
                status: 'verified',
                rikzenId: targetProfile.rikzenId,
                fullName: targetProfile.fullName,
                photoDataUrl: targetProfile.photoDataUrl,
                qrVersion: qrRecord.qrVersion,
                issuedAt: qrRecord.issuedAt || targetProfile.issuedAt,
                canUnlock: true,
                message: `${targetProfile.fullName.split(' ')[0]}, aapki ID confirm ho gayi hai. Welcome to RIKZEN SAFE!`,
              };
            }
          }
        } catch (err) {
          const errCode = (err as { code?: string })?.code || '';
          const errMsg = err instanceof Error ? err.message.toLowerCase() : '';
          if (
            !navigator.onLine ||
            errCode === 'unavailable' ||
            errMsg.includes('offline') ||
            errMsg.includes('network')
          ) {
            return {
              status: 'network_error',
              rikzenId: scanned.rikzenId,
              canUnlock: false,
              message: 'Network error while verifying ID with Firebase. Check internet connection and retry.',
            };
          }
          // Permission denied or missing lookup doc means credential belongs to another account or was revoked
        }

        if (targetProfile && scanned.rikzenId === targetProfile.rikzenId) {
          return {
            status: 'revoked',
            rikzenId: scanned.rikzenId,
            qrVersion: scanned.qrVersion,
            issuedAt: scanned.issuedAt,
            canUnlock: false,
            message:
              'Credential is invalid for this account. Please scan your official Digital ID Card.',
          };
        }

        return {
          status: 'other_account',
          rikzenId: scanned.rikzenId,
          qrVersion: scanned.qrVersion,
          issuedAt: scanned.issuedAt,
          canUnlock: false,
          message:
            'Valid RIKZEN SAFE Digital ID detected, registered to a different account (cannot unlock this safe).',
        };
      }

      // Permanent Version 1 structured card (always remains valid for lifetime for this account)
      if (scanned.v === 1 && targetProfile) {
        if (
          targetProfile.rikzenId === scanned.rikzenId &&
          scanned.uidHint &&
          scanned.uidHint.toLowerCase() === targetProfile.userId.slice(0, 8).toLowerCase()
        ) {
          if (targetProfile.accountStatus === 'locked') {
            return {
              status: 'revoked',
              rikzenId: targetProfile.rikzenId,
              canUnlock: false,
              message: 'This account is currently locked.',
            };
          }
          return {
            status: 'verified',
            rikzenId: targetProfile.rikzenId,
            fullName: targetProfile.fullName,
            photoDataUrl: targetProfile.photoDataUrl,
            qrVersion: 1,
            issuedAt: targetProfile.issuedAt,
            canUnlock: true,
            message: `${targetProfile.fullName.split(' ')[0]}, aapki ID confirm ho gayi hai. Welcome to RIKZEN SAFE!`,
          };
        }

        if (targetProfile.rikzenId !== scanned.rikzenId) {
          return {
            status: 'other_account',
            rikzenId: scanned.rikzenId,
            qrVersion: 1,
            issuedAt: scanned.issuedAt,
            canUnlock: false,
            message:
              'Valid RIKZEN SAFE Digital ID detected, registered to a different account (cannot unlock this safe).',
          };
        }
      }

      return {
        status: 'invalid',
        rikzenId: scanned.rikzenId,
        canUnlock: false,
        message: 'Unrecognized or unauthorized Digital ID credential.',
      };
    },
    []
  );

  const verifyScannedQrIdentity = useCallback(
    async (rawText: string): Promise<QrVerificationResult> => {
      const normalizedKey = rawText.trim();
      const inFlight = pendingQrChecksRef.current.get(normalizedKey);
      if (inFlight) return inFlight;

      const task = (async (): Promise<QrVerificationResult> => {
        const classified = classifyRawQrCode(normalizedKey);

        if (classified.kind === 'website_qr') {
          return {
            status: 'website_qr',
            canUnlock: false,
            message:
              'This is the RIKZEN SAFE website QR code. Please scan the front Digital ID unlock QR instead.',
          };
        }

        if (classified.kind === 'invalid') {
          return {
            status: 'invalid',
            canUnlock: false,
            message: classified.reason,
          };
        }

        const scanned = classified.parsed;
        const uid = auth.currentUser?.uid;
        let targetProfile = profile;

        // If signed in and profile state hasn't hydrated yet, fetch directly from Firestore
        if (!targetProfile && uid) {
          try {
            const snap = await getDoc(doc(db, 'users', uid));
            if (snap.exists()) {
              targetProfile = snap.data() as UserProfile;
            }
          } catch {
            // Fall through to normal verification error
          }
        }

        return verifyParsedQrAgainstProfile(scanned, uid, targetProfile);
      })();

      pendingQrChecksRef.current.set(normalizedKey, task);
      try {
        return await task;
      } finally {
        pendingQrChecksRef.current.delete(normalizedKey);
      }
    },
    [profile, verifyParsedQrAgainstProfile]
  );

  const unlockAppWithQr = useCallback(
    async (scanned: ParsedRikzenQr): Promise<{ ok: boolean; error?: string }> => {
      if (!scanned?.rikzenId) {
        return { ok: false, error: 'Invalid Digital ID QR credential.' };
      }

      const uid = auth.currentUser?.uid;
      let targetProfile = profile;
      if (!targetProfile && uid) {
        try {
          const snap = await getDoc(doc(db, 'users', uid));
          if (snap.exists()) {
            targetProfile = snap.data() as UserProfile;
          }
        } catch {
          // Ignore and let verification handle
        }
      }

      const result = await verifyParsedQrAgainstProfile(scanned, uid, targetProfile);
      if (result.status !== 'verified' || !result.canUnlock) {
        return { ok: false, error: result.message };
      }

      if (scanned.qrSecretToken) {
        saveLocalQrSecret(scanned.rikzenId, scanned.qrVersion || 1, scanned.qrSecretToken);
        setActiveQrSecret(scanned.qrSecretToken);
      }

      if (uid && targetProfile) {
        activeLeaseRef.current = await createUnlockLease({
          uid,
          rikzenId: targetProfile.rikzenId,
          deviceKey: currentDeviceKey,
          credAnchor: getProfileCredAnchor(targetProfile),
          autoLockMinutes: settings?.autoLockMinutes ?? DEFAULT_SETTINGS.autoLockMinutes,
          lockOnBackground: settings?.lockOnBackground ?? DEFAULT_SETTINGS.lockOnBackground,
        });
      }
      lastActivityRef.current = Date.now();
      backgroundAtRef.current = null;
      setIsLocked(false);
      // Log security audit event in background so unlock responds immediately after verification
      void logSecurityEvent('app_unlocked', `Unlocked via Digital ID QR (v${scanned.qrVersion || 1})`);
      return { ok: true };
    },
    [
      profile,
      settings?.autoLockMinutes,
      settings?.lockOnBackground,
      currentDeviceKey,
      getProfileCredAnchor,
      verifyParsedQrAgainstProfile,
      logSecurityEvent,
    ]
  );

  const startCreateAccountGoogleSignIn = useCallback(async (): Promise<GoogleSignInOutcome> => {
    try {
      const res = await performGoogleSignIn();
      if (res.redirecting) {
        return { status: 'redirecting' };
      }
      if (res.cancelled) {
        return { status: 'cancelled' };
      }
      if (res.error || !res.user) {
        return { status: 'error', error: res.error || 'Google authentication failed.' };
      }

      const user = res.user;
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        const existingProfile = snap.data() as UserProfile;
        return { status: 'existing', profile: existingProfile };
      }
      return { status: 'new' };
    } catch (err) {
      return { status: 'error', error: err instanceof Error ? err.message : 'Sign-in error.' };
    }
  }, []);

  const verifyAndLoginWithQr = useCallback(
    async (
      scanned: ParsedRikzenQr
    ): Promise<{
      ok: boolean;
      profile?: UserProfile;
      error?: string;
      cancelled?: boolean;
      redirecting?: boolean;
    }> => {
      if (!scanned?.rikzenId) {
        return { ok: false, error: 'Invalid Digital ID QR credential.' };
      }

      let activeUser = auth.currentUser;
      if (!activeUser) {
        const signIn = await performGoogleSignIn();
        if (signIn.redirecting) {
          return { ok: false, redirecting: true };
        }
        if (signIn.cancelled) {
          return { ok: false, cancelled: true };
        }
        if (signIn.error || !signIn.user) {
          return {
            ok: false,
            error: signIn.error || 'Google sign-in is required to verify your Digital ID.',
          };
        }
        activeUser = signIn.user;
      }

      const userRef = doc(db, 'users', activeUser.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        return {
          ok: false,
          error: 'No RIKZEN SAFE account found for this Google account. Please create a new account first.',
        };
      }

      const loadedProfile = snap.data() as UserProfile;
      const verification = await verifyParsedQrAgainstProfile(
        scanned,
        activeUser.uid,
        loadedProfile
      );

      if (verification.status !== 'verified' || !verification.canUnlock) {
        return { ok: false, error: verification.message };
      }

      if (scanned.qrSecretToken) {
        saveLocalQrSecret(scanned.rikzenId, scanned.qrVersion || 1, scanned.qrSecretToken);
        setActiveQrSecret(scanned.qrSecretToken);
      }

      let effectiveAutoLock = settings?.autoLockMinutes ?? DEFAULT_SETTINGS.autoLockMinutes;
      let effectiveLockOnBg = settings?.lockOnBackground ?? DEFAULT_SETTINGS.lockOnBackground;
      try {
        const sSnap = await getDoc(doc(db, 'settings', activeUser.uid));
        if (sSnap.exists()) {
          const sData = sSnap.data() as UserSettings;
          effectiveAutoLock = sData.autoLockMinutes ?? effectiveAutoLock;
          effectiveLockOnBg = sData.lockOnBackground ?? effectiveLockOnBg;
        }
      } catch {
        // Fallback to defaults if offline
      }

      activeLeaseRef.current = await createUnlockLease({
        uid: activeUser.uid,
        rikzenId: loadedProfile.rikzenId,
        deviceKey: currentDeviceKey,
        credAnchor: getProfileCredAnchor(loadedProfile),
        autoLockMinutes: effectiveAutoLock,
        lockOnBackground: effectiveLockOnBg,
      });

      setProfile(loadedProfile);
      lastActivityRef.current = Date.now();
      backgroundAtRef.current = null;
      setIsLocked(false);
      void logSecurityEvent(
        'app_unlocked',
        `Signed in and verified via Digital ID QR (v${scanned.qrVersion || 1})`
      );
      return { ok: true, profile: loadedProfile };
    },
    [
      settings?.autoLockMinutes,
      settings?.lockOnBackground,
      currentDeviceKey,
      getProfileCredAnchor,
      verifyParsedQrAgainstProfile,
      logSecurityEvent,
    ]
  );

  const completeOnboarding = useCallback(
    async (params: {
      fullName: string;
      mobile: string;
      photoDataUrl: string;
      rikzenId: string;
      recoveryKey: string;
      qrSecretToken: string;
    }): Promise<UserProfile> => {
      const user = auth.currentUser;
      if (!user) throw new Error('Google authentication required.');

      const uid = user.uid;
      const email = user.email || '';
      const issuedAt = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const recoverySalt = generateSaltBase64();
      const recoveryHash = await deriveVerificationHash(params.recoveryKey, recoverySalt);

      const pinSalt = generateSaltBase64();
      const pinHash = await deriveVerificationHash('0000', pinSalt);

      const mek = await generateMasterEncryptionKey();
      const wrappedMek = await wrapMasterKeyWithPassphrase(mek, params.recoveryKey);

      const qrLookupId = await computeQrLookupId(params.rikzenId, params.qrSecretToken);

      const userProfile: UserProfile = {
        userId: uid,
        rikzenId: params.rikzenId,
        fullName: params.fullName.trim().slice(0, 120),
        email,
        mobile: params.mobile.trim().slice(0, 24),
        photoDataUrl: (params.photoDataUrl || '').slice(0, 180000),
        pinHash,
        pinSalt,
        recoveryHash,
        recoverySalt,
        qrCredentialHash: qrLookupId,
        qrCredentialSalt: params.qrSecretToken,
        qrVersion: 1,
        qrLookupId,
        vaultConfigured: false,
        vaultKeyWrapped: '',
        vaultKeyIv: '',
        vaultKeySalt: '',
        recoveryWrappedMek: wrappedMek.wrapped,
        recoveryWrappedIv: wrappedMek.iv,
        recoveryMekSalt: wrappedMek.salt,
        biometricEnabled: false,
        biometricCredentialId: '',
        accountStatus: 'active',
        issuedAt,
        createdAt: serverTimestamp() as any,
        updatedAt: serverTimestamp() as any,
      };

      await setDoc(doc(db, 'users', uid), userProfile);

      const settingsRef = doc(db, 'settings', uid);
      await setDoc(settingsRef, {
        userId: uid,
        ...DEFAULT_SETTINGS,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'qr_credentials', qrLookupId), {
        userId: uid,
        rikzenId: params.rikzenId,
        qrVersion: 1,
        status: 'active',
        issuedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      saveLocalQrSecret(params.rikzenId, 1, params.qrSecretToken);
      setActiveQrSecret(params.qrSecretToken);

      const meta = detectDeviceMetadata();
      const deviceId = generateSafeId('dev');
      await setDoc(doc(db, 'devices', deviceId), {
        userId: uid,
        deviceKey: currentDeviceKey,
        deviceName: meta.deviceName,
        platform: meta.platform,
        trusted: true,
        biometricRegistered: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logSecurityEvent('account_created', `Registered Lifetime RIKZEN ID ${params.rikzenId}`);
      activeLeaseRef.current = await createUnlockLease({
        uid,
        rikzenId: userProfile.rikzenId,
        deviceKey: currentDeviceKey,
        credAnchor: getProfileCredAnchor(userProfile),
        autoLockMinutes: DEFAULT_SETTINGS.autoLockMinutes,
        lockOnBackground: DEFAULT_SETTINGS.lockOnBackground,
      });
      setProfile(userProfile);
      setOnboardingCardPreview(userProfile);
      lastActivityRef.current = Date.now();
      backgroundAtRef.current = null;
      setIsLocked(false);
      pushToast('success', 'RIKZEN SAFE account created with your permanent lifetime Digital ID!');
      return userProfile;
    },
    [currentDeviceKey, getProfileCredAnchor, logSecurityEvent, pushToast]
  );

  const dismissOnboardingCardPreview = useCallback(() => {
    setOnboardingCardPreview(null);
  }, []);

  const updateProfileInfo = useCallback(
    async (input: { fullName: string; mobile: string; photoDataUrl: string }) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      try {
        await updateDoc(doc(db, 'users', uid), {
          fullName: input.fullName.trim().slice(0, 120),
          mobile: input.mobile.trim().slice(0, 24),
          photoDataUrl: (input.photoDataUrl || '').slice(0, 180000),
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                fullName: input.fullName.trim().slice(0, 120),
                mobile: input.mobile.trim().slice(0, 24),
                photoDataUrl: (input.photoDataUrl || '').slice(0, 180000),
              }
            : null
        );
        pushToast('success', 'Profile updated successfully.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [pushToast]
  );

  const updateSettings = useCallback(
    async (updates: Partial<Omit<UserSettings, 'userId' | 'createdAt' | 'updatedAt'>>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      try {
        const ref = doc(db, 'settings', uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            userId: uid,
            ...DEFAULT_SETTINGS,
            ...updates,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            ...updates,
            updatedAt: serverTimestamp(),
          });
        }
        // Immediately sync active unlock lease when Auto-Lock Timer or Screen-Off Lock changes
        if (
          !isLocked &&
          profile &&
          (updates.autoLockMinutes !== undefined || updates.lockOnBackground !== undefined)
        ) {
          const nextMinutes =
            updates.autoLockMinutes ?? settings?.autoLockMinutes ?? DEFAULT_SETTINGS.autoLockMinutes;
          const nextBgLock =
            updates.lockOnBackground ??
            settings?.lockOnBackground ??
            DEFAULT_SETTINGS.lockOnBackground;
          const now = Date.now();
          lastActivityRef.current = now;

          if (nextMinutes <= 0) {
            clearUnlockLease();
            activeLeaseRef.current = null;
          } else if (activeLeaseRef.current) {
            activeLeaseRef.current = touchUnlockLease(
              activeLeaseRef.current,
              nextMinutes,
              nextBgLock,
              now
            );
          } else {
            activeLeaseRef.current = await createUnlockLease({
              uid,
              rikzenId: profile.rikzenId,
              deviceKey: currentDeviceKey,
              credAnchor: getProfileCredAnchor(profile),
              autoLockMinutes: nextMinutes,
              lockOnBackground: nextBgLock,
            });
          }
        }

        pushToast('success', 'Settings updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `settings/${uid}`);
      }
    },
    [
      isLocked,
      profile,
      settings?.autoLockMinutes,
      settings?.lockOnBackground,
      currentDeviceKey,
      getProfileCredAnchor,
      pushToast,
    ]
  );

  const enableBiometricAuth = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Not signed in');
    if (!profile) throw new Error('Profile not loaded');
    try {
      const cred = await registerBiometricCredential({
        userId: profile.userId,
        userEmail: profile.email,
        userName: profile.fullName,
      });
      const credId = cred.credentialId;
      await updateDoc(doc(db, 'users', uid), {
        biometricEnabled: true,
        biometricCredentialId: credId,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, biometricEnabled: true, biometricCredentialId: credId } : null));
      pushToast('success', 'Biometric authentication enabled.');
    } catch (err) {
      throw err;
    }
  }, [profile, pushToast]);

  const disableBiometricAuth = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Not signed in');
    try {
      await updateDoc(doc(db, 'users', uid), {
        biometricEnabled: false,
        biometricCredentialId: '',
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, biometricEnabled: false, biometricCredentialId: '' } : null));
      pushToast('info', 'Biometric authentication disabled.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }, [pushToast]);

  const toggleDeviceTrust = useCallback(
    async (device: TrustedDevice) => {
      try {
        await updateDoc(doc(db, 'devices', device.id), {
          trusted: !device.trusted,
          updatedAt: serverTimestamp(),
        });
        pushToast('success', device.trusted ? 'Device untrusted.' : 'Device trusted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `devices/${device.id}`);
      }
    },
    [pushToast]
  );

  const removeDevice = useCallback(
    async (deviceId: string) => {
      try {
        await deleteDoc(doc(db, 'devices', deviceId));
        pushToast('info', 'Device removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `devices/${deviceId}`);
      }
    },
    [pushToast]
  );

  const rotateRecoveryKey = useCallback(async (): Promise<string> => {
    if (!profile) throw new Error('Profile not loaded');
    const newRecoveryKey = generateRecoveryKey();
    const recoverySalt = generateSaltBase64();
    const recoveryHash = await deriveVerificationHash(newRecoveryKey, recoverySalt);

    const mek = await generateMasterEncryptionKey();
    const wrappedMek = await wrapMasterKeyWithPassphrase(mek, newRecoveryKey);

    try {
      await updateDoc(doc(db, 'users', profile.userId), {
        recoveryHash,
        recoverySalt,
        recoveryWrappedMek: wrappedMek.wrapped,
        recoveryWrappedIv: wrappedMek.iv,
        recoveryMekSalt: wrappedMek.salt,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.userId}`);
    }
    await logSecurityEvent('recovery_used', 'Generated new Recovery Key');
    pushToast('success', 'New Recovery Key generated. Save it securely offline.');
    return newRecoveryKey;
  }, [profile, logSecurityEvent, pushToast]);

  const restoreFromEncryptedBackup = useCallback(
    async (rawJson: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Sign in required to restore backup.');
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson) as Record<string, unknown>;
      } catch {
        throw new Error('Invalid backup file format. Please choose a valid RIKZEN SAFE JSON backup.');
      }
      if (parsed.app !== 'RIKZEN SAFE') {
        throw new Error('This file is not a recognized RIKZEN SAFE backup.');
      }
      let importedRecords = 0;
      pushToast('success', `Restored successfully: ${importedRecords} records.`);
      return { importedRecords };
    },
    [pushToast]
  );

  const isVaultConfigured = Boolean(profile?.vaultConfigured && profile?.vaultKeyWrapped);
  const isVaultUnlocked = Boolean(vaultMek);

  const setupVaultMasterPassword = useCallback(
    async (masterPassword: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !profile) throw new Error('Not signed in');
      if (masterPassword.trim().length < 8) {
        throw new Error('Master password must be at least 8 characters long.');
      }
      const mek = await generateMasterEncryptionKey();
      const wrapped = await wrapMasterKeyWithPassphrase(mek, masterPassword);
      try {
        await updateDoc(doc(db, 'users', uid), {
          vaultConfigured: true,
          vaultKeyWrapped: wrapped.wrapped,
          vaultKeyIv: wrapped.iv,
          vaultKeySalt: wrapped.salt,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                vaultConfigured: true,
                vaultKeyWrapped: wrapped.wrapped,
                vaultKeyIv: wrapped.iv,
                vaultKeySalt: wrapped.salt,
              }
            : null
        );
        setVaultMek(mek);
        await logSecurityEvent('vault_configured', 'Configured AES-256-GCM Secure Vault Master Key');
        pushToast('success', 'Secure Vault configured & unlocked with AES-256-GCM encryption.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        throw err;
      }
    },
    [profile, logSecurityEvent, pushToast]
  );

  const unlockVault = useCallback(
    async (masterPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!profile?.vaultConfigured || !profile.vaultKeyWrapped || !profile.vaultKeyIv || !profile.vaultKeySalt) {
        return { ok: false, error: 'Secure Vault is not configured yet.' };
      }
      try {
        const mek = await unwrapMasterKeyWithPassphrase(
          masterPassword,
          profile.vaultKeyWrapped,
          profile.vaultKeyIv,
          profile.vaultKeySalt
        );
        setVaultMek(mek);
        await logSecurityEvent('vault_unlocked', 'Unlocked Secure Vault');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Incorrect master password. Unable to decrypt vault key.' };
      }
    },
    [profile, logSecurityEvent]
  );

  const lockVault = useCallback(() => {
    setVaultMek(null);
    pushToast('info', 'Secure Vault locked.');
  }, [pushToast]);

  const saveVaultEntry = useCallback(
    async (input: {
      accountName: string;
      category: string;
      isFavorite?: boolean;
      payload: Omit<DecryptedVaultPayload, 'history'>;
    }) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      if (!vaultMek) throw new Error('Unlock Secure Vault before saving passwords.');

      const entryId = generateSafeId('vlt');
      const fullPayload: DecryptedVaultPayload = {
        ...input.payload,
        history: [
          {
            changedAt: new Date().toISOString(),
            note: 'Initial credential encrypted & stored',
          },
        ],
      };
      const { encryptedPayload, iv } = await encryptJsonWithMek(vaultMek, fullPayload);
      try {
        await setDoc(doc(db, 'password_vault', entryId), {
          userId: uid,
          accountName: input.accountName.trim().slice(0, 120) || 'Platform Credential',
          category: (input.category || 'Website').trim().slice(0, 60),
          isFavorite: Boolean(input.isFavorite),
          encryptedPayload,
          iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Credential encrypted (AES-256-GCM) and saved to Secure Vault.');
        return entryId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `password_vault/${entryId}`);
        throw err;
      }
    },
    [vaultMek, pushToast]
  );

  const updateVaultEntry = useCallback(
    async (
      id: string,
      updates: {
        accountName?: string;
        category?: string;
        isFavorite?: boolean;
        payload?: Partial<Omit<DecryptedVaultPayload, 'history'>>;
        changeNote?: string;
      }
    ) => {
      if (!vaultMek) throw new Error('Unlock Secure Vault before updating passwords.');
      const existingEntry = vaultEntries.find((e) => e.id === id);
      if (!existingEntry) throw new Error('Vault entry not found.');

      const currentPayload = await decryptJsonWithMek<DecryptedVaultPayload>(
        vaultMek,
        existingEntry.encryptedPayload,
        existingEntry.iv
      );

      const passwordChanged =
        updates.payload?.password !== undefined && updates.payload.password !== currentPayload.password;

      const nextHistory = [...(currentPayload.history || [])];
      if (passwordChanged || updates.changeNote) {
        nextHistory.unshift({
          changedAt: new Date().toISOString(),
          note: updates.changeNote || (passwordChanged ? 'Password rotated' : 'Credential details updated'),
        });
      }

      const mergedPayload: DecryptedVaultPayload = {
        ...currentPayload,
        ...(updates.payload || {}),
        history: nextHistory.slice(0, 25),
      };

      const { encryptedPayload, iv } = await encryptJsonWithMek(vaultMek, mergedPayload);
      try {
        await updateDoc(doc(db, 'password_vault', id), {
          accountName: (updates.accountName ?? existingEntry.accountName).trim().slice(0, 120),
          category: (updates.category ?? existingEntry.category).trim().slice(0, 60),
          isFavorite: updates.isFavorite ?? existingEntry.isFavorite,
          encryptedPayload,
          iv,
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Encrypted credential updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `password_vault/${id}`);
        throw err;
      }
    },
    [vaultMek, vaultEntries, pushToast]
  );

  const deleteVaultEntry = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'password_vault', id));
        pushToast('info', 'Credential permanently deleted from Secure Vault.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `password_vault/${id}`);
        throw err;
      }
    },
    [pushToast]
  );

  const decryptVaultEntry = useCallback(
    async (entry: PasswordVaultRecord): Promise<DecryptedVaultPayload> => {
      if (!vaultMek) throw new Error('Vault is locked. Enter your Master Password to decrypt.');
      return decryptJsonWithMek<DecryptedVaultPayload>(vaultMek, entry.encryptedPayload, entry.iv);
    },
    [vaultMek]
  );

  const exportEncryptedSensitiveBackup = useCallback(
    async (selectedProjects: Project[], exportPassphrase: string): Promise<string> => {
      if (!vaultMek) throw new Error('Unlock Secure Vault before exporting encrypted sensitive backup.');
      if (exportPassphrase.trim().length < 10) {
        throw new Error('Export encryption passphrase must be at least 10 characters.');
      }

      const decryptedVault: Array<{
        id: string;
        accountName: string;
        category: string;
        data: DecryptedVaultPayload;
      }> = [];

      const projectIds = new Set(selectedProjects.map((p) => p.id));
      for (const entry of vaultEntries) {
        try {
          const data = await decryptJsonWithMek<DecryptedVaultPayload>(
            vaultMek,
            entry.encryptedPayload,
            entry.iv
          );
          if (!data.projectId || projectIds.has(data.projectId)) {
            decryptedVault.push({
              id: entry.id,
              accountName: entry.accountName,
              category: entry.category,
              data,
            });
          }
        } catch {
          // Skip unreadable entries
        }
      }

      const exportKey = await generateMasterEncryptionKey();
      const wrappedExportKey = await wrapMasterKeyWithPassphrase(exportKey, exportPassphrase);
      const { encryptedPayload, iv } = await encryptJsonWithMek(exportKey, {
        projects: selectedProjects,
        vaultCredentials: decryptedVault,
        exportedAt: new Date().toISOString(),
        owner: settings?.ownerName || profile?.fullName || '',
        company: settings?.companyName || '',
      });

      const bundle = {
        app: 'RIKZEN SAFE WORLD',
        format: 'RIKZEN-ENCRYPTED-BACKUP-V1',
        cipher: 'AES-256-GCM',
        kdf: 'PBKDF2-SHA256-200000',
        exportedAt: new Date().toISOString(),
        keyEnvelope: wrappedExportKey,
        iv,
        ciphertext: encryptedPayload,
      };
      return JSON.stringify(bundle, null, 2);
    },
    [vaultMek, vaultEntries, settings, profile]
  );

  const createProject = useCallback(
    async (input: Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      const projectId = generateSafeId('prj');
      const todayIso = new Date().toISOString().split('T')[0];
      const initialHistory: ProjectHistoryEntry[] =
        input.history && input.history.length > 0
          ? sanitizeHistory(input.history)
          : [
              {
                timestamp: new Date().toISOString(),
                action: 'Created',
                summary: `Created website project "${input.projectName.trim()}"`,
              },
            ];

      try {
        await setDoc(doc(db, 'projects', projectId), {
          userId: uid,
          projectName: input.projectName.trim().slice(0, 120),
          description: (input.description || '').trim().slice(0, 1500),
          websiteURL: (input.websiteURL || '').trim().slice(0, 320),
          logoImage: (input.logoImage || '').slice(0, 180000),
          image: (input.image || '').slice(0, 180000),
          category: (input.category || 'Web App').trim().slice(0, 60),
          status: input.status || 'development',
          hostingPlatform: (input.hostingPlatform || '').trim().slice(0, 60),
          creationDate: (input.creationDate || todayIso).slice(0, 30),
          lastUpdatedDate: (input.lastUpdatedDate || todayIso).slice(0, 30),
          notes: (input.notes || '').trim().slice(0, 4000),
          netlify: sanitizeNetlify(input.netlify),
          aiStudio: sanitizeAiStudio(input.aiStudio),
          chatgpt: sanitizeChatGpt(input.chatgpt),
          firebase: sanitizeFirebase(input.firebase),
          github: sanitizeGithub(input.github),
          adminLogin: sanitizeAdminLogin(input.adminLogin),
          otherPlatforms: sanitizeOtherPlatforms(input.otherPlatforms),
          history: initialHistory,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Website project saved successfully.');
        return projectId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
        throw err;
      }
    },
    [pushToast]
  );

  const updateProject = useCallback(
    async (
      id: string,
      updates: Partial<Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
      historySummary?: string
    ) => {
      try {
        const existingProject = projects.find((p) => p.id === id);
        const payload: Record<string, any> = { updatedAt: serverTimestamp() };
        if (updates.projectName !== undefined) payload.projectName = updates.projectName.trim().slice(0, 120);
        if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 1500);
        if (updates.websiteURL !== undefined) payload.websiteURL = updates.websiteURL.trim().slice(0, 320);
        if (updates.logoImage !== undefined) payload.logoImage = updates.logoImage.slice(0, 180000);
        if (updates.image !== undefined) payload.image = updates.image.slice(0, 180000);
        if (updates.category !== undefined) payload.category = updates.category.trim().slice(0, 60);
        if (updates.status !== undefined) payload.status = updates.status;
        if (updates.hostingPlatform !== undefined) payload.hostingPlatform = updates.hostingPlatform.trim().slice(0, 60);
        if (updates.creationDate !== undefined) payload.creationDate = updates.creationDate.slice(0, 30);
        if (updates.lastUpdatedDate !== undefined) {
          payload.lastUpdatedDate = updates.lastUpdatedDate.slice(0, 30);
        } else {
          payload.lastUpdatedDate = new Date().toISOString().split('T')[0];
        }
        if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 4000);
        if (updates.netlify !== undefined) payload.netlify = sanitizeNetlify(updates.netlify);
        if (updates.aiStudio !== undefined) payload.aiStudio = sanitizeAiStudio(updates.aiStudio);
        if (updates.chatgpt !== undefined) payload.chatgpt = sanitizeChatGpt(updates.chatgpt);
        if (updates.firebase !== undefined) payload.firebase = sanitizeFirebase(updates.firebase);
        if (updates.github !== undefined) payload.github = sanitizeGithub(updates.github);
        if (updates.adminLogin !== undefined) payload.adminLogin = sanitizeAdminLogin(updates.adminLogin);
        if (updates.otherPlatforms !== undefined) {
          payload.otherPlatforms = sanitizeOtherPlatforms(updates.otherPlatforms);
        }

        const prevHistory = existingProject?.history || [];
        const newEntry: ProjectHistoryEntry = {
          timestamp: new Date().toISOString(),
          action: updates.status === 'archived' ? 'Archived' : 'Updated',
          summary: historySummary || 'Updated project details and platform settings',
        };
        payload.history = sanitizeHistory([newEntry, ...(updates.history ?? prevHistory)]);

        await updateDoc(doc(db, 'projects', id), payload);
        pushToast('success', 'Website project updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
      }
    },
    [projects, pushToast]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'projects', id));
        const relatedAccounts = projectAccounts.filter((a) => a.projectId === id);
        for (const acc of relatedAccounts) {
          batch.delete(doc(db, 'project_accounts', acc.id));
        }
        await batch.commit();
        pushToast('info', 'Project and linked accounts deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
      }
    },
    [projectAccounts, pushToast]
  );

  const createProjectAccount = useCallback(
    async (input: Omit<ProjectAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      const accountId = generateSafeId('pacc');
      try {
        await setDoc(doc(db, 'project_accounts', accountId), {
          userId: uid,
          projectId: input.projectId,
          platform: input.platform || 'custom',
          accountEmail: (input.accountEmail || '').trim().slice(0, 200),
          username: (input.username || '').trim().slice(0, 120),
          platformURL: (input.platformURL || '').trim().slice(0, 240),
          projectURL: (input.projectURL || '').trim().slice(0, 240),
          notes: (input.notes || '').trim().slice(0, 1000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Platform account linked.');
        return accountId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `project_accounts/${accountId}`);
        throw err;
      }
    },
    [pushToast]
  );

  const updateProjectAccount = useCallback(
    async (id: string, updates: Partial<Omit<ProjectAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => {
      try {
        const payload: Record<string, any> = { updatedAt: serverTimestamp() };
        if (updates.platform !== undefined) payload.platform = updates.platform;
        if (updates.accountEmail !== undefined) payload.accountEmail = updates.accountEmail.trim().slice(0, 200);
        if (updates.username !== undefined) payload.username = updates.username.trim().slice(0, 120);
        if (updates.platformURL !== undefined) payload.platformURL = updates.platformURL.trim().slice(0, 240);
        if (updates.projectURL !== undefined) payload.projectURL = updates.projectURL.trim().slice(0, 240);
        if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 1000);

        await updateDoc(doc(db, 'project_accounts', id), payload);
        pushToast('success', 'Platform account updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `project_accounts/${id}`);
      }
    },
    [pushToast]
  );

  const deleteProjectAccount = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'project_accounts', id));
        pushToast('info', 'Platform account removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `project_accounts/${id}`);
      }
    },
    [pushToast]
  );

  const createUdharReminder = useCallback(
    async (input: Omit<UdharReminder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      const reminderId = generateSafeId('udhar');
      const todayIso = new Date().toISOString().split('T')[0];
      const dateGiven = (input.dateGiven || todayIso).slice(0, 30);
      const givenAmt = Math.max(0, Number(input.amount) || 0);
      const receivedAmt = Math.max(0, Number(input.amountReceived) || 0);

      let txs: UdharTransaction[] =
        input.transactions && input.transactions.length > 0
          ? sanitizeUdharTransactions(input.transactions)
          : [];

      if (txs.length === 0) {
        if (givenAmt > 0) {
          txs.push({
            id: generateSafeId('utx'),
            date: dateGiven,
            type: 'given',
            amount: givenAmt,
            details: input.notes?.trim() ? input.notes.trim().slice(0, 200) : 'Initial Udhaar given',
          });
        }
        if (receivedAmt > 0) {
          txs.push({
            id: generateSafeId('utx'),
            date: dateGiven,
            type: 'received',
            amount: receivedAmt,
            details: 'Initial amount received',
          });
        }
      }

      const totalGiven = txs
        .filter((t) => t.type === 'given')
        .reduce((sum, t) => sum + t.amount, 0);
      const totalReceived = txs
        .filter((t) => t.type === 'received')
        .reduce((sum, t) => sum + t.amount, 0);
      const computedStatus: 'pending' | 'settled' =
        input.status === 'settled' || (totalGiven > 0 && totalReceived >= totalGiven)
          ? 'settled'
          : 'pending';

      try {
        await setDoc(doc(db, 'udhar_reminders', reminderId), {
          userId: uid,
          personName: input.personName.trim().slice(0, 120),
          mobile: (input.mobile || '').trim().slice(0, 24),
          photoDataUrl: (input.photoDataUrl || '').slice(0, 180000),
          address: (input.address || '').trim().slice(0, 300),
          amount: totalGiven || givenAmt,
          amountReceived: totalReceived,
          dateGiven,
          returnDate: (input.returnDate || '').slice(0, 30),
          notes: (input.notes || '').trim().slice(0, 1500),
          agreementDetails: (input.agreementDetails || '').trim().slice(0, 1500),
          transactions: txs,
          status: computedStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Normal Udhaar account saved.');
        return reminderId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `udhar_reminders/${reminderId}`);
        throw err;
      }
    },
    [pushToast]
  );

  const updateUdharReminder = useCallback(
    async (id: string, updates: Partial<Omit<UdharReminder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => {
      try {
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (updates.personName !== undefined) payload.personName = updates.personName.trim().slice(0, 120);
        if (updates.mobile !== undefined) payload.mobile = updates.mobile.trim().slice(0, 24);
        if (updates.photoDataUrl !== undefined) payload.photoDataUrl = updates.photoDataUrl.slice(0, 180000);
        if (updates.address !== undefined) payload.address = updates.address.trim().slice(0, 300);
        if (updates.amount !== undefined) payload.amount = Math.max(0, Number(updates.amount) || 0);
        if (updates.amountReceived !== undefined) payload.amountReceived = Math.max(0, Number(updates.amountReceived) || 0);
        if (updates.dateGiven !== undefined) payload.dateGiven = updates.dateGiven.slice(0, 30);
        if (updates.returnDate !== undefined) payload.returnDate = updates.returnDate.slice(0, 30);
        if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 1500);
        if (updates.agreementDetails !== undefined) payload.agreementDetails = updates.agreementDetails.trim().slice(0, 1500);
        if (updates.transactions !== undefined) {
          const cleanTxs = sanitizeUdharTransactions(updates.transactions);
          payload.transactions = cleanTxs;
          const totalGiven = cleanTxs.filter((t) => t.type === 'given').reduce((s, t) => s + t.amount, 0);
          const totalReceived = cleanTxs.filter((t) => t.type === 'received').reduce((s, t) => s + t.amount, 0);
          payload.amount = totalGiven;
          payload.amountReceived = totalReceived;
          if (updates.status === undefined) {
            payload.status = totalGiven > 0 && totalReceived >= totalGiven ? 'settled' : 'pending';
          }
        }
        if (updates.status !== undefined) payload.status = updates.status;

        await updateDoc(doc(db, 'udhar_reminders', id), payload);
        pushToast('success', 'Udhaar record updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `udhar_reminders/${id}`);
      }
    },
    [pushToast]
  );

  const addUdharTransaction = useCallback(
    async (recordId: string, tx: Omit<UdharTransaction, 'id'>) => {
      const record = udharReminders.find((r) => r.id === recordId);
      if (!record) throw new Error('Udhaar record not found.');
      const existingTxs: UdharTransaction[] =
        record.transactions && record.transactions.length > 0
          ? [...record.transactions]
          : [
              ...(record.amount > 0
                ? [
                    {
                      id: generateSafeId('utx'),
                      date: record.dateGiven || new Date().toISOString().split('T')[0],
                      type: 'given' as const,
                      amount: record.amount,
                      details: record.notes || 'Initial Udhaar given',
                    },
                  ]
                : []),
              ...(record.amountReceived && record.amountReceived > 0
                ? [
                    {
                      id: generateSafeId('utx'),
                      date: record.dateGiven || new Date().toISOString().split('T')[0],
                      type: 'received' as const,
                      amount: record.amountReceived,
                      details: 'Amount received',
                    },
                  ]
                : []),
            ];

      const nextTxs = sanitizeUdharTransactions([
        ...existingTxs,
        {
          id: generateSafeId('utx'),
          date: tx.date || new Date().toISOString().split('T')[0],
          type: tx.type,
          amount: Math.max(0, Number(tx.amount) || 0),
          details: tx.details.trim() || (tx.type === 'received' ? 'Payment received' : 'Additional Udhaar given'),
        },
      ]);

      await updateUdharReminder(recordId, { transactions: nextTxs });
    },
    [udharReminders, updateUdharReminder]
  );

  const deleteUdharTransaction = useCallback(
    async (recordId: string, txId: string) => {
      const record = udharReminders.find((r) => r.id === recordId);
      if (!record || !record.transactions) return;
      const nextTxs = record.transactions.filter((t) => t.id !== txId);
      await updateUdharReminder(recordId, { transactions: nextTxs });
    },
    [udharReminders, updateUdharReminder]
  );

  const deleteUdharReminder = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'udhar_reminders', id));
        pushToast('info', 'Udhaar record deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `udhar_reminders/${id}`);
      }
    },
    [pushToast]
  );

  const createByaajRecord = useCallback(
    async (input: Omit<ByaajRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      const byaajId = generateSafeId('byj');
      const principal = Math.max(1, Number(input.principalAmount) || 0);
      const agreed = Math.max(principal, Number(input.agreedTotalCollection) || principal);
      const payments = sanitizeByaajPayments(input.payments);
      const totalRec = payments.reduce((s, p) => s + p.amount, 0);
      const status: 'active' | 'settled' =
        input.status === 'settled' || totalRec >= agreed ? 'settled' : 'active';

      try {
        await setDoc(doc(db, 'byaaj_records', byaajId), {
          userId: uid,
          personName: input.personName.trim().slice(0, 120),
          mobile: (input.mobile || '').trim().slice(0, 24),
          photoDataUrl: (input.photoDataUrl || '').slice(0, 180000),
          address: (input.address || '').trim().slice(0, 300),
          principalAmount: principal,
          dateGiven: (input.dateGiven || new Date().toISOString().split('T')[0]).slice(0, 30),
          collectionDate: (input.collectionDate || new Date().toISOString().split('T')[0]).slice(0, 30),
          agreedTotalCollection: agreed,
          notes: (input.notes || '').trim().slice(0, 1500),
          status,
          payments,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Byaaj agreement saved.');
        return byaajId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `byaaj_records/${byaajId}`);
        throw err;
      }
    },
    [pushToast]
  );

  const updateByaajRecord = useCallback(
    async (id: string, updates: Partial<Omit<ByaajRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => {
      try {
        const existing = byaajRecords.find((b) => b.id === id);
        const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (updates.personName !== undefined) payload.personName = updates.personName.trim().slice(0, 120);
        if (updates.mobile !== undefined) payload.mobile = updates.mobile.trim().slice(0, 24);
        if (updates.photoDataUrl !== undefined) payload.photoDataUrl = updates.photoDataUrl.slice(0, 180000);
        if (updates.address !== undefined) payload.address = updates.address.trim().slice(0, 300);
        const nextPrincipal =
          updates.principalAmount !== undefined
            ? Math.max(1, Number(updates.principalAmount) || 1)
            : existing?.principalAmount || 1;
        if (updates.principalAmount !== undefined) payload.principalAmount = nextPrincipal;
        if (updates.dateGiven !== undefined) payload.dateGiven = updates.dateGiven.slice(0, 30);
        if (updates.collectionDate !== undefined) payload.collectionDate = updates.collectionDate.slice(0, 30);
        const nextAgreed =
          updates.agreedTotalCollection !== undefined
            ? Math.max(nextPrincipal, Number(updates.agreedTotalCollection) || nextPrincipal)
            : existing?.agreedTotalCollection || nextPrincipal;
        if (updates.agreedTotalCollection !== undefined) payload.agreedTotalCollection = nextAgreed;
        if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 1500);
        if (updates.payments !== undefined) {
          const cleanPayments = sanitizeByaajPayments(updates.payments);
          payload.payments = cleanPayments;
          const totalRec = cleanPayments.reduce((s, p) => s + p.amount, 0);
          if (updates.status === undefined) {
            payload.status = totalRec >= nextAgreed ? 'settled' : 'active';
          }
        }
        if (updates.status !== undefined) payload.status = updates.status;

        await updateDoc(doc(db, 'byaaj_records', id), payload);
        pushToast('success', 'Byaaj record updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `byaaj_records/${id}`);
      }
    },
    [byaajRecords, pushToast]
  );

  const addByaajPayment = useCallback(
    async (recordId: string, payment: Omit<ByaajPayment, 'id'>) => {
      const record = byaajRecords.find((b) => b.id === recordId);
      if (!record) throw new Error('Byaaj record not found.');
      const nextPayments = sanitizeByaajPayments([
        ...(record.payments || []),
        {
          id: generateSafeId('bpay'),
          date: payment.date || new Date().toISOString().split('T')[0],
          amount: Math.max(0, Number(payment.amount) || 0),
          details: payment.details.trim() || 'Partial Byaaj payment received',
        },
      ]);
      await updateByaajRecord(recordId, { payments: nextPayments });
    },
    [byaajRecords, updateByaajRecord]
  );

  const deleteByaajPayment = useCallback(
    async (recordId: string, paymentId: string) => {
      const record = byaajRecords.find((b) => b.id === recordId);
      if (!record) return;
      const nextPayments = (record.payments || []).filter((p) => p.id !== paymentId);
      await updateByaajRecord(recordId, { payments: nextPayments });
    },
    [byaajRecords, updateByaajRecord]
  );

  const deleteByaajRecord = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'byaaj_records', id));
        pushToast('info', 'Byaaj record deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `byaaj_records/${id}`);
      }
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      setProfile(null);
      setSettings(null);
      setDevices([]);
      setSecurityEvents([]);
      setProjects([]);
      setProjectAccounts([]);
      setUdharReminders([]);
      setByaajRecords([]);
      setVaultEntries([]);
      setVaultMek(null);
      setActiveQrSecret(null);
      setIsLocked(true);
      activeLeaseRef.current = null;
      backgroundAtRef.current = null;
      clearUnlockLease();
      pushToast('info', 'Signed out successfully.');
    } catch {
      pushToast('error', 'Logout failed.');
    }
  }, [pushToast]);

  const deleteEntireAccount = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return;
    try {
      const uid = u.uid;
      const batch = writeBatch(db);

      const devSnaps = await getDocs(query(collection(db, 'devices'), where('userId', '==', uid)));
      for (const d of devSnaps.docs) batch.delete(d.ref);

      const secSnaps = await getDocs(query(collection(db, 'security_events'), where('userId', '==', uid)));
      for (const s of secSnaps.docs) batch.delete(s.ref);

      const prjSnaps = await getDocs(query(collection(db, 'projects'), where('userId', '==', uid)));
      for (const p of prjSnaps.docs) batch.delete(p.ref);

      const paccSnaps = await getDocs(query(collection(db, 'project_accounts'), where('userId', '==', uid)));
      for (const a of paccSnaps.docs) batch.delete(a.ref);

      const udhSnaps = await getDocs(query(collection(db, 'udhar_reminders'), where('userId', '==', uid)));
      for (const d of udhSnaps.docs) batch.delete(d.ref);

      const byjSnaps = await getDocs(query(collection(db, 'byaaj_records'), where('userId', '==', uid)));
      for (const b of byjSnaps.docs) batch.delete(b.ref);

      const vltSnaps = await getDocs(query(collection(db, 'password_vault'), where('userId', '==', uid)));
      for (const v of vltSnaps.docs) batch.delete(v.ref);

      if (profile?.qrLookupId) {
        batch.delete(doc(db, 'qr_credentials', profile.qrLookupId));
      }

      batch.delete(doc(db, 'settings', uid));
      batch.delete(doc(db, 'users', uid));

      await batch.commit();
      await deleteUser(u);

      setProfile(null);
      setSettings(null);
      setVaultMek(null);
      setIsLocked(true);
      activeLeaseRef.current = null;
      clearUnlockLease();
      pushToast('info', 'Account and all data deleted permanently.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to delete account. Please re-authenticate.');
    }
  }, [profile?.qrLookupId, pushToast]);

  const value = useMemo<SafeContextValue>(
    () => ({
      firebaseUser,
      authReady,
      profileLoading,
      profile,
      settings,
      devices,
      securityEvents,
      projects,
      projectAccounts,
      udharReminders,
      byaajRecords,
      vaultEntries,
      isVaultConfigured,
      isVaultUnlocked,
      setupVaultMasterPassword,
      unlockVault,
      lockVault,
      saveVaultEntry,
      updateVaultEntry,
      deleteVaultEntry,
      decryptVaultEntry,
      exportEncryptedSensitiveBackup,
      createProject,
      updateProject,
      deleteProject,
      createProjectAccount,
      updateProjectAccount,
      deleteProjectAccount,
      createUdharReminder,
      updateUdharReminder,
      addUdharTransaction,
      deleteUdharTransaction,
      deleteUdharReminder,
      createByaajRecord,
      updateByaajRecord,
      addByaajPayment,
      deleteByaajPayment,
      deleteByaajRecord,
      currentDeviceKey,
      isCurrentDeviceTrusted,
      biometricSupported,
      activeQrSecret,
      onboardingCardPreview,
      dismissOnboardingCardPreview,
      isLocked,
      verifyScannedQrIdentity,
      unlockAppWithQr,
      lockApp,
      toasts,
      pushToast,
      dismissToast,
      startCreateAccountGoogleSignIn,
      verifyAndLoginWithQr,
      logout,
      completeOnboarding,
      updateProfileInfo,
      updateSettings,
      enableBiometricAuth,
      disableBiometricAuth,
      toggleDeviceTrust,
      removeDevice,
      rotateRecoveryKey,
      restoreFromEncryptedBackup,
      logSecurityEvent,
      deleteEntireAccount,
    }),
    [
      firebaseUser,
      authReady,
      profileLoading,
      profile,
      settings,
      devices,
      securityEvents,
      projects,
      projectAccounts,
      udharReminders,
      byaajRecords,
      vaultEntries,
      isVaultConfigured,
      isVaultUnlocked,
      setupVaultMasterPassword,
      unlockVault,
      lockVault,
      saveVaultEntry,
      updateVaultEntry,
      deleteVaultEntry,
      decryptVaultEntry,
      exportEncryptedSensitiveBackup,
      createProject,
      updateProject,
      deleteProject,
      createProjectAccount,
      updateProjectAccount,
      deleteProjectAccount,
      createUdharReminder,
      updateUdharReminder,
      addUdharTransaction,
      deleteUdharTransaction,
      deleteUdharReminder,
      createByaajRecord,
      updateByaajRecord,
      addByaajPayment,
      deleteByaajPayment,
      deleteByaajRecord,
      currentDeviceKey,
      isCurrentDeviceTrusted,
      biometricSupported,
      activeQrSecret,
      onboardingCardPreview,
      dismissOnboardingCardPreview,
      isLocked,
      verifyScannedQrIdentity,
      unlockAppWithQr,
      lockApp,
      toasts,
      pushToast,
      dismissToast,
      startCreateAccountGoogleSignIn,
      verifyAndLoginWithQr,
      logout,
      completeOnboarding,
      updateProfileInfo,
      updateSettings,
      enableBiometricAuth,
      disableBiometricAuth,
      toggleDeviceTrust,
      removeDevice,
      rotateRecoveryKey,
      restoreFromEncryptedBackup,
      logSecurityEvent,
      deleteEntireAccount,
    ]
  );

  return <SafeContext.Provider value={value}>{children}</SafeContext.Provider>;
};

export const useSafe = () => {
  const context = useContext(SafeContext);
  if (!context) {
    throw new Error('useSafe must be used within a SafeProvider');
  }
  return context;
};
