import crypto from 'crypto';
import { SubscriptionPlan, SubscriptionPlanCode } from '../types';

// =============================================================================
// Predefined Subscription Plans (VaultHub Storage Tiers)
// =============================================================================

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    code: 'free',
    name: 'Free Student Plan',
    description: 'Essential encrypted academic vault for core transcripts, IDs, and clearances.',
    storageQuotaBytes: 500 * 1024 * 1024, // 500 MB (524,288,000 bytes)
    priceCentavos: 0,
    currency: 'PHP',
    billingCycle: 'one-time',
    features: [
      '500 MB AES-256-GCM encrypted storage',
      '5 predefined academic document categories',
      'SHA-256 integrity verification & activity audit log',
      'Up to 25 MB per uploaded document',
    ],
  },
  {
    code: 'standard',
    name: 'Standard Student Plan',
    description: 'Expanded vault storage for multi-year certificates, portfolios, and high-res scans.',
    storageQuotaBytes: 2 * 1024 * 1024 * 1024, // 2 GB (2,147,483,648 bytes)
    priceCentavos: 9900, // PHP 99.00
    currency: 'PHP',
    billingCycle: 'one-time',
    isPopular: true,
    features: [
      '2 GB AES-256-GCM encrypted storage (4x Free tier)',
      'Instant automated storage upgrade upon payment confirmation',
      'Full cryptographic hex & integrity inspection',
      'Complete payment & security audit trail',
    ],
  },
  {
    code: 'pro',
    name: 'Pro Academic Plan',
    description: 'Maximum encrypted capacity for graduating seniors, researchers, and thesis archives.',
    storageQuotaBytes: 5 * 1024 * 1024 * 1024, // 5 GB (5,368,709,120 bytes)
    priceCentavos: 19900, // PHP 199.00
    currency: 'PHP',
    billingCycle: 'one-time',
    features: [
      '5 GB AES-256-GCM encrypted storage (10x Free tier)',
      'Instant automated storage upgrade upon payment confirmation',
      'Ideal for complete academic archives & certifications',
      'Full cryptographic audit trail & transaction receipts',
    ],
  },
];

export function getPlanByCode(code: string): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((p) => p.code === code);
}

// =============================================================================
// Official Xendit Configuration Helpers
// =============================================================================

const XENDIT_API_BASE = 'https://api.xendit.co';

export function getXenditSecretKey(): string {
  const raw = (process.env.XENDIT_SECRET_KEY || '').trim();
  if (!raw || raw.includes('your_xendit')) return '';
  return raw;
}

export function getXenditWebhookToken(): string {
  const raw = (process.env.XENDIT_WEBHOOK_TOKEN || '').trim();
  if (!raw || raw.includes('your_xendit')) return '';
  return raw;
}

export function isXenditConfigured(): boolean {
  return Boolean(getXenditSecretKey());
}

export function isXenditLiveMode(): boolean {
  return getXenditSecretKey().startsWith('xnd_production_');
}

/**
 * Optional channel restriction via `XENDIT_ALLOWED_PAYMENT_CHANNELS` (comma-separated).
 * When unset/empty, `allowed_payment_channels` is omitted from POST /sessions so Xendit
 * automatically presents all eligible payment channels enabled on the merchant's account.
 */
export function getConfiguredAllowedChannels(): string[] | undefined {
  const raw = (process.env.XENDIT_ALLOWED_PAYMENT_CHANNELS || '').trim();
  if (!raw) return undefined;
  const channels = raw
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  return channels.length > 0 ? channels : undefined;
}

function getXenditAuthHeader(): string {
  const key = getXenditSecretKey();
  if (!key) {
    throw new Error('XENDIT_SECRET_KEY is not configured in the server environment.');
  }
  return `Basic ${Buffer.from(`${key}:`).toString('base64')}`;
}

function splitName(fullName: string): { given_names: string; surname?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { given_names: parts[0] || 'Student' };
  }
  return {
    given_names: parts.slice(0, -1).join(' '),
    surname: parts[parts.length - 1],
  };
}

// =============================================================================
// Official Xendit Payment Sessions API (POST /sessions, GET /sessions/:id)
// =============================================================================

export interface CreateXenditPaymentSessionParams {
  referenceNumber: string;
  plan: SubscriptionPlan;
  userId: string;
  studentId: string;
  fullName: string;
  email: string;
  successUrl: string;
  cancelUrl: string;
}

export interface XenditPaymentSessionResult {
  paymentSessionId: string;
  checkoutUrl: string;
  referenceNumber: string;
  status: string;
  expiresAt: string | null;
}

export async function createXenditPaymentSession(
  params: CreateXenditPaymentSessionParams
): Promise<XenditPaymentSessionResult> {
  // Xendit Payment Sessions API expects `amount` in major currency units (e.g. 99 for PHP 99.00)
  const amountPhp = Number((params.plan.priceCentavos / 100).toFixed(2));
  const { given_names, surname } = splitName(params.fullName);

  const payload: Record<string, any> = {
    reference_id: params.referenceNumber,
    session_type: 'PAY',
    mode: 'PAYMENT_LINK',
    amount: amountPhp,
    currency: params.plan.currency,
    country: 'PH',
    description: `VaultHub Storage Upgrade — ${params.plan.name}`,
    customer: {
      reference_id: `vaulthub-cust-${params.userId}-${params.referenceNumber}`,
      type: 'INDIVIDUAL',
      email: params.email,
      individual_detail: surname ? { given_names, surname } : { given_names },
    },
    success_return_url: params.successUrl,
    cancel_return_url: params.cancelUrl,
    metadata: {
      userId: params.userId,
      studentId: params.studentId,
      planCode: params.plan.code,
      referenceNumber: params.referenceNumber,
      expectedAmountCentavos: String(params.plan.priceCentavos),
      expectedCurrency: params.plan.currency,
    },
  };

  // Only include allowed_payment_channels if explicitly configured;
  // omitting it lets Xendit display all eligible channels active on the account.
  const allowedChannels = getConfiguredAllowedChannels();
  if (allowedChannels) {
    payload.allowed_payment_channels = allowedChannels;
  }

  const response = await fetch(`${XENDIT_API_BASE}/sessions`, {
    method: 'POST',
    headers: {
      Authorization: getXenditAuthHeader(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json()) as any;

  if (!response.ok || !json?.payment_session_id || !json?.payment_link_url) {
    const errMsg =
      json?.message ||
      json?.errors?.[0]?.message ||
      `Xendit Payment Session creation failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  return {
    paymentSessionId: String(json.payment_session_id),
    checkoutUrl: String(json.payment_link_url),
    referenceNumber: String(json.reference_id || params.referenceNumber),
    status: String(json.status || 'ACTIVE'),
    expiresAt: typeof json.expires_at === 'string' ? json.expires_at : null,
  };
}

export async function retrieveXenditPaymentSession(paymentSessionId: string): Promise<any> {
  const response = await fetch(
    `${XENDIT_API_BASE}/sessions/${encodeURIComponent(paymentSessionId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: getXenditAuthHeader(),
        Accept: 'application/json',
      },
    }
  );

  const json = (await response.json()) as any;
  if (!response.ok || !json?.payment_session_id) {
    const errMsg =
      json?.message ||
      json?.errors?.[0]?.message ||
      `Failed to retrieve Xendit Payment Session (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  return json;
}

// =============================================================================
// Xendit Webhook Token Verification (`x-callback-token`)
// =============================================================================

export interface XenditWebhookAuthResult {
  valid: boolean;
  reason?: string;
}

/**
 * Verifies Xendit's `x-callback-token` header against `XENDIT_WEBHOOK_TOKEN`
 * using constant-time comparison to prevent timing side-channel attacks.
 */
export function verifyXenditWebhookToken(
  providedToken: string | undefined,
  expectedToken: string
): XenditWebhookAuthResult {
  if (!expectedToken) {
    return { valid: false, reason: 'XENDIT_WEBHOOK_TOKEN is not configured on the server.' };
  }
  if (!providedToken || typeof providedToken !== 'string') {
    return { valid: false, reason: 'Missing x-callback-token header.' };
  }

  const providedBuf = Buffer.from(providedToken.trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedToken.trim(), 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false, reason: 'Invalid x-callback-token.' };
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid x-callback-token.' };
  }

  return { valid: true };
}

// =============================================================================
// Strict Server-Side Payment Session Validation (Shared by Webhook & Verify API)
// =============================================================================

export interface ExpectedXenditTransactionCheck {
  referenceNumber: string;
  xenditSessionId: string | null;
  userId: string;
  planCode: SubscriptionPlanCode;
  amountCentavos: number;
  currency: string;
}

export interface XenditPaymentValidationResult {
  valid: boolean;
  isCompleted: boolean;
  sessionStatus: string;
  reason?: string;
  xenditPaymentId?: string;
  xenditPaymentRequestId?: string;
  paymentMethod?: string;
  paidAt?: string;
}

/**
 * Validates a Xendit Payment Session object (from either a verified `payment_session.completed`
 * webhook payload or a live `GET /sessions/{payment_session_id}` response) against our stored
 * transaction record before allowing any storage quota upgrade.
 */
export function validateXenditPaymentSession(
  sessionData: any,
  expected: ExpectedXenditTransactionCheck
): XenditPaymentValidationResult {
  if (!sessionData || typeof sessionData !== 'object') {
    return {
      valid: false,
      isCompleted: false,
      sessionStatus: 'UNKNOWN',
      reason: 'Missing Xendit payment session payload.',
    };
  }

  const sessionId = String(sessionData.payment_session_id || '');
  const sessionStatus = String(sessionData.status || '').toUpperCase();

  // 1. Validate Payment Session ID matches stored record
  if (expected.xenditSessionId && sessionId !== expected.xenditSessionId) {
    return {
      valid: false,
      isCompleted: false,
      sessionStatus,
      reason: 'Xendit payment_session_id does not match transaction record.',
    };
  }

  // 2. Validate reference_id matches stored record
  if (sessionData.reference_id && String(sessionData.reference_id) !== expected.referenceNumber) {
    return {
      valid: false,
      isCompleted: false,
      sessionStatus,
      reason: 'Reference ID mismatch between Xendit and local transaction.',
    };
  }

  // 3. Validate metadata ownership & plan binding if present
  const metadata = sessionData.metadata || {};
  if (metadata.userId && String(metadata.userId) !== String(expected.userId)) {
    return {
      valid: false,
      isCompleted: false,
      sessionStatus,
      reason: 'Payment metadata userId does not match transaction owner.',
    };
  }
  if (metadata.planCode && String(metadata.planCode) !== String(expected.planCode)) {
    return {
      valid: false,
      isCompleted: false,
      sessionStatus,
      reason: 'Payment metadata planCode does not match purchased plan.',
    };
  }

  // 4. Verify terminal COMPLETED status
  if (sessionStatus !== 'COMPLETED') {
    return {
      valid: false,
      isCompleted: false,
      sessionStatus,
      reason: `Payment session is not completed yet (current status: ${sessionStatus || 'ACTIVE'}).`,
    };
  }

  // 5. Validate exact amount (Xendit returns major currency units, e.g. 99 or 99.00 for PHP 99.00)
  const paidAmountRaw = Number(sessionData.amount);
  const paidAmountCentavos = Number.isFinite(paidAmountRaw)
    ? Math.round(paidAmountRaw * 100)
    : NaN;

  if (!Number.isFinite(paidAmountCentavos) || paidAmountCentavos !== expected.amountCentavos) {
    return {
      valid: false,
      isCompleted: true,
      sessionStatus,
      reason: `Paid amount (${sessionData.amount}) does not match expected plan price (${(expected.amountCentavos / 100).toFixed(2)}).`,
    };
  }

  // 6. Validate currency
  const paidCurrency = String(sessionData.currency || '').toUpperCase();
  if (paidCurrency !== expected.currency.toUpperCase()) {
    return {
      valid: false,
      isCompleted: true,
      sessionStatus,
      reason: `Paid currency (${paidCurrency}) does not match expected currency (${expected.currency}).`,
    };
  }

  const xenditPaymentId = sessionData.payment_id
    ? String(sessionData.payment_id)
    : undefined;

  const xenditPaymentRequestId = sessionData.payment_request_id
    ? String(sessionData.payment_request_id)
    : undefined;

  const paymentMethod =
    sessionData.channel_code ||
    sessionData.payment_channel ||
    sessionData.payment_method?.type ||
    'xendit_checkout';

  const paidAt =
    typeof sessionData.updated === 'string' && sessionData.updated
      ? sessionData.updated
      : new Date().toISOString();

  return {
    valid: true,
    isCompleted: true,
    sessionStatus,
    xenditPaymentId,
    xenditPaymentRequestId,
    paymentMethod: String(paymentMethod),
    paidAt,
  };
}
