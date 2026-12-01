/**
 * RIKZEN SAFE Client-Side Cryptography Engine (Web Crypto API)
 * - PBKDF2-SHA256 for PIN verification, Recovery Key verification, and Key Wrapping
 * - AES-256-GCM for encrypting Password Vault credentials and Document Safe files/notes
 * - Zero plaintext secrets or encryption keys ever persisted to Firestore or localStorage
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function generateSaltBase64(length = 16): string {
  return bytesToBase64(generateRandomBytes(length));
}

export function generateRikzenId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = generateRandomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += alphabet[rand[i] % alphabet.length];
    part2 += alphabet[rand[i + 4] % alphabet.length];
  }
  return `RKZ-${part1}-${part2}`;
}

export function generateRecoveryKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = generateRandomBytes(16);
  const chunks: string[] = [];
  for (let g = 0; g < 4; g++) {
    let chunk = '';
    for (let i = 0; i < 4; i++) {
      chunk += alphabet[rand[g * 4 + i] % alphabet.length];
    }
    chunks.push(chunk);
  }
  return `RKZ-${chunks.join('-')}`;
}

export function generateSafeId(prefix: string): string {
  const rand = generateRandomBytes(10);
  const hex = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

/**
 * Generates a high-entropy 128-bit base64url verification secret embedded in
 * the user's Digital ID QR credential. Never contains passwords or Firebase tokens.
 */
export function generateQrSecretToken(): string {
  const bytes = generateRandomBytes(16);
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Computes a deterministic 64-hex-character SHA-256 lookup ID from rikzenId + QR secret.
 * Prevents arbitrary ID enumeration since guessing a rikzenId alone cannot derive this key.
 */
export async function computeQrLookupId(
  rikzenId: string,
  qrSecretToken: string
): Promise<string> {
  const input = textEncoder.encode(`rikzen-qr-v2:${rikzenId.trim()}:${qrSecretToken.trim()}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function deriveVerificationHash(
  secret: string,
  saltBase64: string,
  iterations = 150000
): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret.trim()),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = base64ToBytes(saltBase64);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(derivedBits));
}

export async function verifySecretHash(
  secret: string,
  saltBase64: string,
  expectedHash: string,
  iterations = 150000
): Promise<boolean> {
  if (!secret || !saltBase64 || !expectedHash) return false;
  const computed = await deriveVerificationHash(secret, saltBase64, iterations);
  return constantTimeEqual(computed, expectedHash);
}

async function deriveAesWrappingKey(
  passphrase: string,
  saltBytes: Uint8Array,
  iterations = 200000
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(passphrase.trim()),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateMasterEncryptionKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function wrapMasterKeyWithPassphrase(
  mek: CryptoKey,
  passphrase: string
): Promise<{ wrapped: string; iv: string; salt: string }> {
  const rawMek = new Uint8Array(await crypto.subtle.exportKey('raw', mek));
  const salt = generateRandomBytes(16);
  const iv = generateRandomBytes(12);
  const wrappingKey = await deriveAesWrappingKey(passphrase, salt);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    wrappingKey,
    rawMek.buffer as ArrayBuffer
  );
  // Zero out temporary raw key bytes
  rawMek.fill(0);
  return {
    wrapped: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
  };
}

export async function unwrapMasterKeyWithPassphrase(
  passphrase: string,
  wrappedBase64: string,
  ivBase64: string,
  saltBase64: string
): Promise<CryptoKey> {
  const salt = base64ToBytes(saltBase64);
  const iv = base64ToBytes(ivBase64);
  const wrapped = base64ToBytes(wrappedBase64);
  const wrappingKey = await deriveAesWrappingKey(passphrase, salt);
  const rawMekBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    wrappingKey,
    wrapped.buffer as ArrayBuffer
  );
  const mek = await crypto.subtle.importKey(
    'raw',
    rawMekBuffer,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  new Uint8Array(rawMekBuffer).fill(0);
  return mek;
}

export async function encryptBytesWithMek(
  mek: CryptoKey,
  data: Uint8Array
): Promise<{ ciphertext: string; iv: string }> {
  const iv = generateRandomBytes(12);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    mek,
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptBytesWithMek(
  mek: CryptoKey,
  ciphertextBase64: string,
  ivBase64: string
): Promise<Uint8Array> {
  const ciphertext = base64ToBytes(ciphertextBase64);
  const iv = base64ToBytes(ivBase64);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    mek,
    ciphertext.buffer as ArrayBuffer
  );
  return new Uint8Array(decrypted);
}

export async function encryptTextWithMek(
  mek: CryptoKey,
  plaintext: string
): Promise<{ ciphertext: string; iv: string }> {
  return encryptBytesWithMek(mek, textEncoder.encode(plaintext));
}

export async function decryptTextWithMek(
  mek: CryptoKey,
  ciphertextBase64: string,
  ivBase64: string
): Promise<string> {
  const bytes = await decryptBytesWithMek(mek, ciphertextBase64, ivBase64);
  return textDecoder.decode(bytes);
}

export async function encryptJsonWithMek<T>(
  mek: CryptoKey,
  payload: T
): Promise<{ encryptedPayload: string; iv: string }> {
  const { ciphertext, iv } = await encryptTextWithMek(mek, JSON.stringify(payload));
  return { encryptedPayload: ciphertext, iv };
}

export async function decryptJsonWithMek<T>(
  mek: CryptoKey,
  encryptedPayload: string,
  iv: string
): Promise<T> {
  const json = await decryptTextWithMek(mek, encryptedPayload, iv);
  return JSON.parse(json) as T;
}

export interface PasswordStrengthResult {
  score: number; // 0 to 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  percent: number;
  colorClass: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { score: 0, label: 'Weak', percent: 0, colorClass: 'bg-rose-500' };
  }
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  if (score <= 1) return { score: 1, label: 'Weak', percent: 25, colorClass: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', percent: 50, colorClass: 'bg-amber-500' };
  if (score === 3 || score === 4) {
    return { score: 3, label: 'Good', percent: 75, colorClass: 'bg-[#D4AF37]' };
  }
  return { score: 4, label: 'Strong', percent: 100, colorClass: 'bg-emerald-400' };
}

export function generateStrongPassword(options?: {
  length?: number;
  uppercase?: boolean;
  lowercase?: boolean;
  numbers?: boolean;
  symbols?: boolean;
}): string {
  const length = options?.length ?? 16;
  const sets: string[] = [];
  if (options?.uppercase ?? true) sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ');
  if (options?.lowercase ?? true) sets.push('abcdefghijkmnopqrstuvwxyz');
  if (options?.numbers ?? true) sets.push('23456789');
  if (options?.symbols ?? true) sets.push('!@#$%^&*()-_=+[]{}');
  if (sets.length === 0) sets.push('abcdefghijkmnopqrstuvwxyz23456789');

  const all = sets.join('');
  const rand = generateRandomBytes(length + sets.length);
  const chars: string[] = [];

  // Ensure at least one character from each enabled set
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    chars.push(s[rand[i] % s.length]);
  }
  for (let i = sets.length; i < length; i++) {
    chars.push(all[rand[i] % all.length]);
  }

  // Fisher-Yates shuffle with cryptographic randomness
  const shuffleRand = generateRandomBytes(chars.length);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleRand[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

const PROHIBITED_PATTERN = /\b(cvv|cvc|atm\s*pin|card\s*pin|debit\s*pin|one[\s-]*time\s*password|otp\s*code)\b/i;

export function detectProhibitedVaultData(fields: string[]): string | null {
  for (const field of fields) {
    if (!field) continue;
    const match = field.match(PROHIBITED_PATTERN);
    if (match) {
      return `For your protection, RIKZEN SAFE does not store OTPs, ATM PINs, or CVV codes ("${match[0]}").`;
    }
  }
  return null;
}

export function getOrCreateLocalDeviceKey(): string {
  // Non-sensitive random device identifier (no secrets or plaintext vault data)
  const storageKey = 'rikzen_safe_device_id';
  try {
    const existing = window.localStorage.getItem(storageKey);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = generateSafeId('dev');
    window.localStorage.setItem(storageKey, created);
    return created;
  } catch {
    return generateSafeId('dev');
  }
}

export function detectDeviceMetadata(): { deviceName: string; platform: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let os = 'Web Device';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/mac os x/i.test(ua)) os = 'macOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/edg/i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';
  else if (/firefox/i.test(ua)) browser = 'Firefox';

  return {
    deviceName: `${browser} on ${os}`,
    platform: os,
  };
}
