/**
 * RIKZEN SAFE — Cryptographically-Bound Timed Auto-Lock Session Manager
 *
 * Security guarantees:
 * 1. A locked app has ZERO stored lease -> refreshing, tapping, moving mouse, or
 *    reloading Firestore settings can NEVER auto-unlock a locked app.
 * 2. Only explicit QR verification (or brand-new account creation) can issue a signed lease.
 * 3. Lease is cryptographically bound via SHA-256 to (uid + rikzenId + deviceKey + qrCredentialAnchor + unlockedAt).
 * 4. Respects the exact user-configured `autoLockMinutes` across brief tab close/reopen & refresh
 *    (e.g. if 1 min is set and user cuts & reopens the website after 2s, it stays unlocked until 1 min elapses).
 * 5. Enforces clock-rollback protection, immediate lock on `autoLockMinutes === 0`,
 *    immediate lock when `lockOnBackground` (Phone Screen Off / Background Lock) is enabled,
 *    and cross-tab lock synchronization.
 */

export const LEASE_STORAGE_KEY = 'rikzen_unlock_lease_v1';
const SAME_TAB_KEY = 'rikzen_same_tab_lease_v1';
const LEGACY_KEYS = ['rikzen_last_active', 'rikzen_bg_time'] as const;

export interface UnlockSessionLease {
  v: 1;
  uid: string;
  rikzenId: string;
  deviceKey: string;
  unlockedAt: number;
  lastActiveAt: number;
  expiresAt: number;
  autoLockMinutes: number;
  lockOnBackground: boolean;
  authProof: string;
}

const textEncoder = new TextEncoder();

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeLeaseAuthProof(params: {
  uid: string;
  rikzenId: string;
  deviceKey: string;
  credAnchor: string;
  unlockedAt: number;
}): Promise<string> {
  const payload = [
    'RKZ_LEASE_V1',
    params.uid.trim(),
    params.rikzenId.trim(),
    params.deviceKey.trim(),
    params.credAnchor.trim(),
    String(params.unlockedAt),
  ].join('|');
  const hashBuffer = await crypto.subtle.digest('SHA-256', textEncoder.encode(payload));
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function clearUnlockLease(): void {
  try {
    localStorage.removeItem(LEASE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  try {
    sessionStorage.removeItem(SAME_TAB_KEY);
    for (const k of LEGACY_KEYS) {
      sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function readRawUnlockLease(): UnlockSessionLease | null {
  try {
    const raw = localStorage.getItem(LEASE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UnlockSessionLease>;
    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.rikzenId !== 'string' ||
      typeof parsed.deviceKey !== 'string' ||
      typeof parsed.unlockedAt !== 'number' ||
      typeof parsed.lastActiveAt !== 'number' ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.autoLockMinutes !== 'number' ||
      typeof parsed.authProof !== 'string' ||
      !Number.isFinite(parsed.unlockedAt) ||
      !Number.isFinite(parsed.lastActiveAt) ||
      !Number.isFinite(parsed.expiresAt) ||
      !Number.isFinite(parsed.autoLockMinutes)
    ) {
      return null;
    }
    return {
      v: 1,
      uid: parsed.uid,
      rikzenId: parsed.rikzenId,
      deviceKey: parsed.deviceKey,
      unlockedAt: parsed.unlockedAt,
      lastActiveAt: parsed.lastActiveAt,
      expiresAt: parsed.expiresAt,
      autoLockMinutes: parsed.autoLockMinutes,
      lockOnBackground: Boolean(parsed.lockOnBackground),
      authProof: parsed.authProof,
    };
  } catch {
    return null;
  }
}

function persistLease(lease: UnlockSessionLease): void {
  try {
    localStorage.setItem(LEASE_STORAGE_KEY, JSON.stringify(lease));
  } catch {
    // Ignore storage quota errors
  }
  try {
    sessionStorage.setItem(SAME_TAB_KEY, lease.authProof);
    for (const k of LEGACY_KEYS) {
      sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Creates and persists a newly signed unlock lease right after verified QR unlock.
 * If autoLockMinutes <= 0 ("Immediately"), clears any persistent lease so leaving/reopening locks immediately.
 */
export async function createUnlockLease(params: {
  uid: string;
  rikzenId: string;
  deviceKey: string;
  credAnchor: string;
  autoLockMinutes: number;
  lockOnBackground: boolean;
}): Promise<UnlockSessionLease | null> {
  clearUnlockLease();
  if (params.autoLockMinutes <= 0) {
    return null;
  }

  const now = Date.now();
  const authProof = await computeLeaseAuthProof({
    uid: params.uid,
    rikzenId: params.rikzenId,
    deviceKey: params.deviceKey,
    credAnchor: params.credAnchor,
    unlockedAt: now,
  });

  const lease: UnlockSessionLease = {
    v: 1,
    uid: params.uid,
    rikzenId: params.rikzenId,
    deviceKey: params.deviceKey,
    unlockedAt: now,
    lastActiveAt: now,
    expiresAt: now + Math.round(params.autoLockMinutes * 60_000),
    autoLockMinutes: params.autoLockMinutes,
    lockOnBackground: params.lockOnBackground,
    authProof,
  };

  persistLease(lease);
  return lease;
}

/**
 * Synchronously extends an ALREADY-ACTIVE in-memory lease during active user interaction.
 * NEVER called while the app is locked.
 */
export function touchUnlockLease(
  currentLease: UnlockSessionLease,
  autoLockMinutes: number,
  lockOnBackground: boolean,
  now = Date.now()
): UnlockSessionLease | null {
  if (autoLockMinutes <= 0) {
    clearUnlockLease();
    return null;
  }

  const updated: UnlockSessionLease = {
    ...currentLease,
    lastActiveAt: now,
    autoLockMinutes,
    lockOnBackground,
    expiresAt: now + Math.round(autoLockMinutes * 60_000),
  };
  persistLease(updated);
  return updated;
}

/**
 * Validates whether a stored unlock lease is genuinely valid and still within
 * the user's configured `autoLockMinutes` window on page load / reopen.
 * Automatically purges expired, tampered, or mismatched leases.
 */
export async function validateStoredUnlockLease(params: {
  uid: string;
  rikzenId: string;
  deviceKey: string;
  credAnchor: string;
  autoLockMinutes?: number;
  lockOnBackground?: boolean;
}): Promise<{ valid: boolean; lease?: UnlockSessionLease; remainingMs?: number }> {
  const lease = readRawUnlockLease();
  if (!lease) {
    return { valid: false };
  }

  if (
    lease.uid !== params.uid ||
    lease.rikzenId !== params.rikzenId ||
    lease.deviceKey !== params.deviceKey
  ) {
    clearUnlockLease();
    return { valid: false };
  }

  const effectiveLimitMinutes =
    typeof params.autoLockMinutes === 'number' ? params.autoLockMinutes : lease.autoLockMinutes;
  const effectiveLockOnBackground =
    typeof params.lockOnBackground === 'boolean'
      ? params.lockOnBackground
      : lease.lockOnBackground;

  if (effectiveLimitMinutes <= 0) {
    clearUnlockLease();
    return { valid: false };
  }

  // Verify cryptographic binding to this user's credential anchor and device
  const expectedProof = await computeLeaseAuthProof({
    uid: params.uid,
    rikzenId: params.rikzenId,
    deviceKey: params.deviceKey,
    credAnchor: params.credAnchor,
    unlockedAt: lease.unlockedAt,
  });

  if (!constantTimeEqual(expectedProof, lease.authProof)) {
    clearUnlockLease();
    return { valid: false };
  }

  // If "Lock on Phone Screen Off / Background" is enabled, a brand-new tab / closed app /
  // phone restart will NOT have SAME_TAB_KEY in sessionStorage, so it must stay locked.
  if (effectiveLockOnBackground) {
    let sameTabProof: string | null = null;
    try {
      sameTabProof = sessionStorage.getItem(SAME_TAB_KEY);
    } catch {
      sameTabProof = null;
    }
    if (!sameTabProof || !constantTimeEqual(sameTabProof, lease.authProof)) {
      clearUnlockLease();
      return { valid: false };
    }
  }

  const now = Date.now();
  // Anti-clock-rollback guard (rejects >5s backward clock tampering)
  if (now < lease.unlockedAt - 5000 || now < lease.lastActiveAt - 5000) {
    clearUnlockLease();
    return { valid: false };
  }

  // Strictly enforce both stored expiry and the latest cloud autoLockMinutes setting
  const maxAllowedExpiry = lease.lastActiveAt + Math.round(effectiveLimitMinutes * 60_000);
  const effectiveExpiry = Math.min(lease.expiresAt, maxAllowedExpiry);

  if (now >= effectiveExpiry) {
    clearUnlockLease();
    return { valid: false };
  }

  // Refresh lease timestamp now that user actively reopened within their valid window
  const refreshed = touchUnlockLease(
    lease,
    effectiveLimitMinutes,
    effectiveLockOnBackground,
    now
  );
  if (!refreshed) {
    return { valid: false };
  }

  return {
    valid: true,
    lease: refreshed,
    remainingMs: refreshed.expiresAt - now,
  };
}
