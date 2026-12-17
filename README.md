# VaultHub - Student Document Vault System

## 1. Project Overview

### Description
**VaultHub - Student Document Vault System** is a web-based application designed to provide students with a secure and centralized platform for storing, organizing, and retrieving academic documents such as certificates, transcripts, resumes, identification cards, and clearances. The system applies information security principles through secure authentication, password hashing, activity logging, and file encryption to protect sensitive information from unauthorized access. In addition, the system incorporates a subscription-based storage upgrade feature using Xendit's Test Mode environment (Payment Sessions API) to demonstrate real-world digital payment transactions and secure payment processing within a web application.

### Problem Statement
Many students store important academic documents across multiple platforms such as personal devices, USB flash drives, messaging applications, and cloud storage services. This fragmented approach often leads to difficulties in organizing and retrieving files, increases the risk of document loss due to device failure or accidental deletion, and exposes sensitive information to unauthorized access when proper security measures are not implemented. Furthermore, students and aspiring developers have limited opportunities to understand how modern web applications implement authentication, encryption, password protection, and secure payment transactions in practical scenarios.

### Proposed Solution
The proposed solution is the development of VaultHub, a secure web-based document repository that allows students to upload, organize, and manage academic documents in a centralized environment protected by authentication, password hashing, activity logging, and file encryption mechanisms. The system also provides subscription-based storage upgrades through Xendit's Test Mode environment, enabling users to experience a realistic payment workflow while demonstrating secure transaction processing and automated storage allocation within a controlled academic setting.

### Objectives
* **General Objective:**
  To develop a secure Student Document Vault System that demonstrates the implementation of authentication, password hashing, activity logging, encrypted document management, and payment-based storage subscriptions.
* **Specific Objectives:**
  1. To implement secure authentication, password hashing, and activity logging mechanisms to protect user accounts and monitor system access.
  2. To develop an encrypted document management system that allows authorized users to securely upload, organize, and retrieve academic documents.
  3. To integrate a simulated payment and subscription feature that demonstrates secure transaction processing and automated storage upgrades.

---

## 2. Scope & Limitations of the Study

### Scope of the Study
The study covers the development of a web-based Student Document Vault System that allows students to register and manage user accounts, securely upload and organize academic documents, retrieve authorized files, monitor storage usage, and manage subscriptions. The system includes secure authentication, password hashing, activity logging, file encryption and decryption, document categorization, storage management, and a subscription module integrated with Xendit's Test Mode Payment Sessions API for payment simulation. Administrative functions are limited to user monitoring, activity log viewing, and storage oversight necessary for system management.

### Limitations of the Study
The system is intended solely for academic and demonstration purposes and does not aim to replace commercial cloud storage platforms or enterprise document management solutions. The payment module utilizes Xendit's Test Mode environment and does not process actual financial transactions. The system is limited to student users, academic document storage, predefined subscription plans, and simulated storage quotas. Advanced features such as document sharing, collaboration, government document verification, multi-organization support, and enterprise-grade security compliance are outside the scope of the study.

---

## 3. System Requirements & Specifications (from Project Specification)

### Functional Requirements
| Name | Description |
| :--- | :--- |
| **User Registration** | The system shall allow users to create an account using required registration information. |
| **User Authentication** | The system shall authenticate users before granting access to protected resources. |
| **Password Hashing** | The system shall securely hash user passwords before storing them in the database. |
| **User Login and Logout** | The system shall allow users to securely log in and log out of their accounts. |
| **Activity Logging** | The system shall record login, logout, upload, download, and subscription activities for auditing purposes. |
| **Document Upload** | The system shall allow users to upload academic documents. |
| **File Encryption** | The system shall encrypt uploaded files before storing them in the server. |
| **Document Categorization** | The system shall allow users to organize documents into predefined categories. |
| **Document Retrieval** | The system shall allow authorized users to retrieve stored documents. |
| **File Decryption** | The system shall decrypt files during authorized retrieval or download. |
| **Document Deletion** | The system shall allow users to delete documents they own. |
| **Storage Monitoring** | The system shall display current storage consumption and available storage capacity. |
| **Subscription Plan Selection** | The system shall display available storage subscription plans. |
| **Payment Processing** | The system shall process subscription payments through Xendit Test Mode (Payment Sessions API). |
| **Transaction Recording** | The system shall record payment transaction details and statuses. |
| **Storage Upgrade** | The system shall automatically update user storage capacity after successful payment confirmation. |

### Non-Functional Requirements
| Name | Description |
| :--- | :--- |
| **Security** | The system shall implement secure authentication, password hashing, file encryption, and access control mechanisms. |
| **Performance** | The system shall respond to user requests within an acceptable time under normal operating conditions. |
| **Reliability** | The system shall maintain document availability and preserve stored data integrity. |
| **Usability** | The system shall provide a user-friendly interface that enables easy navigation and document management. |
| **Maintainability** | The system shall utilize a modular architecture to support future enhancements and maintenance. |

### Planned Technology Stack
| Technology | Description |
| :--- | :--- |
| **React** | Frontend JavaScript library used to build an interactive and responsive user interface. |
| **Vite** | Frontend build tool used to improve development speed and application performance. |
| **Django** | Backend web framework responsible for business logic, API development, and security implementation. |
| **MySQL** | Relational database management system used for storing user, document, and transaction data. |
| **Argon2** | Password hashing algorithm used to securely protect user credentials. |
| **AES-256 Encryption** | Symmetric encryption algorithm used to encrypt uploaded documents before storage. |
| **Xendit API** | Official Payment Sessions API (`PAYMENT_LINK` mode, Test Mode) used to process realistic digital payment transactions and hosted checkout. |
| **Git & GitHub** | Version control and repository management tools used for collaborative development. |

---

## 4. Planned Development Phases & Activities (from Project Specification)
 
| Phase | Activity |
| :--- | :--- |
| **Phase 1: Security and Document Management Implementation** | This phase focuses on the planning, design, and development of the core system functionalities. It includes frontend and backend development, database integration, user authentication, password hashing, activity logging, document management, and file encryption and decryption. The phase concludes with security testing and a prototype demonstration of the system's core features. |
| **Phase 2: Payment Simulation and System Enhancement** | This phase focuses on enhancing the system through the implementation of subscription-based storage management and payment integration. It includes user interface improvements, Xendit Test Mode Payment Sessions integration, transaction management, automated storage upgrades, and final system testing. The phase concludes with the final system demonstration and evaluation. |

### Detailed Phase Narrative
* **Phase 1:** Focuses on the design, development, and implementation of the core system functionalities related to document management and security. Activities include requirements gathering, user interface prototyping, frontend development using React, backend API development, and relational database integration. During this phase, the system's primary security mechanisms are implemented, including user authentication, password hashing, activity logging, file upload management, and AES-256 file encryption and decryption. The phase concludes with integration testing and a prototype demonstration showcasing secure user registration, login, document storage, encrypted file handling, and audit logging capabilities.
* **Phase 2:** Focuses on enhancing the system through the addition of subscription-based storage management and payment features. The frontend interface supports storage plan selection, subscription monitoring, and transaction history viewing. Backend services manage subscription records, storage allocation, transaction processing, and communication with the official Xendit Payment Sessions API (`POST /sessions`, `GET /sessions/:id`, and `x-callback-token` webhooks). The system demonstrates realistic hosted checkout payment workflows in Xendit Test Mode without processing actual financial payments.

---

## 5. Current Implementation vs. Planned Implementation

The following matrix summarizes the current full-stack implementation against the project specification:

| Component / Module | Planned Specification | Current Implementation Status |
| :--- | :--- | :--- |
| **Frontend Framework & Tooling** | React + Vite | **Implemented:** Built using React 19, TypeScript, Vite 8, and Tailwind CSS v4. |
| **UI/UX Architecture** | Centralized, user-friendly student dashboard | **Implemented:** Full-height 60%/40% split Login & Sign Up page with password visibility toggles, responsive student dashboard with document folders, search/sort/filter, scrollable Upload modal with Issuing Institution & Academic Year suggestions (+ "Others" custom entry), storage overview, activity audit trail, profile settings, and subscription billing view. |
| **Document Categorization** | 5 Categories: Transcripts, Certificates, Resumes, Identification Cards, Clearances | **Implemented:** All 5 predefined categories are enforced server-side and supported across upload, filtering, and storage analytics. |
| **Document Upload & Retrieval** | Authorized upload, preview, download, and deletion | **Implemented:** Server-validated uploads (MIME/extension allowlist, 25 MB per file, strict storage quota enforcement), in-browser PDF/image preview, decrypted download, and ownership-verified deletion. |
| **Storage Monitoring** | Track consumption and available capacity | **Implemented:** Storage summary API (`/api/storage/summary/`), interactive storage gauge, category breakdown, and largest-files list. |
| **Activity Logging** | Record logins, logouts, uploads, downloads, and subscription activities | **Implemented:** Persistent PostgreSQL audit trail (`activity_logs`) recording registration, login, failed login (`FLAGGED`), logout, password reset requests/completions, profile updates, uploads, previews, downloads, deletions, payments, and storage upgrades with CSV export. |
| **Backend Framework** | Planned: Django REST Framework | **Implemented (Express + TypeScript):** Unified Node.js Express API (`server.ts`) with `trust proxy`, `httpOnly` session cookies (24h TTL), CSRF validation, login/reset rate limiting, and `/api/health` monitoring endpoint. |
| **Database** | Planned: MySQL | **Implemented (PostgreSQL + Drizzle ORM — Neon Cloud & Local):** 7-table relational schema (`users`, `vault_documents`, `activity_logs`, `subscription_plans`, `user_subscriptions`, `payment_transactions`, `password_reset_tokens`) supporting both cloud `DATABASE_URL` (with SSL) and local PostgreSQL credentials. |
| **Password Hashing & Account Security** | Planned: Argon2 | **Implemented (PBKDF2-HMAC-SHA256, 600,000 iterations):** Unique 128-bit random salt per user, OWASP-compliant 600,000 iterations, constant-time comparison (`crypto.timingSafeEqual`), automatic transparent upgrade for legacy 100,000-iteration hashes, and **server-verified password confirmation required for account deletion** (`DELETE /api/auth/me/`). |
| **Forgot Password & Email Recovery** | Secure account recovery | **Implemented (Resend HTTPS API + SHA-256 Tokens):** Rate-limited anti-enumeration reset flow (`POST /api/auth/forgot-password/` & `POST /api/auth/reset-password/`), 32-byte random tokens stored only as SHA-256 hashes (15-minute expiry, atomic single-use consumption), active session revocation, Password Updated confirmation UI, and live email delivery via **Resend** (with local terminal fallback in dev). |
| **File Encryption & Decryption** | AES-256 symmetric encryption before server storage | **Implemented (AES-256-GCM + SHA-256):** Genuine server-side authenticated encryption with unique 96-bit IV and 128-bit GMAC tag per upload, plus SHA-256 plaintext verification on every decryption/download. |
| **Payment & Subscription** | Third-party sandbox payment gateway for simulated upgrades | **Implemented (Official Xendit Payment Sessions API — Test Mode):** 3 predefined tiers (Free 500 MB — ₱0, Standard 2 GB — ₱99, Pro 5 GB — ₱199), Xendit `POST /sessions` (`PAYMENT_LINK` mode) hosted checkout displaying all eligible account payment channels, dual server-side verification (`x-callback-token` webhook `POST /api/payments/webhook/` + live `GET /sessions/:id` verification `POST /api/payments/verify/`), transaction history, and idempotent automated storage upgrades. |
| **Role-Based Access Control (Admin Portal)** | Administrative oversight for users, logs, and storage | **Implemented (RBAC + Least-Privilege Admin Portal):** `users.role` (`student` \| `admin`), `adminMiddleware` returning `403 Forbidden` + `FLAGGED` audit logs for non-admin access, startup admin provisioning via `ADMIN_EMAIL`/`ADMIN_PASSWORD` (public registration always forces `student`), and a dedicated dark-themed **Administrator Portal** (*System Overview*, *Users & Storage*, *Security Audit Logs*, *Payment Oversight*, and *Backup & Restore*). Admins **cannot** view or decrypt student files. |
| **Encrypted Database Backup & Restore** | Business continuity & disaster recovery (Availability) | **Implemented (AES-256-GCM `.vhbackup` + Atomic Restore):** Admin-only `GET /api/admin/backup/` exports all 7 PostgreSQL tables wrapped in AES-256-GCM + SHA-256 checksum; `POST /api/admin/restore/` verifies the Admin's current password, GCM authentication tag, and SHA-256 checksum before atomically restoring all tables inside a PostgreSQL transaction and resetting ID sequences. |
| **Cloud Hosting & Testing** | Production-ready deployment & verification | **Implemented (Render + Neon + 19 Unit Tests):** Deployed live on **Render** with **Neon** serverless PostgreSQL, **Resend** HTTPS email delivery, and **Xendit** live webhooks (no ngrok required in production), verified by **19 automated unit tests** (`npm test`). |

---

## 6. External Services & Platforms Reference (Instructor Q&A Guide)

VaultHub integrates five industry-standard cloud/developer services. Use this reference to explain **what each platform does** and **why VaultHub uses it**:

| Service | What It Is | Role in VaultHub | Needed in Production (Render)? | Needed Locally (`localhost`)? |
| :--- | :--- | :--- | :--- | :--- |
| **Render** | Cloud Platform-as-a-Service (PaaS) for hosting persistent Node.js web servers. | Hosts VaultHub's unified Express backend + built React frontend over permanent HTTPS (`https://vaulthub-dc83.onrender.com`), supports 25 MB uploads, and auto-deploys from GitHub `main`. | **Yes** (primary live host) | No |
| **Neon** | Serverless Cloud PostgreSQL database provider. | Stores all 7 relational tables (`users`, `vault_documents`, `activity_logs`, `subscription_plans`, `user_subscriptions`, `payment_transactions`, `password_reset_tokens`) over SSL (`DATABASE_URL`), including encrypted AES-256-GCM document payloads. | **Yes** (cloud database) | Optional (can use Neon or local PostgreSQL) |
| **Xendit** | Southeast Asian payment gateway (used in **Test Mode**). | Generates hosted checkout sessions (`PAYMENT_LINK` mode) for Standard (₱99 / 2 GB) and Pro (₱199 / 5 GB) plans and sends authenticated `payment_session.completed` webhooks (`x-callback-token`) to automatically upgrade storage quotas without using real money. | **Yes** (Test Mode payments) | Yes (for payment testing) |
| **Resend** | Developer transactional email API over HTTPS (port 443). | Sends real single-use password reset emails (`POST https://api.resend.com/emails`) for the **Forgotten password?** flow. Chosen specifically because Render's Free Tier blocks outbound SMTP ports (`25`, `465`, `587`), whereas Resend works reliably over standard HTTPS. | **Yes** (live reset emails) | Optional (prints reset link to terminal if unset) |
| **ngrok** | Secure local tunneling tool that exposes `http://localhost:3000` to a temporary public HTTPS URL. | Used **only during local development** so Xendit's cloud servers could deliver webhook callbacks to a laptop before deploying to Render. **Not needed once deployed on Render**, since Render already provides a permanent HTTPS URL. | **No** (replaced by Render HTTPS) | Only when testing Xendit webhooks locally |

---

## 7. Codebase Integration Map (Where to Find Every Feature)

Use this quick map during live code walkthroughs or technical defense to jump straight to the exact file and function:

| Integration / Security Feature | Primary Source File(s) | Key Functions / Routes / Config |
| :--- | :--- | :--- |
| **Neon / PostgreSQL Connection & Schema** | [`src/db/index.ts`](./src/db/index.ts), [`src/db/schema.ts`](./src/db/schema.ts), [`src/db/repo.ts`](./src/db/repo.ts), [`src/db/drizzle.config.ts`](./src/db/drizzle.config.ts), [`src/db/seed.ts`](./src/db/seed.ts) | `isCloudSqlConfigured()`, `createPool()` (auto-detects `DATABASE_URL` + SSL or local `SQL_*`), Drizzle schema for all 7 tables, `dbRepo.*`, `ensureSubscriptionPlansSeeded()` |
| **Render Production Setup** | [`server.ts`](./server.ts), [`package.json`](./package.json) | `app.set('trust proxy', 1)`, `GET /api/health`, static `dist/` serving when `NODE_ENV=production`, `"build"`, `"db:push"`, `"start"` scripts |
| **Xendit Payment Gateway** | [`src/services/xendit.ts`](./src/services/xendit.ts), [`server.ts`](./server.ts), [`src/api/subscriptions.ts`](./src/api/subscriptions.ts), [`src/components/SubscriptionView.tsx`](./src/components/SubscriptionView.tsx) | `createXenditPaymentSession()`, `retrieveXenditPaymentSession()`, `verifyXenditWebhookToken()`, `validateXenditPaymentSession()`, `POST /api/payments/checkout/`, `POST /api/payments/verify/`, `POST /api/payments/webhook/` |
| **Resend Email Delivery (Forgot Password)** | [`src/services/mailer.ts`](./src/services/mailer.ts), [`server.ts`](./server.ts), [`src/components/AuthPage.tsx`](./src/components/AuthPage.tsx), [`src/App.tsx`](./src/App.tsx) | `isResendConfigured()`, `sendPasswordResetEmail()` (`POST https://api.resend.com/emails`), `POST /api/auth/forgot-password/`, `POST /api/auth/reset-password/`, `?reset_token=` handling & Password Updated confirmation UI |
| **ngrok Local Tunnel Support** | [`vite.config.ts`](./vite.config.ts), [`server.ts`](./server.ts) | `server.allowedHosts` (allows `.ngrok-free.dev`, `.ngrok-free.app`, `.ngrok.io`, and `APP_BASE_URL` host), `getAppBaseUrl(req)` |
| **AES-256-GCM Encryption & SHA-256** | [`src/utils/crypto.ts`](./src/utils/crypto.ts), [`server.ts`](./server.ts), [`tests/aes-gcm-tamper.test.ts`](./tests/aes-gcm-tamper.test.ts) | `encryptDocument()`, `decryptDocument()`, `computeSha256()`, `POST /api/documents/`, `GET /api/documents/:id/download/`, `GET /api/documents/:id/crypto-details/` |
| **PBKDF2-600k Hashing & Account Deletion** | [`src/utils/crypto.ts`](./src/utils/crypto.ts), [`server.ts`](./server.ts), [`src/components/ProfileView.tsx`](./src/components/ProfileView.tsx), [`src/api/auth.ts`](./src/api/auth.ts) | `hashPassword()`, `verifyPassword()`, `needsPasswordRehash()`, `DELETE /api/auth/me/` (server-side password check before cascade deletion) |
| **RBAC Admin Portal & Encrypted Backup/Restore** | [`server.ts`](./server.ts), [`src/db/repo.ts`](./src/db/repo.ts), [`src/api/admin.ts`](./src/api/admin.ts), [`src/components/AdminDashboardView.tsx`](./src/components/AdminDashboardView.tsx), [`src/components/Sidebar.tsx`](./src/components/Sidebar.tsx) | `adminMiddleware`, `ensureAdminAccountProvisioned()`, `GET /api/admin/overview/`, `GET /api/admin/users/`, `PATCH /api/admin/users/:id/plan/`, `DELETE /api/admin/users/:id/`, `GET /api/admin/activity/`, `GET /api/admin/transactions/`, `GET /api/admin/backup/`, `POST /api/admin/restore/` |
| **Automated Security & Payment Tests** | [`tests/aes-gcm-tamper.test.ts`](./tests/aes-gcm-tamper.test.ts), [`tests/security-and-xendit.test.ts`](./tests/security-and-xendit.test.ts) | **19 automated tests** covering AES-256-GCM tampering, PBKDF2-600k, reset token hashing/expiry, RBAC access control, encrypted `.vhbackup` tamper rejection, subscription plans, and all 10 Xendit payment security scenarios |

---

## 8. How to Run the Application & Guides

For complete step-by-step instructions, see:
* 👉 **[Complete Setup & Deployment Guide (SETUP_GUIDE.md)](./SETUP_GUIDE.md)** — Covers both **Cloud Deployment (Render + Neon + Resend + Xendit)** and **Local Windows Setup (`localhost` + PostgreSQL + optional ngrok)**.
* 👉 **[Manual Testing & Defense Guide (MANUAL_TESTING_GUIDE.md)](./MANUAL_TESTING_GUIDE.md)** — Presentation guide detailing PBKDF2-HMAC-SHA256 (600,000 iterations), AES-256-GCM encryption/decryption, Neon/pgAdmin inspection, Xendit payment testing, Forgot Password (Resend), and Password-Protected Account Deletion.

### Quick Launch (Local Development)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Push schema to PostgreSQL (Neon or local):
   ```bash
   npm run db:push
   ```
3. Start the local full-stack development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to `http://localhost:3000`.

### Verification Commands
```bash
npm run lint   # TypeScript type-checking (0 errors)
npm test       # Runs all 17 security & Xendit unit tests
npm run build  # Builds production frontend assets into dist/
```

