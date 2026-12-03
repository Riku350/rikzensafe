import { Timestamp } from 'firebase/firestore';

export type NavTab = 'home' | 'projects' | 'udhar' | 'scanner' | 'id' | 'settings';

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

export type SecurityEventType =
  | 'account_created'
  | 'pin_changed'
  | 'pin_failed'
  | 'qr_verified'
  | 'qr_regenerated'
  | 'app_unlocked'
  | 'vault_configured'
  | 'vault_unlocked'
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

export interface NetlifyDetails {
  accountEmail: string;
  loginEmail: string;
  siteName: string;
  siteUrl: string;
  dashboardUrl: string;
  projectId: string;
  notes: string;
}

export interface AiStudioDetails {
  accountEmail: string;
  loginEmail: string;
  projectName: string;
  projectLink: string;
  modelUsed: string;
  notes: string;
}

export interface ChatGptDetails {
  accountEmail: string;
  loginEmail: string;
  modelUsed: string;
  projectName: string;
  projectLink: string;
  promptsUsed: string;
  notes: string;
}

export interface FirebaseProjectDetails {
  accountEmail: string;
  loginEmail: string;
  projectName: string;
  projectId: string;
  consoleLink: string;
  databaseType: string;
  storageInfo: string;
  notes: string;
}

export interface GithubDetails {
  accountEmail: string;
  username: string;
  repoName: string;
  repoUrl: string;
  projectLink: string;
  notes: string;
}

export interface AdminLoginDetails {
  loginUrl: string;
  loginEmail: string;
  username: string;
  notes: string;
  vaultEntryId?: string;
  hasPassword?: boolean;
}

export interface OtherPlatformEntry {
  id: string;
  name: string;
  url: string;
  accountEmail: string;
  loginEmail: string;
  username: string;
  projectId: string;
  notes: string;
  vaultEntryId?: string;
}

export interface ProjectHistoryEntry {
  timestamp: string;
  action: string;
  summary: string;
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
  companyName?: string;
  ownerName?: string;
  companyLogo?: string;
  companyContact?: string;
  companyEmail?: string;
  companyWebsite?: string;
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
  logoImage?: string;
  image: string;
  category: string;
  status: ProjectStatus;
  hostingPlatform: string;
  creationDate?: string;
  lastUpdatedDate?: string;
  notes: string;
  netlify?: NetlifyDetails;
  aiStudio?: AiStudioDetails;
  chatgpt?: ChatGptDetails;
  firebase?: FirebaseProjectDetails;
  github?: GithubDetails;
  adminLogin?: AdminLoginDetails;
  otherPlatforms?: OtherPlatformEntry[];
  history?: ProjectHistoryEntry[];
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

export interface PasswordVaultRecord {
  id: string;
  userId: string;
  accountName: string;
  category: string;
  isFavorite: boolean;
  encryptedPayload: string;
  iv: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PasswordHistoryItem {
  changedAt: string;
  note: string;
}

export interface DecryptedVaultPayload {
  loginEmail: string;
  username: string;
  password: string;
  url: string;
  platform: string;
  projectId?: string;
  notes: string;
  history: PasswordHistoryItem[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export interface UdharTransaction {
  id: string;
  date: string;
  type: 'given' | 'received';
  amount: number;
  details: string;
}

export interface UdharReminder {
  id: string;
  userId: string;
  personName: string;
  mobile: string;
  photoDataUrl?: string;
  address?: string;
  amount: number;
  amountReceived?: number;
  dateGiven: string;
  returnDate: string;
  notes: string;
  agreementDetails?: string;
  transactions?: UdharTransaction[];
  status: 'pending' | 'settled';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ByaajPayment {
  id: string;
  date: string;
  amount: number;
  details: string;
}

export interface ByaajRecord {
  id: string;
  userId: string;
  personName: string;
  mobile: string;
  photoDataUrl?: string;
  address?: string;
  principalAmount: number;
  dateGiven: string;
  collectionDate: string;
  agreedTotalCollection: number;
  notes: string;
  status: 'active' | 'settled';
  payments: ByaajPayment[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

