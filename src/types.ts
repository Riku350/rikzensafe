import { Timestamp } from 'firebase/firestore';

export type NavTab = 'home' | 'hisaab' | 'projects' | 'id' | 'settings';
export type HisaabSubTab = 'interest' | 'udhar';

export interface UserProfile {
  userId: string;
  rikzenId: string;
  fullName: string;
  email: string;
  mobile: string;
  photoDataUrl: string;
  pinHash: string;
  pinSalt: string;
  recoveryHash: string;
  recoverySalt: string;
  qrCredentialHash?: string;
  qrCredentialSalt?: string;
  qrVersion?: number;
  qrLookupId?: string;
  vaultConfigured: boolean;
  vaultKeyWrapped: string;
  vaultKeyIv: string;
  vaultKeySalt: string;
  recoveryWrappedMek: string;
  recoveryWrappedIv: string;
  recoveryMekSalt: string;
  biometricEnabled: boolean;
  biometricCredentialId: string;
  accountStatus: 'active' | 'locked';
  issuedAt: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface QrCredentialRecord {
  userId: string;
  rikzenId: string;
  qrVersion: number;
  status: 'active' | 'revoked';
  issuedAt: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TrustedDevice {
  id: string;
  userId: string;
  deviceKey: string;
  deviceName: string;
  platform: string;
  trusted: boolean;
  biometricRegistered: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FinancialRecordType = 'interest' | 'udhar';
export type FinancialDirection = 'lent' | 'borrowed';
export type RatePeriod = 'monthly' | 'annual' | 'none';
export type InterestCalcMethod = 'simple' | 'compound' | 'none';
export type FinancialStatus = 'active' | 'partial' | 'paid' | 'overdue';

export interface FinancialRecord {
  id: string;
  userId: string;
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
  principalRepaid: number;
  interestPaid: number;
  totalRepaid: number;
  status: FinancialStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  recordId: string;
  recordType: FinancialRecordType;
  personName: string;
  amount: number;
  principalPortion: number;
  interestPortion: number;
  paymentDate: string;
  paymentMethod: 'cash' | 'upi' | 'bank' | 'other';
  receiptNumber: string;
  notes: string;
  createdAt?: Timestamp;
}

export type SecurityEventType =
  | 'account_created'
  | 'pin_changed'
  | 'pin_failed'
  | 'qr_verified'
  | 'qr_regenerated'
  | 'app_unlocked'
  | 'biometric_updated'
  | 'device_registered'
  | 'recovery_used';

export interface SecurityEvent {
  id: string;
  userId: string;
  eventType: SecurityEventType;
  deviceName: string;
  details: string;
  createdAt?: Timestamp;
}

export interface UserSettings {
  userId: string;
  autoLockMinutes: number;
  lockOnBackground: boolean;
  clipboardClearSeconds: number;
  currencySymbol: string;
  defaultInterestMethod: 'simple' | 'compound';
  notificationsEnabled: boolean;
  voiceWelcomeEnabled?: boolean;
  uiDensity?: 'comfortable' | 'compact';
  aboutCreator?: string;
  aboutWebsite?: string;
  aboutContact?: string;
  aboutAiModel?: string;
  aboutPromptSource?: string;
  aboutPromptInfo?: string;
  aboutVersion?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ProjectStatus = 'live' | 'development' | 'paused' | 'archived';

export interface Project {
  id: string;
  userId: string;
  projectName: string;
  description: string;
  websiteURL: string;
  image: string;
  category: string;
  status: ProjectStatus;
  hostingPlatform: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PlatformType =
  | 'google_aistudio'
  | 'chatgpt'
  | 'netlify'
  | 'firebase'
  | 'github'
  | 'godaddy'
  | 'supabase'
  | 'google'
  | 'custom';

export interface ProjectAccount {
  id: string;
  userId: string;
  projectId: string;
  platform: PlatformType;
  accountEmail: string;
  username: string;
  platformURL: string;
  projectURL: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}
