import { relations } from 'drizzle-orm';
import { bigint, boolean, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// 1. Users Table (Student Profile & Storage Quota)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Unique login/account identifier
  studentId: text('student_id').notNull().unique(), // e.g. 2023-01894-MN
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull().default(''),
  passwordSalt: text('password_salt').notNull().default(''),
  degreeProgram: text('degree_program').notNull(),
  academicYear: text('academic_year').notNull(),
  // bigint supports 2 GB (2,147,483,648) and 5 GB (5,368,709,120) without 32-bit int overflow
  storageQuotaBytes: bigint('storage_quota_bytes', { mode: 'number' })
    .notNull()
    .default(524288000), // 500 MB
  planCode: text('plan_code').notNull().default('free'), // free | standard | pro
  role: text('role').notNull().default('student'), // student | admin
  avatarInitials: text('avatar_initials').notNull().default('ST'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. Vault Documents Table (Encrypted Payloads & Cryptographic Vectors at Rest)
export const vaultDocuments = pgTable('vault_documents', {
  id: text('id').primaryKey(), // e.g. doc-001
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  fileName: text('file_name').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  fileType: text('file_type').notNull(),
  uploadDate: text('upload_date').notNull(),
  lastAccessedDate: text('last_accessed_date'),
  isStarred: boolean('is_starred').default(false),
  encryptionMethod: text('encryption_method').notNull().default('AES-256-GCM'),
  checksumSha256: text('checksum_sha256').notNull(), // 64 hex characters
  issuingAuthority: text('issuing_authority').notNull(),
  academicYear: text('academic_year'),
  status: text('status').notNull().default('Encrypted'),
  description: text('description'),
  previewUrl: text('preview_url'),
  ciphertextBase64: text('ciphertext_base64').notNull(), // Encrypted file bytes stored at rest
  encryptionIvHex: text('encryption_iv_hex').notNull(), // 12-byte (24 hex char) random nonce
  encryptionTagHex: text('encryption_tag_hex').notNull(), // 16-byte (32 hex char) GCM authentication tag
  createdAt: timestamp('created_at').defaultNow(),
});

// 3. Activity Logs Table (Immutable Security Audit Trail)
export const activityLogs = pgTable('activity_logs', {
  id: text('id').primaryKey(), // e.g. log-001
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  timestamp: text('timestamp').notNull(),
  action: text('action').notNull(), // USER_LOGIN, DOCUMENT_UPLOAD, SUBSCRIPTION_UPGRADE, etc.
  details: text('details').notNull(),
  documentTitle: text('document_title'),
  category: text('category'),
  ipAddress: text('ip_address').notNull(),
  clientDevice: text('client_device').notNull(),
  status: text('status').notNull().default('SUCCESS'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 4. Subscription Plans Table (Predefined Storage Tiers)
export const subscriptionPlans = pgTable('subscription_plans', {
  code: text('code').primaryKey(), // free | standard | pro
  name: text('name').notNull(),
  description: text('description').notNull(),
  storageQuotaBytes: bigint('storage_quota_bytes', { mode: 'number' }).notNull(),
  priceCentavos: integer('price_centavos').notNull(),
  currency: text('currency').notNull().default('PHP'),
  billingCycle: text('billing_cycle').notNull().default('one-time'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

// 5. User Subscriptions Table (Active Plan Tracking)
export const userSubscriptions = pgTable('user_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  planCode: text('plan_code')
    .references(() => subscriptionPlans.code)
    .notNull(),
  status: text('status').notNull().default('ACTIVE'),
  startedAt: text('started_at').notNull(),
  expiresAt: text('expires_at'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 6. Payment Transactions Table (Xendit Payment Session Audit & Idempotency Record)
export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: text('id').primaryKey(), // e.g. txn-...
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planCode: text('plan_code')
      .references(() => subscriptionPlans.code)
      .notNull(),
    referenceNumber: text('reference_number').notNull().unique(),
    xenditSessionId: text('xendit_session_id').unique(),
    xenditPaymentId: text('xendit_payment_id'),
    xenditPaymentRequestId: text('xendit_payment_request_id'),
    amountCentavos: integer('amount_centavos').notNull(),
    currency: text('currency').notNull().default('PHP'),
    paymentMethod: text('payment_method'),
    status: text('status').notNull().default('PENDING'), // PENDING | PAID | FAILED | CANCELLED | EXPIRED
    checkoutUrl: text('checkout_url'),
    expiresAt: text('expires_at'),
    paidAt: text('paid_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('payment_transactions_user_id_idx').on(table.userId),
    index('payment_transactions_status_idx').on(table.status),
  ]
);

// 7. Password Reset Tokens Table (Single-Use, Expiring, SHA-256 Hashed Tokens)
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: text('id').primaryKey(), // e.g. prt-...
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(), // SHA-256 hex digest of raw token
    expiresAt: text('expires_at').notNull(), // ISO timestamp (15 minutes from creation)
    usedAt: text('used_at'), // Null until consumed; enforces single-use
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('password_reset_tokens_user_id_idx').on(table.userId)]
);

// Relational Mappings
export const usersRelations = relations(users, ({ many, one }) => ({
  documents: many(vaultDocuments),
  activityLogs: many(activityLogs),
  subscription: one(userSubscriptions, {
    fields: [users.id],
    references: [userSubscriptions.userId],
  }),
  transactions: many(paymentTransactions),
}));

export const vaultDocumentsRelations = relations(vaultDocuments, ({ one }) => ({
  owner: one(users, {
    fields: [vaultDocuments.userId],
    references: [users.id],
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, {
    fields: [activityLogs.userId],
    references: [users.id],
  }),
}));

export const paymentTransactionsRelations = relations(paymentTransactions, ({ one }) => ({
  user: one(users, {
    fields: [paymentTransactions.userId],
    references: [users.id],
  }),
  plan: one(subscriptionPlans, {
    fields: [paymentTransactions.planCode],
    references: [subscriptionPlans.code],
  }),
}));
