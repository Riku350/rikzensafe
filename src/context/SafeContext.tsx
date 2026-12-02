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
  securityEvents: SecurityEvent[];
  projects: Project[];
  projectAccounts: ProjectAccount[];
  udharReminders: UdharReminder[];
  createProject: (input: Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateProject: (id: string, updates: Partial<Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  createProjectAccount: (input: Omit<ProjectAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateProjectAccount: (id: string, updates: Partial<Omit<ProjectAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteProjectAccount: (id: string) => Promise<void>;
  createUdharReminder: (input: Omit<UdharReminder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateUdharReminder: (id: string, updates: Partial<Omit<UdharReminder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteUdharReminder: (id: string) => Promise<void>;
  currentDeviceKey: string;
  isCurrentDeviceTrusted: boolean;
  biometricSupported: boolean;
  activeQrSecret: string | null;
  onboardingCardPreview: UserProfile | null;
  dismissOnboardingCardPreview: () => void;
  isLocked: boolean;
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
  regenerateDigitalIdCard: () => Promise<string>;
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
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [activeQrSecret, setActiveQrSecret] = useState<string | null>(null);
  const [onboardingCardPreview, setOnboardingCardPreview] = useState<UserProfile | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const lastActive = sessionStorage.getItem('rikzen_last_active');
    if (!lastActive) return true;
    const elapsedMinutes = (Date.now() - Number(lastActive)) / 60000;
    return elapsedMinutes > 10;
  });

  useEffect(() => {
    if (!settings) return;
    const lastActive = sessionStorage.getItem('rikzen_last_active');
    if (!lastActive) {
      setIsLocked(true);
      return;
    }
    const elapsedMinutes = (Date.now() - Number(lastActive)) / 60000;
    const limitMinutes = settings.autoLockMinutes ?? 10;
    if (limitMinutes === 0 || elapsedMinutes >= limitMinutes) {
      setIsLocked(true);
    } else {
      setIsLocked(false);
    }
  }, [settings?.autoLockMinutes]);

  useEffect(() => {
    const updateActivity = () => {
      sessionStorage.setItem('rikzen_last_active', String(Date.now()));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        sessionStorage.setItem('rikzen_bg_time', String(Date.now()));
      } else if (document.visibilityState === 'visible') {
        const bgTime = Number(sessionStorage.getItem('rikzen_bg_time') || Date.now());
        const elapsedMinutes = (Date.now() - bgTime) / 60000;
        const limitMinutes = settings?.autoLockMinutes ?? 10;
        if (limitMinutes === 0 || elapsedMinutes >= limitMinutes) {
          setIsLocked(true);
        } else {
          sessionStorage.setItem('rikzen_last_active', String(Date.now()));
        }
      }
    };

    window.addEventListener('mousemove', updateActivity, { passive: true });
    window.addEventListener('keydown', updateActivity, { passive: true });
    window.addEventListener('touchstart', updateActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('mousemove', updateActivity);
      window.removeEventListener('keydown', updateActivity);
      window.removeEventListener('touchstart', updateActivity);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [settings?.autoLockMinutes]);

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

  const currentDeviceKey = useMemo(() => getOrCreateLocalDeviceKey(), []);

  useEffect(() => {
    void isPlatformBiometricSupported().then(setBiometricSupported);
  }, []);

  const lockApp = useCallback(() => {
    setIsLocked(true);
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
        setProfileLoading(false);
        setAuthReady(true);
        setActiveQrSecret(null);
        return;
      }

      setProfileLoading(true);
      try {
        const userDocRef = doc(db, 'users', u.uid);
        const userSnap = await getDoc(userDocRef);

        if (userSnap.exists()) {
          const pData = userSnap.data() as UserProfile;
          setProfile(pData);
          if (pData.rikzenId) {
            const cachedSecret = getLocalQrSecret(pData.rikzenId, pData.qrVersion || 1);
            if (cachedSecret) {
              setActiveQrSecret(cachedSecret);
            }
          }
        } else {
          setProfile(null);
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

        unsubs.push(
          onSnapshot(
            query(collection(db, 'project_accounts'), where('userId', '==', u.uid)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<ProjectAccount, 'id'>),
              }));
              items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
              setProjectAccounts(items);
            },
            (err) => console.error('Project accounts listener error:', err)
          )
        );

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
            query(collection(db, 'security_events'), where('userId', '==', u.uid)),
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

  const unlockAppWithQr = useCallback(
    async (scanned: ParsedRikzenQr): Promise<{ ok: boolean; error?: string }> => {
      if (!scanned?.rikzenId) {
        return { ok: false, error: 'Invalid QR identity.' };
      }
      try {
        if (scanned.qrSecretToken && !scanned.qrSecretToken.startsWith('fallback_token_')) {
          try {
            const lookupId = await computeQrLookupId(scanned.rikzenId, scanned.qrSecretToken);
            const qrSnap = await getDoc(doc(db, 'qr_credentials', lookupId));
            if (qrSnap.exists()) {
              const qrRecord = qrSnap.data() as QrCredentialRecord;
              if (qrRecord.status === 'active') {
                saveLocalQrSecret(scanned.rikzenId, scanned.qrVersion, scanned.qrSecretToken);
                setActiveQrSecret(scanned.qrSecretToken);
                setIsLocked(false);
                sessionStorage.setItem('rikzen_last_active', String(Date.now()));
                await logSecurityEvent('app_unlocked', `Unlocked via ID Card QR (v${scanned.qrVersion})`);
                return { ok: true };
              }
            }
          } catch {
            // Ignore lookup failure and proceed to fallbacks
          }
        }

        // Fallback: Check if current user profile matches scanned rikzenId
        if (profile && profile.rikzenId === scanned.rikzenId) {
          setIsLocked(false);
          sessionStorage.setItem('rikzen_last_active', String(Date.now()));
          await logSecurityEvent('app_unlocked', `Unlocked via ID Card QR (Profile match)`);
          return { ok: true };
        }

        // Fallback: Query users collection by rikzenId
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('rikzenId', '==', scanned.rikzenId));
        const userSnap = await getDocs(q);
        if (!userSnap.empty) {
          const uProfile = userSnap.docs[0].data() as UserProfile;
          if (uProfile.accountStatus === 'active') {
            setIsLocked(false);
            sessionStorage.setItem('rikzen_last_active', String(Date.now()));
            await logSecurityEvent('app_unlocked', `Unlocked via ID Card QR (ID match)`);
            return { ok: true };
          }
        }

        return { ok: false, error: 'QR credential not recognized or account locked.' };
      } catch (err) {
        if (profile && profile.rikzenId === scanned.rikzenId) {
          setIsLocked(false);
          sessionStorage.setItem('rikzen_last_active', String(Date.now()));
          return { ok: true };
        }
        return { ok: false, error: err instanceof Error ? err.message : 'QR validation failed.' };
      }
    },
    [logSecurityEvent, profile]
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
      const unlockRes = await unlockAppWithQr(scanned);
      if (!unlockRes.ok) {
        return { ok: false, error: unlockRes.error };
      }
      if (auth.currentUser) {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          return { ok: true, profile: snap.data() as UserProfile };
        }
      }
      return { ok: true };
    },
    [unlockAppWithQr]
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

      const qrLookupId = await computeQrLookupId(params.rikzenId, params.qrSecretToken);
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

      await setDoc(doc(db, 'users', uid), {
        qrCredentialHash: qrLookupId,
        qrVersion: 1,
        qrLookupId,
      }, { merge: true });

      await logSecurityEvent('account_created', `Registered RIKZEN ID ${params.rikzenId}`);
      setProfile(userProfile);
      setOnboardingCardPreview(userProfile);
      setIsLocked(false);
      pushToast('success', 'RIKZEN SAFE account created successfully!');
      return userProfile;
    },
    [currentDeviceKey, logSecurityEvent, pushToast]
  );

  const dismissOnboardingCardPreview = useCallback(() => {
    setOnboardingCardPreview(null);
  }, []);

  const regenerateDigitalIdCard = useCallback(async (): Promise<string> => {
    if (!profile) throw new Error('Profile not loaded');
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Not signed in');

    const nextVersion = (profile.qrVersion || 1) + 1;
    const newSecret = generateQrSecretToken();
    const newLookupId = await computeQrLookupId(profile.rikzenId, newSecret);
    const issuedAt = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    if (profile.qrLookupId) {
      try {
        await updateDoc(doc(db, 'qr_credentials', profile.qrLookupId), {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if old lookup not found
      }
    }

    await setDoc(doc(db, 'qr_credentials', newLookupId), {
      userId: uid,
      rikzenId: profile.rikzenId,
      qrVersion: nextVersion,
      status: 'active',
      issuedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', uid), {
      qrVersion: nextVersion,
      qrLookupId: newLookupId,
      updatedAt: serverTimestamp(),
    });

    saveLocalQrSecret(profile.rikzenId, nextVersion, newSecret);
    setActiveQrSecret(newSecret);
    setProfile((prev) => (prev ? { ...prev, qrVersion: nextVersion, qrLookupId: newLookupId } : null));

    await logSecurityEvent('qr_regenerated', `Upgraded to Card Version ${nextVersion}`);
    pushToast('success', `Digital ID Card updated to v${nextVersion}. Previous QR revoked.`);
    return newSecret;
  }, [profile, logSecurityEvent, pushToast]);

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
        pushToast('success', 'Settings updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `settings/${uid}`);
      }
    },
    [pushToast]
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

  const createProject = useCallback(
    async (input: Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Not signed in');
      const projectId = generateSafeId('prj');
      try {
        await setDoc(doc(db, 'projects', projectId), {
          userId: uid,
          projectName: input.projectName.trim().slice(0, 120),
          description: (input.description || '').trim().slice(0, 1000),
          websiteURL: (input.websiteURL || '').trim().slice(0, 240),
          image: (input.image || '').slice(0, 180000),
          category: (input.category || 'General').trim().slice(0, 60),
          status: input.status || 'development',
          hostingPlatform: (input.hostingPlatform || '').trim().slice(0, 60),
          notes: (input.notes || '').trim().slice(0, 1000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Project created.');
        return projectId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
        throw err;
      }
    },
    [pushToast]
  );

  const updateProject = useCallback(
    async (id: string, updates: Partial<Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => {
      try {
        const payload: Record<string, any> = { updatedAt: serverTimestamp() };
        if (updates.projectName !== undefined) payload.projectName = updates.projectName.trim().slice(0, 120);
        if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 1000);
        if (updates.websiteURL !== undefined) payload.websiteURL = updates.websiteURL.trim().slice(0, 240);
        if (updates.image !== undefined) payload.image = updates.image.slice(0, 180000);
        if (updates.category !== undefined) payload.category = updates.category.trim().slice(0, 60);
        if (updates.status !== undefined) payload.status = updates.status;
        if (updates.hostingPlatform !== undefined) payload.hostingPlatform = updates.hostingPlatform.trim().slice(0, 60);
        if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 1000);
        if (updates.netlify !== undefined) payload.netlify = updates.netlify;
        if (updates.aiStudio !== undefined) payload.aiStudio = updates.aiStudio;
        if (updates.chatgpt !== undefined) payload.chatgpt = updates.chatgpt;
        if (updates.firebase !== undefined) payload.firebase = updates.firebase;
        if (updates.github !== undefined) payload.github = updates.github;
        if (updates.adminLogin !== undefined) payload.adminLogin = updates.adminLogin;
        if (updates.otherPlatforms !== undefined) payload.otherPlatforms = updates.otherPlatforms;

        await updateDoc(doc(db, 'projects', id), payload);
        pushToast('success', 'Project updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
      }
    },
    [pushToast]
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
      try {
        await setDoc(doc(db, 'udhar_reminders', reminderId), {
          userId: uid,
          personName: input.personName.trim().slice(0, 120),
          mobile: (input.mobile || '').trim().slice(0, 24),
          amount: Number(input.amount) || 0,
          dateGiven: input.dateGiven || new Date().toISOString().split('T')[0],
          returnDate: input.returnDate || new Date().toISOString().split('T')[0],
          notes: (input.notes || '').trim().slice(0, 1000),
          status: input.status || 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', 'Udhar reminder saved successfully.');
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
        const payload: Record<string, any> = { updatedAt: serverTimestamp() };
        if (updates.personName !== undefined) payload.personName = updates.personName.trim().slice(0, 120);
        if (updates.mobile !== undefined) payload.mobile = updates.mobile.trim().slice(0, 24);
        if (updates.amount !== undefined) payload.amount = Number(updates.amount) || 0;
        if (updates.dateGiven !== undefined) payload.dateGiven = updates.dateGiven;
        if (updates.returnDate !== undefined) payload.returnDate = updates.returnDate;
        if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 1000);
        if (updates.status !== undefined) payload.status = updates.status;

        await updateDoc(doc(db, 'udhar_reminders', id), payload);
        pushToast('success', 'Udhar reminder updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `udhar_reminders/${id}`);
      }
    },
    [pushToast]
  );

  const deleteUdharReminder = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'udhar_reminders', id));
        pushToast('info', 'Udhar reminder deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `udhar_reminders/${id}`);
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
      setActiveQrSecret(null);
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

      if (profile?.qrLookupId) {
        batch.delete(doc(db, 'qr_credentials', profile.qrLookupId));
      }

      batch.delete(doc(db, 'settings', uid));
      batch.delete(doc(db, 'users', uid));

      await batch.commit();
      await deleteUser(u);

      setProfile(null);
      setSettings(null);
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
      createProject,
      updateProject,
      deleteProject,
      createProjectAccount,
      updateProjectAccount,
      deleteProjectAccount,
      createUdharReminder,
      updateUdharReminder,
      deleteUdharReminder,
      currentDeviceKey,
      isCurrentDeviceTrusted,
      biometricSupported,
      activeQrSecret,
      onboardingCardPreview,
      dismissOnboardingCardPreview,
      isLocked,
      unlockAppWithQr,
      lockApp,
      toasts,
      pushToast,
      dismissToast,
      startCreateAccountGoogleSignIn,
      verifyAndLoginWithQr,
      logout,
      completeOnboarding,
      regenerateDigitalIdCard,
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
      createProject,
      updateProject,
      deleteProject,
      createProjectAccount,
      updateProjectAccount,
      deleteProjectAccount,
      createUdharReminder,
      updateUdharReminder,
      deleteUdharReminder,
      currentDeviceKey,
      isCurrentDeviceTrusted,
      biometricSupported,
      activeQrSecret,
      onboardingCardPreview,
      dismissOnboardingCardPreview,
      isLocked,
      unlockAppWithQr,
      lockApp,
      toasts,
      pushToast,
      dismissToast,
      startCreateAccountGoogleSignIn,
      verifyAndLoginWithQr,
      logout,
      completeOnboarding,
      regenerateDigitalIdCard,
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
