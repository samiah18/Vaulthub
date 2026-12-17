# VaultHub — Cryptographic Security, Cloud Deployment & Manual Testing Guide
**Project Name:** VaultHub (Academic Student Cryptographic Document Storage)  
**Target Environment:** React 19 + TypeScript + Node.js Express + PostgreSQL (Neon Cloud & Local pgAdmin 4) + Render + Resend + Xendit  
**Security Standards:** NIST SP 800-38D (AES-256-GCM), FIPS 180-4 (SHA-256), OWASP / NIST SP 800-132 (PBKDF2-HMAC-SHA256, 600,000 iterations)  
**Document Purpose:** Presentation, Instructor Evaluation, and Technical Defense Guide  

---

## Prerequisites & Initial Setup

> [!IMPORTANT]
> **First Time Setting Up or Running on a New Laptop / Fresh Unzip?**  
> If you or a team member downloaded VaultHub as a `.zip` file or are running it on a newly prepared machine, **please complete the setup steps in [SETUP_GUIDE.md](./SETUP_GUIDE.md) first!**  
> It guides you through installing Node.js, PostgreSQL, and pgAdmin 4, configuring `.env` (including Xendit Test Mode API keys), running database migrations (`npx drizzle-kit push --config=src/db/drizzle.config.ts`), and seeding the subscription plans (`npm run db:seed`). Once that is done, return here for testing and defense procedures.

---

## 1. How to Run & Access the Website

### Option A: Live Cloud Deployment (Render + Neon + Resend + Xendit)
1. Open your deployed Render URL (e.g., `https://vaulthub-dc83.onrender.com`).
   *(Note: Render's Free Tier sleeps after 15 minutes of inactivity; allow ~30–50 seconds for the first wake-up before a live demo.)*
2. Click **Create new account** to register a fresh student account (clean-slate database — no hardcoded demo accounts).
3. Verify `/api/health` returns `{"status":"ok","database":"postgresql",...}`.

### Option B: Local Development (`http://localhost:3000`)
1. Open your terminal in the project directory and run:
   ```bash
   npm run dev
   ```
2. Open **[http://localhost:3000](http://localhost:3000)** and click **Create new account** to register a student profile.
3. *(Optional for local Xendit webhook testing)* Run `ngrok http 3000` in a second terminal and set `APP_BASE_URL` in `.env` to the ngrok HTTPS URL.

---

## 2. How to View Stored Data (Neon Cloud Console or pgAdmin 4)

All 7 tables (`users`, `vault_documents`, `activity_logs`, `subscription_plans`, `user_subscriptions`, `payment_transactions`, `password_reset_tokens`) are stored in PostgreSQL:
- **In Cloud (Render deployment):** Open **[console.neon.tech](https://console.neon.tech)** → select your `vaulthub` project → click **Tables** (visual browser) or **SQL Editor** (custom SQL queries).
- **Locally (Windows PostgreSQL):** Use **pgAdmin 4** below.

### Method A: Using the Table Data Viewer (Point-and-Click)
1. Open **pgAdmin 4** and connect to your local PostgreSQL server.
2. In the left browser tree, expand:
   `Servers` $\to$ `PostgreSQL` $\to$ `Databases` $\to$ **`vaulthub_database`** $\to$ `Schemas` $\to$ `public` $\to$ **`Tables`**.
3. You will see three core tables:
   * **`users`** — Student profiles, salted PBKDF2 password hashes, and storage quotas.
   * **`vault_documents`** — Encrypted document payloads, 96-bit IVs, 128-bit MAC tags, and SHA-256 checksums.
   * **`activity_logs`** — Tamper-evident security audit trail of all logins, uploads, and downloads.
4. **Right-click** any table (e.g. `vault_documents`) $\to$ hover over **View/Edit Data** $\to$ click **All Rows** (or *First 100 Rows*).
5. The data grid will display all stored records and cryptographic vectors.

### Method B: Using the pgAdmin Query Tool (SQL Execution)
1. In the left browser tree, click on **`vaulthub_database`**.
2. Click **Tools** in the top menu bar $\to$ select **Query Tool** (or click the database icon with a lightning bolt).
3. Copy, paste, and run any of the following queries by pressing **`F5`** (or clicking the **Execute/Play** button):

```sql
-- 1. Inspect Student Accounts & Salted PBKDF2 Password Hashes
SELECT id, student_id, full_name, email, password_hash, password_salt, degree_program 
FROM users;

-- 2. Inspect Encrypted Files, Nonces (IV), MAC Tags, and Base64 Ciphertext
SELECT id, title, category, file_size_bytes, checksum_sha256, encryption_iv_hex, encryption_tag_hex, substring(ciphertext_base64 from 1 for 40) || '...' AS ciphertext_preview 
FROM vault_documents;

-- 3. Inspect Security Audit Trail
SELECT id, timestamp, action, details, ip_address, client_device, status 
FROM activity_logs 
ORDER BY created_at DESC;
```

---

## 3. Terminal Commands to Inspect Data Directly

If you prefer using the terminal during presentations or defenses, VaultHub includes built-in CLI commands in `package.json`:

| Objective | Command | What It Displays |
| :--- | :--- | :--- |
| **Inspect Stored Student Accounts** | `npm run db:users` | Formatted table of student IDs, names, emails, 64-char PBKDF2 password hashes, and unique 128-bit salts. |
| **Inspect Encrypted Documents** | `npm run db:documents` | Formatted table of document IDs, titles, file sizes, SHA-256 fingerprints, 12-byte IV nonces, 16-byte MAC tags, and ciphertext. |
| **Run Any Custom SQL Query** | `npm run db:query "SELECT id, title, encryption_iv_hex FROM vault_documents;"` | Executes any arbitrary SQL `SELECT` statement directly against local PostgreSQL and prints a clean console table. |
| **Re-seed Initial Test Data** | `npm run db:seed` | Populates or resets default demo accounts, sample encrypted documents, and activity logs into PostgreSQL. |

---

## 4. What the Stored Cryptographic Fields Mean

### A. In Table `users`:
* **`password_hash`**: A versioned digest (`pbkdf2_sha256$600000$<64-hex>`) derived using **PBKDF2-HMAC-SHA256** with **600,000 iterations** (OWASP standard). Plaintext passwords are never stored in the database. Legacy 100,000-iteration hashes are verified and transparently upgraded on login.
* **`password_salt`**: A 32-character hexadecimal string representing a **128-bit cryptographically random salt** generated uniquely for each student. This prevents rainbow table lookups and precomputed dictionary attacks.
* **`storage_quota_bytes` & `plan_code`**: Tracks the student's current storage tier (`free` = 500 MB, `standard` = 2 GB, `pro` = 5 GB) using PostgreSQL `bigint`.

### B. In Table `vault_documents`:
* **`ciphertext_base64`**: The raw binary file bytes encrypted using **AES-256-GCM**. Without the symmetric key, this data is mathematically indistinguishable from random noise.
* **`encryption_iv_hex`**: The 24-character hexadecimal representation of the **12-byte (96-bit) Initialization Vector (Nonce)**. A unique IV is generated for every single upload to guarantee that identical files never yield identical ciphertext.
* **`encryption_tag_hex`**: The 32-character hexadecimal representation of the **16-byte (128-bit) Galois Authentication Tag (MAC)**. Generated during GCM encryption, it provides tamper-evident integrity.
* **`checksum_sha256`**: A 64-character hexadecimal digest representing the **SHA-256 cryptographic fingerprint** computed over the plaintext file *before* encryption.

---

## 5. Code Implementation: Encryption, Decryption, and Hashing

### 1. Document Encryption (AES-256-GCM)

* **Source File:** [`src/utils/crypto.ts`](./src/utils/crypto.ts)
* **Function:** `encryptDocument(plaintext: Buffer): EncryptedPayload`
* **Calling Location:** [`server.ts`](./server.ts) in `POST /api/documents/`

```typescript
// src/utils/crypto.ts (Lines 38 to 54)
export function encryptDocument(plaintext: Buffer): EncryptedPayload {
  // Line 40: 12-byte (96-bit) cryptographically random nonce recommended for GCM
  const iv = crypto.randomBytes(12);

  // Line 41: Initialize AES-256-GCM cipher with symmetric master key and unique nonce
  const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);

  // Line 43: Encrypt the plaintext file stream into binary ciphertext
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  // Line 44: Extract 16-byte (128-bit) Galois MAC authentication tag
  const tag = cipher.getAuthTag();

  // Line 45: Compute SHA-256 hash of plaintext for pre-encryption integrity proof
  const checksum = computeSha256(plaintext);

  return {
    ciphertextBase64: ciphertext.toString('base64'),
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    checksumSha256: checksum,
    fileSizeBytes: plaintext.length,
  };
}
```

#### Line-by-Line Logic Explanation:
1. **Line 40 (`const iv = crypto.randomBytes(12);`)**:
   Generates a 96-bit random vector using system cryptographic entropy. Under NIST SP 800-38D, GCM requires a 96-bit nonce. Reusing an IV with the same key destroys Galois counter integrity; generating a fresh random IV per file guarantees unique ciphertext.
2. **Line 41 (`const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);`)**:
   Instantiates the AES engine in Galois/Counter Mode with a 256-bit symmetric key (`MASTER_KEY`, derived via `crypto.scryptSync`). GCM combines CTR mode for confidentiality with Galois field multiplication for authentication.
3. **Line 43 (`Buffer.concat([cipher.update(plaintext), cipher.final()])`)**:
   Passes the raw file buffer into the AES cipher, XORing plaintext with successive AES-encrypted counter blocks to produce binary ciphertext.
4. **Line 44 (`const tag = cipher.getAuthTag();`)**:
   Extracts the 128-bit authentication tag computed by evaluating the GMAC polynomial across the ciphertext. Any modification to the ciphertext while stored in PostgreSQL will cause tag validation to fail upon decryption.
5. **Line 45 (`const checksum = computeSha256(plaintext);`)**:
   Computes the SHA-256 checksum of the original unencrypted file to serve as a secondary verification fingerprint.

---

### 2. Document Decryption & Tamper Verification (AES-256-GCM)

* **Source File:** [`src/utils/crypto.ts`](./src/utils/crypto.ts)
* **Function:** `decryptDocument(ciphertextInput, ivHex, tagHex): Buffer`
* **Calling Locations:**
  * [`server.ts`](./server.ts) in `GET /api/documents/:id/download/` (downloads and `?preview=true` inline previews)
  * [`server.ts`](./server.ts) in `GET /api/documents/:id/crypto-details/` (cryptographic inspector integrity verification)
  * [`tests/aes-gcm-tamper.test.ts`](./tests/aes-gcm-tamper.test.ts) (automated 1-bit ciphertext & auth-tag tamper tests via `npm test`)

```typescript
// src/utils/crypto.ts (Lines 56 to 73)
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

  // Line 68: Initialize AES-256-GCM decipher with master key and stored IV
  const decipher = crypto.createDecipheriv('aes-256-gcm', MASTER_KEY, iv);

  // Line 69: Enforce 128-bit MAC authentication tag verification
  decipher.setAuthTag(tag);

  // Line 72: Decrypt ciphertext and verify MAC integrity; throws error if tampered
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
```

#### Detailed Step-by-Step Explanation: How Decryption Works

VaultHub implements **Authenticated Encryption with Associated Data (AEAD)** adhering to **NIST SP 800-38D**. Decryption in VaultHub is not just reversing cipher bits; it is a strict **two-tier integrity verification pipeline**:

```
[Student Request: GET /api/documents/:id/download]
                    │
                    ▼
       1. Authorization Check (Verify User Ownership / Clearance)
                    │
                    ▼
       2. Retrieve Cryptographic Vectors from PostgreSQL (table: vault_documents)
          ├── ciphertext_base64  (AES-256-GCM encrypted payload)
          ├── encryption_iv_hex  (12-byte / 96-bit unique Nonce)
          ├── encryption_tag_hex (16-byte / 128-bit Galois MAC Authentication Tag)
          └── checksum_sha256    (Pre-encryption SHA-256 integrity fingerprint)
                    │
                    ▼
       3. Convert Vectors to Binary Buffers
          ├── ciphertext = Buffer.from(ciphertext_base64, 'base64')
          ├── iv         = Buffer.from(encryption_iv_hex, 'hex')
          └── tag        = Buffer.from(encryption_tag_hex, 'hex')
                    │
                    ▼
       4. Initialize AES-256-GCM Decipher (`crypto.createDecipheriv`)
          Uses the 256-bit symmetric MASTER_KEY derived via Scrypt and the stored 12-byte IV.
                    │
                    ▼
       5. Register Expected MAC Tag (`decipher.setAuthTag(tag)`)
          Tells the OpenSSL crypto engine the exact 128-bit authentication tag produced at encryption.
                    │
                    ▼
       6. Decrypt & Authenticate Blocks (`decipher.update` & `decipher.final`)
          ├── Counter mode decrypts ciphertext blocks.
          └── In `decipher.final()`, OpenSSL evaluates the Galois Field polynomial over all ciphertext.
              ├── TAG MATCHES? ──► Plaintext Buffer is produced.
              └── MISMATCH / CORRUPTED? ──► Throws immediate Error:
                                            "Unsupported state or unable to authenticate data"
                                            (ZERO PLAINTEXT LEAKAGE; process aborts immediately).
                    │
                    ▼
       7. Secondary SHA-256 Checksum Verification
          The server computes `computeSha256(plaintext)` and compares it to `checksum_sha256`.
          Asserts exact byte-for-byte fidelity with the student's original file.
                    │
                    ▼
       8. Audit Trail & Stream Delivery
          ├── Immutable audit event logged to `activity_logs` (`DOCUMENT_DOWNLOAD`).
          ├── Security headers attached (`X-Encryption-Method`, `X-Checksum-SHA256`).
          └── Clean original file stream delivered to the student browser.
```

#### Key Cryptographic Properties Explained:

1. **Why the 12-byte Nonce (`iv`) is Essential for Decryption:**
   AES in Galois/Counter Mode (GCM) encrypts successive counter blocks initialized with the IV. Because each document has its own unique 96-bit IV stored in PostgreSQL, the decipher engine initializes the exact counter sequence needed to reverse the encryption.
2. **How Tampering is Intercepted (Galois Authentication Tag):**
   The 16-byte authentication tag acts as a cryptographic checksum computed over the ciphertext using Galois Field arithmetic ($GF(2^{128})$). In `decipher.setAuthTag(tag)`, this tag is registered. When `decipher.final()` is called, Node.js computes the expected tag from the ciphertext:
   - If an attacker, rogue DBA, or malware flips even **1 single bit** in PostgreSQL's `ciphertext_base64` or `encryption_tag_hex`, the calculated tag will not match.
   - Node.js immediately throws an uncatchable cryptographic exception:
     `Error: Unsupported state or unable to authenticate data`
   - Decryption stops immediately. **No corrupted or decrypted bytes are ever returned to the caller**.
3. **Defense Against Bit-Flipping Attacks:**
   Traditional unauthenticated cipher modes (like standard CBC or CTR) are vulnerable to bit-flipping attacks where an attacker alters ciphertext to produce predictable changes in the decrypted plaintext. AES-256-GCM's authentication tag mathematically guarantees **ciphertext integrity and authenticity**.
4. **Secondary Layer: SHA-256 Checksum:**
   Even after GCM validation succeeds, `server.ts` computes `computeSha256(plaintext)` and verifies that it is identical to `checksumSha256` recorded when the student first uploaded the file. This provides defense-in-depth against any key confusion or unexpected storage errors.

---

### 3. Cryptographic Hashing

VaultHub utilizes two distinct hashing mechanisms:

#### Mechanism A: Document Integrity Fingerprinting (SHA-256)
* **Source File:** [`src/utils/crypto.ts`](file:///c:/software%20projects/VaultHub/src/utils/crypto.ts#L21-L24)
* **Function:** `computeSha256(data: Buffer | string): string`

```typescript
// src/utils/crypto.ts (Lines 21 to 24)
export function computeSha256(data: Buffer | string): string {
  const buf = typeof data === 'string' ? Buffer.from(data, 'utf-8') : data;
  return crypto.createHash('sha256').update(buf).digest('hex');
}
```

##### Logic Explanation:
Creates a SHA-256 cryptographic hash instance (FIPS 180-4 standard) and streams the input bytes into it, outputting a 64-character hexadecimal digest. SHA-256 provides strong collision resistance and an avalanche effect: changing even a single comma in a 50-page transcript changes ~50% of the output bits.

---

#### Mechanism B: Salted Password Hashing & Verification (PBKDF2-HMAC-SHA256, 600,000 Iterations)
* **Source File:** [`src/utils/crypto.ts`](./src/utils/crypto.ts)
* **Functions:** `hashPassword(password, saltHex?)`, `verifyPassword(password, storedHashHex, storedSaltHex)`, and `needsPasswordRehash(storedHash)`
* **Calling Locations:** [`server.ts`](./server.ts) in `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/reset-password/`, and `DELETE /api/auth/me/`

```typescript
// src/utils/crypto.ts — OWASP 2023+ PBKDF2-HMAC-SHA256 (600,000 iterations)
export const PBKDF2_ITERATIONS = 600_000;

export function hashPassword(
  password: string,
  saltHex?: string,
  iterations: number = PBKDF2_ITERATIONS
): HashedPasswordResult {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derivedKey = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  return {
    hashHex: `pbkdf2_sha256$${iterations}$${derivedKey.toString('hex')}`,
    saltHex: salt.toString('hex'),
  };
}
```

##### Security Highlights:
1. **Unique 128-bit Salt (`crypto.randomBytes(16)`):** Even if two students choose the exact same password, their stored hashes in PostgreSQL are completely different.
2. **600,000 Iterations (`PBKDF2_ITERATIONS`):** Meets OWASP password storage guidelines; legacy 100,000-iteration hashes remain verifiable and are transparently upgraded on login.
3. **Constant-Time Verification (`crypto.timingSafeEqual`):** Prevents timing side-channel attacks during login, password reset, and account deletion.

---

## 6. Step-by-Step Manual Test Execution Specification

### Test Case 1: PBKDF2 Salted Password Authentication
* **Objective:** Prove passwords in PostgreSQL are stored as salted PBKDF2 hashes, never plaintext.
* **Execution:**
  1. Open terminal and run:
     ```bash
     npm run db:users
     ```
  2. **Expected Result:**
     - Student accounts are displayed.
     - `password_hash_sample` displays a 64-char hex string.
     - `password_salt` displays a 32-char (128-bit) hex salt.
     - Plaintext passwords (e.g. `"Password123!"`) are not stored anywhere in the database.
  3. Sign in to `http://localhost:3000` using `2023-01894-MN` and `Password123!`.
  4. **Expected Result:** Authentication succeeds; login activity is appended to PostgreSQL `activity_logs`.

---

### Test Case 2: Document Upload & AES-256-GCM Ciphertext Storage
* **Objective:** Prove uploaded documents are encrypted into authenticated ciphertext before saving to PostgreSQL.
* **Execution:**
  1. In the VaultHub dashboard, click **Upload Document**.
  2. Select any PDF, DOCX, or text file.
  3. Provide a title (e.g. `Academic Clearance 2026.pdf`), select category, and click **Encrypt & Store Document**.
  4. In your terminal, run:
     ```bash
     npm run db:documents
     ```
  5. **Expected Result:**
     - The new document appears in table `vault_documents`.
     - `nonce_iv_12b` displays a 24-char hex string (unique 96-bit IV).
     - `mac_tag_16b` displays a 32-char hex string (128-bit authentication tag).
     - `ciphertext_sample` displays random base64 ciphertext.

---

### Test Case 3: Decryption & Integrity Verification on Download
* **Objective:** Prove downloading decrypts the file, checks the MAC tag, and verifies the SHA-256 checksum.
* **Execution:**
  1. In the document list, locate `Official Transcript of Records (OTR) - 3rd Year`.
  2. Click the **Download** button.
  3. **Expected Result:**
     - The browser downloads the original clean PDF/text file.
     - Inspect browser DevTools (F12) $\to$ **Network** tab $\to$ click the download request $\to$ **Response Headers**:
       - `X-Encryption-Method: AES-256-GCM`
       - `X-Checksum-SHA256: <64-character-sha256-hash>`

---

### Test Case 3b: Automated Security, Password Reset & Payment Test Suite
* **Objective:** Prove AES-256-GCM rejects 1-bit ciphertext/tag tampering, PBKDF2-HMAC-SHA256 uses 600,000 iterations, SHA-256 password reset tokens enforce expiry & single-use, and Xendit `x-callback-token` + Payment Session validation rejects forged or mismatched payloads.
* **Execution:**
  ```bash
  npm test
  ```
* **Expected Result:**
  - All **19 automated tests** pass across 5 suites (`tests/aes-gcm-tamper.test.ts` and `tests/security-and-xendit.test.ts`), including AES-256-GCM tampering, PBKDF2-600k, password reset tokens, RBAC admin enforcement, encrypted `.vhbackup` tamper rejection, and all 10 Xendit payment security scenarios.

---

### Test Case 4: Security Audit Trail Verification
* **Objective:** Prove all user, cryptographic, and subscription operations are permanently audited in PostgreSQL.
* **Execution:**
  1. In your terminal, run:
     ```bash
     npm run db:query "SELECT id, action, details, ip_address, timestamp, status FROM activity_logs ORDER BY created_at DESC LIMIT 5;"
     ```
  2. **Expected Result:**
     - Returns live audit records for `USER_REGISTER`, `USER_LOGIN`, `LOGIN_FAILED` (`FLAGGED`), `DOCUMENT_UPLOAD`, `DOCUMENT_DOWNLOAD`, `DOCUMENT_DELETE`, `PAYMENT_INITIATED`, `PAYMENT_SUCCESS`, and `SUBSCRIPTION_UPGRADE`.

---

### Test Case 5: Official Xendit Test Mode Subscription & Automated Storage Upgrade
* **Objective:** Prove subscription plans, Xendit Payment Sessions (`PAYMENT_LINK` mode) hosted checkout, server-side payment verification, transaction recording, and automatic storage quota upgrade work end-to-end and appear in both PostgreSQL and the Xendit Test Mode Dashboard.
* **Prerequisites:** `XENDIT_SECRET_KEY=xnd_development_...` (and `XENDIT_WEBHOOK_TOKEN` for webhooks) configured in `.env` and server restarted.
* **Execution:**
  1. Sign in and open **Subscription & Plans** in the sidebar.
  2. Select **Standard Student Plan (2 GB — ₱99)** or **Pro Academic Plan (5 GB — ₱199)** and click **Upgrade via Xendit**.
  3. Complete the test payment on Xendit's Hosted Checkout page (`https://checkout.xendit.co/sessions/...`) using any eligible Test Mode channel shown by Xendit.
  4. Upon redirect back to VaultHub, the backend calls `POST /api/payments/verify/` which queries Xendit's `GET https://api.xendit.co/sessions/{payment_session_id}` directly (verifying `COMPLETED` status, exact PHP amount, `PHP` currency, user ID, and plan code) — and `POST /api/payments/webhook/` verifies Xendit's `x-callback-token` header on `payment_session.completed` webhooks.
* **Expected Result:**
  - User's `storage_quota_bytes` updates automatically to `2147483648` (2 GB) or `5368709120` (5 GB).
  - Transaction appears as **Paid** in VaultHub's **Payment Transaction History**, PostgreSQL `payment_transactions`, **and** Xendit's Test Mode Dashboard → Transactions.
  - `PAYMENT_SUCCESS` and `SUBSCRIPTION_UPGRADE` appear in **Activity & History**.

---

### Test Case 6: Forgot Password & Single-Use Reset Recovery (Resend HTTPS API)
* **Objective:** Prove students can recover a forgotten password securely via single-use, 15-minute SHA-256 hashed tokens delivered through Resend (`src/services/mailer.ts`), with PBKDF2-600k rehashing and session revocation.
* **Prerequisites:** `RESEND_API_KEY` set on Render (or omitted locally to inspect the reset link in the server terminal).
* **Execution:**
  1. On the Login page, click **Forgotten password?**.
  2. Enter a registered Email or Student ID and click **Send Reset Link**.
  3. Open the **"VaultHub — Password Reset Request"** email from **VaultHub Security** and click **Reset My Password** (opens `/?reset_token=...`).
  4. Enter and confirm a new password (8+ characters) and click **Update Password**.
  5. Confirm the **Password Updated Successfully** confirmation screen appears, click **Continue to Log In**, and sign in with the new password.
  6. Try opening the same email reset link a second time and submitting again.
* **Expected Result:**
  - Only the SHA-256 hash of the token is stored in `password_reset_tokens` (never the raw token).
  - The new password works, the old password is rejected, and reusing the same reset link fails because `used_at` is already stamped.
  - `PASSWORD_RESET_REQUESTED` and `PASSWORD_RESET_COMPLETED` appear in `activity_logs`.

---

### Test Case 7: Password-Protected Account Deletion
* **Objective:** Prove account deletion (`DELETE /api/auth/me/`) cannot be executed without server-side PBKDF2 password verification and cleanly cascade-deletes all user records when verified.
* **Execution:**
  1. While signed in (using a disposable test account), open **Profile** → **Delete Student Account** → click **Delete My Account**.
  2. Enter an **incorrect password** and click **Delete Account**.
  3. Next, enter the **correct current password** and click **Delete Account**.
* **Expected Result:**
  - Step 2 returns HTTP `403 Forbidden`, keeps the modal open, and displays **"Incorrect password. Account deletion cancelled."**
  - Step 3 verifies the password via `verifyPassword()`, cascade-deletes the user and all associated encrypted documents, sessions, subscriptions, transactions, reset tokens, and logs from PostgreSQL, clears the `sessionid` cookie, and returns to the Login screen.

---

### Test Case 8: RBAC Administrator Portal & Least-Privilege Access Control
* **Objective:** Prove only environment-provisioned administrators (`role = 'admin'`) can access the Admin Portal and `/api/admin/*` endpoints, while students are blocked with `403 Forbidden` and admins cannot decrypt student files.
* **Execution:**
  1. Sign in as a regular **Student** and attempt to call `GET /api/admin/overview/` (e.g., via browser console or DevTools).
  2. Sign out and sign in using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
  3. Navigate through **System Overview**, **Users & Storage**, **Security Audit Logs**, and **Payment Oversight**.
* **Expected Result:**
  - Step 1 returns HTTP `403 Forbidden` and logs `ADMIN_UNAUTHORIZED_ACCESS` with status `FLAGGED`.
  - Step 2 opens the dark-themed **Administrator Portal** with student-only upload/folder menus hidden.
  - Admins can adjust student storage plans, export system-wide audit logs, and view Test Mode transactions, but have **no** endpoint or UI to view or decrypt student documents.

---

### Test Case 9: Encrypted Database Backup & Atomic Restore (`.vhbackup`)
* **Objective:** Prove administrators can export an AES-256-GCM encrypted, SHA-256 checksummed PostgreSQL backup and safely restore it only with a valid admin password and untampered archive.
* **Execution:**
  1. In the **Administrator Portal**, open **Backup & Restore** and click **Download Encrypted Backup (.vhbackup)**.
  2. Open the downloaded `.vhbackup` file in a text editor to confirm the snapshot is stored as AES-256-GCM `ciphertextBase64` with `ivHex`, `tagHex`, and `checksumSha256`.
  3. Attempt to restore using an **incorrect admin password** → confirm `403 Forbidden` rejection.
  4. Modify 1 character inside `ciphertextBase64` in a copy of the `.vhbackup` file and upload it with the **correct admin password** → confirm `400` integrity failure (`FLAGGED` in audit logs).
  5. Upload the original untampered `.vhbackup` file with the **correct admin password** → confirm atomic restoration and `ADMIN_DB_RESTORE` audit log entry.
