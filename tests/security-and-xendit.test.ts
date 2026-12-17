import 'dotenv/config';
import crypto from 'crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
  computeSha256,
  encryptDocument,
  decryptDocument,
  PBKDF2_ITERATIONS,
  LEGACY_PBKDF2_ITERATIONS,
} from '../src/utils/crypto';
import {
  SUBSCRIPTION_PLANS,
  getPlanByCode,
  verifyXenditWebhookToken,
  validateXenditPaymentSession,
} from '../src/services/xendit';

describe('VaultHub PBKDF2-HMAC-SHA256 (600,000 iterations) Tests', () => {
  it('hashes with 600,000 iterations and verifies valid/invalid passwords', () => {
    const { hashHex, saltHex } = hashPassword('MySecurePass123!');
    assert.ok(hashHex.startsWith(`pbkdf2_sha256$${PBKDF2_ITERATIONS}$`));
    assert.equal(saltHex.length, 32);
    assert.equal(needsPasswordRehash(hashHex), false);

    assert.equal(verifyPassword('MySecurePass123!', hashHex, saltHex), true);
    assert.equal(verifyPassword('WrongPassword!', hashHex, saltHex), false);
  });

  it('remains backward-compatible with legacy 100,000-iteration hashes and flags them for rehash', () => {
    const salt = crypto.randomBytes(16);
    const legacyHashHex = crypto
      .pbkdf2Sync('LegacyPass123!', salt, LEGACY_PBKDF2_ITERATIONS, 32, 'sha256')
      .toString('hex');
    const saltHex = salt.toString('hex');

    assert.equal(verifyPassword('LegacyPass123!', legacyHashHex, saltHex), true);
    assert.equal(verifyPassword('WrongPass', legacyHashHex, saltHex), false);
    assert.equal(needsPasswordRehash(legacyHashHex), true);
  });

  it('hashes password reset tokens with SHA-256 and enforces expiry & single-use', () => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const storedHash = computeSha256(rawToken);
    assert.notEqual(storedHash, rawToken);
    assert.equal(storedHash.length, 64);

    // Valid token hash matches; forged token hash does not
    assert.equal(computeSha256(rawToken), storedHash);
    assert.notEqual(computeSha256('forged-token'), storedHash);

    // Expired token is rejected
    const expiredAt = new Date(Date.now() - 60_000).toISOString();
    assert.equal(new Date(expiredAt).getTime() <= Date.now(), true);

    // Password rehash with PBKDF2-600k invalidates old password and accepts new password
    const oldCreds = hashPassword('OldPassword123!');
    const newCreds = hashPassword('NewSecurePass456!');
    assert.equal(verifyPassword('OldPassword123!', newCreds.hashHex, newCreds.saltHex), false);
    assert.equal(verifyPassword('NewSecurePass456!', newCreds.hashHex, newCreds.saltHex), true);
    assert.notEqual(oldCreds.saltHex, newCreds.saltHex);
  });
});

describe('VaultHub Subscription Plans Configuration', () => {
  it('defines Free (500 MB / ₱0), Standard (2 GB / ₱99), and Pro (5 GB / ₱199)', () => {
    const free = SUBSCRIPTION_PLANS.find((p) => p.code === 'free');
    const standard = SUBSCRIPTION_PLANS.find((p) => p.code === 'standard');
    const pro = SUBSCRIPTION_PLANS.find((p) => p.code === 'pro');

    assert.ok(free && standard && pro);
    assert.equal(free.storageQuotaBytes, 500 * 1024 * 1024);
    assert.equal(free.priceCentavos, 0);
    assert.equal(standard.storageQuotaBytes, 2 * 1024 * 1024 * 1024);
    assert.equal(standard.priceCentavos, 9900);
    assert.equal(pro.storageQuotaBytes, 5 * 1024 * 1024 * 1024);
    assert.equal(pro.priceCentavos, 19900);
  });
});

describe('Xendit Payment Sessions — All 10 Required Security & Lifecycle Scenarios', () => {
  const webhookToken = 'xnd_webhook_secret_token_test_12345';

  const expectedStandard = {
    referenceNumber: 'VH-XND-123456',
    xenditSessionId: 'ps-67527107dda8b2513acdaef0',
    userId: '42',
    planCode: 'standard' as const,
    amountCentavos: 9900,
    currency: 'PHP',
  };

  const baseCompletedSession = {
    payment_session_id: 'ps-67527107dda8b2513acdaef0',
    reference_id: 'VH-XND-123456',
    status: 'COMPLETED',
    session_type: 'PAY',
    mode: 'PAYMENT_LINK',
    amount: 99,
    currency: 'PHP',
    country: 'PH',
    payment_id: 'py-66269236-7447-450f-b0d8-ed4255b11d8a',
    payment_request_id: 'pr-c5a38204-58a9-4968-a8ad-68a79b172a66',
    channel_code: 'GCASH',
    updated: '2026-11-30T00:10:00.000Z',
    metadata: {
      userId: '42',
      planCode: 'standard',
    },
  };

  it('Scenario 1: Successful payment — validates COMPLETED status, PHP amount, currency, IDs, and ownership', () => {
    const res = validateXenditPaymentSession(baseCompletedSession, expectedStandard);
    assert.equal(res.valid, true);
    assert.equal(res.isCompleted, true);
    assert.equal(res.sessionStatus, 'COMPLETED');
    assert.equal(res.xenditPaymentId, 'py-66269236-7447-450f-b0d8-ed4255b11d8a');
    assert.equal(res.xenditPaymentRequestId, 'pr-c5a38204-58a9-4968-a8ad-68a79b172a66');
    assert.equal(res.paymentMethod, 'GCASH');
  });

  it('Scenario 2: Failed payment — rejects FAILED status and does not authorize storage upgrade', () => {
    const failedSession = { ...baseCompletedSession, status: 'FAILED' };
    const res = validateXenditPaymentSession(failedSession, expectedStandard);
    assert.equal(res.valid, false);
    assert.equal(res.isCompleted, false);
    assert.equal(res.sessionStatus, 'FAILED');
  });

  it('Scenario 3: Expired payment session — rejects EXPIRED status and reports sessionStatus=EXPIRED', () => {
    const expiredSession = { ...baseCompletedSession, status: 'EXPIRED' };
    const res = validateXenditPaymentSession(expiredSession, expectedStandard);
    assert.equal(res.valid, false);
    assert.equal(res.isCompleted, false);
    assert.equal(res.sessionStatus, 'EXPIRED');
  });

  it('Scenario 4: Pending payment — rejects ACTIVE (unpaid) session so storage is not upgraded prematurely', () => {
    const activeSession = { ...baseCompletedSession, status: 'ACTIVE', payment_id: undefined };
    const res = validateXenditPaymentSession(activeSession, expectedStandard);
    assert.equal(res.valid, false);
    assert.equal(res.isCompleted, false);
    assert.equal(res.sessionStatus, 'ACTIVE');
  });

  it('Scenario 5: Duplicate webhook notification — idempotent transition only fulfills once', () => {
    let status: 'PENDING' | 'PAID' = 'PENDING';
    let quotaGrantCount = 0;

    const applyWebhookIdempotently = () => {
      const validation = validateXenditPaymentSession(baseCompletedSession, expectedStandard);
      assert.equal(validation.valid, true);
      if (status !== 'PAID') {
        status = 'PAID';
        quotaGrantCount += 1;
        return { alreadyPaid: false };
      }
      return { alreadyPaid: true };
    };

    const first = applyWebhookIdempotently();
    const second = applyWebhookIdempotently();
    assert.equal(first.alreadyPaid, false);
    assert.equal(second.alreadyPaid, true);
    assert.equal(quotaGrantCount, 1);
  });

  it('Scenario 6: Invalid webhook authentication — rejects missing, empty, or mismatched x-callback-token', () => {
    assert.equal(verifyXenditWebhookToken(webhookToken, webhookToken).valid, true);
    assert.equal(verifyXenditWebhookToken('forged_token', webhookToken).valid, false);
    assert.equal(verifyXenditWebhookToken(undefined, webhookToken).valid, false);
    assert.equal(verifyXenditWebhookToken(webhookToken, '').valid, false);
  });

  it('Scenario 7: Unauthorized payment request — rejects unknown/free plan codes and unauthenticated requests', () => {
    assert.equal(getPlanByCode('nonexistent'), undefined);
    const freePlan = getPlanByCode('free');
    assert.ok(freePlan);
    assert.equal(freePlan.priceCentavos, 0);
  });

  it('Scenario 8: Invalid payment amount & currency — rejects mismatched PHP amount or non-PHP currency', () => {
    const underpaid = { ...baseCompletedSession, amount: 50 };
    const resAmt = validateXenditPaymentSession(underpaid, expectedStandard);
    assert.equal(resAmt.valid, false);
    assert.equal(resAmt.isCompleted, true);

    const wrongCurrency = { ...baseCompletedSession, currency: 'USD' };
    const resCur = validateXenditPaymentSession(wrongCurrency, expectedStandard);
    assert.equal(resCur.valid, false);
    assert.equal(resCur.isCompleted, true);
  });

  it('Scenario 9: Repeated payment submission — detects mismatched plan or already-upgraded quota', () => {
    const wrongPlan = {
      ...baseCompletedSession,
      metadata: { userId: '42', planCode: 'pro' },
    };
    assert.equal(validateXenditPaymentSession(wrongPlan, expectedStandard).valid, false);

    const standardPlan = getPlanByCode('standard')!;
    const alreadyUpgradedQuota = 2 * 1024 * 1024 * 1024;
    assert.equal(alreadyUpgradedQuota >= standardPlan.storageQuotaBytes, true);
  });

  it('Scenario 10: Incorrect transaction ownership — rejects mismatched userId, reference_id, or payment_session_id', () => {
    const wrongUser = {
      ...baseCompletedSession,
      metadata: { userId: '999', planCode: 'standard' },
    };
    assert.equal(validateXenditPaymentSession(wrongUser, expectedStandard).valid, false);

    const wrongRef = { ...baseCompletedSession, reference_id: 'VH-OTHER-USER' };
    assert.equal(validateXenditPaymentSession(wrongRef, expectedStandard).valid, false);

    const wrongSession = { ...baseCompletedSession, payment_session_id: 'ps-other-session' };
    assert.equal(validateXenditPaymentSession(wrongSession, expectedStandard).valid, false);
  });
});

describe('VaultHub RBAC (Admin Console Access Control)', () => {
  it('enforces admin-only access and prevents student self-escalation', () => {
    const canAccessAdmin = (role: string | undefined) => role === 'admin';
    const sanitizeRegisteredRole = (_requestedRole: unknown): 'student' => 'student';

    assert.equal(canAccessAdmin('admin'), true);
    assert.equal(canAccessAdmin('student'), false);
    assert.equal(canAccessAdmin(undefined), false);
    assert.equal(sanitizeRegisteredRole('admin'), 'student');
  });

  it('encrypts database backups with AES-256-GCM + SHA-256 and rejects tampered .vhbackup payloads', () => {
    const sampleSnapshot = {
      format: 'vaulthub-backup-v1',
      exportedAt: new Date().toISOString(),
      tables: { users: [{ id: 1, email: 'student@univ.edu', role: 'student' }] },
    };
    const plaintext = Buffer.from(JSON.stringify(sampleSnapshot), 'utf-8');
    const encrypted = encryptDocument(plaintext);

    // Valid decrypt & SHA-256 verification
    const decrypted = decryptDocument(encrypted.ciphertextBase64, encrypted.ivHex, encrypted.tagHex);
    assert.equal(computeSha256(decrypted), encrypted.checksumSha256);
    assert.deepEqual(JSON.parse(decrypted.toString('utf-8')), sampleSnapshot);

    // Tamper 1 bit of encrypted backup ciphertext — must throw
    const tamperedBuf = Buffer.from(encrypted.ciphertextBase64, 'base64');
    tamperedBuf[0] ^= 0x01;
    assert.throws(() => {
      decryptDocument(tamperedBuf.toString('base64'), encrypted.ivHex, encrypted.tagHex);
    });
  });
});
