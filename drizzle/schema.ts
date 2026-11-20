import { pgTable, unique, serial, text, integer, timestamp, foreignKey, boolean } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const users = pgTable("users", {
	id: serial().primaryKey().notNull(),
	uid: text().notNull(),
	studentId: text("student_id").notNull(),
	fullName: text("full_name").notNull(),
	email: text().notNull(),	
	passwordHash: text("password_hash").default('').notNull(),
	passwordSalt: text("password_salt").default('').notNull(),
	degreeProgram: text("degree_program").notNull(),
	academicYear: text("academic_year").notNull(),
	storageQuotaBytes: integer("storage_quota_bytes").default(524288000).notNull(),
	avatarInitials: text("avatar_initials").default('ST').notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow(),
}, (table) => [
    unique("users_uid_unique").on(table.uid),
    unique("users_student_id_unique").on(table.studentId),
    unique("users_email_unique").on(table.email),
]);

export const activityLogs = pgTable("activity_logs", {
	id: text().primaryKey().notNull(),
	userId: integer("user_id"),
	timestamp: text().notNull(),
	action: text().notNull(),
	details: text().notNull(),
	documentTitle: text("document_title"),
	category: text(),
	ipAddress: text("ip_address").notNull(),
	clientDevice: text("client_device").notNull(),
	status: text().default('SUCCESS').notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "activity_logs_user_id_users_id_fk"
		}).onDelete("cascade"),
]);

export const vaultDocuments = pgTable("vault_documents", {
	id: text().primaryKey().notNull(),
	userId: integer("user_id").notNull(),
	title: text().notNull(),
	category: text().notNull(),
	fileName: text("file_name").notNull(),
	fileSizeBytes: integer("file_size_bytes").notNull(),
	fileType: text("file_type").notNull(),
	uploadDate: text("upload_date").notNull(),
	lastAccessedDate: text("last_accessed_date"),
	isStarred: boolean("is_starred").default(false),
	encryptionMethod: text("encryption_method").default('AES-256-GCM').notNull(),
	checksumSha256: text("checksum_sha256").notNull(),
	issuingAuthority: text("issuing_authority").notNull(),
	academicYear: text("academic_year"),
	status: text().default('Encrypted').notNull(),
	description: text(),
	previewUrl: text("preview_url"),
	ciphertextBase64: text("ciphertext_base64").notNull(),
	encryptionIvHex: text("encryption_iv_hex").notNull(),
	encryptionTagHex: text("encryption_tag_hex").notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "vault_documents_user_id_users_id_fk"
		}).onDelete("cascade"),
]);
