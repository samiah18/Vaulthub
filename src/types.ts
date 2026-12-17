export type DocumentCategory = 
  | 'Certificates'
  | 'Transcripts'
  | 'Resumes'
  | 'Identification Cards'
  | 'Clearances';

export type SubscriptionPlanCode = 'free' | 'standard' | 'pro';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export interface SubscriptionPlan {
  code: SubscriptionPlanCode;
  name: string;
  description: string;
  storageQuotaBytes: number;
  priceCentavos: number;
  currency: 'PHP';
  billingCycle: 'one-time' | 'monthly';
  features: string[];
  isPopular?: boolean;
}

export interface UserSubscription {
  planCode: SubscriptionPlanCode;
  planName: string;
  storageQuotaBytes: number;
  status: 'ACTIVE' | 'CANCELLED' | 'EXPIRED';
  startedAt: string;
  expiresAt?: string | null;
}

export interface PaymentTransaction {
  id: string;
  referenceNumber: string;
  planCode: SubscriptionPlanCode;
  planName: string;
  amountCentavos: number;
  currency: string;
  status: PaymentStatus;
  paymentMethod?: string | null;
  xenditSessionId?: string | null;
  xenditPaymentId?: string | null;
  xenditPaymentRequestId?: string | null;
  checkoutUrl?: string | null;
  expiresAt?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface StorageSummary {
  usedBytes: number;
  quotaBytes: number;
  availableBytes: number;
  percentUsed: number;
  planCode: SubscriptionPlanCode;
  planName: string;
}

export interface VaultDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  uploadDate: string;
  lastAccessedDate?: string;
  isStarred?: boolean;
  encryptionMethod: 'AES-256-GCM';
  checksumSHA256: string;
  issuingAuthority: string;
  academicYear?: string;
  status: 'Encrypted' | 'Archived';
  description?: string;
  previewUrl?: string;
}

export type UserRole = 'student' | 'admin';

export type ActivityAction = 
  | 'USER_REGISTER'
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'LOGIN_FAILED'
  | 'PROFILE_UPDATE'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'DOCUMENT_UPLOAD'
  | 'DOCUMENT_DOWNLOAD'
  | 'DOCUMENT_DECRYPT'
  | 'DOCUMENT_DELETE'
  | 'DOCUMENT_PREVIEW'
  | 'PAYMENT_INITIATED'
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_FAILED'
  | 'SUBSCRIPTION_UPGRADE'
  | 'ADMIN_PLAN_UPDATE'
  | 'ADMIN_USER_DELETE'
  | 'ADMIN_UNAUTHORIZED_ACCESS'
  | 'ADMIN_DB_BACKUP'
  | 'ADMIN_DB_RESTORE';

export interface ActivityLog {
  id: string;
  timestamp: string; // ISO string
  action: ActivityAction;
  details: string;
  documentTitle?: string;
  category?: DocumentCategory;
  ipAddress: string;
  clientDevice: string;
  status: 'SUCCESS' | 'FLAGGED';
}

export interface StudentUser {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  role?: UserRole;
  degreeProgram: string;
  academicYear: string;
  storageQuotaBytes: number; // e.g. 500 MB (524,288,000), 2 GB, or 5 GB
  planCode?: SubscriptionPlanCode;
  avatarInitials: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  totalStudents: number;
  totalAdmins: number;
  totalDocuments: number;
  totalStorageUsedBytes: number;
  totalStorageQuotaBytes: number;
  totalPaidTransactions: number;
  totalPaidRevenueCentavos: number;
  flaggedEventsCount: number;
  planBreakdown: {
    free: number;
    standard: number;
    pro: number;
  };
}

export interface AdminUserSummary {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  role: UserRole;
  degreeProgram: string;
  academicYear: string;
  planCode: SubscriptionPlanCode;
  storageQuotaBytes: number;
  usedBytes: number;
  documentCount: number;
  avatarInitials: string;
  createdAt?: string | null;
}

export interface AdminActivityLogItem extends ActivityLog {
  userId: string;
  userEmail?: string;
  userFullName?: string;
  userStudentId?: string;
}

export interface AdminTransactionItem extends PaymentTransaction {
  userId: string;
  userEmail?: string;
  userFullName?: string;
  userStudentId?: string;
}

export interface AdminRestoreResult {
  detail: string;
  restoredAt: string;
  counts: {
    subscriptionPlans: number;
    users: number;
    userSubscriptions: number;
    vaultDocuments: number;
    paymentTransactions: number;
    activityLogs: number;
    passwordResetTokens: number;
  };
}

export interface CryptoDetails {
  id: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  encryptionMethod: string;
  keySize: string;
  checksumSHA256: string;
  ivHex: string;
  ivBase64: string;
  tagHex: string;
  tagBase64: string;
  ciphertextHexSample: string;
  ciphertextTotalBytes: number;
  isIntegrityVerified: boolean;
}

export interface DatabaseRecords {
  users: Array<{
    id: string;
    studentId: string;
    fullName: string;
    email: string;
    degreeProgram: string;
    academicYear: string;
    storageQuotaBytes: number;
    avatarInitials: string;
  }>;
  documents: Array<{
    id: string;
    ownerId: string;
    title: string;
    category: string;
    fileName: string;
    fileSizeBytes: number;
    fileType: string;
    encryptionMethod: string;
    checksumSHA256: string;
    ivHex: string;
    tagHex: string;
    ciphertextSample: string;
    uploadedAt: string;
  }>;
  activityLogs: Array<{
    id: string;
    userId: string;
    action: string;
    details: string;
    documentTitle?: string;
    ipAddress: string;
    clientDevice: string;
    timestamp: string;
    status: string;
  }>;
}
