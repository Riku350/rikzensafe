import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('profile');
googleProvider.addScope('email');
googleProvider.setCustomParameters({ prompt: 'select_account' });

let persistenceInitialized = false;

const REDIRECT_INTENT_KEY = 'rikzen_auth_redirect_intent';

export interface PendingRedirectIntent {
  mode: 'create' | 'qr';
  qrPayload?: string;
  ts: number;
}

export function saveRedirectIntent(intent: Omit<PendingRedirectIntent, 'ts'>) {
  try {
    window.sessionStorage.setItem(
      REDIRECT_INTENT_KEY,
      JSON.stringify({ ...intent, ts: Date.now() })
    );
  } catch {
    // Ignore storage unavailability
  }
}

export function consumeRedirectIntent(): PendingRedirectIntent | null {
  try {
    const raw = window.sessionStorage.getItem(REDIRECT_INTENT_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(REDIRECT_INTENT_KEY);
    const parsed = JSON.parse(raw) as PendingRedirectIntent;
    // Expire intents older than 10 minutes
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > 10 * 60 * 1000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearRedirectIntent() {
  try {
    window.sessionStorage.removeItem(REDIRECT_INTENT_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Ensures Firebase Auth persistence is configured with safe fallback for
 * embedded previews, private browsing windows, and mobile PWAs.
 */
export async function ensureAuthPersistence(): Promise<void> {
  if (persistenceInitialized) return;
  try {
    await setPersistence(auth, browserLocalPersistence);
    persistenceInitialized = true;
    return;
  } catch {
    // Fallback to session persistence if localStorage/IndexedDB is partitioned
  }
  try {
    await setPersistence(auth, browserSessionPersistence);
    persistenceInitialized = true;
    return;
  } catch {
    // Fallback to in-memory persistence so auth still succeeds cleanly
  }
  try {
    await setPersistence(auth, inMemoryPersistence);
    persistenceInitialized = true;
  } catch {
    // Proceed with default SDK persistence
  }
}

export function formatFirebaseAuthError(error: unknown): {
  cancelled: boolean;
  shouldFallbackToRedirect: boolean;
  message: string;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/user-cancelled') {
    return {
      cancelled: true,
      shouldFallbackToRedirect: false,
      message: 'Sign-in was cancelled.',
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return {
      cancelled: false,
      shouldFallbackToRedirect: true,
      message: 'Continuing Google sign-in via secure page redirect...',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return {
      cancelled: false,
      shouldFallbackToRedirect: false,
      message: `This domain (${host}) needs to be authorized in Firebase Authentication settings before signing in.`,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      cancelled: false,
      shouldFallbackToRedirect: false,
      message: 'Unable to reach Google right now. Please check your internet connection and try again.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      cancelled: false,
      shouldFallbackToRedirect: false,
      message: 'Google Sign-In is currently disabled for this project.',
    };
  }

  if (code === 'auth/internal-error' || code === 'auth/web-storage-unsupported') {
    return {
      cancelled: false,
      shouldFallbackToRedirect: true,
      message: 'Switching to redirect sign-in to complete authentication...',
    };
  }

  return {
    cancelled: false,
    shouldFallbackToRedirect: false,
    message: 'Unable to complete Google sign-in right now. Please try again.',
  };
}

/**
 * Resolves any pending Firebase redirect sign-in on startup.
 */
export async function resolveGoogleRedirectResult(): Promise<{
  user: User | null;
  error?: string;
}> {
  await ensureAuthPersistence();
  try {
    const result = await getRedirectResult(auth);
    return { user: result?.user ?? null };
  } catch (err) {
    const formatted = formatFirebaseAuthError(err);
    if (formatted.cancelled) {
      return { user: null };
    }
    return { user: null, error: formatted.message };
  }
}

function isStandaloneOrMobileWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ua = window.navigator.userAgent || '';
  const isWebView = /\b(FBAN|FBAV|Instagram|Line|MicroMessenger|wv)\b/i.test(ua);
  return Boolean(isStandalone || isWebView);
}

function isInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Reliable Google Sign-In:
 * - Uses signInWithPopup when allowed (especially in desktop / iframe previews).
 * - Automatically falls back to signInWithRedirect whenever popup is blocked,
 *   unsupported, or inside standalone mobile PWAs/webviews where popups fail.
 */
export async function performGoogleSignIn(options?: {
  intent?: Omit<PendingRedirectIntent, 'ts'>;
  preferRedirect?: boolean;
}): Promise<{
  user: User | null;
  cancelled: boolean;
  redirecting?: boolean;
  error?: string;
}> {
  await ensureAuthPersistence();

  const startRedirect = async () => {
    if (options?.intent) {
      saveRedirectIntent(options.intent);
    }
    try {
      await signInWithRedirect(auth, googleProvider);
      return { user: null, cancelled: false, redirecting: true };
    } catch (redirectErr) {
      clearRedirectIntent();
      const formatted = formatFirebaseAuthError(redirectErr);
      return {
        user: null,
        cancelled: formatted.cancelled,
        error: formatted.message,
      };
    }
  };

  // In standalone installed mobile PWAs (outside iframes), redirect is far more reliable
  if ((options?.preferRedirect || isStandaloneOrMobileWebView()) && !isInsideIframe()) {
    return startRedirect();
  }

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    clearRedirectIntent();
    return { user: credential.user, cancelled: false };
  } catch (err) {
    const formatted = formatFirebaseAuthError(err);
    if (formatted.cancelled) {
      return { user: null, cancelled: true };
    }
    if (formatted.shouldFallbackToRedirect) {
      return startRedirect();
    }
    return {
      user: null,
      cancelled: false,
      error: formatted.message,
    };
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
