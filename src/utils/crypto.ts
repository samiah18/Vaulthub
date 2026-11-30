import crypto from 'crypto';

// =============================================================================
// Master Key Derivation (AES-256-GCM)
// =============================================================================

const ENCRYPTION_SECRET = process.env.VAULT_ENCRYPTION_KEY;

if (!ENCRYPTION_SECRET || !ENCRYPTION_SECRET.trim()) {
  throw new Error(
    'VAULT_ENCRYPTION_KEY is required. Configure it in the environment before starting VaultHub.'
  );
}

// Keep the existing salt and derivation unchanged to preserve
// compatibility with documents encrypted using the configured key.
export const MASTER_KEY = crypto.scryptSync(
  ENCRYPTION_SECRET,
  'vaulthub-fixed-salt-kdf-2026',
  32
);

// =============================================================================
// Cryptographic Hashing (SHA-256 for Document Integrity)
// =============================================================================

export function computeSha256(data: Buffer | string): string {
  const buf = typeof data === 'string' ? Buffer.from(data, 'utf-8') : data;
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// =============================================================================
// Authenticated Encryption & Decryption (AES-256-GCM)
// =============================================================================

export interface EncryptedPayload {
  ciphertextBase64: string;
  ivHex: string;
  tagHex: string;
  checksumSha256: string;
  fileSizeBytes: number;
}

export function encryptDocument(plaintext: Buffer): EncryptedPayload {
  // 12-byte (96-bit) cryptographically random nonce recommended for GCM
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);

  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag(); // 16-byte (128-bit) MAC authentication tag
  const checksum = computeSha256(plaintext);

  return {
    ciphertextBase64: ciphertext.toString('base64'),
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    checksumSha256: checksum,
    fileSizeBytes: plaintext.length,
  };
}

export function decryptDocument(
  ciphertextInput: Buffer | string,
  ivHex: string,
  tagHex: string
): Buffer {
  const ciphertext =
    typeof ciphertextInput === 'string'
      ? Buffer.from(ciphertextInput, 'base64')
      : ciphertextInput;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', MASTER_KEY, iv);
  decipher.setAuthTag(tag); // Enforces 128-bit MAC verification

  // If ciphertext or tag has been tampered with by even 1 bit, decipher.final() throws an error
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

// =============================================================================
// Password Hashing (PBKDF2-HMAC-SHA256 — 600,000 iterations per OWASP 2023+)
// =============================================================================

export const PBKDF2_ITERATIONS = 600_000;
export const LEGACY_PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEYLEN = 32;
const PBKDF2_PREFIX = 'pbkdf2_sha256';

export interface HashedPasswordResult {
  hashHex: string;
  saltHex: string;
}

export function hashPassword(
  password: string,
  saltHex?: string,
  iterations: number = PBKDF2_ITERATIONS
): HashedPasswordResult {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derivedKey = crypto.pbkdf2Sync(
    password,
    salt,
    iterations,
    PBKDF2_KEYLEN,
    'sha256'
  );

  return {
    hashHex: `${PBKDF2_PREFIX}$${iterations}$${derivedKey.toString('hex')}`,
    saltHex: salt.toString('hex'),
  };
}

export function needsPasswordRehash(storedHash: string): boolean {
  if (!storedHash.startsWith(`${PBKDF2_PREFIX}$`)) {
    return true;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return true;
  const iterations = Number(parts[1]);
  return !Number.isFinite(iterations) || iterations < PBKDF2_ITERATIONS;
}

export function verifyPassword(
  password: string,
  storedHash: string,
  storedSaltHex: string
): boolean {
  try {
    if (!storedHash || !storedSaltHex) return false;

    let iterations = LEGACY_PBKDF2_ITERATIONS;
    let expectedDigestHex = storedHash;

    if (storedHash.startsWith(`${PBKDF2_PREFIX}$`)) {
      const parts = storedHash.split('$');
      if (parts.length !== 3) return false;
      iterations = Number(parts[1]);
      expectedDigestHex = parts[2];
      if (!Number.isInteger(iterations) || iterations <= 0) return false;
    }

    const salt = Buffer.from(storedSaltHex, 'hex');
    const derivedKey = crypto.pbkdf2Sync(
      password,
      salt,
      iterations,
      PBKDF2_KEYLEN,
      'sha256'
    );
    const expectedBuf = Buffer.from(expectedDigestHex, 'hex');

    if (derivedKey.length !== expectedBuf.length) {
      return false;
    }

    // Constant-time buffer comparison to prevent timing side-channel attacks
    return crypto.timingSafeEqual(derivedKey, expectedBuf);
  } catch {
    return false;
  }
}
