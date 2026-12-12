import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import {
  StudentUser,
  VaultDocument,
  ActivityLog,
  DocumentCategory,
  ActivityAction,
  PaymentTransaction,
  SubscriptionPlanCode,
} from './src/types';
import { isCloudSqlConfigured } from './src/db/index.ts';
import { dbRepo, DbPaymentTransaction } from './src/db/repo.ts';
import {
  computeSha256,
  encryptDocument,
  decryptDocument,
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
  PBKDF2_ITERATIONS,
} from './src/utils/crypto.ts';
import {
  SUBSCRIPTION_PLANS,
  getPlanByCode,
  isXenditConfigured,
  isXenditLiveMode,
  getXenditWebhookToken,
  createXenditPaymentSession,
  retrieveXenditPaymentSession,
  verifyXenditWebhookToken,
  validateXenditPaymentSession,
} from './src/services/xendit.ts';
import { isEmailDeliveryConfigured, sendPasswordResetEmail } from './src/services/mailer.ts';

// =============================================================================
// Constants & Helpers
// =============================================================================

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB per document
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_RATE_LIMIT_MAX_ATTEMPTS = 10;

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.doc',
  '.docx',
  '.txt',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function encryptFile(plaintext: Buffer): { ciphertext: Buffer; iv: Buffer; tag: Buffer } {
  const enc = encryptDocument(plaintext);
  return {
    ciphertext: Buffer.from(enc.ciphertextBase64, 'base64'),
    iv: Buffer.from(enc.ivHex, 'hex'),
    tag: Buffer.from(enc.tagHex, 'hex'),
  };
}

function decryptFile(ciphertext: Buffer, iv: Buffer, tag: Buffer): Buffer {
  return decryptDocument(ciphertext, iv.toString('hex'), tag.toString('hex'));
}

function formatBytes(sizeBytes: number): string {
  if (sizeBytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let size = sizeBytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(1)} ${units[i]}`;
}

function extractPgError(err: unknown): { code?: string; constraint?: string } {
  let current: any = err;
  for (let depth = 0; depth < 6 && current; depth++) {
    if (typeof current.code === 'string') {
      return { code: current.code, constraint: current.constraint };
    }
    current = current.cause;
  }
  return {};
}

function getAppBaseUrl(req: Request): string {
  const configured = (process.env.APP_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0].trim() || req.protocol;
  const host = req.get('host') || `localhost:${process.env.PORT || 3000}`;
  return `${proto}://${host}`;
}

// =============================================================================
// In-Memory Data Models (Fallback Mode & Active Session Store)
// =============================================================================

interface StoredUser extends StudentUser {
  passwordHash: string;
  passwordSalt: string;
  planCode: SubscriptionPlanCode;
}

interface StoredDocument extends VaultDocument {
  ownerId: string;
  ciphertext: Buffer;
  iv: Buffer;
  tag: Buffer;
}

interface StoredActivityLog extends ActivityLog {
  userId: string;
}

interface StoredSession {
  userId: string;
  expiresAt: number;
}

interface StoredTransaction extends PaymentTransaction {
  userId: string;
}

const users = new Map<string, StoredUser>();
const documents = new Map<string, StoredDocument>();
const activityLogs: StoredActivityLog[] = [];
const sessions = new Map<string, StoredSession>();
const memoryTransactions = new Map<string, StoredTransaction>(); // keyed by referenceNumber
const memoryResetTokens = new Map<
  string,
  { id: string; userId: string; tokenHash: string; expiresAt: string; usedAt: string | null }
>(); // keyed by tokenHash
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const PASSWORD_RESET_TTL_MINUTES = 15;

// =============================================================================
// Helper Functions
// =============================================================================

function getClientIp(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    '127.0.0.1'
  );
}

function getClientDevice(req: Request): string {
  return (req.headers['user-agent'] as string) || 'Browser Client';
}

async function createAuditLog(
  user: Pick<StudentUser, 'id' | 'email'>,
  action: ActivityAction,
  details: string,
  req: Request,
  documentTitle: string = '',
  category?: DocumentCategory,
  status: 'SUCCESS' | 'FLAGGED' = 'SUCCESS'
): Promise<void> {
  const ip = getClientIp(req);
  const device = getClientDevice(req);

  const log: StoredActivityLog = {
    id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    action,
    details,
    documentTitle,
    category,
    ipAddress: ip,
    clientDevice: device,
    status,
    userId: user.id,
  };

  activityLogs.unshift(log);

  if (isCloudSqlConfigured()) {
    try {
      const numericId = Number(user.id);
      const dbUser =
        (Number.isInteger(numericId) ? await dbRepo.findUserById(numericId) : null) ||
        (user.email ? await dbRepo.findUserByLogin(user.email) : null);

      await dbRepo.insertActivityLog({
        id: log.id,
        userId: dbUser ? dbUser.id : null,
        timestamp: log.timestamp,
        action: log.action,
        details: log.details,
        documentTitle: log.documentTitle || undefined,
        category: log.category,
        ipAddress: log.ipAddress,
        clientDevice: log.clientDevice,
        status: log.status,
      });
    } catch (error) {
      console.error('[Audit Log Error] Failed to save activity:', error);
    }
  }
}

function toPublicUser(user: StoredUser): StudentUser {
  return {
    id: user.id,
    studentId: user.studentId,
    fullName: user.fullName,
    email: user.email,
    degreeProgram: user.degreeProgram,
    academicYear: user.academicYear,
    storageQuotaBytes: user.storageQuotaBytes,
    planCode: user.planCode || 'free',
    avatarInitials: user.avatarInitials,
  };
}

function toPublicDocument(doc: StoredDocument): VaultDocument {
  return {
    id: doc.id,
    title: doc.title,
    category: doc.category,
    fileName: doc.fileName,
    fileSizeBytes: doc.fileSizeBytes,
    fileType: doc.fileType,
    uploadDate: doc.uploadDate,
    lastAccessedDate: doc.lastAccessedDate,
    isStarred: doc.isStarred,
    encryptionMethod: doc.encryptionMethod,
    checksumSHA256: doc.checksumSHA256,
    issuingAuthority: doc.issuingAuthority,
    academicYear: doc.academicYear,
    status: doc.status,
    description: doc.description,
    previewUrl: doc.previewUrl,
  };
}

function mapDbTransactionToPublic(txn: DbPaymentTransaction): PaymentTransaction {
  const plan = getPlanByCode(txn.planCode);
  return {
    id: txn.id,
    referenceNumber: txn.referenceNumber,
    planCode: txn.planCode as SubscriptionPlanCode,
    planName: plan?.name || txn.planCode,
    amountCentavos: txn.amountCentavos,
    currency: txn.currency,
    status: txn.status as PaymentTransaction['status'],
    paymentMethod: txn.paymentMethod,
    xenditSessionId: txn.xenditSessionId,
    xenditPaymentId: txn.xenditPaymentId,
    xenditPaymentRequestId: txn.xenditPaymentRequestId,
    checkoutUrl: txn.checkoutUrl,
    expiresAt: txn.expiresAt,
    paidAt: txn.paidAt,
    createdAt: txn.createdAt,
  };
}

function checkLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return true;
  }
  return entry.count < LOGIN_RATE_LIMIT_MAX_ATTEMPTS;
}

function recordFailedLoginAttempt(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearLoginRateLimit(key: string): void {
  loginAttempts.delete(key);
}

// =============================================================================
// Server Setup
// =============================================================================

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // Support reverse proxies in production (Render, Railway, Nginx, Cloud Run)
  app.set('trust proxy', 1);

  // Middlewares — capture rawBody for webhook inspection if needed
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '50mb',
      verify: (req, _res, buf) => {
        (req as any).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
  });

  // CSRF Verification Middleware for mutating API routes (exempting Xendit webhooks)
  const csrfMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next();
    }
    if (
      req.path === '/payments/webhook/' ||
      req.path === '/payments/webhook' ||
      req.originalUrl.startsWith('/api/payments/webhook')
    ) {
      return next();
    }

    const cookieToken = req.cookies?.csrftoken;
    const headerToken = req.headers['x-csrftoken'];

    if (
      typeof cookieToken !== 'string' ||
      typeof headerToken !== 'string' ||
      !cookieToken ||
      !headerToken
    ) {
      return res.status(403).json({
        detail: 'CSRF verification failed. Missing CSRF token.',
      });
    }

    const cookieBuf = Buffer.from(cookieToken, 'utf8');
    const headerBuf = Buffer.from(headerToken, 'utf8');
    if (
      cookieBuf.length !== headerBuf.length ||
      !crypto.timingSafeEqual(cookieBuf, headerBuf)
    ) {
      return res.status(403).json({
        detail: 'CSRF verification failed. Invalid CSRF token.',
      });
    }

    next();
  };

  app.use('/api', csrfMiddleware);

  // Auth Middleware with session TTL check
  const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const sessionId =
      req.cookies?.sessionid ||
      (req.headers['x-session-id'] as string) ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null);

    if (!sessionId || !sessions.has(sessionId)) {
      return res.status(401).json({ detail: 'Authentication credentials were not provided.' });
    }

    const session = sessions.get(sessionId)!;
    if (Date.now() > session.expiresAt) {
      sessions.delete(sessionId);
      res.clearCookie('sessionid', { path: '/' });
      return res.status(401).json({ detail: 'Session expired. Please sign in again.' });
    }

    const user = users.get(session.userId);
    if (!user) {
      sessions.delete(sessionId);
      return res.status(401).json({ detail: 'Session expired or user not found.' });
    }

    (req as any).user = user;
    (req as any).sessionId = sessionId;
    next();
  };

  const getAuthenticatedDbUser = async (
    user: StoredUser
  ): Promise<Awaited<ReturnType<typeof dbRepo.findUserByLogin>>> => {
    const numericId = Number(user.id);
    if (Number.isInteger(numericId)) {
      const byId = await dbRepo.findUserById(numericId);
      if (byId) return byId;
    }
    return dbRepo.findUserByLogin(user.email);
  };

  // =============================================================================
  // API Routes (/api)
  // =============================================================================

  // 0. Health Check endpoint (for Render / Cloud monitoring)
  app.get('/api/health', (_req: Request, res: Response) => {
    return res.status(200).json({
      status: 'ok',
      service: 'vaulthub',
      database: isCloudSqlConfigured() ? 'postgresql' : 'in-memory',
      timestamp: new Date().toISOString(),
    });
  });

  // 1. CSRF Token endpoint
  app.get('/api/auth/csrf/', (req: Request, res: Response) => {
    let token = req.cookies?.csrftoken;
    if (!token) {
      token = crypto.randomBytes(16).toString('hex');
      res.cookie('csrftoken', token, {
        path: '/',
        httpOnly: false,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      });
    }
    return res.json({ detail: 'CSRF cookie set', csrftoken: token });
  });

  // 2. Register endpoint
  app.post('/api/auth/register/', async (req: Request, res: Response) => {
    const {
      firstName,
      lastName,
      email,
      password,
      studentId,
      degreeProgram,
      academicYear,
    } = req.body;

    if (
      typeof firstName !== 'string' ||
      typeof lastName !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof studentId !== 'string' ||
      !firstName.trim() ||
      !lastName.trim() ||
      !email.trim() ||
      !password ||
      !studentId.trim()
    ) {
      return res.status(400).json({
        detail: 'Please fill in all required fields.',
      });
    }

    const normEmail = email.trim().toLowerCase();
    const normStudentId = studentId.trim().toUpperCase();

    if (!EMAIL_REGEX.test(normEmail)) {
      return res.status(400).json({
        detail: 'Please enter a valid email address.',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        detail: 'Password must be at least 8 characters long.',
      });
    }

    if (!isCloudSqlConfigured()) {
      for (const u of users.values()) {
        if (u.email.toLowerCase() === normEmail) {
          return res.status(409).json({
            detail: 'A student with this email already exists.',
          });
        }
        if (u.studentId.toUpperCase() === normStudentId) {
          return res.status(409).json({
            detail: 'A student with this ID already exists.',
          });
        }
      }
    }

    const initials = (firstName.trim()[0] + lastName.trim()[0]).toUpperCase();
    const uid = 'usr-' + crypto.randomBytes(4).toString('hex');
    const { hashHex, saltHex } = hashPassword(password);

    const newUser: StoredUser = {
      id: uid,
      studentId: normStudentId,
      fullName: `${firstName.trim()} ${lastName.trim()}`,
      email: normEmail,
      degreeProgram:
        typeof degreeProgram === 'string' && degreeProgram.trim()
          ? degreeProgram.trim()
          : 'BS Information Technology',
      academicYear:
        typeof academicYear === 'string' && academicYear.trim()
          ? academicYear.trim()
          : '1st Year - Freshman',
      storageQuotaBytes: 500 * 1024 * 1024,
      planCode: 'free',
      avatarInitials: initials,
      passwordHash: hashHex,
      passwordSalt: saltHex,
    };

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await dbRepo.insertUser({
          uid,
          studentId: normStudentId,
          fullName: newUser.fullName,
          email: normEmail,
          passwordHash: hashHex,
          passwordSalt: saltHex,
          degreeProgram: newUser.degreeProgram,
          academicYear: newUser.academicYear,
          storageQuotaBytes: newUser.storageQuotaBytes,
          planCode: 'free',
          avatarInitials: initials,
        });
        newUser.id = String(dbUser.id);
      } catch (err) {
        const dbError = extractPgError(err);

        if (dbError.code === '23505') {
          if (dbError.constraint === 'users_email_unique') {
            return res.status(409).json({
              detail: 'A student with this email already exists.',
            });
          }
          if (dbError.constraint === 'users_student_id_unique') {
            return res.status(409).json({
              detail: 'A student with this ID already exists.',
            });
          }
          return res.status(409).json({
            detail: 'An account with these details already exists.',
          });
        }

        console.error('[Cloud SQL Register Error]', err);
        return res.status(500).json({
          detail: 'Unable to create your account right now. Please try again.',
        });
      }
    }

    users.set(newUser.id, newUser);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    sessions.set(sessionToken, {
      userId: newUser.id,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.cookie('sessionid', sessionToken, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_TTL_MS,
    });

    await createAuditLog(
      newUser,
      'USER_REGISTER',
      `New student account registered (${newUser.studentId}) with PBKDF2-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations) and 500 MB Free quota`,
      req
    );

    return res.status(201).json(toPublicUser(newUser));
  });

  // 3. Login endpoint
  app.post('/api/auth/login/', async (req: Request, res: Response) => {
    const identifier = (req.body.login || req.body.emailOrStudentId || '').trim();
    const password = req.body.password;

    if (!identifier || typeof password !== 'string' || !password) {
      return res.status(400).json({
        detail: 'Please enter your student email or ID and password.',
      });
    }

    const rateKey = `${getClientIp(req)}:${identifier.toLowerCase()}`;
    if (!checkLoginRateLimit(rateKey)) {
      return res.status(429).json({
        detail: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.',
      });
    }

    let foundUser: StoredUser | null = null;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await dbRepo.findUserByLogin(identifier);

        if (!dbUser || !dbUser.passwordHash || !dbUser.passwordSalt) {
          recordFailedLoginAttempt(rateKey);
          return res.status(401).json({
            detail: 'Invalid credentials. Please check your email/ID and password.',
          });
        }

        const isValid = verifyPassword(password, dbUser.passwordHash, dbUser.passwordSalt);
        if (!isValid) {
          recordFailedLoginAttempt(rateKey);
          await createAuditLog(
            { id: String(dbUser.id), email: dbUser.email },
            'LOGIN_FAILED',
            `Failed sign-in attempt for ${dbUser.studentId}`,
            req,
            '',
            undefined,
            'FLAGGED'
          );
          return res.status(401).json({
            detail: 'Invalid credentials. Please check your email/ID and password.',
          });
        }

        let currentHash = dbUser.passwordHash;
        let currentSalt = dbUser.passwordSalt;

        // Seamlessly upgrade legacy 100k-iteration PBKDF2 hashes to 600k iterations on login
        if (needsPasswordRehash(currentHash)) {
          const upgraded = hashPassword(password);
          currentHash = upgraded.hashHex;
          currentSalt = upgraded.saltHex;
          await dbRepo.updateUser(dbUser.id, {
            passwordHash: currentHash,
            passwordSalt: currentSalt,
          });
        }

        foundUser = {
          id: String(dbUser.id),
          studentId: dbUser.studentId,
          fullName: dbUser.fullName,
          email: dbUser.email,
          degreeProgram: dbUser.degreeProgram,
          academicYear: dbUser.academicYear,
          storageQuotaBytes: Number(dbUser.storageQuotaBytes),
          planCode: (dbUser.planCode as SubscriptionPlanCode) || 'free',
          avatarInitials: dbUser.avatarInitials,
          passwordHash: currentHash,
          passwordSalt: currentSalt,
        };

        for (const [key, u] of users.entries()) {
          if (
            u.email.toLowerCase() === dbUser.email.toLowerCase() ||
            u.studentId.toUpperCase() === dbUser.studentId.toUpperCase()
          ) {
            users.delete(key);
          }
        }
        users.set(foundUser.id, foundUser);
      } catch (err) {
        console.error('[Cloud SQL Login Error]', err);
        return res.status(500).json({
          detail: 'Unable to sign in right now. Please try again later.',
        });
      }
    } else {
      const lowerId = identifier.toLowerCase();
      const upperId = identifier.toUpperCase();
      for (const u of users.values()) {
        if (u.email.toLowerCase() === lowerId || u.studentId.toUpperCase() === upperId) {
          foundUser = u;
          break;
        }
      }

      if (
        !foundUser ||
        !foundUser.passwordHash ||
        !foundUser.passwordSalt ||
        !verifyPassword(password, foundUser.passwordHash, foundUser.passwordSalt)
      ) {
        recordFailedLoginAttempt(rateKey);
        if (foundUser) {
          await createAuditLog(
            foundUser,
            'LOGIN_FAILED',
            `Failed sign-in attempt for ${foundUser.studentId}`,
            req,
            '',
            undefined,
            'FLAGGED'
          );
        }
        return res.status(401).json({
          detail: 'Invalid credentials. Please check your email/ID and password.',
        });
      }
    }

    clearLoginRateLimit(rateKey);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    sessions.set(sessionToken, {
      userId: foundUser.id,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.cookie('sessionid', sessionToken, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_TTL_MS,
    });

    await createAuditLog(
      foundUser,
      'USER_LOGIN',
      `Student ${foundUser.studentId} signed in with PBKDF2-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations) verification`,
      req
    );

    return res.json(toPublicUser(foundUser));
  });

  // 4. Logout endpoint
  app.post('/api/auth/logout/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const sessionId = (req as any).sessionId as string;

    await createAuditLog(user, 'USER_LOGOUT', `Signed out for ${user.studentId}`, req);

    sessions.delete(sessionId);
    res.clearCookie('sessionid', { path: '/' });

    return res.json({ detail: 'Signed out successfully.' });
  });

  // 4b. Forgot Password (request single-use, 15-minute SHA-256 hashed reset token)
  app.post('/api/auth/forgot-password/', async (req: Request, res: Response) => {
    const identifier = String(req.body?.emailOrStudentId || req.body?.login || '').trim();
    if (!identifier) {
      return res.status(400).json({
        detail: 'Please enter your student email address or Student ID.',
      });
    }

    const rateKey = `reset:${getClientIp(req)}:${identifier.toLowerCase()}`;
    if (!checkLoginRateLimit(rateKey)) {
      return res.status(429).json({
        detail: 'Too many password reset requests. Please wait 15 minutes and try again.',
      });
    }
    recordFailedLoginAttempt(rateKey);

    // Always return a generic response to prevent account enumeration
    const smtpActive = isEmailDeliveryConfigured() || process.env.NODE_ENV === 'production';
    const genericResponse = {
      detail: smtpActive
        ? 'If an account matches that email or Student ID, a password reset link has been sent to the registered email address. Please check your inbox and spam folder.'
        : 'If an account matches that email or Student ID, a password reset link has been generated. Check your local server terminal to open the link.',
    };

    try {
      let targetUser: { id: string; dbId?: number; email: string; fullName: string; studentId: string } | null = null;

      if (isCloudSqlConfigured()) {
        const dbUser = await dbRepo.findUserByLogin(identifier);
        if (dbUser) {
          targetUser = {
            id: String(dbUser.id),
            dbId: dbUser.id,
            email: dbUser.email,
            fullName: dbUser.fullName,
            studentId: dbUser.studentId,
          };
        }
      } else {
        const lower = identifier.toLowerCase();
        const upper = identifier.toUpperCase();
        for (const u of users.values()) {
          if (u.email.toLowerCase() === lower || u.studentId.toUpperCase() === upper) {
            targetUser = {
              id: u.id,
              email: u.email,
              fullName: u.fullName,
              studentId: u.studentId,
            };
            break;
          }
        }
      }

      if (!targetUser) {
        return res.status(200).json(genericResponse);
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = computeSha256(rawToken);
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000).toISOString();
      const tokenId = `prt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

      if (isCloudSqlConfigured() && targetUser.dbId) {
        await dbRepo.createPasswordResetToken({
          id: tokenId,
          userId: targetUser.dbId,
          tokenHash,
          expiresAt,
          createdAt: nowIso,
        });
      } else {
        for (const existing of memoryResetTokens.values()) {
          if (existing.userId === targetUser.id && !existing.usedAt) {
            existing.usedAt = nowIso;
          }
        }
        memoryResetTokens.set(tokenHash, {
          id: tokenId,
          userId: targetUser.id,
          tokenHash,
          expiresAt,
          usedAt: null,
        });
      }

      const baseUrl = getAppBaseUrl(req);
      const resetUrl = `${baseUrl}/?reset_token=${encodeURIComponent(rawToken)}`;

      await sendPasswordResetEmail({
        toEmail: targetUser.email,
        fullName: targetUser.fullName,
        studentId: targetUser.studentId,
        resetUrl,
        expiresMinutes: PASSWORD_RESET_TTL_MINUTES,
      });

      await createAuditLog(
        { id: targetUser.id, email: targetUser.email },
        'PASSWORD_RESET_REQUESTED',
        `Single-use password reset link issued for ${targetUser.studentId} (expires in ${PASSWORD_RESET_TTL_MINUTES} minutes)`,
        req
      );

      return res.status(200).json(genericResponse);
    } catch (err) {
      console.error('[Forgot Password Error]', err);
      return res.status(500).json({
        detail: 'Unable to process password reset right now. Please try again later.',
      });
    }
  });

  // 4c. Complete Password Reset (verify SHA-256 token hash, rehash with PBKDF2-600k, invalidate sessions)
  app.post('/api/auth/reset-password/', async (req: Request, res: Response) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!token) {
      return res.status(400).json({ detail: 'Password reset token is required.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ detail: 'New password must be at least 8 characters long.' });
    }
    if (confirmPassword && newPassword !== confirmPassword) {
      return res.status(400).json({ detail: 'Passwords do not match.' });
    }

    const tokenHash = computeSha256(token);
    const nowIso = new Date().toISOString();

    try {
      if (isCloudSqlConfigured()) {
        const record = await dbRepo.findPasswordResetTokenByHash(tokenHash);
        if (!record || record.usedAt) {
          return res.status(400).json({
            detail: 'This password reset link is invalid or has already been used.',
          });
        }
        if (new Date(record.expiresAt).getTime() <= Date.now()) {
          return res.status(400).json({
            detail: 'This password reset link has expired. Please request a new one.',
          });
        }

        const { hashHex, saltHex } = hashPassword(newPassword);
        const result = await dbRepo.consumePasswordResetTokenAndUpdatePassword({
          tokenId: record.id,
          userId: record.userId,
          passwordHash: hashHex,
          passwordSalt: saltHex,
          usedAt: nowIso,
        });

        if (!result.consumed || !result.user) {
          return res.status(400).json({
            detail: 'This password reset link has already been used.',
          });
        }

        const userIdStr = String(result.user.id);
        // Update in-memory cache if present and invalidate all existing sessions
        const memUser = users.get(userIdStr);
        if (memUser) {
          memUser.passwordHash = hashHex;
          memUser.passwordSalt = saltHex;
          users.set(userIdStr, memUser);
        }
        for (const [sid, session] of sessions.entries()) {
          if (session.userId === userIdStr) {
            sessions.delete(sid);
          }
        }

        await createAuditLog(
          { id: userIdStr, email: result.user.email },
          'PASSWORD_RESET_COMPLETED',
          `Password reset completed for ${result.user.studentId} using PBKDF2-HMAC-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations); active sessions revoked`,
          req
        );

        return res.status(200).json({
          detail: 'Your password has been reset successfully. You can now log in with your new password.',
        });
      }

      // In-memory fallback mode
      const record = memoryResetTokens.get(tokenHash);
      if (!record || record.usedAt) {
        return res.status(400).json({
          detail: 'This password reset link is invalid or has already been used.',
        });
      }
      if (new Date(record.expiresAt).getTime() <= Date.now()) {
        return res.status(400).json({
          detail: 'This password reset link has expired. Please request a new one.',
        });
      }

      const memUser = users.get(record.userId);
      if (!memUser) {
        return res.status(400).json({ detail: 'Associated user account not found.' });
      }

      const { hashHex, saltHex } = hashPassword(newPassword);
      record.usedAt = nowIso;
      memUser.passwordHash = hashHex;
      memUser.passwordSalt = saltHex;
      users.set(memUser.id, memUser);

      for (const [sid, session] of sessions.entries()) {
        if (session.userId === memUser.id) {
          sessions.delete(sid);
        }
      }

      await createAuditLog(
        memUser,
        'PASSWORD_RESET_COMPLETED',
        `Password reset completed for ${memUser.studentId} using PBKDF2-HMAC-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations)`,
        req
      );

      return res.status(200).json({
        detail: 'Your password has been reset successfully. You can now log in with your new password.',
      });
    } catch (err) {
      console.error('[Reset Password Error]', err);
      return res.status(500).json({
        detail: 'Unable to reset password right now. Please try again.',
      });
    }
  });

  // 5. Profile endpoints (/api/auth/me/)
  app.get('/api/auth/me/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (dbUser) {
          user.storageQuotaBytes = Number(dbUser.storageQuotaBytes);
          user.planCode = (dbUser.planCode as SubscriptionPlanCode) || 'free';
          user.fullName = dbUser.fullName;
          user.email = dbUser.email;
          user.studentId = dbUser.studentId;
          user.degreeProgram = dbUser.degreeProgram;
          user.academicYear = dbUser.academicYear;
          user.avatarInitials = dbUser.avatarInitials;
          users.set(user.id, user);
        }
      } catch (err) {
        console.error('[Profile Refresh Error]', err);
      }
    }

    return res.json(toPublicUser(user));
  });

  app.put('/api/auth/me/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const { fullName, degreeProgram, academicYear, email, studentId, firstName, lastName } =
      req.body;

    // Fetch existing DB record BEFORE mutating in-memory email/studentId
    const dbUser = isCloudSqlConfigured() ? await getAuthenticatedDbUser(user) : null;

    const nextEmail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : user.email;
    if (!EMAIL_REGEX.test(nextEmail)) {
      return res.status(400).json({ detail: 'Please enter a valid email address.' });
    }

    const nextStudentId =
      typeof studentId === 'string' && studentId.trim()
        ? studentId.trim().toUpperCase()
        : user.studentId;
    const nextDegree =
      typeof degreeProgram === 'string' && degreeProgram.trim()
        ? degreeProgram.trim()
        : user.degreeProgram;
    const nextAcademicYear =
      typeof academicYear === 'string' && academicYear.trim()
        ? academicYear.trim()
        : user.academicYear;

    let nextFullName = user.fullName;
    let nextInitials = user.avatarInitials;

    if (typeof fullName === 'string' && fullName.trim()) {
      nextFullName = fullName.trim();
      const parts = nextFullName.split(/\s+/);
      nextInitials =
        parts.length >= 2
          ? `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase()
          : nextFullName.slice(0, 2).toUpperCase();
    } else if (typeof firstName === 'string' && typeof lastName === 'string' && firstName.trim() && lastName.trim()) {
      nextFullName = `${firstName.trim()} ${lastName.trim()}`;
      nextInitials = (firstName.trim()[0] + lastName.trim()[0]).toUpperCase();
    }

    if (isCloudSqlConfigured() && dbUser) {
      try {
        await dbRepo.updateUser(dbUser.id, {
          fullName: nextFullName,
          studentId: nextStudentId,
          email: nextEmail,
          degreeProgram: nextDegree,
          academicYear: nextAcademicYear,
          avatarInitials: nextInitials,
        });
      } catch (err) {
        const pgErr = extractPgError(err);
        if (pgErr.code === '23505') {
          return res.status(409).json({
            detail: 'That email or Student ID is already in use by another account.',
          });
        }
        console.error('[Cloud SQL Update User Error]', err);
        return res.status(500).json({ detail: 'Failed to update profile.' });
      }
    }

    user.fullName = nextFullName;
    user.studentId = nextStudentId;
    user.email = nextEmail;
    user.degreeProgram = nextDegree;
    user.academicYear = nextAcademicYear;
    user.avatarInitials = nextInitials;
    users.set(user.id, user);

    await createAuditLog(
      user,
      'PROFILE_UPDATE',
      `Student profile updated for ${user.studentId}`,
      req
    );

    return res.json(toPublicUser(user));
  });

  app.delete('/api/auth/me/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password) {
      return res.status(400).json({
        detail: 'Please enter your current password to confirm account deletion.',
      });
    }

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'User account not found.' });
        }
        if (
          !dbUser.passwordHash ||
          !dbUser.passwordSalt ||
          !verifyPassword(password, dbUser.passwordHash, dbUser.passwordSalt)
        ) {
          return res.status(403).json({
            detail: 'Incorrect password. Account deletion cancelled.',
          });
        }
        await dbRepo.deleteUser(dbUser.id);
      } catch (err) {
        console.error('[Cloud SQL Delete Account Error]', err);
        return res.status(500).json({
          detail: 'Failed to delete account from database.',
        });
      }
    } else {
      if (
        !user.passwordHash ||
        !user.passwordSalt ||
        !verifyPassword(password, user.passwordHash, user.passwordSalt)
      ) {
        return res.status(403).json({
          detail: 'Incorrect password. Account deletion cancelled.',
        });
      }
    }

    for (const [id, doc] of documents.entries()) {
      if (doc.ownerId === user.id) {
        documents.delete(id);
      }
    }

    for (const [token, session] of sessions.entries()) {
      if (session.userId === user.id) {
        sessions.delete(token);
      }
    }

    users.delete(user.id);
    res.clearCookie('sessionid', { path: '/' });

    return res.status(204).send();
  });

  // 6. Storage Summary endpoint
  app.get('/api/storage/summary/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    let usedBytes = 0;
    let quotaBytes = user.storageQuotaBytes;
    let planCode: SubscriptionPlanCode = user.planCode || 'free';

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (dbUser) {
          usedBytes = await dbRepo.getTotalStorageUsedByUserId(dbUser.id);
          quotaBytes = Number(dbUser.storageQuotaBytes);
          planCode = (dbUser.planCode as SubscriptionPlanCode) || 'free';
        }
      } catch (err) {
        console.error('[Storage Summary Error]', err);
        return res.status(500).json({ detail: 'Failed to retrieve storage summary.' });
      }
    } else {
      for (const doc of documents.values()) {
        if (doc.ownerId === user.id) {
          usedBytes += doc.fileSizeBytes;
        }
      }
    }

    const availableBytes = Math.max(0, quotaBytes - usedBytes);
    const percentUsed =
      quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0;
    const plan = getPlanByCode(planCode);

    return res.json({
      usedBytes,
      quotaBytes,
      availableBytes,
      percentUsed,
      planCode,
      planName: plan?.name || 'Free Student Plan',
    });
  });

  // 7. Documents endpoints (/api/documents/)
  app.get('/api/documents/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.json([]);
        }
        const dbDocs = await dbRepo.getDocumentsByUserId(dbUser.id);
        return res.json(
          dbDocs.map((d) => ({
            id: d.id,
            title: d.title,
            category: d.category as DocumentCategory,
            fileName: d.fileName,
            fileSizeBytes: d.fileSizeBytes,
            fileType: d.fileType,
            uploadDate: d.uploadDate,
            lastAccessedDate: d.lastAccessedDate || undefined,
            isStarred: d.isStarred || false,
            encryptionMethod: 'AES-256-GCM',
            checksumSHA256: d.checksumSha256,
            issuingAuthority: d.issuingAuthority,
            academicYear: d.academicYear || undefined,
            status: 'Encrypted',
            description: d.description || undefined,
            previewUrl: d.previewUrl || undefined,
          }))
        );
      } catch (err) {
        console.error('[Cloud SQL Docs Fetch Error]', err);
        return res.status(500).json({ detail: 'Failed to retrieve documents.' });
      }
    }

    const userDocs: VaultDocument[] = [];
    for (const doc of documents.values()) {
      if (doc.ownerId === user.id) {
        userDocs.push(toPublicDocument(doc));
      }
    }
    userDocs.sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime());
    return res.json(userDocs);
  });

  app.post(
    '/api/documents/',
    authMiddleware,
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err: any) => {
        if (err) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
              detail: 'File exceeds the 25 MB single-document upload limit.',
            });
          }
          return res.status(400).json({ detail: err.message || 'File upload failed.' });
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const user = (req as any).user as StoredUser;

      if (!req.file) {
        return res.status(400).json({ detail: 'No document file was uploaded.' });
      }

      const {
        title,
        category,
        issuingAuthority,
        academicYear,
        description,
        isStarred,
      } = req.body;

      if (
        typeof title !== 'string' ||
        !title.trim() ||
        typeof category !== 'string' ||
        typeof issuingAuthority !== 'string' ||
        !issuingAuthority.trim()
      ) {
        return res.status(400).json({
          detail: 'Title, category, and issuing authority are required.',
        });
      }

      const allowedCategories: DocumentCategory[] = [
        'Certificates',
        'Transcripts',
        'Resumes',
        'Identification Cards',
        'Clearances',
      ];

      if (!allowedCategories.includes(category as DocumentCategory)) {
        return res.status(400).json({ detail: 'Invalid document category.' });
      }

      const ext = path.extname(req.file.originalname || '').toLowerCase();
      const mime = (req.file.mimetype || 'application/octet-stream').toLowerCase().split(';')[0].trim();

      if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_MIME_TYPES.has(mime)) {
        return res.status(415).json({
          detail: 'Unsupported file type. Allowed formats: PDF, PNG, JPG, WEBP, GIF, DOC, DOCX, TXT.',
        });
      }

      const fileBuffer = req.file.buffer;

      // Enforce server-side storage quota before encrypting/storing
      let currentUsedBytes = 0;
      let currentQuotaBytes = user.storageQuotaBytes;
      let dbUser: Awaited<ReturnType<typeof dbRepo.findUserByLogin>> = null;

      if (isCloudSqlConfigured()) {
        try {
          dbUser = await getAuthenticatedDbUser(user);
          if (!dbUser) {
            return res.status(500).json({
              detail: 'Unable to identify the database user for this upload.',
            });
          }
          currentUsedBytes = await dbRepo.getTotalStorageUsedByUserId(dbUser.id);
          currentQuotaBytes = Number(dbUser.storageQuotaBytes);
          user.storageQuotaBytes = currentQuotaBytes;
        } catch (err) {
          console.error('[Quota Check Error]', err);
          return res.status(500).json({ detail: 'Unable to verify storage quota right now.' });
        }
      } else {
        for (const doc of documents.values()) {
          if (doc.ownerId === user.id) {
            currentUsedBytes += doc.fileSizeBytes;
          }
        }
      }

      if (currentUsedBytes + fileBuffer.length > currentQuotaBytes) {
        const remaining = Math.max(0, currentQuotaBytes - currentUsedBytes);
        return res.status(413).json({
          detail: `Storage quota exceeded. You have ${formatBytes(remaining)} available, but this file is ${formatBytes(fileBuffer.length)}. Upgrade your storage plan to upload more documents.`,
        });
      }

      const checksum = computeSha256(fileBuffer);
      const { ciphertext, iv, tag } = encryptFile(fileBuffer);

      const docId = `doc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const newDoc: StoredDocument = {
        id: docId,
        ownerId: user.id,
        title: title.trim(),
        category: category as DocumentCategory,
        fileName: req.file.originalname,
        fileSizeBytes: fileBuffer.length,
        fileType: mime,
        uploadDate: new Date().toISOString(),
        isStarred: isStarred === 'true' || isStarred === true,
        encryptionMethod: 'AES-256-GCM',
        checksumSHA256: checksum,
        issuingAuthority: issuingAuthority.trim(),
        academicYear: (academicYear || '').trim(),
        status: 'Encrypted',
        description: (description || '').trim(),
        ciphertext,
        iv,
        tag,
      };

      if (isCloudSqlConfigured() && dbUser) {
        try {
          await dbRepo.insertDocument({
            id: docId,
            userId: dbUser.id,
            title: newDoc.title,
            category: newDoc.category,
            fileName: newDoc.fileName,
            fileSizeBytes: newDoc.fileSizeBytes,
            fileType: newDoc.fileType,
            uploadDate: newDoc.uploadDate,
            isStarred: newDoc.isStarred,
            encryptionMethod: 'AES-256-GCM',
            checksumSha256: checksum,
            issuingAuthority: newDoc.issuingAuthority,
            academicYear: newDoc.academicYear,
            status: 'Encrypted',
            description: newDoc.description,
            ciphertextBase64: ciphertext.toString('base64'),
            encryptionIvHex: iv.toString('hex'),
            encryptionTagHex: tag.toString('hex'),
          });
        } catch (err) {
          console.error('[Cloud SQL Document Save Error]', err);
          return res.status(500).json({
            detail: 'Failed to save the uploaded document to the database.',
          });
        }
      } else {
        documents.set(docId, newDoc);
      }

      await createAuditLog(
        user,
        'DOCUMENT_UPLOAD',
        `Uploaded and encrypted with AES-256-GCM (${formatBytes(fileBuffer.length)})`,
        req,
        newDoc.title,
        newDoc.category
      );

      return res.status(201).json(toPublicDocument(newDoc));
    }
  );

  app.get('/api/documents/:id/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'Document not found.' });
        }
        const dbDoc = await dbRepo.getDocumentById(req.params.id, dbUser.id);
        if (dbDoc) {
          return res.json({
            id: dbDoc.id,
            title: dbDoc.title,
            category: dbDoc.category,
            fileName: dbDoc.fileName,
            fileSizeBytes: dbDoc.fileSizeBytes,
            fileType: dbDoc.fileType,
            uploadDate: dbDoc.uploadDate,
            lastAccessedDate: dbDoc.lastAccessedDate || undefined,
            isStarred: dbDoc.isStarred || false,
            encryptionMethod: 'AES-256-GCM',
            checksumSHA256: dbDoc.checksumSha256,
            issuingAuthority: dbDoc.issuingAuthority,
            academicYear: dbDoc.academicYear || undefined,
            status: 'Encrypted',
            description: dbDoc.description || undefined,
            previewUrl: dbDoc.previewUrl || undefined,
          });
        }
        return res.status(404).json({ detail: 'Document not found.' });
      } catch (err) {
        console.error('[Cloud SQL Get Doc Error]', err);
        return res.status(500).json({ detail: 'Failed to retrieve document from the database.' });
      }
    }

    const doc = documents.get(req.params.id);
    if (!doc || doc.ownerId !== user.id) {
      return res.status(404).json({ detail: 'Document not found.' });
    }
    return res.json(toPublicDocument(doc));
  });

  app.patch('/api/documents/:id/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const updates: { title?: string; isStarred?: boolean } = {};
        if (req.body.isStarred !== undefined) {
          updates.isStarred = Boolean(req.body.isStarred);
        }
        if (req.body.title !== undefined) {
          const title = String(req.body.title).trim();
          if (!title) {
            return res.status(400).json({ detail: 'Title cannot be empty.' });
          }
          updates.title = title;
        }

        const updated = await dbRepo.updateDocument(req.params.id, dbUser.id, updates);
        if (!updated) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        return res.json({
          id: updated.id,
          title: updated.title,
          category: updated.category,
          fileName: updated.fileName,
          fileSizeBytes: updated.fileSizeBytes,
          fileType: updated.fileType,
          uploadDate: updated.uploadDate,
          lastAccessedDate: updated.lastAccessedDate || undefined,
          isStarred: updated.isStarred || false,
          encryptionMethod: 'AES-256-GCM',
          checksumSHA256: updated.checksumSha256,
          issuingAuthority: updated.issuingAuthority,
          status: 'Encrypted',
        });
      } catch (err) {
        console.error('[Cloud SQL Update Doc Error]', err);
        return res.status(500).json({ detail: 'Failed to update document.' });
      }
    }

    const doc = documents.get(req.params.id);
    if (!doc || doc.ownerId !== user.id) {
      return res.status(404).json({ detail: 'Document not found.' });
    }
    if (req.body.isStarred !== undefined) {
      doc.isStarred = Boolean(req.body.isStarred);
    }
    if (req.body.title !== undefined) {
      doc.title = String(req.body.title).trim();
    }
    documents.set(doc.id, doc);
    return res.json(toPublicDocument(doc));
  });

  app.delete('/api/documents/:id/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const dbDoc = await dbRepo.getDocumentById(req.params.id, dbUser.id);
        if (!dbDoc) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const deleted = await dbRepo.deleteDocument(req.params.id, dbUser.id);
        if (!deleted) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const memoryDoc = documents.get(req.params.id);
        if (memoryDoc && memoryDoc.ownerId === user.id) {
          documents.delete(req.params.id);
        }

        await createAuditLog(
          user,
          'DOCUMENT_DELETE',
          `Removed file from vault and freed ${formatBytes(dbDoc.fileSizeBytes)}`,
          req,
          dbDoc.title,
          dbDoc.category as DocumentCategory
        );

        return res.status(204).send();
      } catch (err) {
        console.error('[Cloud SQL Delete Error]', err);
        return res.status(500).json({ detail: 'Failed to delete document.' });
      }
    }

    const doc = documents.get(req.params.id);
    if (!doc || doc.ownerId !== user.id) {
      return res.status(404).json({ detail: 'Document not found.' });
    }

    documents.delete(req.params.id);

    await createAuditLog(
      user,
      'DOCUMENT_DELETE',
      `Removed file from vault and freed ${formatBytes(doc.fileSizeBytes)}`,
      req,
      doc.title,
      doc.category
    );

    return res.status(204).send();
  });

  app.get('/api/documents/:id/download/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const isPreview = req.query.preview === 'true';

    const sendDocument = (
      plaintext: Buffer,
      fileName: string,
      fileType: string,
      checksum: string
    ) => {
      const normalizedType = fileType.toLowerCase().split(';')[0].trim();

      if (
        isPreview &&
        normalizedType !== 'application/pdf' &&
        !normalizedType.startsWith('image/')
      ) {
        return res.status(415).json({
          detail: 'Preview is supported only for PDF and image files.',
        });
      }

      res.setHeader('Content-Type', fileType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const safeFileName = fileName.replace(/[\r\n"]/g, '_');
      res.setHeader(
        'Content-Disposition',
        `${isPreview ? 'inline' : 'attachment'}; filename="${encodeURIComponent(safeFileName)}"`
      );
      res.setHeader('Content-Length', plaintext.length);
      res.setHeader('X-Checksum-SHA256', checksum);
      res.setHeader('X-Encryption-Method', 'AES-256-GCM');

      return res.send(plaintext);
    };

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const dbDoc = await dbRepo.getDocumentById(req.params.id, dbUser.id);
        if (!dbDoc) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const ciphertextBuf = Buffer.from(dbDoc.ciphertextBase64, 'base64');
        const ivBuf = Buffer.from(dbDoc.encryptionIvHex, 'hex');
        const tagBuf = Buffer.from(dbDoc.encryptionTagHex, 'hex');

        let plaintext: Buffer;
        try {
          plaintext = decryptFile(ciphertextBuf, ivBuf, tagBuf);
        } catch {
          return res.status(500).json({
            detail: 'Decryption failed. Authentication tag verification failed.',
          });
        }

        const computedHash = computeSha256(plaintext);
        if (computedHash.toLowerCase() !== dbDoc.checksumSha256.toLowerCase()) {
          return res.status(500).json({
            detail: 'Integrity check failed. SHA-256 checksum mismatch.',
          });
        }

        await dbRepo.updateDocument(dbDoc.id, dbUser.id, {
          lastAccessedDate: new Date().toISOString(),
        });

        await createAuditLog(
          user,
          isPreview ? 'DOCUMENT_PREVIEW' : 'DOCUMENT_DOWNLOAD',
          isPreview
            ? 'Decrypted and previewed by student'
            : 'Decrypted and downloaded by student',
          req,
          dbDoc.title,
          dbDoc.category as DocumentCategory
        );

        return sendDocument(
          plaintext,
          dbDoc.fileName,
          dbDoc.fileType || 'application/octet-stream',
          dbDoc.checksumSha256
        );
      } catch (err) {
        console.error('[Cloud SQL Document Delivery Error]', err);
        return res.status(500).json({
          detail: 'Failed to retrieve document from the database.',
        });
      }
    }

    const doc = documents.get(req.params.id);
    if (!doc || doc.ownerId !== user.id) {
      return res.status(404).json({ detail: 'Document not found.' });
    }

    let plaintext: Buffer;
    try {
      plaintext = decryptFile(doc.ciphertext, doc.iv, doc.tag);
    } catch {
      return res.status(500).json({
        detail: 'Decryption failed. File ciphertext or authentication tag corrupted.',
      });
    }

    const computedHash = computeSha256(plaintext);
    if (computedHash.toLowerCase() !== doc.checksumSHA256.toLowerCase()) {
      return res.status(500).json({
        detail: 'Integrity check failed. SHA-256 checksum mismatch.',
      });
    }

    doc.lastAccessedDate = new Date().toISOString();
    documents.set(doc.id, doc);

    await createAuditLog(
      user,
      isPreview ? 'DOCUMENT_PREVIEW' : 'DOCUMENT_DOWNLOAD',
      isPreview
        ? 'Decrypted and previewed by student'
        : 'Decrypted and downloaded by student',
      req,
      doc.title,
      doc.category
    );

    return sendDocument(
      plaintext,
      doc.fileName,
      doc.fileType || 'application/octet-stream',
      doc.checksumSHA256
    );
  });

  app.get('/api/documents/:id/crypto-details/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const dbDoc = await dbRepo.getDocumentById(req.params.id, dbUser.id);
        if (!dbDoc) {
          return res.status(404).json({ detail: 'Document not found.' });
        }

        const ciphertextBuf = Buffer.from(dbDoc.ciphertextBase64, 'base64');
        let isIntegrityVerified = false;

        try {
          const ivBuf = Buffer.from(dbDoc.encryptionIvHex, 'hex');
          const tagBuf = Buffer.from(dbDoc.encryptionTagHex, 'hex');
          const plaintextBuf = decryptFile(ciphertextBuf, ivBuf, tagBuf);
          const actualChecksum = computeSha256(plaintextBuf);
          isIntegrityVerified =
            actualChecksum.toLowerCase() === dbDoc.checksumSha256.toLowerCase();
        } catch {
          isIntegrityVerified = false;
        }

        return res.json({
          id: dbDoc.id,
          title: dbDoc.title,
          fileName: dbDoc.fileName,
          fileSizeBytes: dbDoc.fileSizeBytes,
          fileType: dbDoc.fileType,
          encryptionMethod: 'AES-256-GCM',
          keySize: '256 bits (32 bytes)',
          checksumSHA256: dbDoc.checksumSha256,
          ivHex: dbDoc.encryptionIvHex,
          ivBase64: Buffer.from(dbDoc.encryptionIvHex, 'hex').toString('base64'),
          tagHex: dbDoc.encryptionTagHex,
          tagBase64: Buffer.from(dbDoc.encryptionTagHex, 'hex').toString('base64'),
          ciphertextHexSample: ciphertextBuf.subarray(0, 128).toString('hex'),
          ciphertextTotalBytes: ciphertextBuf.length,
          isIntegrityVerified,
        });
      } catch (err) {
        console.error('[Cloud SQL Crypto Details Error]', err);
        return res.status(500).json({
          detail: 'Failed to retrieve document encryption details from the database.',
        });
      }
    }

    const doc = documents.get(req.params.id);
    if (!doc || doc.ownerId !== user.id) {
      return res.status(404).json({ detail: 'Document not found.' });
    }

    let isIntegrityVerified = false;
    try {
      const decrypted = decryptFile(doc.ciphertext, doc.iv, doc.tag);
      const actualChecksum = computeSha256(decrypted);
      isIntegrityVerified = actualChecksum.toLowerCase() === doc.checksumSHA256.toLowerCase();
    } catch {
      isIntegrityVerified = false;
    }

    return res.json({
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      fileSizeBytes: doc.fileSizeBytes,
      fileType: doc.fileType,
      encryptionMethod: 'AES-256-GCM',
      keySize: '256 bits (32 bytes)',
      checksumSHA256: doc.checksumSHA256,
      ivHex: doc.iv.toString('hex'),
      ivBase64: doc.iv.toString('base64'),
      tagHex: doc.tag.toString('hex'),
      tagBase64: doc.tag.toString('base64'),
      ciphertextHexSample: doc.ciphertext.subarray(0, 128).toString('hex'),
      ciphertextTotalBytes: doc.ciphertext.length,
      isIntegrityVerified,
    });
  });

  // Restricted raw database records endpoint (no admin role yet)
  app.get('/api/vault/database-records/', authMiddleware, (_req: Request, res: Response) => {
    return res.status(403).json({
      detail: 'Access to database records is restricted.',
    });
  });

  // =============================================================================
  // 8. Subscription Plans & Official Xendit Payment Sessions Endpoints
  // =============================================================================

  app.get('/api/subscriptions/plans/', authMiddleware, (_req: Request, res: Response) => {
    return res.json({
      plans: SUBSCRIPTION_PLANS,
      xenditConfigured: isXenditConfigured(),
      mode: isXenditLiveMode() ? 'live' : 'test',
    });
  });

  app.get('/api/payments/transactions/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) return res.json([]);
        const rows = await dbRepo.getPaymentTransactionsByUserId(dbUser.id);
        return res.json(rows.map(mapDbTransactionToPublic));
      } catch (err) {
        console.error('[Transactions Fetch Error]', err);
        return res.status(500).json({ detail: 'Failed to retrieve payment transactions.' });
      }
    }

    const userTxns = Array.from(memoryTransactions.values())
      .filter((t) => t.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(({ userId: _uid, ...rest }) => rest);

    return res.json(userTxns);
  });

  app.post('/api/payments/checkout/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const { planCode } = req.body;

    if (typeof planCode !== 'string') {
      return res.status(400).json({ detail: 'Please select a valid subscription plan.' });
    }

    const plan = getPlanByCode(planCode);
    if (!plan || plan.priceCentavos <= 0) {
      return res.status(400).json({
        detail: 'Please choose a paid upgrade plan (Standard 2 GB or Pro 5 GB).',
      });
    }

    if (user.storageQuotaBytes >= plan.storageQuotaBytes) {
      return res.status(400).json({
        detail: `Your vault already has ${formatBytes(user.storageQuotaBytes)} of storage capacity.`,
      });
    }

    if (!isXenditConfigured()) {
      return res.status(503).json({
        detail:
          'Xendit is not configured yet. Please set XENDIT_SECRET_KEY (Test Mode key starting with xnd_development_) in your server .env file.',
      });
    }

    const referenceNumber = `VH-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const txnId = `txn-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const baseUrl = getAppBaseUrl(req);
    const successUrl = `${baseUrl}/?payment=return&ref=${encodeURIComponent(referenceNumber)}`;
    const cancelUrl = `${baseUrl}/?payment=cancelled&ref=${encodeURIComponent(referenceNumber)}`;

    let dbUser: Awaited<ReturnType<typeof dbRepo.findUserByLogin>> = null;
    if (isCloudSqlConfigured()) {
      dbUser = await getAuthenticatedDbUser(user);
      if (!dbUser) {
        return res.status(404).json({ detail: 'User account not found.' });
      }

      // Guard against repeated payment submissions: reuse active unexpired PENDING session
      const existingPending = await dbRepo.getLatestPendingTransaction(dbUser.id, plan.code);
      if (existingPending && existingPending.checkoutUrl) {
        const notExpired =
          !existingPending.expiresAt ||
          new Date(existingPending.expiresAt).getTime() > Date.now() + 60_000;
        if (notExpired) {
          return res.status(200).json({
            transaction: mapDbTransactionToPublic(existingPending),
            checkoutUrl: existingPending.checkoutUrl,
            reused: true,
          });
        }
        await dbRepo.updatePaymentTransactionStatus(existingPending.id, 'EXPIRED');
      }
    } else {
      for (const existing of memoryTransactions.values()) {
        if (
          existing.userId === user.id &&
          existing.planCode === plan.code &&
          existing.status === 'PENDING' &&
          existing.checkoutUrl
        ) {
          const notExpired =
            !existing.expiresAt ||
            new Date(existing.expiresAt).getTime() > Date.now() + 60_000;
          if (notExpired) {
            const { userId: _uid, ...rest } = existing;
            return res.status(200).json({
              transaction: rest,
              checkoutUrl: existing.checkoutUrl,
              reused: true,
            });
          }
          existing.status = 'EXPIRED';
        }
      }
    }

    const effectiveUserId = dbUser ? String(dbUser.id) : user.id;

    try {
      const session = await createXenditPaymentSession({
        referenceNumber,
        plan,
        userId: effectiveUserId,
        studentId: user.studentId,
        fullName: user.fullName,
        email: user.email,
        successUrl,
        cancelUrl,
      });

      const createdAt = new Date().toISOString();
      let publicTxn: PaymentTransaction;

      if (isCloudSqlConfigured() && dbUser) {
        const dbTxn = await dbRepo.createPaymentTransaction({
          id: txnId,
          userId: dbUser.id,
          planCode: plan.code,
          referenceNumber,
          xenditSessionId: session.paymentSessionId,
          amountCentavos: plan.priceCentavos,
          currency: plan.currency,
          checkoutUrl: session.checkoutUrl,
          expiresAt: session.expiresAt,
          createdAt,
        });
        publicTxn = mapDbTransactionToPublic(dbTxn);
      } else {
        const memTxn: StoredTransaction = {
          id: txnId,
          userId: user.id,
          referenceNumber,
          planCode: plan.code,
          planName: plan.name,
          amountCentavos: plan.priceCentavos,
          currency: plan.currency,
          status: 'PENDING',
          xenditSessionId: session.paymentSessionId,
          checkoutUrl: session.checkoutUrl,
          expiresAt: session.expiresAt,
          createdAt,
        };
        memoryTransactions.set(referenceNumber, memTxn);
        const { userId: _uid, ...rest } = memTxn;
        publicTxn = rest;
      }

      await createAuditLog(
        user,
        'PAYMENT_INITIATED',
        `Initiated Xendit Payment Session (${session.paymentSessionId}) for ${plan.name} (PHP ${(plan.priceCentavos / 100).toFixed(2)}, Ref: ${referenceNumber})`,
        req
      );

      return res.status(201).json({
        transaction: publicTxn,
        checkoutUrl: session.checkoutUrl,
      });
    } catch (err: any) {
      console.error('[Xendit Payment Session Error]', err);
      await createAuditLog(
        user,
        'PAYMENT_FAILED',
        `Failed to create Xendit payment session for ${plan.name}: ${err?.message || 'Gateway error'}`,
        req,
        '',
        undefined,
        'FLAGGED'
      );
      return res.status(502).json({
        detail: err?.message || 'Unable to create Xendit payment session right now.',
      });
    }
  });

  // Server-side Payment Session Verification Endpoint (called on return URL — never trusts frontend/URL params)
  app.post('/api/payments/verify/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const { referenceNumber } = req.body;

    if (typeof referenceNumber !== 'string' || !referenceNumber.trim()) {
      return res.status(400).json({ detail: 'Transaction reference number is required.' });
    }

    const ref = referenceNumber.trim();

    if (!isXenditConfigured()) {
      return res.status(503).json({
        detail: 'Xendit is not configured on the server.',
      });
    }

    if (isCloudSqlConfigured()) {
      try {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'User account not found.' });
        }

        const txn = await dbRepo.getPaymentTransactionByReference(ref);
        if (!txn || txn.userId !== dbUser.id) {
          return res.status(404).json({ detail: 'Payment transaction not found.' });
        }

        if (txn.status === 'PAID') {
          user.storageQuotaBytes = Number(dbUser.storageQuotaBytes);
          user.planCode = (dbUser.planCode as SubscriptionPlanCode) || 'free';
          users.set(user.id, user);
          return res.json({
            verified: true,
            status: 'PAID',
            upgraded: false,
            alreadyConfirmed: true,
            transaction: mapDbTransactionToPublic(txn),
            user: toPublicUser(user),
          });
        }

        if (!txn.xenditSessionId) {
          return res.status(400).json({
            detail: 'Transaction is missing its Xendit payment session ID.',
          });
        }

        const plan = getPlanByCode(txn.planCode);
        if (!plan) {
          return res.status(400).json({ detail: 'Associated subscription plan not found.' });
        }

        const sessionData = await retrieveXenditPaymentSession(txn.xenditSessionId);
        const validation = validateXenditPaymentSession(sessionData, {
          referenceNumber: txn.referenceNumber,
          xenditSessionId: txn.xenditSessionId,
          userId: String(dbUser.id),
          planCode: plan.code,
          amountCentavos: txn.amountCentavos,
          currency: txn.currency,
        });

        if (!validation.valid) {
          if (validation.sessionStatus === 'EXPIRED' && txn.status === 'PENDING') {
            await dbRepo.updatePaymentTransactionStatus(txn.id, 'EXPIRED');
          } else if (validation.sessionStatus === 'CANCELED' && txn.status === 'PENDING') {
            await dbRepo.updatePaymentTransactionStatus(txn.id, 'CANCELLED');
          }

          if (validation.isCompleted) {
            await createAuditLog(
              user,
              'PAYMENT_FAILED',
              `Xendit payment validation mismatch for Ref ${ref}: ${validation.reason}`,
              req,
              '',
              undefined,
              'FLAGGED'
            );
            return res.status(400).json({
              verified: false,
              status: txn.status,
              detail: validation.reason,
              transaction: mapDbTransactionToPublic(txn),
            });
          }

          return res.json({
            verified: false,
            status: txn.status,
            detail: validation.reason,
            transaction: mapDbTransactionToPublic(txn),
          });
        }

        const newQuotaBytes = Math.max(Number(dbUser.storageQuotaBytes), plan.storageQuotaBytes);
        const result = await dbRepo.fulfillPaidTransaction({
          transactionId: txn.id,
          userId: dbUser.id,
          planCode: plan.code,
          newQuotaBytes,
          xenditPaymentId: validation.xenditPaymentId,
          xenditPaymentRequestId: validation.xenditPaymentRequestId,
          paymentMethod: validation.paymentMethod,
          paidAt: validation.paidAt || new Date().toISOString(),
        });

        if (result.user) {
          user.storageQuotaBytes = Number(result.user.storageQuotaBytes);
          user.planCode = (result.user.planCode as SubscriptionPlanCode) || plan.code;
          users.set(user.id, user);
        }

        if (!result.alreadyPaid) {
          await createAuditLog(
            user,
            'PAYMENT_SUCCESS',
            `Verified Xendit payment (${validation.xenditPaymentId || txn.xenditSessionId}) of PHP ${(plan.priceCentavos / 100).toFixed(2)} via ${validation.paymentMethod}`,
            req
          );
          await createAuditLog(
            user,
            'SUBSCRIPTION_UPGRADE',
            `Upgraded vault storage to ${plan.name} (${formatBytes(newQuotaBytes)})`,
            req
          );
        }

        return res.json({
          verified: true,
          status: 'PAID',
          upgraded: !result.alreadyPaid,
          alreadyConfirmed: result.alreadyPaid,
          transaction: mapDbTransactionToPublic(result.transaction),
          user: toPublicUser(user),
        });
      } catch (err: any) {
        console.error('[Xendit Verification Error]', err);
        return res.status(502).json({
          detail: err?.message || 'Unable to verify payment status with Xendit right now.',
        });
      }
    }

    // In-memory fallback verification
    const memTxn = memoryTransactions.get(ref);
    if (!memTxn || memTxn.userId !== user.id) {
      return res.status(404).json({ detail: 'Payment transaction not found.' });
    }

    if (memTxn.status === 'PAID') {
      const { userId: _uid, ...pub } = memTxn;
      return res.json({
        verified: true,
        status: 'PAID',
        upgraded: false,
        alreadyConfirmed: true,
        transaction: pub,
        user: toPublicUser(user),
      });
    }

    const plan = getPlanByCode(memTxn.planCode);
    if (!plan || !memTxn.xenditSessionId) {
      return res.status(400).json({ detail: 'Invalid transaction record.' });
    }

    try {
      const sessionData = await retrieveXenditPaymentSession(memTxn.xenditSessionId);
      const validation = validateXenditPaymentSession(sessionData, {
        referenceNumber: memTxn.referenceNumber,
        xenditSessionId: memTxn.xenditSessionId,
        userId: user.id,
        planCode: plan.code,
        amountCentavos: memTxn.amountCentavos,
        currency: memTxn.currency,
      });

      if (!validation.valid) {
        const { userId: _uid, ...pub } = memTxn;
        return res.status(validation.isCompleted ? 400 : 200).json({
          verified: false,
          status: memTxn.status,
          detail: validation.reason,
          transaction: pub,
        });
      }

      memTxn.status = 'PAID';
      memTxn.xenditPaymentId = validation.xenditPaymentId;
      memTxn.paymentMethod = validation.paymentMethod;
      memTxn.paidAt = validation.paidAt || new Date().toISOString();
      memoryTransactions.set(ref, memTxn);

      user.storageQuotaBytes = Math.max(user.storageQuotaBytes, plan.storageQuotaBytes);
      user.planCode = plan.code;
      users.set(user.id, user);

      await createAuditLog(
        user,
        'PAYMENT_SUCCESS',
        `Verified Xendit payment (${validation.xenditPaymentId || memTxn.xenditSessionId}) of PHP ${(plan.priceCentavos / 100).toFixed(2)}`,
        req
      );
      await createAuditLog(
        user,
        'SUBSCRIPTION_UPGRADE',
        `Upgraded vault storage to ${plan.name} (${formatBytes(user.storageQuotaBytes)})`,
        req
      );

      const { userId: _uid, ...pub } = memTxn;
      return res.json({
        verified: true,
        status: 'PAID',
        upgraded: true,
        alreadyConfirmed: false,
        transaction: pub,
        user: toPublicUser(user),
      });
    } catch (err: any) {
      console.error('[Xendit Verification Error]', err);
      return res.status(502).json({
        detail: err?.message || 'Unable to verify payment with Xendit right now.',
      });
    }
  });

  // Cancel pending transaction when user cancels on Xendit Hosted Checkout
  app.post('/api/payments/cancel/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;
    const { referenceNumber } = req.body;
    if (typeof referenceNumber !== 'string' || !referenceNumber.trim()) {
      return res.status(400).json({ detail: 'Reference number is required.' });
    }
    const ref = referenceNumber.trim();

    if (isCloudSqlConfigured()) {
      const dbUser = await getAuthenticatedDbUser(user);
      if (!dbUser) return res.status(404).json({ detail: 'User not found.' });
      const txn = await dbRepo.getPaymentTransactionByReference(ref);
      if (!txn || txn.userId !== dbUser.id) {
        return res.status(404).json({ detail: 'Transaction not found.' });
      }
      if (txn.status === 'PENDING') {
        await dbRepo.updatePaymentTransactionStatus(txn.id, 'CANCELLED');
        await createAuditLog(
          user,
          'PAYMENT_FAILED',
          `Xendit checkout cancelled by student (Ref: ${ref})`,
          req
        );
      }
      return res.json({ status: txn.status === 'PENDING' ? 'CANCELLED' : txn.status });
    }

    const memTxn = memoryTransactions.get(ref);
    if (!memTxn || memTxn.userId !== user.id) {
      return res.status(404).json({ detail: 'Transaction not found.' });
    }
    if (memTxn.status === 'PENDING') {
      memTxn.status = 'CANCELLED';
      memoryTransactions.set(ref, memTxn);
      await createAuditLog(
        user,
        'PAYMENT_FAILED',
        `Xendit checkout cancelled by student (Ref: ${ref})`,
        req
      );
    }
    return res.json({ status: memTxn.status });
  });

  // Official Xendit Webhook Endpoint (authenticated via `x-callback-token`)
  app.post('/api/payments/webhook/', async (req: Request, res: Response) => {
    const callbackToken = req.headers['x-callback-token'] as string | undefined;
    const tokenCheck = verifyXenditWebhookToken(callbackToken, getXenditWebhookToken());
    if (!tokenCheck.valid) {
      console.warn('[Xendit Webhook] Rejected:', tokenCheck.reason);
      return res.status(401).json({ detail: tokenCheck.reason || 'Unauthorized webhook.' });
    }

    const eventType = String(req.body?.event || '');
    const sessionData = req.body?.data;

    if (!sessionData) {
      return res.status(200).json({ received: true, ignored: true });
    }

    const sessionId = String(sessionData.payment_session_id || '');
    const referenceNumber = String(sessionData.reference_id || '');

    try {
      if (eventType === 'payment_session.expired') {
        if (isCloudSqlConfigured()) {
          const txn =
            (sessionId ? await dbRepo.getPaymentTransactionBySessionId(sessionId) : null) ||
            (referenceNumber ? await dbRepo.getPaymentTransactionByReference(referenceNumber) : null);
          if (txn && txn.status === 'PENDING') {
            await dbRepo.updatePaymentTransactionStatus(txn.id, 'EXPIRED');
            const dbUser = await dbRepo.findUserById(txn.userId);
            if (dbUser) {
              await createAuditLog(
                { id: String(dbUser.id), email: dbUser.email },
                'PAYMENT_FAILED',
                `Xendit payment session expired (${txn.xenditSessionId || txn.referenceNumber})`,
                req
              );
            }
          }
        } else if (referenceNumber) {
          const memTxn = memoryTransactions.get(referenceNumber);
          if (memTxn && memTxn.status === 'PENDING') {
            memTxn.status = 'EXPIRED';
            memoryTransactions.set(referenceNumber, memTxn);
          }
        }
        return res.status(200).json({ received: true, handled: 'payment_session.expired' });
      }

      if (eventType === 'payment.failure' || eventType === 'payment.failed') {
        const failureCode = String(sessionData.failure_code || 'PAYMENT_FAILED');
        const failRef = String(sessionData.reference_id || '');
        const failSessionId = String(sessionData.payment_session_id || '');

        if (isCloudSqlConfigured()) {
          const txn =
            (failSessionId ? await dbRepo.getPaymentTransactionBySessionId(failSessionId) : null) ||
            (failRef ? await dbRepo.getPaymentTransactionByReference(failRef) : null);
          if (txn && txn.status === 'PENDING') {
            await dbRepo.updatePaymentTransactionStatus(txn.id, 'FAILED', {
              xenditPaymentId: sessionData.payment_id ? String(sessionData.payment_id) : undefined,
              paymentMethod: sessionData.channel_code ? String(sessionData.channel_code) : undefined,
            });
            const dbUser = await dbRepo.findUserById(txn.userId);
            if (dbUser) {
              await createAuditLog(
                { id: String(dbUser.id), email: dbUser.email },
                'PAYMENT_FAILED',
                `Xendit payment attempt failed (${failureCode}) for Ref ${txn.referenceNumber}`,
                req,
                '',
                undefined,
                'FLAGGED'
              );
            }
          }
        } else if (failRef) {
          const memTxn = memoryTransactions.get(failRef);
          if (memTxn && memTxn.status === 'PENDING') {
            memTxn.status = 'FAILED';
            memoryTransactions.set(failRef, memTxn);
          }
        }
        return res.status(200).json({ received: true, handled: eventType });
      }

      if (eventType !== 'payment_session.completed') {
        return res.status(200).json({ received: true, ignored: true });
      }

      if (isCloudSqlConfigured()) {
        const txn =
          (sessionId ? await dbRepo.getPaymentTransactionBySessionId(sessionId) : null) ||
          (referenceNumber ? await dbRepo.getPaymentTransactionByReference(referenceNumber) : null);

        if (!txn) {
          console.warn('[Xendit Webhook] No matching transaction found for', sessionId || referenceNumber);
          return res.status(200).json({ received: true, matched: false });
        }

        const plan = getPlanByCode(txn.planCode);
        if (!plan) {
          return res.status(400).json({ detail: 'Unknown plan on transaction.' });
        }

        const validation = validateXenditPaymentSession(sessionData, {
          referenceNumber: txn.referenceNumber,
          xenditSessionId: txn.xenditSessionId,
          userId: String(txn.userId),
          planCode: plan.code,
          amountCentavos: txn.amountCentavos,
          currency: txn.currency,
        });

        if (!validation.valid) {
          console.warn('[Xendit Webhook] Validation failed:', validation.reason);
          return res.status(400).json({ detail: validation.reason });
        }

        const dbUser = await dbRepo.findUserById(txn.userId);
        if (!dbUser) {
          return res.status(404).json({ detail: 'Associated user not found.' });
        }

        const newQuotaBytes = Math.max(Number(dbUser.storageQuotaBytes), plan.storageQuotaBytes);
        const result = await dbRepo.fulfillPaidTransaction({
          transactionId: txn.id,
          userId: dbUser.id,
          planCode: plan.code,
          newQuotaBytes,
          xenditPaymentId: validation.xenditPaymentId,
          xenditPaymentRequestId: validation.xenditPaymentRequestId,
          paymentMethod: validation.paymentMethod,
          paidAt: validation.paidAt || new Date().toISOString(),
        });

        const memUser = users.get(String(dbUser.id));
        if (memUser && result.user) {
          memUser.storageQuotaBytes = Number(result.user.storageQuotaBytes);
          memUser.planCode = (result.user.planCode as SubscriptionPlanCode) || plan.code;
          users.set(memUser.id, memUser);
        }

        if (!result.alreadyPaid) {
          const auditTarget = { id: String(dbUser.id), email: dbUser.email };
          await createAuditLog(
            auditTarget,
            'PAYMENT_SUCCESS',
            `Xendit webhook confirmed payment (${validation.xenditPaymentId || txn.xenditSessionId}) of PHP ${(plan.priceCentavos / 100).toFixed(2)} via ${validation.paymentMethod}`,
            req
          );
          await createAuditLog(
            auditTarget,
            'SUBSCRIPTION_UPGRADE',
            `Automated storage upgrade via Xendit webhook to ${plan.name} (${formatBytes(newQuotaBytes)})`,
            req
          );
        }

        return res.status(200).json({ received: true, alreadyPaid: result.alreadyPaid });
      }

      // In-memory fallback webhook fulfillment
      let memTxn = referenceNumber ? memoryTransactions.get(referenceNumber) : undefined;
      if (!memTxn && sessionId) {
        for (const t of memoryTransactions.values()) {
          if (t.xenditSessionId === sessionId) {
            memTxn = t;
            break;
          }
        }
      }

      if (!memTxn) {
        return res.status(200).json({ received: true, matched: false });
      }

      const plan = getPlanByCode(memTxn.planCode);
      if (!plan) {
        return res.status(400).json({ detail: 'Unknown plan on transaction.' });
      }

      const validation = validateXenditPaymentSession(sessionData, {
        referenceNumber: memTxn.referenceNumber,
        xenditSessionId: memTxn.xenditSessionId || null,
        userId: memTxn.userId,
        planCode: plan.code,
        amountCentavos: memTxn.amountCentavos,
        currency: memTxn.currency,
      });

      if (!validation.valid) {
        return res.status(400).json({ detail: validation.reason });
      }

      if (memTxn.status !== 'PAID') {
        memTxn.status = 'PAID';
        memTxn.xenditPaymentId = validation.xenditPaymentId;
        memTxn.paymentMethod = validation.paymentMethod;
        memTxn.paidAt = validation.paidAt || new Date().toISOString();
        memoryTransactions.set(memTxn.referenceNumber, memTxn);

        const memUser = users.get(memTxn.userId);
        if (memUser) {
          memUser.storageQuotaBytes = Math.max(memUser.storageQuotaBytes, plan.storageQuotaBytes);
          memUser.planCode = plan.code;
          users.set(memUser.id, memUser);

          await createAuditLog(
            memUser,
            'PAYMENT_SUCCESS',
            `Xendit webhook confirmed payment (${validation.xenditPaymentId || memTxn.xenditSessionId}) of PHP ${(plan.priceCentavos / 100).toFixed(2)}`,
            req
          );
          await createAuditLog(
            memUser,
            'SUBSCRIPTION_UPGRADE',
            `Automated storage upgrade via Xendit webhook to ${plan.name} (${formatBytes(memUser.storageQuotaBytes)})`,
            req
          );
        }
      }

      return res.status(200).json({ received: true });
    } catch (err) {
      console.error('[Xendit Webhook Error]', err);
      return res.status(500).json({ detail: 'Webhook processing failed.' });
    }
  });

  // 9. Activity Logs endpoint (/api/activity/)
  app.get('/api/activity/', authMiddleware, async (req: Request, res: Response) => {
    const user = (req as any).user as StoredUser;

    try {
      if (isCloudSqlConfigured()) {
        const dbUser = await getAuthenticatedDbUser(user);
        if (!dbUser) {
          return res.status(404).json({ detail: 'User account not found.' });
        }

        const logs = await dbRepo.getActivityLogsByUserId(dbUser.id);
        const userLogs = logs.map(({ userId: _uid, ...log }) => log);
        return res.json(userLogs);
      }

      const userLogs = activityLogs
        .filter((log) => log.userId === user.id)
        .map(({ userId: _uid, ...log }) => log);

      userLogs.sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

      return res.json(userLogs);
    } catch (error) {
      console.error('[Activity API Error] Failed to retrieve logs:', error);
      return res.status(500).json({
        detail: 'Unable to retrieve activity logs right now.',
      });
    }
  });

  // Catch-all JSON 404 for unmatched /api/* routes (prevents falling through to SPA/Vite)
  app.use('/api', (_req: Request, res: Response) => {
    return res.status(404).json({ detail: 'API endpoint not found.' });
  });

  // 10. Start the frontend and HTTP server.
  const distPath = path.resolve('dist');

  if (process.env.NODE_ENV === 'production' && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const allowedHosts = ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.io', 'localhost', '127.0.0.1'];
    if (process.env.APP_BASE_URL) {
      try {
        const host = new URL(process.env.APP_BASE_URL).hostname;
        if (host && !allowedHosts.includes(host)) allowedHosts.push(host);
      } catch {
        // ignore invalid URL
      }
    }

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        allowedHosts,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VaultHub full-stack server running at http://localhost:${PORT}`);

    if (isCloudSqlConfigured()) {
      console.log('PostgreSQL detected! Ensuring subscription plans catalog is initialized...');
      dbRepo.ensureSubscriptionPlansSeeded().catch((error) => {
        console.error('[PostgreSQL] Failed to initialize subscription plans:', error);
      });
    }
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting VaultHub server:', err);
  process.exit(1);
});
