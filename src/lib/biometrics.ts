import { base64ToBytes, bytesToBase64, generateRandomBytes } from './crypto';

export async function isPlatformBiometricSupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(params: {
  userId: string;
  userEmail: string;
  userName: string;
}): Promise<{ credentialId: string }> {
  const supported = await isPlatformBiometricSupported();
  if (!supported) {
    throw new Error('Biometric hardware authentication is not available on this device or browser.');
  }

  const challenge = generateRandomBytes(32);
  const userIdBytes = new TextEncoder().encode(params.userId.slice(0, 64));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: challenge.buffer as ArrayBuffer,
      rp: {
        name: 'RIKZEN SAFE',
        id: window.location.hostname,
      },
      user: {
        id: userIdBytes.buffer as ArrayBuffer,
        name: params.userEmail || params.userName,
        displayName: params.userName,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // ES256
        { type: 'public-key', alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Biometric registration was cancelled.');
  }

  return {
    credentialId: bytesToBase64(new Uint8Array(credential.rawId)),
  };
}

export async function verifyBiometricCredential(credentialIdBase64: string): Promise<boolean> {
  const supported = await isPlatformBiometricSupported();
  if (!supported || !credentialIdBase64) {
    return false;
  }

  const challenge = generateRandomBytes(32);
  const rawId = base64ToBytes(credentialIdBase64);

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: challenge.buffer as ArrayBuffer,
      rpId: window.location.hostname,
      allowCredentials: [
        {
          id: rawId.buffer as ArrayBuffer,
          type: 'public-key',
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  return Boolean(assertion && assertion.rawId && assertion.rawId.byteLength > 0);
}
