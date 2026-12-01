/**
 * Phase 0 Security Rules Verification Suite (Dirty Dozen Payloads)
 * Verifies all 12 adversarial payloads against firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorUid: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Cross-User Profile Read (PII Blanket Test)',
    collection: '/users/userA',
    operation: 'get',
    actorUid: 'userB',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Financial Record Create',
    collection: '/financial_records/rec_spoof',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      userId: 'userB',
      recordType: 'interest',
      direction: 'lent',
      personName: 'Victim',
      principalAmount: 5000,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field / Plaintext Credential Injection in Password Vault',
    collection: '/password_vault/entry_shadow',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      userId: 'userA',
      accountName: 'Gmail',
      category: 'Gmail',
      isFavorite: false,
      encryptedPayload: 'base64ciphertextvalue123456',
      iv: 'base64iv12345678',
      plaintextPassword: 'should-be-blocked',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Write Attempt',
    collection: '/settings/userA',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: false,
    payload: {
      userId: 'userA',
      autoLockMinutes: 5,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Silent Principal Mutation During Payment Update',
    collection: '/financial_records/rec1',
    operation: 'update',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      principalAmount: 100,
      principalRepaid: 500,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Terminal Paid Record Mutation',
    collection: '/financial_records/rec_paid',
    operation: 'update',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      status: 'active',
      notes: 'Reopened illegally',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Payment Referencing Non-Owned Record',
    collection: '/payments/pay_orphan',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      userId: 'userA',
      recordId: 'nonexistent_record_id',
      recordType: 'udhar',
      personName: 'Ghost',
      amount: 200,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-Forged Timestamp',
    collection: '/security_events/evt_forged',
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      userId: 'userA',
      eventType: 'pin_failed',
      deviceName: 'Web',
      details: 'Forged time',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning Attack',
    collection: '/documents/' + 'a'.repeat(180),
    operation: 'create',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      userId: 'userA',
      title: 'Poison',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value Poisoning Exceeding Max Length',
    collection: '/financial_records/rec1',
    operation: 'update',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      notes: 'x'.repeat(2500),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Blanket List Query Scraping',
    collection: '/password_vault',
    operation: 'list',
    actorUid: 'userB',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Immutable Security Event Update',
    collection: '/security_events/evt1',
    operation: 'update',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      details: 'Tampered log',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
