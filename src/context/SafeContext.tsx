import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  generateQrSecretToken,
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
  isPlatformBiometricSupported,
  registerBiometricCredential,
} from '../lib/biometrics';
import {
  calculateRecordFinancials,
  generateReceiptNumber,
  roundCurrency,
  todayIsoDate,
} from '../lib/finance';
import {
  clearLocalQrSecret,
  getLocalQrSecret,
  parseQrIdentityPayload,
  saveLocalQrSecret,
  type ParsedRikzenQr,
} from '../lib/idCard';
import type {
  DecryptedPasswordSecret,
  EncryptedDocument,
  FinancialDirection,
  FinancialRecord,
  FinancialRecordType,
  InterestCalcMethod,
  PasswordVaultEntry,
  PaymentRecord,
  QrCredentialRecord,
  RatePeriod,
  SecurityEvent,
  SecurityEventType,
  ToastMessage,
  TrustedDevice,
  UserProfile,
  UserSettings,
} from '../types';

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
  financialRecords: FinancialRecord[];
  payments: PaymentRecord[];
  passwordEntries: PasswordVaultEntry[];
  documents: EncryptedDocument[];
  securityEvents: SecurityEvent[];
  currentDeviceKey: string;
  isCurrentDeviceTrusted: boolean;
  biometricSupported: boolean;
  // QR credential secret for rendering the authenticated user's active card
  activeQrSecret: string | null;
  // Onboarding card handoff state (prevents reload or premature unmount)
  onboardingCardPreview: UserProfile | null;
  dismissOnboardingCardPreview: () => void;
  // Separate Vault Encryption state (no app PIN lock!)
  isVaultUnlocked: boolean;
  // Toast notifications
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;
  // Fixed Google Sign-In & Onboarding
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
  regenerateDigitalIdCard: () => Promise<string>;
  // Separate Vault Auth & Encryption
  setupVaultPassphrase: (passphrase: string, recoveryKey?: string) => Promise<void>;
  unlockVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  lockVault: () => void;
  resetVaultPassphraseWithRecovery: (
    recoveryKey: string,
    newPassphrase: string
  ) => Promise<{ ok: boolean; error?: string }>;
  // Financial Ledger CRUD (100% preserved)
  createFinancialRecord: (input: {
    recordType: FinancialRecordType;
    direction: FinancialDirection;
    personName: string;
    mobile: string;
    personPhoto: string;
    principalAmount: number;
    interestRate: number;
    ratePeriod: RatePeriod;
    calcMethod: InterestCalcMethod;
    startDate: string;
    dueDate: string;
    notes: string;
  }) => Promise<string>;
  updateFinancialRecord: (
    recordId: string,
    updates: {
      direction: FinancialDirection;
      personName: string;
      mobile: string;
      personPhoto: string;
      principalAmount: number;
      interestRate: number;
      ratePeriod: RatePeriod;
      calcMethod: InterestCalcMethod;
      startDate: string;
      dueDate: string;
      notes: string;
      status: 'active' | 'partial' | 'paid' | 'overdue';
    }
  ) => Promise<void>;
  deleteFinancialRecord: (recordId: string) => Promise<void>;
  recordPayment: (input: {
    record: FinancialRecord;
    principalPortion: number;
    interestPortion: number;
    paymentDate: string;
    paymentMethod: 'cash' | 'upi' | 'bank' | 'other';
    notes: string;
    markSettled?: boolean;
  }) => Promise<PaymentRecord>;
  // Password Vault CRUD (Encrypted)
  addPasswordEntry: (input: {
    accountName: string;
    category: string;
    isFavorite: boolean;
    secret: DecryptedPasswordSecret;
  }) => Promise<void>;
  updatePasswordEntry: (
    entryId: string,
    input: {
      accountName: string;
      category: string;
      isFavorite: boolean;
      secret: DecryptedPasswordSecret;
    }
  ) => Promise<void>;
  toggleFavoritePassword: (entry: PasswordVaultEntry) => Promise<void>;
  deletePasswordEntry: (entryId: string) => Promise<void>;
  decryptPasswordEntry: (entry: PasswordVaultEntry) => Promise<DecryptedPasswordSecret>;
  // Document Safe CRUD (Encrypted)
  addEncryptedDocument: (input: {
    title: string;
    category: string;
    fileName: string;
    mimeType: string;
    docDate: string;
    description: string;
    contentBytes: Uint8Array;
  }) => Promise<void>;
  updateDocumentMetadata: (
    docId: string,
    input: {
      title: string;
      category: string;
      docDate: string;
      description: string;
    }
  ) => Promise<void>;
  deleteEncryptedDocument: (docId: string) => Promise<void>;
  decryptDocumentFile: (docItem: EncryptedDocument) => Promise<Uint8Array>;
  decryptDocumentDescription: (docItem: EncryptedDocument) => Promise<string>;
  // Profile, Devices, Biometrics, Settings, Recovery, Deletion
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
  restoreFromEncryptedBackup: (rawJson: string) => Promise<{ importedRecords: number; importedVault: number }>;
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
  const [financialRecords, setFinancialRecords] = useState<FinancialRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [passwordEntries, setPasswordEntries] = useState<PasswordVaultEntry[]>([]);
  const [documents, setDocuments] = useState<EncryptedDocument[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [activeQrSecret, setActiveQrSecret] = useState<string | null>(null);
  const [onboardingCardPreview, setOnboardingCardPreview] = useState<UserProfile | null>(null);

  // Vault Master Encryption Key lives ONLY in React memory — never persisted
  const [vaultMek, setVaultMek] = useState<CryptoKey | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissOnboardingCardPreview = useCallback(() => {
    setOnboardingCardPreview(null);
  }, []);

  const currentDeviceKey = useMemo(() => getOrCreateLocalDeviceKey(), []);
  const currentDeviceMeta = useMemo(() => detectDeviceMetadata(), []);

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = generateSafeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    void isPlatformBiometricSupported().then(setBiometricSupported);
  }, []);

  const logSecurityEvent = useCallback(
    async (eventType: SecurityEventType, details: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const eventId = generateSafeId('evt');
      try {
        await setDoc(doc(db, 'security_events', eventId), {
          userId: uid,
          eventType,
          deviceName: currentDeviceMeta.deviceName.slice(0, 120),
          details: details.slice(0, 300),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit write
      }
    },
    [currentDeviceMeta.deviceName]
  );

  // Firebase Auth state listener + clean Google redirect completion
  useEffect(() => {
    let mounted = true;
    let unsubAuth: (() => void) | null = null;

    const initAuth = async () => {
      const redirectResult = await resolveGoogleRedirectResult();
      if (!mounted) return;

      if (redirectResult.error) {
        pushToast('error', redirectResult.error);
      }

      // If returning from a Google redirect initiated during QR scan or account sign-in
      const pendingIntent = consumeRedirectIntent();
      if (redirectResult.user && pendingIntent?.mode === 'qr' && pendingIntent.qrPayload) {
        const parsedQr = parseQrIdentityPayload(pendingIntent.qrPayload);
        if (parsedQr) {
          // Validate QR against signed-in account right away
          try {
            const snap = await getDoc(doc(db, 'users', redirectResult.user.uid));
            if (!snap.exists()) {
              await signOut(auth);
              pushToast(
                'error',
                'No existing RIKZEN SAFE account was found for that Google account.'
              );
            } else {
              const existingProfile = snap.data() as UserProfile;
              if (existingProfile.rikzenId !== parsedQr.rikzenId) {
                await signOut(auth);
                pushToast(
                  'error',
                  'This ID Card belongs to a different RIKZEN SAFE account.'
                );
              } else if (parsedQr.v === 2 && parsedQr.qrSecretToken) {
                saveLocalQrSecret(
                  existingProfile.rikzenId,
                  parsedQr.qrVersion,
                  parsedQr.qrSecretToken
                );
                setActiveQrSecret(parsedQr.qrSecretToken);
                pushToast('success', `Welcome back, ${existingProfile.fullName}.`);
              }
            }
          } catch {
            // Fall through to standard listener
          }
        }
      }

      unsubAuth = onAuthStateChanged(auth, (user) => {
        if (!mounted) return;
        setFirebaseUser(user);
        setAuthReady(true);
        if (!user) {
          setProfile(null);
          setSettings(null);
          setDevices([]);
          setFinancialRecords([]);
          setPayments([]);
          setPasswordEntries([]);
          setDocuments([]);
          setSecurityEvents([]);
          setVaultMek(null);
          setActiveQrSecret(null);
          setOnboardingCardPreview(null);
          setProfileLoading(false);
        } else {
          setProfileLoading(true);
        }
      });
    };

    void initAuth();

    return () => {
      mounted = false;
      if (unsubAuth) unsubAuth();
    };
  }, [pushToast]);

  // Load & subscribe to user profile first (never hangs profileLoading on error!)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    let active = true;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          const cached = getLocalQrSecret(data.rikzenId, data.qrVersion || 1);
          setActiveQrSecret(cached);
        } else {
          setProfile(null);
          setActiveQrSecret(null);
        }
        setProfileLoading(false);
      },
      (err) => {
        if (!active) return;
        setProfileLoading(false);
        pushToast('error', 'Unable to sync profile. Please check your connection.');
        console.error('Profile listener error:', err);
      }
    );

    return () => {
      active = false;
      unsubProfile();
    };
  }, [authReady, firebaseUser, pushToast]);

  // Attach user-scoped collection listeners ONLY once an existing profile is confirmed
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) return;
    const uid = firebaseUser.uid;
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', uid),
        (snap) => {
          setSettings(snap.exists() ? (snap.data() as UserSettings) : null);
        },
        (err) => console.error('Settings listener error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'devices'), where('userId', '==', uid)),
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
        query(collection(db, 'financial_records'), where('userId', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FinancialRecord, 'id'>),
          }));
          items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setFinancialRecords(items);
        },
        (err) => console.error('Financial records listener error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'payments'), where('userId', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PaymentRecord, 'id'>),
          }));
          items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setPayments(items);
        },
        (err) => console.error('Payments listener error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'password_vault'), where('userId', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PasswordVaultEntry, 'id'>),
          }));
          items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
          setPasswordEntries(items);
        },
        (err) => console.error('Vault listener error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'documents'), where('userId', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EncryptedDocument, 'id'>),
          }));
          items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
          setDocuments(items);
        },
        (err) => console.error('Documents listener error:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'security_events'), where('userId', '==', uid)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SecurityEvent, 'id'>),
          }));
          items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
          setSecurityEvents(items.slice(0, 40));
        },
        (err) => console.error('Security events listener error:', err)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, profile?.userId]);

  // Register or heartbeat current device once user profile exists
  useEffect(() => {
    if (!firebaseUser || !profile) return;
    const uid = firebaseUser.uid;
    const deviceDocId = `${uid.slice(0, 12)}_${currentDeviceKey.slice(0, 36)}`;
    const ref = doc(db, 'devices', deviceDocId);

    const syncDevice = async () => {
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, { updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, {
            userId: uid,
            deviceKey: currentDeviceKey,
            deviceName: currentDeviceMeta.deviceName.slice(0, 120),
            platform: currentDeviceMeta.platform.slice(0, 80),
            trusted: true,
            biometricRegistered: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await logSecurityEvent('device_registered', `Registered ${currentDeviceMeta.deviceName}`);
        }
      } catch {
        // Non-blocking heartbeat
      }
    };
    void syncDevice();
  }, [firebaseUser, profile?.userId, currentDeviceKey, currentDeviceMeta, logSecurityEvent]);

  const isCurrentDeviceTrusted = useMemo(() => {
    const dev = devices.find((d) => d.deviceKey === currentDeviceKey);
    return Boolean(dev?.trusted);
  }, [devices, currentDeviceKey]);

  const lockVault = useCallback(() => {
    setVaultMek(null);
  }, []);

  /**
   * Fixed Google Sign-In for "Create New Account":
   * - Properly handles popups, persistence fallback, cancellations, and errors.
   * - Checks Firestore immediately to prevent duplicate account creation.
   * - If an account already exists for this Google UID, returns 'existing' and opens it directly.
   */
  const startCreateAccountGoogleSignIn = useCallback(async (): Promise<GoogleSignInOutcome> => {
    const res = await performGoogleSignIn({ intent: { mode: 'create' } });
    if (res.redirecting) {
      return { status: 'redirecting' };
    }
    if (res.cancelled) {
      return { status: 'cancelled' };
    }
    if (!res.user || res.error) {
      const msg = res.error || 'Unable to sign in with Google. Please try again.';
      return { status: 'error', error: msg };
    }

    try {
      const existingSnap = await getDoc(doc(db, 'users', res.user.uid));
      if (existingSnap.exists()) {
        const existingProfile = existingSnap.data() as UserProfile;
        setProfile(existingProfile);
        setProfileLoading(false);
        pushToast(
          'success',
          `Welcome back, ${existingProfile.fullName}. Opened your existing safe.`
        );
        return { status: 'existing', profile: existingProfile };
      }
      setProfile(null);
      setProfileLoading(false);
      return { status: 'new' };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to verify your account right now.';
      return { status: 'error', error: msg };
    }
  }, [pushToast]);

  /**
   * Secure QR Old Account Login:
   * 1. Verifies valid RIKZEN SAFE QR payload (no raw QR ever exposed).
   * 2. Authenticates account ownership via Google OAuth (popup with automatic redirect fallback).
   * 3. Verifies existing profile exists (never creates duplicate, never resets data).
   * 4. Cryptographically verifies rikzenId + qrVersion + PBKDF2 hash + active qr_credentials record.
   * 5. Opens existing account directly with all existing data intact.
   */
  const verifyAndLoginWithQr: SafeContextValue['verifyAndLoginWithQr'] = useCallback(
    async (scanned: ParsedRikzenQr) => {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        const serializedQr = JSON.stringify(
          scanned.v === 2
            ? {
                app: 'RIKZEN_SAFE',
                v: 2,
                id: scanned.rikzenId,
                ver: scanned.qrVersion,
                k: scanned.qrSecretToken,
                iss: scanned.issuedAt,
              }
            : {
                v: 1,
                type: 'RIKZEN_SAFE_ID',
                rikzenId: scanned.rikzenId,
                uidHint: scanned.uidHint,
                issuedAt: scanned.issuedAt,
              }
        );
        const authRes = await performGoogleSignIn({
          intent: { mode: 'qr', qrPayload: serializedQr },
        });
        if (authRes.redirecting) {
          return { ok: false, redirecting: true };
        }
        if (authRes.cancelled) {
          return { ok: false, cancelled: true, error: 'Verification was cancelled.' };
        }
        if (!authRes.user || authRes.error) {
          return {
            ok: false,
            error: authRes.error || 'Account verification could not complete.',
          };
        }
        currentUser = authRes.user;
      }

      try {
        const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
        if (!userSnap.exists()) {
          await signOut(auth);
          return {
            ok: false,
            error:
              'No existing RIKZEN SAFE account was found for this Google account. Select the Google account linked to your ID card.',
          };
        }

        const existingProfile = userSnap.data() as UserProfile;
        if (existingProfile.rikzenId !== scanned.rikzenId) {
          await signOut(auth);
          return {
            ok: false,
            error:
              'This ID Card belongs to a different RIKZEN SAFE account. Please sign in with the matching account.',
          };
        }

        if (existingProfile.accountStatus !== 'active') {
          await signOut(auth);
          return { ok: false, error: 'This account is currently restricted.' };
        }

        if (scanned.v === 2 && scanned.qrSecretToken) {
          // Verify revocable QR credential version and salted cryptographic hash
          if (
            existingProfile.qrVersion &&
            existingProfile.qrVersion !== scanned.qrVersion
          ) {
            await signOut(auth);
            return {
              ok: false,
              error:
                'This Digital ID Card has been replaced by a newer version. Please scan your latest ID Card.',
            };
          }

          if (existingProfile.qrCredentialHash && existingProfile.qrCredentialSalt) {
            const validHash = await verifySecretHash(
              scanned.qrSecretToken,
              existingProfile.qrCredentialSalt,
              existingProfile.qrCredentialHash,
              150000
            );
            if (!validHash) {
              await signOut(auth);
              return {
                ok: false,
                error: 'Invalid or tampered RIKZEN SAFE QR credential.',
              };
            }

            const lookupId = await computeQrLookupId(scanned.rikzenId, scanned.qrSecretToken);
            const credSnap = await getDoc(doc(db, 'qr_credentials', lookupId));
            if (credSnap.exists()) {
              const credData = credSnap.data() as QrCredentialRecord;
              if (credData.status !== 'active' || credData.qrVersion !== scanned.qrVersion) {
                await signOut(auth);
                return {
                  ok: false,
                  error: 'This QR credential has been revoked. Please scan your latest ID Card.',
                };
              }
            }
          }

          saveLocalQrSecret(existingProfile.rikzenId, scanned.qrVersion, scanned.qrSecretToken);
          setActiveQrSecret(scanned.qrSecretToken);
        } else if (scanned.v === 1) {
          // Legacy v1 ID card verification
          if (scanned.uidHint && !existingProfile.userId.startsWith(scanned.uidHint)) {
            await signOut(auth);
            return { ok: false, error: 'Legacy ID card verification mismatch.' };
          }
        }

        setProfile(existingProfile);
        setProfileLoading(false);
        await logSecurityEvent(
          'qr_verified',
          `Verified existing account via RIKZEN Digital ID Card (v${scanned.qrVersion})`
        );
        pushToast('success', `Welcome back, ${existingProfile.fullName}.`);
        return { ok: true, profile: existingProfile };
      } catch (err) {
        await signOut(auth).catch(() => {});
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to verify QR credential.',
        };
      }
    },
    [logSecurityEvent, pushToast]
  );

  const logout = useCallback(async () => {
    setVaultMek(null);
    await signOut(auth);
    pushToast('info', 'Signed out securely.');
  }, [pushToast]);

  const completeOnboarding: SafeContextValue['completeOnboarding'] = useCallback(
    async ({ fullName, mobile, photoDataUrl, rikzenId, recoveryKey, qrSecretToken }) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;

      // Double-check against duplicate creation
      const existingSnap = await getDoc(doc(db, 'users', uid));
      if (existingSnap.exists()) {
        const existingProfile = existingSnap.data() as UserProfile;
        setProfile(existingProfile);
        pushToast('info', 'Existing RIKZEN SAFE account found and loaded.');
        return existingProfile;
      }

      const finalRikzenId = rikzenId || generateRikzenId();
      const finalQrSecret = qrSecretToken || generateQrSecretToken();
      const qrVersion = 1;

      const recoverySalt = generateSaltBase64(16);
      const recoveryHash = await deriveVerificationHash(recoveryKey, recoverySalt, 150000);

      const qrCredentialSalt = generateSaltBase64(16);
      const qrCredentialHash = await deriveVerificationHash(
        finalQrSecret,
        qrCredentialSalt,
        150000
      );
      const qrLookupId = await computeQrLookupId(finalRikzenId, finalQrSecret);

      const issuedAt = todayIsoDate();

      const profileDocData = {
        userId: uid,
        rikzenId: finalRikzenId,
        fullName: fullName.trim().slice(0, 120),
        email: (user.email || '').slice(0, 200),
        mobile: mobile.trim().slice(0, 24),
        photoDataUrl: photoDataUrl.slice(0, 220000),
        pinHash: '',
        pinSalt: '',
        recoveryHash,
        recoverySalt,
        qrCredentialHash,
        qrCredentialSalt,
        qrVersion,
        qrLookupId,
        vaultConfigured: false,
        vaultKeyWrapped: '',
        vaultKeyIv: '',
        vaultKeySalt: '',
        recoveryWrappedMek: '',
        recoveryWrappedIv: '',
        recoveryMekSalt: '',
        biometricEnabled: false,
        biometricCredentialId: '',
        accountStatus: 'active' as const,
        issuedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', uid), profileDocData);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
      }

      try {
        await setDoc(doc(db, 'qr_credentials', qrLookupId), {
          userId: uid,
          rikzenId: finalRikzenId,
          qrVersion,
          status: 'active',
          issuedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `qr_credentials/${qrLookupId}`);
      }

      try {
        await setDoc(doc(db, 'settings', uid), {
          userId: uid,
          ...DEFAULT_SETTINGS,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `settings/${uid}`);
      }

      const deviceDocId = `${uid.slice(0, 12)}_${currentDeviceKey.slice(0, 36)}`;
      try {
        await setDoc(doc(db, 'devices', deviceDocId), {
          userId: uid,
          deviceKey: currentDeviceKey,
          deviceName: currentDeviceMeta.deviceName.slice(0, 120),
          platform: currentDeviceMeta.platform.slice(0, 80),
          trusted: true,
          biometricRegistered: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal
      }

      saveLocalQrSecret(finalRikzenId, qrVersion, finalQrSecret);
      setActiveQrSecret(finalQrSecret);

      await logSecurityEvent('account_created', 'Account created and Digital ID Card issued');
      pushToast('success', 'Your RIKZEN SAFE account and Digital ID Card are ready.');

      const createdProfile: UserProfile = {
        ...profileDocData,
        createdAt: undefined,
        updatedAt: undefined,
      };
      setOnboardingCardPreview(createdProfile);
      setProfile(createdProfile);
      return createdProfile;
    },
    [currentDeviceKey, currentDeviceMeta, logSecurityEvent, pushToast]
  );

  const regenerateDigitalIdCard = useCallback(async (): Promise<string> => {
    const uid = auth.currentUser?.uid;
    if (!uid || !profile) throw new Error('Account not available.');

    const nextVersion = (profile.qrVersion || 1) + 1;
    const newSecret = generateQrSecretToken();
    const newSalt = generateSaltBase64(16);
    const newHash = await deriveVerificationHash(newSecret, newSalt, 150000);
    const newLookupId = await computeQrLookupId(profile.rikzenId, newSecret);

    // Revoke previous QR credential doc if it exists
    if (profile.qrLookupId) {
      try {
        await deleteDoc(doc(db, 'qr_credentials', profile.qrLookupId));
      } catch {
        // Ignore if already absent
      }
    }

    try {
      await setDoc(doc(db, 'qr_credentials', newLookupId), {
        userId: uid,
        rikzenId: profile.rikzenId,
        qrVersion: nextVersion,
        status: 'active',
        issuedAt: profile.issuedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `qr_credentials/${newLookupId}`);
    }

    try {
      await updateDoc(doc(db, 'users', uid), {
        qrCredentialHash: newHash,
        qrCredentialSalt: newSalt,
        qrVersion: nextVersion,
        qrLookupId: newLookupId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }

    saveLocalQrSecret(profile.rikzenId, nextVersion, newSecret);
    setActiveQrSecret(newSecret);
    await logSecurityEvent(
      'qr_regenerated',
      `Re-generated Digital ID Card to v${nextVersion} and revoked prior QR`
    );
    pushToast('success', `Digital ID Card updated to v${nextVersion}. Previous QR revoked.`);
    return newSecret;
  }, [profile, logSecurityEvent, pushToast]);

  // Separate Vault Authentication (AES-256-GCM)
  const setupVaultPassphrase = useCallback(
    async (passphrase: string, recoveryKey?: string) => {
      if (!profile) throw new Error('Profile unavailable');
      if (passphrase.trim().length < 6) {
        throw new Error('Vault Master Password must be at least 6 characters.');
      }

      const mek = await generateMasterEncryptionKey();
      const wrappedByPass = await wrapMasterKeyWithPassphrase(mek, passphrase);

      let recoveryWrappedMek = '';
      let recoveryWrappedIv = '';
      let recoveryMekSalt = '';
      if (recoveryKey && recoveryKey.trim()) {
        const matchesRecovery = await verifySecretHash(
          recoveryKey.trim().toUpperCase(),
          profile.recoverySalt,
          profile.recoveryHash,
          150000
        );
        if (!matchesRecovery) {
          throw new Error(
            'Recovery Key does not match your account. Leave blank or enter your exact key.'
          );
        }
        const wrappedByRec = await wrapMasterKeyWithPassphrase(
          mek,
          recoveryKey.trim().toUpperCase()
        );
        recoveryWrappedMek = wrappedByRec.wrapped;
        recoveryWrappedIv = wrappedByRec.iv;
        recoveryMekSalt = wrappedByRec.salt;
      }

      try {
        await updateDoc(doc(db, 'users', profile.userId), {
          vaultConfigured: true,
          vaultKeyWrapped: wrappedByPass.wrapped,
          vaultKeyIv: wrappedByPass.iv,
          vaultKeySalt: wrappedByPass.salt,
          recoveryWrappedMek,
          recoveryWrappedIv,
          recoveryMekSalt,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.userId}`);
      }

      setVaultMek(mek);
      await logSecurityEvent('vault_configured', 'Client-side AES-256-GCM vault initialized');
      pushToast('success', 'Encrypted Vault activated with AES-256-GCM.');
    },
    [profile, logSecurityEvent, pushToast]
  );

  const unlockVault = useCallback(
    async (passphrase: string) => {
      if (!profile || !profile.vaultConfigured) {
        return { ok: false, error: 'Vault is not configured yet.' };
      }
      try {
        const mek = await unwrapMasterKeyWithPassphrase(
          passphrase,
          profile.vaultKeyWrapped,
          profile.vaultKeyIv,
          profile.vaultKeySalt
        );
        setVaultMek(mek);
        void logSecurityEvent('vault_unlocked', 'Vault decrypted in-memory');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Incorrect Vault Password. Unable to decrypt vault key.' };
      }
    },
    [profile, logSecurityEvent]
  );

  const resetVaultPassphraseWithRecovery = useCallback(
    async (recoveryKey: string, newPassphrase: string) => {
      if (!profile) return { ok: false, error: 'Profile not found.' };
      if (!profile.recoveryWrappedMek || !profile.recoveryWrappedIv || !profile.recoveryMekSalt) {
        return {
          ok: false,
          error: 'Recovery vault wrapping was not linked for this vault.',
        };
      }
      try {
        const mek = await unwrapMasterKeyWithPassphrase(
          recoveryKey.trim().toUpperCase(),
          profile.recoveryWrappedMek,
          profile.recoveryWrappedIv,
          profile.recoveryMekSalt
        );
        const rewrapped = await wrapMasterKeyWithPassphrase(mek, newPassphrase);
        await updateDoc(doc(db, 'users', profile.userId), {
          vaultConfigured: true,
          vaultKeyWrapped: rewrapped.wrapped,
          vaultKeyIv: rewrapped.iv,
          vaultKeySalt: rewrapped.salt,
          recoveryWrappedMek: profile.recoveryWrappedMek,
          recoveryWrappedIv: profile.recoveryWrappedIv,
          recoveryMekSalt: profile.recoveryMekSalt,
          updatedAt: serverTimestamp(),
        });
        setVaultMek(mek);
        await logSecurityEvent('recovery_used', 'Vault Master Password reset via Recovery Key');
        pushToast('success', 'Vault Password reset and vault unlocked.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Invalid Recovery Key for vault decryption.' };
      }
    },
    [profile, logSecurityEvent, pushToast]
  );

  // Financial Ledger CRUD
  const createFinancialRecord: SafeContextValue['createFinancialRecord'] = useCallback(
    async (input) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      const recordId = generateSafeId(input.recordType === 'interest' ? 'int' : 'udh');
      const status = input.dueDate && input.dueDate < todayIsoDate() ? 'overdue' : 'active';

      const payload = {
        userId: uid,
        recordType: input.recordType,
        direction: input.direction,
        personName: input.personName.trim().slice(0, 120),
        mobile: input.mobile.trim().slice(0, 24),
        personPhoto: (input.personPhoto || '').slice(0, 180000),
        principalAmount: roundCurrency(Number(input.principalAmount)),
        interestRate: input.recordType === 'interest' ? Number(input.interestRate) : 0,
        ratePeriod: input.recordType === 'interest' ? input.ratePeriod : 'none',
        calcMethod: input.recordType === 'interest' ? input.calcMethod : 'none',
        startDate: input.startDate || todayIsoDate(),
        dueDate: input.dueDate || '',
        notes: (input.notes || '').trim().slice(0, 1000),
        principalRepaid: 0,
        interestPaid: 0,
        totalRepaid: 0,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'financial_records', recordId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `financial_records/${recordId}`);
      }
      pushToast(
        'success',
        input.recordType === 'interest' ? 'Interest record added.' : 'Udhar record added.'
      );
      return recordId;
    },
    [pushToast]
  );

  const updateFinancialRecord: SafeContextValue['updateFinancialRecord'] = useCallback(
    async (recordId, updates) => {
      try {
        await updateDoc(doc(db, 'financial_records', recordId), {
          direction: updates.direction,
          personName: updates.personName.trim().slice(0, 120),
          mobile: updates.mobile.trim().slice(0, 24),
          personPhoto: (updates.personPhoto || '').slice(0, 180000),
          principalAmount: roundCurrency(Number(updates.principalAmount)),
          interestRate: Number(updates.interestRate),
          ratePeriod: updates.ratePeriod,
          calcMethod: updates.calcMethod,
          startDate: updates.startDate,
          dueDate: updates.dueDate || '',
          notes: (updates.notes || '').trim().slice(0, 1000),
          status: updates.status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `financial_records/${recordId}`);
      }
      pushToast('success', 'Record updated.');
    },
    [pushToast]
  );

  const deleteFinancialRecord = useCallback(
    async (recordId: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'financial_records', recordId));
        const relatedPayments = payments.filter((p) => p.recordId === recordId);
        for (const p of relatedPayments) {
          batch.delete(doc(db, 'payments', p.id));
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `financial_records/${recordId}`);
      }
      pushToast('info', 'Record and linked payment receipts deleted.');
    },
    [payments, pushToast]
  );

  const recordPayment: SafeContextValue['recordPayment'] = useCallback(
    async ({
      record,
      principalPortion,
      interestPortion,
      paymentDate,
      paymentMethod,
      notes,
      markSettled,
    }) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');

      const safePrincipal = roundCurrency(Math.max(0, principalPortion));
      const safeInterest = roundCurrency(Math.max(0, interestPortion));
      const totalAmount = roundCurrency(safePrincipal + safeInterest);
      if (totalAmount <= 0) {
        throw new Error('Payment amount must be greater than zero.');
      }

      const calc = calculateRecordFinancials(record);
      const nextPrincipalRepaid = roundCurrency(
        Math.min(record.principalAmount, record.principalRepaid + safePrincipal)
      );
      const nextInterestPaid = roundCurrency(record.interestPaid + safeInterest);
      const nextTotalRepaid = roundCurrency(record.totalRepaid + totalAmount);

      const remPrincipalAfter = roundCurrency(
        Math.max(0, record.principalAmount - nextPrincipalRepaid)
      );
      const remInterestAfter = roundCurrency(Math.max(0, calc.accruedInterest - nextInterestPaid));

      let nextStatus: 'active' | 'partial' | 'paid' | 'overdue' = 'partial';
      if (markSettled || (remPrincipalAfter <= 0.01 && remInterestAfter <= 0.01)) {
        nextStatus = 'paid';
      } else if (record.dueDate && record.dueDate < todayIsoDate()) {
        nextStatus = 'overdue';
      }

      const paymentId = generateSafeId('pay');
      const receiptNumber = generateReceiptNumber();

      try {
        await setDoc(doc(db, 'payments', paymentId), {
          userId: uid,
          recordId: record.id,
          recordType: record.recordType,
          personName: record.personName.slice(0, 120),
          amount: totalAmount,
          principalPortion: safePrincipal,
          interestPortion: safeInterest,
          paymentDate: paymentDate || todayIsoDate(),
          paymentMethod,
          receiptNumber,
          notes: (notes || '').trim().slice(0, 500),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `payments/${paymentId}`);
      }

      try {
        await updateDoc(doc(db, 'financial_records', record.id), {
          principalRepaid: nextPrincipalRepaid,
          interestPaid: nextInterestPaid,
          totalRepaid: nextTotalRepaid,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `financial_records/${record.id}`);
      }

      pushToast('success', `Payment recorded (${receiptNumber}).`);
      return {
        id: paymentId,
        userId: uid,
        recordId: record.id,
        recordType: record.recordType,
        personName: record.personName,
        amount: totalAmount,
        principalPortion: safePrincipal,
        interestPortion: safeInterest,
        paymentDate: paymentDate || todayIsoDate(),
        paymentMethod,
        receiptNumber,
        notes: (notes || '').trim().slice(0, 500),
      };
    },
    [pushToast]
  );

  // Password Vault CRUD
  const addPasswordEntry: SafeContextValue['addPasswordEntry'] = useCallback(
    async ({ accountName, category, isFavorite, secret }) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !vaultMek) throw new Error('Vault is locked.');
      const { encryptedPayload, iv } = await encryptJsonWithMek(vaultMek, secret);
      const entryId = generateSafeId('pwd');

      try {
        await setDoc(doc(db, 'password_vault', entryId), {
          userId: uid,
          accountName: accountName.trim().slice(0, 120),
          category: category.trim().slice(0, 60),
          isFavorite,
          encryptedPayload,
          iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `password_vault/${entryId}`);
      }
      pushToast('success', 'Credential encrypted and saved to Vault.');
    },
    [vaultMek, pushToast]
  );

  const updatePasswordEntry: SafeContextValue['updatePasswordEntry'] = useCallback(
    async (entryId, { accountName, category, isFavorite, secret }) => {
      if (!vaultMek) throw new Error('Vault is locked.');
      const { encryptedPayload, iv } = await encryptJsonWithMek(vaultMek, secret);

      try {
        await updateDoc(doc(db, 'password_vault', entryId), {
          accountName: accountName.trim().slice(0, 120),
          category: category.trim().slice(0, 60),
          isFavorite,
          encryptedPayload,
          iv,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `password_vault/${entryId}`);
      }
      pushToast('success', 'Encrypted credential updated.');
    },
    [vaultMek, pushToast]
  );

  const toggleFavoritePassword = useCallback(async (entry: PasswordVaultEntry) => {
    try {
      await updateDoc(doc(db, 'password_vault', entry.id), {
        isFavorite: !entry.isFavorite,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `password_vault/${entry.id}`);
    }
  }, []);

  const deletePasswordEntry = useCallback(
    async (entryId: string) => {
      try {
        await deleteDoc(doc(db, 'password_vault', entryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `password_vault/${entryId}`);
      }
      pushToast('info', 'Vault entry removed.');
    },
    [pushToast]
  );

  const decryptPasswordEntry = useCallback(
    async (entry: PasswordVaultEntry): Promise<DecryptedPasswordSecret> => {
      if (!vaultMek) throw new Error('Vault is locked.');
      return decryptJsonWithMek<DecryptedPasswordSecret>(
        vaultMek,
        entry.encryptedPayload,
        entry.iv
      );
    },
    [vaultMek]
  );

  // Document Safe CRUD
  const addEncryptedDocument: SafeContextValue['addEncryptedDocument'] = useCallback(
    async ({ title, category, fileName, mimeType, docDate, description, contentBytes }) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !vaultMek) throw new Error('Vault is locked.');
      if (contentBytes.byteLength > 640000) {
        throw new Error('Encrypted document size limit is 625 KB per file.');
      }

      const contentEnc = await encryptBytesWithMek(vaultMek, contentBytes);
      let encryptedDescription = '';
      let descriptionIv = '';
      if (description.trim()) {
        const descEnc = await encryptTextWithMek(vaultMek, description.trim().slice(0, 2000));
        encryptedDescription = descEnc.ciphertext;
        descriptionIv = descEnc.iv;
      }

      const docId = generateSafeId('doc');
      try {
        await setDoc(doc(db, 'documents', docId), {
          userId: uid,
          title: title.trim().slice(0, 140),
          category: category.trim().slice(0, 60),
          fileName: fileName.trim().slice(0, 180),
          mimeType: mimeType.slice(0, 100),
          originalSize: contentBytes.byteLength,
          docDate: docDate || todayIsoDate(),
          encryptedDescription,
          descriptionIv,
          encryptedContent: contentEnc.ciphertext,
          contentIv: contentEnc.iv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `documents/${docId}`);
      }
      pushToast('success', 'Document encrypted and stored privately.');
    },
    [vaultMek, pushToast]
  );

  const updateDocumentMetadata: SafeContextValue['updateDocumentMetadata'] = useCallback(
    async (docId, { title, category, docDate, description }) => {
      if (!vaultMek) throw new Error('Vault is locked.');
      let encryptedDescription = '';
      let descriptionIv = '';
      if (description.trim()) {
        const descEnc = await encryptTextWithMek(vaultMek, description.trim().slice(0, 2000));
        encryptedDescription = descEnc.ciphertext;
        descriptionIv = descEnc.iv;
      }
      try {
        await updateDoc(doc(db, 'documents', docId), {
          title: title.trim().slice(0, 140),
          category: category.trim().slice(0, 60),
          docDate: docDate || todayIsoDate(),
          encryptedDescription,
          descriptionIv,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `documents/${docId}`);
      }
      pushToast('success', 'Document details updated.');
    },
    [vaultMek, pushToast]
  );

  const deleteEncryptedDocument = useCallback(
    async (docId: string) => {
      try {
        await deleteDoc(doc(db, 'documents', docId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `documents/${docId}`);
      }
      pushToast('info', 'Encrypted document deleted.');
    },
    [pushToast]
  );

  const decryptDocumentFile = useCallback(
    async (docItem: EncryptedDocument): Promise<Uint8Array> => {
      if (!vaultMek) throw new Error('Vault is locked.');
      return decryptBytesWithMek(vaultMek, docItem.encryptedContent, docItem.contentIv);
    },
    [vaultMek]
  );

  const decryptDocumentDescription = useCallback(
    async (docItem: EncryptedDocument): Promise<string> => {
      if (!vaultMek || !docItem.encryptedDescription || !docItem.descriptionIv) return '';
      return decryptTextWithMek(vaultMek, docItem.encryptedDescription, docItem.descriptionIv);
    },
    [vaultMek]
  );

  // Profile, Settings, Biometrics, Devices, Recovery, Account Deletion
  const updateProfileInfo: SafeContextValue['updateProfileInfo'] = useCallback(
    async ({ fullName, mobile, photoDataUrl }) => {
      if (!profile) return;
      try {
        await updateDoc(doc(db, 'users', profile.userId), {
          fullName: fullName.trim().slice(0, 120),
          mobile: mobile.trim().slice(0, 24),
          photoDataUrl: photoDataUrl.slice(0, 220000),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.userId}`);
      }
      pushToast('success', 'Profile updated.');
    },
    [profile, pushToast]
  );

  const updateSettings: SafeContextValue['updateSettings'] = useCallback(
    async (updates) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const merged: Record<string, unknown> = {
        autoLockMinutes:
          updates.autoLockMinutes ?? settings?.autoLockMinutes ?? DEFAULT_SETTINGS.autoLockMinutes,
        lockOnBackground:
          updates.lockOnBackground ??
          settings?.lockOnBackground ??
          DEFAULT_SETTINGS.lockOnBackground,
        clipboardClearSeconds:
          updates.clipboardClearSeconds ??
          settings?.clipboardClearSeconds ??
          DEFAULT_SETTINGS.clipboardClearSeconds,
        currencySymbol: (
          updates.currencySymbol ??
          settings?.currencySymbol ??
          DEFAULT_SETTINGS.currencySymbol
        ).slice(0, 6),
        defaultInterestMethod:
          updates.defaultInterestMethod ??
          settings?.defaultInterestMethod ??
          DEFAULT_SETTINGS.defaultInterestMethod,
        notificationsEnabled:
          updates.notificationsEnabled ??
          settings?.notificationsEnabled ??
          DEFAULT_SETTINGS.notificationsEnabled,
      };

      const uiDensity = updates.uiDensity ?? settings?.uiDensity;
      if (uiDensity === 'comfortable' || uiDensity === 'compact') {
        merged.uiDensity = uiDensity;
      }

      const optionalStringFields: Array<
        [
          keyof Pick<
            UserSettings,
            | 'aboutCreator'
            | 'aboutWebsite'
            | 'aboutContact'
            | 'aboutAiModel'
            | 'aboutPromptSource'
            | 'aboutPromptInfo'
            | 'aboutVersion'
          >,
          number
        ]
      > = [
        ['aboutCreator', 120],
        ['aboutWebsite', 240],
        ['aboutContact', 240],
        ['aboutAiModel', 120],
        ['aboutPromptSource', 120],
        ['aboutPromptInfo', 600],
        ['aboutVersion', 32],
      ];

      for (const [key, maxLen] of optionalStringFields) {
        const val = updates[key] !== undefined ? updates[key] : settings?.[key];
        if (typeof val === 'string') {
          merged[key] = val.trim().slice(0, maxLen);
        }
      }

      try {
        if (settings) {
          await updateDoc(doc(db, 'settings', uid), {
            ...merged,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'settings', uid), {
            userId: uid,
            ...merged,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `settings/${uid}`);
      }
      pushToast('success', 'Settings saved.');
    },
    [settings, pushToast]
  );

  const enableBiometricAuth = useCallback(async () => {
    if (!profile || !auth.currentUser) return;
    const res = await registerBiometricCredential({
      userId: profile.userId,
      userEmail: profile.email,
      userName: profile.fullName,
    });
    try {
      await updateDoc(doc(db, 'users', profile.userId), {
        biometricEnabled: true,
        biometricCredentialId: res.credentialId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.userId}`);
    }
    await logSecurityEvent('biometric_updated', 'Platform biometric passkey registered');
    pushToast('success', 'Biometric passkey registered on this device.');
  }, [profile, logSecurityEvent, pushToast]);

  const disableBiometricAuth = useCallback(async () => {
    if (!profile) return;
    try {
      await updateDoc(doc(db, 'users', profile.userId), {
        biometricEnabled: false,
        biometricCredentialId: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.userId}`);
    }
    await logSecurityEvent('biometric_updated', 'Biometric passkey removed');
    pushToast('info', 'Biometric authentication disabled.');
  }, [profile, logSecurityEvent, pushToast]);

  const toggleDeviceTrust = useCallback(
    async (device: TrustedDevice) => {
      try {
        await updateDoc(doc(db, 'devices', device.id), {
          deviceName: device.deviceName,
          trusted: !device.trusted,
          biometricRegistered: device.biometricRegistered,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `devices/${device.id}`);
      }
      pushToast('info', !device.trusted ? 'Device marked as trusted.' : 'Device trust revoked.');
    },
    [pushToast]
  );

  const removeDevice = useCallback(
    async (deviceId: string) => {
      try {
        await deleteDoc(doc(db, 'devices', deviceId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `devices/${deviceId}`);
      }
      pushToast('info', 'Device removed.');
    },
    [pushToast]
  );

  const rotateRecoveryKey = useCallback(async (): Promise<string> => {
    if (!profile) throw new Error('Profile unavailable');
    const newRecoveryKey = generateRecoveryKey();
    const recoverySalt = generateSaltBase64(16);
    const recoveryHash = await deriveVerificationHash(newRecoveryKey, recoverySalt, 150000);

    let recoveryWrappedMek = profile.recoveryWrappedMek;
    let recoveryWrappedIv = profile.recoveryWrappedIv;
    let recoveryMekSalt = profile.recoveryMekSalt;

    if (vaultMek) {
      const wrapped = await wrapMasterKeyWithPassphrase(vaultMek, newRecoveryKey);
      recoveryWrappedMek = wrapped.wrapped;
      recoveryWrappedIv = wrapped.iv;
      recoveryMekSalt = wrapped.salt;
    }

    try {
      await updateDoc(doc(db, 'users', profile.userId), {
        recoveryHash,
        recoverySalt,
        recoveryWrappedMek,
        recoveryWrappedIv,
        recoveryMekSalt,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.userId}`);
    }
    await logSecurityEvent('recovery_used', 'Generated new Recovery Key');
    pushToast('success', 'New Recovery Key generated. Save it securely offline.');
    return newRecoveryKey;
  }, [profile, vaultMek, logSecurityEvent, pushToast]);

  const restoreFromEncryptedBackup: SafeContextValue['restoreFromEncryptedBackup'] = useCallback(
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
      let importedVault = 0;

      const existingIds = new Set(financialRecords.map((r) => r.id));
      const backupRecords = Array.isArray(parsed.financialRecords) ? parsed.financialRecords : [];
      for (const item of backupRecords) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const personName = typeof rec.personName === 'string' ? rec.personName.trim().slice(0, 120) : '';
        const principalAmount = Number(rec.principalAmount);
        const recordType = rec.recordType === 'interest' || rec.recordType === 'udhar' ? rec.recordType : null;
        const direction = rec.direction === 'lent' || rec.direction === 'borrowed' ? rec.direction : null;
        if (!personName || !Number.isFinite(principalAmount) || principalAmount <= 0 || !recordType || !direction) {
          continue;
        }
        const rawId = typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(rec.id) ? rec.id : generateSafeId('rst');
        const targetId = existingIds.has(rawId) ? generateSafeId('rst') : rawId;
        await setDoc(doc(db, 'financial_records', targetId), {
          userId: uid,
          recordType,
          direction,
          personName,
          mobile: typeof rec.mobile === 'string' ? rec.mobile.slice(0, 24) : '',
          personPhoto: typeof rec.personPhoto === 'string' ? rec.personPhoto.slice(0, 180000) : '',
          principalAmount: roundCurrency(principalAmount),
          interestRate: recordType === 'interest' ? Math.max(0, Math.min(500, Number(rec.interestRate) || 0)) : 0,
          ratePeriod:
            recordType === 'interest' && (rec.ratePeriod === 'monthly' || rec.ratePeriod === 'annual')
              ? rec.ratePeriod
              : 'none',
          calcMethod:
            recordType === 'interest' && (rec.calcMethod === 'simple' || rec.calcMethod === 'compound')
              ? rec.calcMethod
              : 'none',
          startDate: typeof rec.startDate === 'string' && rec.startDate.length >= 8 ? rec.startDate.slice(0, 20) : todayIsoDate(),
          dueDate: typeof rec.dueDate === 'string' ? rec.dueDate.slice(0, 20) : '',
          notes: typeof rec.notes === 'string' ? rec.notes.slice(0, 1000) : '',
          principalRepaid: 0,
          interestPaid: 0,
          totalRepaid: 0,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        importedRecords += 1;
      }

      const existingVaultIds = new Set(passwordEntries.map((e) => e.id));
      const backupVault = Array.isArray(parsed.encryptedPasswordVault) ? parsed.encryptedPasswordVault : [];
      for (const item of backupVault) {
        if (!item || typeof item !== 'object') continue;
        const entry = item as Record<string, unknown>;
        if (
          typeof entry.accountName !== 'string' ||
          typeof entry.category !== 'string' ||
          typeof entry.encryptedPayload !== 'string' ||
          typeof entry.iv !== 'string' ||
          entry.encryptedPayload.length < 16 ||
          entry.iv.length < 12
        ) {
          continue;
        }
        const rawId = typeof entry.id === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(entry.id) ? entry.id : generateSafeId('pwd');
        if (existingVaultIds.has(rawId)) continue;
        await setDoc(doc(db, 'password_vault', rawId), {
          userId: uid,
          accountName: entry.accountName.trim().slice(0, 120),
          category: entry.category.trim().slice(0, 60),
          isFavorite: false,
          encryptedPayload: entry.encryptedPayload.slice(0, 16000),
          iv: entry.iv.slice(0, 64),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        importedVault += 1;
      }

      pushToast(
        'success',
        `Restored ${importedRecords} financial record${importedRecords === 1 ? '' : 's'} and ${importedVault} encrypted vault item${importedVault === 1 ? '' : 's'}.`
      );
      return { importedRecords, importedVault };
    },
    [financialRecords, passwordEntries, pushToast]
  );

  const deleteEntireAccount = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    const uid = user.uid;

    if (profile?.rikzenId) {
      clearLocalQrSecret(profile.rikzenId);
    }

    if (profile?.qrLookupId) {
      try {
        await deleteDoc(doc(db, 'qr_credentials', profile.qrLookupId));
      } catch {
        // ignore
      }
    }

    const collectionsToClear = [
      'payments',
      'financial_records',
      'password_vault',
      'documents',
      'devices',
      'security_events',
    ];

    for (const colName of collectionsToClear) {
      try {
        const snap = await getDocs(query(collection(db, colName), where('userId', '==', uid)));
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 400) {
          const batch = writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, colName);
      }
    }

    try {
      await deleteDoc(doc(db, 'settings', uid));
    } catch {
      // ignore
    }
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }

    setVaultMek(null);

    try {
      await deleteUser(user);
    } catch {
      await signOut(auth);
    }
    pushToast('info', 'Account and all stored records permanently deleted.');
  }, [profile?.rikzenId, profile?.qrLookupId, pushToast]);

  const value: SafeContextValue = {
    firebaseUser,
    authReady,
    profileLoading,
    profile,
    settings,
    devices,
    financialRecords,
    payments,
    passwordEntries,
    documents,
    securityEvents,
    currentDeviceKey,
    isCurrentDeviceTrusted,
    biometricSupported,
    activeQrSecret,
    onboardingCardPreview,
    dismissOnboardingCardPreview,
    isVaultUnlocked: Boolean(vaultMek),
    toasts,
    pushToast,
    dismissToast,
    startCreateAccountGoogleSignIn,
    verifyAndLoginWithQr,
    logout,
    completeOnboarding,
    regenerateDigitalIdCard,
    setupVaultPassphrase,
    unlockVault,
    lockVault,
    resetVaultPassphraseWithRecovery,
    createFinancialRecord,
    updateFinancialRecord,
    deleteFinancialRecord,
    recordPayment,
    addPasswordEntry,
    updatePasswordEntry,
    toggleFavoritePassword,
    deletePasswordEntry,
    decryptPasswordEntry,
    addEncryptedDocument,
    updateDocumentMetadata,
    deleteEncryptedDocument,
    decryptDocumentFile,
    decryptDocumentDescription,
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
  };

  return <SafeContext.Provider value={value}>{children}</SafeContext.Provider>;
};

export function useSafe(): SafeContextValue {
  const ctx = useContext(SafeContext);
  if (!ctx) throw new Error('useSafe must be used within SafeProvider');
  return ctx;
}
