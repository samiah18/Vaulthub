-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"student_id" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text DEFAULT '' NOT NULL,
	"password_salt" text DEFAULT '' NOT NULL,
	"degree_program" text NOT NULL,
	"academic_year" text NOT NULL,
	"storage_quota_bytes" integer DEFAULT 524288000 NOT NULL,
	"avatar_initials" text DEFAULT 'ST' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "users_uid_unique" UNIQUE("uid"),
	CONSTRAINT "users_student_id_unique" UNIQUE("student_id")
);
--> statement-breakpoint
CREATE TABLE "activity_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer,
	"timestamp" text NOT NULL,
	"action" text NOT NULL,
	"details" text NOT NULL,
	"document_title" text,
	"category" text,
	"ip_address" text NOT NULL,
	"client_device" text NOT NULL,
	"status" text DEFAULT 'SUCCESS' NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "vault_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"file_name" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"file_type" text NOT NULL,
	"upload_date" text NOT NULL,
	"last_accessed_date" text,
	"is_starred" boolean DEFAULT false,
	"encryption_method" text DEFAULT 'AES-256-GCM' NOT NULL,
	"checksum_sha256" text NOT NULL,
	"issuing_authority" text NOT NULL,
	"academic_year" text,
	"status" text DEFAULT 'Encrypted' NOT NULL,
	"description" text,
	"preview_url" text,
	"text_content" text,
	"ciphertext_base64" text NOT NULL,
	"encryption_iv_hex" text NOT NULL,
	"encryption_tag_hex" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_documents" ADD CONSTRAINT "vault_documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
*/