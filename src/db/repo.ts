import { eq, desc, and, ne, isNull, sql } from 'drizzle-orm';
import { getDb, isCloudSqlConfigured, schema } from './index.ts';
import { SUBSCRIPTION_PLANS } from '../services/xendit.ts';
import { PaymentStatus, SubscriptionPlanCode } from '../types.ts';

export interface DbUser {
  id: number;
  uid: string;
  studentId: string;
  fullName: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  degreeProgram: string;
  academicYear: string;
  storageQuotaBytes: number;
  planCode: string;
  role: string;
  avatarInitials: string;
  createdAt: Date | null;
}

export interface DbVaultDocument {
  id: string;
  userId: number;
  title: string;
  category: string;
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  uploadDate: string;
  lastAccessedDate: string | null;
  isStarred: boolean | null;
  encryptionMethod: string;
  checksumSha256: string;
  issuingAuthority: string;
  academicYear: string | null;
  status: string;
  description: string | null;
  previewUrl: string | null;
  ciphertextBase64: string;
  encryptionIvHex: string;
  encryptionTagHex: string;
  createdAt: Date | null;
}

export interface DbActivityLog {
  id: string;
  userId: number | null;
  timestamp: string;
  action: string;
  details: string;
  documentTitle: string | null;
  category: string | null;
  ipAddress: string;
  clientDevice: string;
  status: string;
  createdAt: Date | null;
}

export interface DbPaymentTransaction {
  id: string;
  userId: number;
  planCode: string;
  referenceNumber: string;
  xenditSessionId: string | null;
  xenditPaymentId: string | null;
  xenditPaymentRequestId: string | null;
  amountCentavos: number;
  currency: string;
  paymentMethod: string | null;
  status: string;
  checkoutUrl: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export const dbRepo = {
  async findUserByLogin(login: string): Promise<DbUser | null> {
    if (!isCloudSqlConfigured()) return null;
    try {
      const db = getDb();
      const normalized = login.trim().toLowerCase();
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, normalized));
      if (rows.length > 0) return rows[0];

      // Match student ID (case-insensitive)
      const idRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.studentId, login.trim().toUpperCase()));
      return idRows[0] || null;
    } catch (error) {
      console.error('Error finding user in Cloud SQL:', error);
      throw new Error('Database query failed while fetching user.', { cause: error });
    }
  },

  async findUserById(id: number): Promise<DbUser | null> {
    if (!isCloudSqlConfigured() || !Number.isInteger(id)) return null;
    try {
      const db = getDb();
      const rows = await db.select().from(schema.users).where(eq(schema.users.id, id));
      return rows[0] || null;
    } catch (error) {
      console.error('Error finding user by id:', error);
      throw new Error('Database query failed.', { cause: error });
    }
  },

  async insertUser(data: {
    uid: string;
    studentId: string;
    fullName: string;
    email: string;
    passwordHash?: string;
    passwordSalt?: string;
    degreeProgram: string;
    academicYear: string;
    storageQuotaBytes?: number;
    planCode?: SubscriptionPlanCode;
    role?: 'student' | 'admin';
    avatarInitials: string;
  }): Promise<DbUser> {
    const db = getDb();
    try {
      const inserted = await db
        .insert(schema.users)
        .values({
          uid: data.uid,
          studentId: data.studentId,
          fullName: data.fullName,
          email: data.email.toLowerCase(),
          passwordHash: data.passwordHash || '',
          passwordSalt: data.passwordSalt || '',
          degreeProgram: data.degreeProgram,
          academicYear: data.academicYear,
          storageQuotaBytes: data.storageQuotaBytes || 524288000,
          planCode: data.planCode || 'free',
          role: data.role || 'student',
          avatarInitials: data.avatarInitials,
        })
        .returning();
      return inserted[0];
    } catch (error) {
      console.error('Error inserting user:', error);
      throw new Error('Failed to insert user into database.', { cause: error });
    }
  },

  async updateUser(
    id: number,
    data: Partial<{
      fullName: string;
      studentId: string;
      email: string;
      degreeProgram: string;
      academicYear: string;
      avatarInitials: string;
      passwordHash: string;
      passwordSalt: string;
      storageQuotaBytes: number;
      planCode: string;
      role: string;
    }>
  ): Promise<DbUser | null> {
    const db = getDb();
    try {
      const updated = await db
        .update(schema.users)
        .set(data)
        .where(eq(schema.users.id, id))
        .returning();
      return updated[0] || null;
    } catch (error) {
      console.error('Error updating user in Cloud SQL:', error);
      throw new Error('Failed to update user in database.', { cause: error });
    }
  },

  async deleteUser(id: number): Promise<boolean> {
    const db = getDb();
    try {
      const deleted = await db
        .delete(schema.users)
        .where(eq(schema.users.id, id))
        .returning();
      return deleted.length > 0;
    } catch (error) {
      console.error('Error deleting user in Cloud SQL:', error);
      throw new Error('Failed to delete user from database.', { cause: error });
    }
  },

  async getDocumentsByUserId(userId: number): Promise<DbVaultDocument[]> {
    if (!isCloudSqlConfigured()) return [];
    try {
      const db = getDb();
      return await db
        .select()
        .from(schema.vaultDocuments)
        .where(eq(schema.vaultDocuments.userId, userId))
        .orderBy(desc(schema.vaultDocuments.uploadDate));
    } catch (error) {
      console.error('Error fetching documents from Cloud SQL:', error);
      throw new Error('Failed to fetch documents from database.', { cause: error });
    }
  },

  async getTotalStorageUsedByUserId(userId: number): Promise<number> {
    if (!isCloudSqlConfigured()) return 0;
    try {
      const db = getDb();
      const rows = await db
        .select({
          total: sql<number>`COALESCE(SUM(${schema.vaultDocuments.fileSizeBytes}), 0)::bigint`,
        })
        .from(schema.vaultDocuments)
        .where(eq(schema.vaultDocuments.userId, userId));
      return Number(rows[0]?.total || 0);
    } catch (error) {
      console.error('Error calculating storage usage:', error);
      throw new Error('Failed to calculate storage usage.', { cause: error });
    }
  },

  async getDocumentById(id: string, userId: number): Promise<DbVaultDocument | null> {
    if (!isCloudSqlConfigured()) return null;
    try {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.vaultDocuments)
        .where(
          and(
            eq(schema.vaultDocuments.id, id),
            eq(schema.vaultDocuments.userId, userId)
          )
        );
      return rows[0] || null;
    } catch (error) {
      console.error('Error fetching document by id:', error);
      throw new Error('Failed to fetch document.', { cause: error });
    }
  },

  async insertDocument(data: {
    id: string;
    userId: number;
    title: string;
    category: string;
    fileName: string;
    fileSizeBytes: number;
    fileType: string;
    uploadDate: string;
    isStarred?: boolean;
    encryptionMethod?: string;
    checksumSha256: string;
    issuingAuthority: string;
    academicYear?: string;
    status?: string;
    description?: string;
    previewUrl?: string;
    ciphertextBase64: string;
    encryptionIvHex: string;
    encryptionTagHex: string;
  }): Promise<DbVaultDocument> {
    const db = getDb();
    try {
      const inserted = await db
        .insert(schema.vaultDocuments)
        .values({
          id: data.id,
          userId: data.userId,
          title: data.title,
          category: data.category,
          fileName: data.fileName,
          fileSizeBytes: data.fileSizeBytes,
          fileType: data.fileType,
          uploadDate: data.uploadDate,
          isStarred: data.isStarred || false,
          encryptionMethod: data.encryptionMethod || 'AES-256-GCM',
          checksumSha256: data.checksumSha256,
          issuingAuthority: data.issuingAuthority,
          academicYear: data.academicYear || '',
          status: data.status || 'Encrypted',
          description: data.description || '',
          previewUrl: data.previewUrl,
          ciphertextBase64: data.ciphertextBase64,
          encryptionIvHex: data.encryptionIvHex,
          encryptionTagHex: data.encryptionTagHex,
        })
        .returning();
      return inserted[0];
    } catch (error) {
      console.error('Error inserting document in Cloud SQL:', error);
      throw new Error('Failed to save encrypted document to database.', { cause: error });
    }
  },

  async updateDocument(
    id: string,
    userId: number,
    updates: Partial<{
      title: string;
      isStarred: boolean;
      lastAccessedDate: string;
    }>
  ): Promise<DbVaultDocument | null> {
    try {
      const db = getDb();
      const updated = await db
        .update(schema.vaultDocuments)
        .set(updates)
        .where(
          and(
            eq(schema.vaultDocuments.id, id),
            eq(schema.vaultDocuments.userId, userId)
          )
        )
        .returning();
      return updated[0] || null;
    } catch (error) {
      console.error('Error updating document:', error);
      throw new Error('Failed to update document.', { cause: error });
    }
  },

  async deleteDocument(id: string, userId: number): Promise<boolean> {
    try {
      const db = getDb();
      const deleted = await db
        .delete(schema.vaultDocuments)
        .where(
          and(
            eq(schema.vaultDocuments.id, id),
            eq(schema.vaultDocuments.userId, userId)
          )
        )
        .returning();
      return deleted.length > 0;
    } catch (error) {
      console.error('Error deleting document:', error);
      throw new Error('Failed to delete document.', { cause: error });
    }
  },

  async insertActivityLog(data: {
    id: string;
    userId: number | null;
    timestamp: string;
    action: string;
    details: string;
    documentTitle?: string;
    category?: string;
    ipAddress: string;
    clientDevice: string;
    status?: string;
  }): Promise<DbActivityLog> {
    const db = getDb();
    try {
      const inserted = await db
        .insert(schema.activityLogs)
        .values({
          id: data.id,
          userId: data.userId,
          timestamp: data.timestamp,
          action: data.action,
          details: data.details,
          documentTitle: data.documentTitle,
          category: data.category,
          ipAddress: data.ipAddress,
          clientDevice: data.clientDevice,
          status: data.status || 'SUCCESS',
        })
        .returning();
      return inserted[0];
    } catch (error) {
      console.error('Error logging activity:', error);
      throw new Error('Failed to write audit log to database.', { cause: error });
    }
  },

  async getActivityLogsByUserId(userId: number): Promise<DbActivityLog[]> {
    if (!isCloudSqlConfigured()) return [];
    try {
      const db = getDb();
      return await db
        .select()
        .from(schema.activityLogs)
        .where(eq(schema.activityLogs.userId, userId))
        .orderBy(desc(schema.activityLogs.timestamp));
    } catch (error) {
      console.error('Error fetching logs:', error);
      throw new Error('Failed to fetch activity logs.', { cause: error });
    }
  },

  // ===========================================================================
  // Subscription Plans & Xendit Payment Transactions
  // ===========================================================================

  async ensureSubscriptionPlansSeeded(): Promise<void> {
    if (!isCloudSqlConfigured()) return;
    const db = getDb();
    for (const plan of SUBSCRIPTION_PLANS) {
      await db
        .insert(schema.subscriptionPlans)
        .values({
          code: plan.code,
          name: plan.name,
          description: plan.description,
          storageQuotaBytes: plan.storageQuotaBytes,
          priceCentavos: plan.priceCentavos,
          currency: plan.currency,
          billingCycle: plan.billingCycle,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: schema.subscriptionPlans.code,
          set: {
            name: plan.name,
            description: plan.description,
            storageQuotaBytes: plan.storageQuotaBytes,
            priceCentavos: plan.priceCentavos,
            currency: plan.currency,
            billingCycle: plan.billingCycle,
            isActive: true,
          },
        });
    }
  },

  async createPaymentTransaction(data: {
    id: string;
    userId: number;
    planCode: SubscriptionPlanCode;
    referenceNumber: string;
    xenditSessionId: string;
    amountCentavos: number;
    currency: string;
    checkoutUrl: string;
    expiresAt?: string | null;
    createdAt: string;
  }): Promise<DbPaymentTransaction> {
    const db = getDb();
    await this.ensureSubscriptionPlansSeeded();
    const inserted = await db
      .insert(schema.paymentTransactions)
      .values({
        id: data.id,
        userId: data.userId,
        planCode: data.planCode,
        referenceNumber: data.referenceNumber,
        xenditSessionId: data.xenditSessionId,
        amountCentavos: data.amountCentavos,
        currency: data.currency,
        status: 'PENDING',
        checkoutUrl: data.checkoutUrl,
        expiresAt: data.expiresAt || null,
        createdAt: data.createdAt,
      })
      .returning();
    return inserted[0];
  },

  async getLatestPendingTransaction(
    userId: number,
    planCode: SubscriptionPlanCode
  ): Promise<DbPaymentTransaction | null> {
    if (!isCloudSqlConfigured()) return null;
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.paymentTransactions)
      .where(
        and(
          eq(schema.paymentTransactions.userId, userId),
          eq(schema.paymentTransactions.planCode, planCode),
          eq(schema.paymentTransactions.status, 'PENDING')
        )
      )
      .orderBy(desc(schema.paymentTransactions.createdAt))
      .limit(1);
    return rows[0] || null;
  },

  async getPaymentTransactionByReference(
    referenceNumber: string
  ): Promise<DbPaymentTransaction | null> {
    if (!isCloudSqlConfigured()) return null;
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.paymentTransactions)
      .where(eq(schema.paymentTransactions.referenceNumber, referenceNumber));
    return rows[0] || null;
  },

  async getPaymentTransactionBySessionId(
    xenditSessionId: string
  ): Promise<DbPaymentTransaction | null> {
    if (!isCloudSqlConfigured()) return null;
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.paymentTransactions)
      .where(eq(schema.paymentTransactions.xenditSessionId, xenditSessionId));
    return rows[0] || null;
  },

  async getPaymentTransactionsByUserId(userId: number): Promise<DbPaymentTransaction[]> {
    if (!isCloudSqlConfigured()) return [];
    const db = getDb();
    return db
      .select()
      .from(schema.paymentTransactions)
      .where(eq(schema.paymentTransactions.userId, userId))
      .orderBy(desc(schema.paymentTransactions.createdAt));
  },

  async updatePaymentTransactionStatus(
    id: string,
    status: PaymentStatus,
    extra: Partial<{
      xenditPaymentId: string;
      paymentMethod: string;
      paidAt: string;
    }> = {}
  ): Promise<DbPaymentTransaction | null> {
    const db = getDb();
    const updated = await db
      .update(schema.paymentTransactions)
      .set({ status, ...extra })
      .where(eq(schema.paymentTransactions.id, id))
      .returning();
    return updated[0] || null;
  },

  /**
   * Atomically, idempotently, and concurrency-safely marks a payment transaction PAID,
   * records the user's active subscription, and upgrades the user's storage quota.
   * Uses a conditional UPDATE (`status <> 'PAID'`) so concurrent webhooks can never
   * double-fulfill or double-grant storage.
   */
  async fulfillPaidTransaction(params: {
    transactionId: string;
    userId: number;
    planCode: SubscriptionPlanCode;
    newQuotaBytes: number;
    xenditPaymentId?: string;
    xenditPaymentRequestId?: string;
    paymentMethod?: string;
    paidAt: string;
  }): Promise<{ alreadyPaid: boolean; transaction: DbPaymentTransaction; user: DbUser | null }> {
    const db = getDb();
    return db.transaction(async (tx) => {
      const updatedRows = await tx
        .update(schema.paymentTransactions)
        .set({
          status: 'PAID',
          xenditPaymentId: params.xenditPaymentId || null,
          xenditPaymentRequestId: params.xenditPaymentRequestId || null,
          paymentMethod: params.paymentMethod || null,
          paidAt: params.paidAt,
        })
        .where(
          and(
            eq(schema.paymentTransactions.id, params.transactionId),
            ne(schema.paymentTransactions.status, 'PAID')
          )
        )
        .returning();

      if (updatedRows.length === 0) {
        const existingRows = await tx
          .select()
          .from(schema.paymentTransactions)
          .where(eq(schema.paymentTransactions.id, params.transactionId));
        if (!existingRows[0]) {
          throw new Error('Payment transaction not found.');
        }
        const userRows = await tx
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, params.userId));
        return { alreadyPaid: true, transaction: existingRows[0], user: userRows[0] || null };
      }

      const updatedTxn = updatedRows[0];

      await tx
        .insert(schema.userSubscriptions)
        .values({
          userId: params.userId,
          planCode: params.planCode,
          status: 'ACTIVE',
          startedAt: params.paidAt,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.userSubscriptions.userId,
          set: {
            planCode: params.planCode,
            status: 'ACTIVE',
            startedAt: params.paidAt,
            updatedAt: new Date(),
          },
        });

      const [updatedUser] = await tx
        .update(schema.users)
        .set({
          storageQuotaBytes: params.newQuotaBytes,
          planCode: params.planCode,
        })
        .where(eq(schema.users.id, params.userId))
        .returning();

      return { alreadyPaid: false, transaction: updatedTxn, user: updatedUser || null };
    });
  },

  // ===========================================================================
  // Password Reset Tokens (Single-Use, SHA-256 Hashed, Expiring)
  // ===========================================================================

  async createPasswordResetToken(data: {
    id: string;
    userId: number;
    tokenHash: string;
    expiresAt: string;
    createdAt: string;
  }) {
    const db = getDb();
    // Invalidate any previous unused reset tokens for this user
    await db
      .update(schema.passwordResetTokens)
      .set({ usedAt: data.createdAt })
      .where(
        and(
          eq(schema.passwordResetTokens.userId, data.userId),
          isNull(schema.passwordResetTokens.usedAt)
        )
      );

    const inserted = await db
      .insert(schema.passwordResetTokens)
      .values({
        id: data.id,
        userId: data.userId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        createdAt: data.createdAt,
      })
      .returning();
    return inserted[0];
  },

  async findPasswordResetTokenByHash(tokenHash: string) {
    if (!isCloudSqlConfigured()) return null;
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.passwordResetTokens)
      .where(eq(schema.passwordResetTokens.tokenHash, tokenHash));
    return rows[0] || null;
  },

  /**
   * Atomically consumes an unused password reset token and updates the user's
   * PBKDF2-HMAC-SHA256 password hash & salt. Prevents token replay under concurrency.
   */
  async consumePasswordResetTokenAndUpdatePassword(params: {
    tokenId: string;
    userId: number;
    passwordHash: string;
    passwordSalt: string;
    usedAt: string;
  }): Promise<{ consumed: boolean; user: DbUser | null }> {
    const db = getDb();
    return db.transaction(async (tx) => {
      const updatedToken = await tx
        .update(schema.passwordResetTokens)
        .set({ usedAt: params.usedAt })
        .where(
          and(
            eq(schema.passwordResetTokens.id, params.tokenId),
            isNull(schema.passwordResetTokens.usedAt)
          )
        )
        .returning();

      if (updatedToken.length === 0) {
        return { consumed: false, user: null };
      }

      const [updatedUser] = await tx
        .update(schema.users)
        .set({
          passwordHash: params.passwordHash,
          passwordSalt: params.passwordSalt,
        })
        .where(eq(schema.users.id, params.userId))
        .returning();

      return { consumed: true, user: updatedUser || null };
    });
  },

  async getAdminDashboardData() {
    if (!isCloudSqlConfigured()) {
      return {
        users: [],
        documentsMeta: [],
        activityLogs: [],
        transactions: [],
      };
    }

    const db = getDb();
    const [uList, dMeta, lList, tList] = await Promise.all([
      db.select().from(schema.users).orderBy(desc(schema.users.createdAt)),
      db
        .select({
          id: schema.vaultDocuments.id,
          userId: schema.vaultDocuments.userId,
          fileSizeBytes: schema.vaultDocuments.fileSizeBytes,
          category: schema.vaultDocuments.category,
        })
        .from(schema.vaultDocuments),
      db
        .select()
        .from(schema.activityLogs)
        .orderBy(desc(schema.activityLogs.timestamp))
        .limit(250),
      db
        .select()
        .from(schema.paymentTransactions)
        .orderBy(desc(schema.paymentTransactions.createdAt))
        .limit(250),
    ]);

    return {
      users: uList,
      documentsMeta: dMeta,
      activityLogs: lList,
      transactions: tList,
    };
  },

  async adminUpdateUserPlan(
    userId: number,
    planCode: SubscriptionPlanCode,
    storageQuotaBytes: number
  ): Promise<DbUser | null> {
    if (!isCloudSqlConfigured()) return null;
    const db = getDb();
    await this.ensureSubscriptionPlansSeeded();
    const nowIso = new Date().toISOString();

    return db.transaction(async (tx) => {
      const [updatedUser] = await tx
        .update(schema.users)
        .set({
          planCode,
          storageQuotaBytes,
        })
        .where(eq(schema.users.id, userId))
        .returning();

      if (!updatedUser) return null;

      await tx
        .insert(schema.userSubscriptions)
        .values({
          userId,
          planCode,
          status: 'ACTIVE',
          startedAt: nowIso,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.userSubscriptions.userId,
          set: {
            planCode,
            status: 'ACTIVE',
            startedAt: nowIso,
            updatedAt: new Date(),
          },
        });

      return updatedUser;
    });
  },

  async exportFullBackupSnapshot() {
    if (!isCloudSqlConfigured()) {
      throw new Error('PostgreSQL is not configured.');
    }
    const db = getDb();
    const [
      subscriptionPlansRows,
      usersRows,
      userSubscriptionsRows,
      vaultDocumentsRows,
      paymentTransactionsRows,
      activityLogsRows,
      passwordResetTokensRows,
    ] = await Promise.all([
      db.select().from(schema.subscriptionPlans),
      db.select().from(schema.users),
      db.select().from(schema.userSubscriptions),
      db.select().from(schema.vaultDocuments),
      db.select().from(schema.paymentTransactions),
      db.select().from(schema.activityLogs),
      db.select().from(schema.passwordResetTokens),
    ]);

    return {
      format: 'vaulthub-backup-v1' as const,
      exportedAt: new Date().toISOString(),
      tables: {
        subscriptionPlans: subscriptionPlansRows,
        users: usersRows,
        userSubscriptions: userSubscriptionsRows,
        vaultDocuments: vaultDocumentsRows,
        paymentTransactions: paymentTransactionsRows,
        activityLogs: activityLogsRows,
        passwordResetTokens: passwordResetTokensRows,
      },
    };
  },

  async restoreFullBackupSnapshot(snapshot: {
    format: string;
    exportedAt: string;
    tables: {
      subscriptionPlans?: any[];
      users?: any[];
      userSubscriptions?: any[];
      vaultDocuments?: any[];
      paymentTransactions?: any[];
      activityLogs?: any[];
      passwordResetTokens?: any[];
    };
  }) {
    if (!isCloudSqlConfigured()) {
      throw new Error('PostgreSQL is not configured.');
    }
    if (!snapshot || snapshot.format !== 'vaulthub-backup-v1' || !snapshot.tables) {
      throw new Error('Invalid VaultHub backup snapshot format.');
    }

    const db = getDb();
    const t = snapshot.tables;
    const toDateOrNull = (val: any) => (val ? new Date(val) : null);

    return db.transaction(async (tx) => {
      await tx.execute(
        sql`TRUNCATE TABLE password_reset_tokens, activity_logs, payment_transactions, vault_documents, user_subscriptions, users, subscription_plans RESTART IDENTITY CASCADE`
      );

      const plans = Array.isArray(t.subscriptionPlans) ? t.subscriptionPlans : [];
      if (plans.length > 0) {
        await tx.insert(schema.subscriptionPlans).values(
          plans.map((p) => ({
            code: p.code,
            name: p.name,
            description: p.description,
            storageQuotaBytes: Number(p.storageQuotaBytes),
            priceCentavos: Number(p.priceCentavos),
            currency: p.currency || 'PHP',
            billingCycle: p.billingCycle || 'one-time',
            isActive: p.isActive !== false,
            createdAt: toDateOrNull(p.createdAt) || new Date(),
          }))
        );
      }

      const restoredUsers = Array.isArray(t.users) ? t.users : [];
      if (restoredUsers.length > 0) {
        await tx.insert(schema.users).values(
          restoredUsers.map((u) => ({
            id: Number(u.id),
            uid: u.uid,
            studentId: u.studentId,
            fullName: u.fullName,
            email: u.email,
            passwordHash: u.passwordHash || '',
            passwordSalt: u.passwordSalt || '',
            degreeProgram: u.degreeProgram,
            academicYear: u.academicYear,
            storageQuotaBytes: Number(u.storageQuotaBytes),
            planCode: u.planCode || 'free',
            role: u.role === 'admin' ? 'admin' : 'student',
            avatarInitials: u.avatarInitials || 'ST',
            createdAt: toDateOrNull(u.createdAt) || new Date(),
          }))
        );
      }

      const subs = Array.isArray(t.userSubscriptions) ? t.userSubscriptions : [];
      if (subs.length > 0) {
        await tx.insert(schema.userSubscriptions).values(
          subs.map((s) => ({
            id: Number(s.id),
            userId: Number(s.userId),
            planCode: s.planCode,
            status: s.status || 'ACTIVE',
            startedAt: s.startedAt,
            expiresAt: s.expiresAt || null,
            updatedAt: toDateOrNull(s.updatedAt) || new Date(),
          }))
        );
      }

      const docs = Array.isArray(t.vaultDocuments) ? t.vaultDocuments : [];
      if (docs.length > 0) {
        await tx.insert(schema.vaultDocuments).values(
          docs.map((d) => ({
            id: d.id,
            userId: Number(d.userId),
            title: d.title,
            category: d.category,
            fileName: d.fileName,
            fileSizeBytes: Number(d.fileSizeBytes),
            fileType: d.fileType,
            uploadDate: d.uploadDate,
            lastAccessedDate: d.lastAccessedDate || null,
            isStarred: Boolean(d.isStarred),
            encryptionMethod: d.encryptionMethod || 'AES-256-GCM',
            checksumSha256: d.checksumSha256,
            issuingAuthority: d.issuingAuthority,
            academicYear: d.academicYear || null,
            status: d.status || 'Encrypted',
            description: d.description || null,
            previewUrl: d.previewUrl || null,
            ciphertextBase64: d.ciphertextBase64,
            encryptionIvHex: d.encryptionIvHex,
            encryptionTagHex: d.encryptionTagHex,
            createdAt: toDateOrNull(d.createdAt) || new Date(),
          }))
        );
      }

      const txns = Array.isArray(t.paymentTransactions) ? t.paymentTransactions : [];
      if (txns.length > 0) {
        await tx.insert(schema.paymentTransactions).values(
          txns.map((pt) => ({
            id: pt.id,
            userId: Number(pt.userId),
            planCode: pt.planCode,
            referenceNumber: pt.referenceNumber,
            xenditSessionId: pt.xenditSessionId || null,
            xenditPaymentId: pt.xenditPaymentId || null,
            xenditPaymentRequestId: pt.xenditPaymentRequestId || null,
            amountCentavos: Number(pt.amountCentavos),
            currency: pt.currency || 'PHP',
            paymentMethod: pt.paymentMethod || null,
            status: pt.status || 'PENDING',
            checkoutUrl: pt.checkoutUrl || null,
            expiresAt: pt.expiresAt || null,
            paidAt: pt.paidAt || null,
            createdAt: pt.createdAt,
          }))
        );
      }

      const logs = Array.isArray(t.activityLogs) ? t.activityLogs : [];
      if (logs.length > 0) {
        await tx.insert(schema.activityLogs).values(
          logs.map((l) => ({
            id: l.id,
            userId: l.userId != null ? Number(l.userId) : null,
            timestamp: l.timestamp,
            action: l.action,
            details: l.details,
            documentTitle: l.documentTitle || null,
            category: l.category || null,
            ipAddress: l.ipAddress,
            clientDevice: l.clientDevice,
            status: l.status || 'SUCCESS',
            createdAt: toDateOrNull(l.createdAt) || new Date(),
          }))
        );
      }

      const resets = Array.isArray(t.passwordResetTokens) ? t.passwordResetTokens : [];
      if (resets.length > 0) {
        await tx.insert(schema.passwordResetTokens).values(
          resets.map((r) => ({
            id: r.id,
            userId: Number(r.userId),
            tokenHash: r.tokenHash,
            expiresAt: r.expiresAt,
            usedAt: r.usedAt || null,
            createdAt: r.createdAt,
          }))
        );
      }

      // Sync PostgreSQL serial sequences so future inserts never collide with restored IDs
      await tx.execute(
        sql`SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 1), (SELECT COUNT(*) > 0 FROM users))`
      );
      await tx.execute(
        sql`SELECT setval(pg_get_serial_sequence('user_subscriptions', 'id'), COALESCE((SELECT MAX(id) FROM user_subscriptions), 1), (SELECT COUNT(*) > 0 FROM user_subscriptions))`
      );

      return {
        subscriptionPlans: plans.length,
        users: restoredUsers.length,
        userSubscriptions: subs.length,
        vaultDocuments: docs.length,
        paymentTransactions: txns.length,
        activityLogs: logs.length,
        passwordResetTokens: resets.length,
      };
    });
  },

  async getAllRecords() {
    if (!isCloudSqlConfigured()) return { users: [], documents: [], activityLogs: [] };
    try {
      const db = getDb();
      const [uList, dList, lList] = await Promise.all([
        db.select().from(schema.users),
        db.select().from(schema.vaultDocuments).orderBy(desc(schema.vaultDocuments.uploadDate)),
        db.select().from(schema.activityLogs).orderBy(desc(schema.activityLogs.timestamp)),
      ]);

      return {
        users: uList.map((u) => ({
          id: String(u.id),
          studentId: u.studentId,
          fullName: u.fullName,
          email: u.email,
          degreeProgram: u.degreeProgram,
          academicYear: u.academicYear,
          storageQuotaBytes: u.storageQuotaBytes,
          avatarInitials: u.avatarInitials,
        })),
        documents: dList.map((d) => ({
          id: d.id,
          ownerId: String(d.userId),
          title: d.title,
          category: d.category,
          fileName: d.fileName,
          fileSizeBytes: d.fileSizeBytes,
          fileType: d.fileType,
          encryptionMethod: d.encryptionMethod,
          checksumSHA256: d.checksumSha256,
          ivHex: d.encryptionIvHex,
          tagHex: d.encryptionTagHex,
          ciphertextSample: d.ciphertextBase64.slice(0, 32) + '...',
          uploadedAt: d.uploadDate,
        })),
        activityLogs: lList.map((l) => ({
          id: l.id,
          userId: String(l.userId || ''),
          action: l.action,
          details: l.details,
          documentTitle: l.documentTitle || undefined,
          ipAddress: l.ipAddress,
          clientDevice: l.clientDevice,
          timestamp: l.timestamp,
          status: l.status,
        })),
      };
    } catch (error) {
      console.error('Error fetching all records:', error);
      throw new Error('Failed to fetch database records.', { cause: error });
    }
  },
};
