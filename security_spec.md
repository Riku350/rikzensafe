# RIKZEN SAFE Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict User Isolation**: Every document across all 8 collections (`users`, `devices`, `financial_records`, `payments`, `password_vault`, `documents`, `security_events`, `settings`) is owned by a single authenticated, email-verified user (`userId == request.auth.uid`). No cross-user read, list, create, update, or delete is permitted.
2. **Identity & Immutability**: `userId`, `rikzenId`, `createdAt`, and a financial record's original `principalAmount` cannot be silently mutated after creation.
3. **Referential Integrity**: A `payments` document cannot be created unless its referenced `recordId` exists in `financial_records` and belongs to `request.auth.uid`.
4. **Terminal State Locking**: Once a `financial_records` document reaches `status == 'paid'`, it cannot be mutated further via `update`.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must strictly equal `request.time`.
6. **Zero Shadow Fields & Volumetric Guards**: Every write must match exact schema keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) and enforce string length bounds to prevent resource exhaustion.
7. **Zero Plaintext Vault Storage**: `password_vault` and `documents` accept only encrypted ciphertext fields (`encryptedPayload`/`iv`, `encryptedContent`/`contentIv`); plaintext credential keys (`password`, `pin`, `cvv`, `otp`) are rejected by strict key allowlists.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get` on `/users/userA`.
2. **Identity Spoofing on Create**: User A attempts to create `/financial_records/rec1` with `userId: 'userB'`.
3. **Ghost / Shadow Field Injection**: User A adds `isAdmin: true` or `plaintextPassword: 'secret'` to `/password_vault/entry1`.
4. **Unverified Email Bypass**: Authenticated caller with `email_verified: false` attempts to write to `/users/userA`.
5. **Silent Principal Mutation**: User A attempts to alter `principalAmount` during a payment update on `/financial_records/rec1`.
6. **Terminal Paid Record Mutation**: User A attempts to update `/financial_records/recPaid` whose existing `status` is `'paid'`.
7. **Orphaned Payment Creation**: User A attempts to create `/payments/pay1` referencing a non-existent or User B's `recordId`.
8. **Client-Forged Timestamp**: User A submits a backdated `createdAt` instead of `serverTimestamp()` (`request.time`).
9. **ID Poisoning Attack**: User A attempts to create a document with a 200-character or invalid-character ID (`../evil$id`).
10. **Value Poisoning on Update**: User A updates whitelisted `notes` field with a 5,000-character string exceeding `maxLength: 1000`.
11. **Blanket List Query Scraping**: User B attempts to `list` `/password_vault` without filtering by their own `userId`.
12. **Immutable Audit Tampering**: User A attempts to `update` an existing `/security_events/evt1` record to hide a failed PIN attempt.
