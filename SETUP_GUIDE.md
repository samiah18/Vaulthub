# VaultHub — Complete Cloud Deployment & Local Setup Guide

> **Two Ways to Run VaultHub:**
> - **Part A (Production Cloud — Recommended):** Deployed live on **Render** + **Neon PostgreSQL** + **Resend** + **Xendit** (permanent HTTPS, no ngrok required).
> - **Part B (Local Development on Windows):** Running on `http://localhost:3000` with local PostgreSQL (or Neon) + optional **ngrok** for local Xendit webhook testing.

---

## Part A: Cloud Deployment (Render + Neon + Resend + Xendit)

### Step 1: Create Cloud PostgreSQL Database (Neon)
1. Go to [neon.tech](https://neon.tech) and sign in (e.g. with GitHub).
2. Click **Create a project** → name it `vaulthub` → select region **AWS Asia Pacific (Singapore)** → click **Create project**.
3. Click **Connect** and copy the PostgreSQL **`DATABASE_URL`** connection string (`postgresql://...?sslmode=require`).

### Step 2: Create Resend API Key (For Forgot Password Emails)
*(Render's Free Tier blocks outbound SMTP ports `25`, `465`, and `587`, so VaultHub sends reset emails over HTTPS port `443` via Resend.)*
1. Go to [resend.com](https://resend.com) and sign in with GitHub.
2. Open **API Keys** → **Create API Key** → Name: `VaultHub`, Permission: **Sending access** → copy the `re_...` key.
3. *(Free Tier note: without a verified custom domain, Resend delivers from `onboarding@resend.dev` to the email address linked to your Resend account.)*

### Step 3: Deploy Web Service on Render
1. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service** → connect your GitHub repository (`samiah18/Vaulthub`, branch `main`).
2. Configure the Web Service settings:
   - **Runtime:** `Node`
   - **Region:** `Singapore`
   - **Build Command:**
     ```bash
     npm install --include=dev && npm run build && npm run db:push
     ```
     *(`--include=dev` ensures Tailwind CSS installs even when `NODE_ENV=production` is set; `db:push` creates all 7 tables in Neon automatically.)*
   - **Start Command:**
     ```bash
     npm start
     ```
   - **Health Check Path (under Advanced):** `/api/health`
   - **Instance Type:** `Free`
3. Add these **7 Environment Variables** under **Environment**:

   | Key | Value |
   | :--- | :--- |
   | `NODE_ENV` | `production` |
   | `APP_BASE_URL` | `https://<your-render-service>.onrender.com` *(no trailing `/`)* |
   | `DATABASE_URL` | *(your Neon PostgreSQL connection string)* |
   | `VAULT_ENCRYPTION_KEY` | *(64-char hex or 32+ char master encryption key)* |
   | `XENDIT_SECRET_KEY` | *(your Xendit Test Mode secret key `xnd_development_...`)* |
   | `XENDIT_WEBHOOK_TOKEN` | *(your Xendit webhook verification token)* |
   | `RESEND_API_KEY` | *(your Resend API key `re_...`)* |
   | `ADMIN_EMAIL` | *(your administrator login email, e.g. `admin@vaulthub.edu`)* |
   | `ADMIN_PASSWORD` | *(strong administrator password, hashed with PBKDF2-600k on startup)* |
   | `ADMIN_FULL_NAME` *(optional)* | `VaultHub Administrator` |

4. Click **Deploy Web Service**. On startup, VaultHub automatically initializes the 3 subscription plans (`free`, `standard`, `pro`) in Neon.
5. Verify health by opening `https://<your-render-service>.onrender.com/api/health` → expects `{"status":"ok","service":"vaulthub","database":"postgresql",...}`.

### Step 4: Connect Xendit Webhook to Render (No ngrok Needed)
1. Open **Xendit Dashboard (Test Mode)** → **Settings → Webhooks**.
2. Set the webhook URL to:
   ```text
   https://<your-render-service>.onrender.com/api/payments/webhook/
   ```
3. Ensure `payment_session.completed` and `payment_session.expired` are enabled, confirm the verification token matches `XENDIT_WEBHOOK_TOKEN`, and click **Test & Save** (`200 OK`).

### Step 5: Inspect Live Cloud Data in Neon Console
1. Open [console.neon.tech](https://console.neon.tech) → select your `vaulthub` project.
2. Click **Tables** to browse all 7 live tables (`users`, `vault_documents`, `activity_logs`, `subscription_plans`, `user_subscriptions`, `payment_transactions`, `password_reset_tokens`), or click **SQL Editor** to run queries directly.

---

## Part B: Local Development Setup (Windows + PostgreSQL + Optional ngrok)

> **Target Scenario:** A team member clones or downloads VaultHub and wants to run it locally on `http://localhost:3000`.

---

## 1. Prerequisites Checklist

Before unzipping or running commands, ensure the following software is installed on the laptop:

| # | Software | Recommended Version | Download Official Link | Purpose |
|---|----------|---------------------|------------------------|---------|
| 1 | **Node.js & npm** | v20 LTS or newer (v22 / v24) | [nodejs.org/en/download](https://nodejs.org/en/download) | JavaScript runtime & package manager |
| 2 | **PostgreSQL** | v15, v16, or v17 | [postgresql.org/download/windows](https://www.postgresql.org/download/windows/) | Local relational database for persistent storage |
| 3 | **pgAdmin 4** | v8+ | *(Included in PostgreSQL Windows installer)* | GUI to visually inspect tables, rows, & cryptographic fields |

> [!NOTE]
> Node.js installers automatically include `npm`. No separate installation of npm is required.

> [!IMPORTANT]
> During the **PostgreSQL Windows installation**, you will be prompted to set a **superuser password** for the `postgres` user.
> - **Recommended password:** Set it to **`password123`** (this matches the project default in `.env.example`).
> - If you enter a different password, you must update the `SQL_PASSWORD` variable in your `.env` file accordingly.

---

## 2. Step-by-Step Installation & Setup

### Step 1: Install Node.js
1. Download the **Node.js LTS (Windows Installer .msi)** from [nodejs.org](https://nodejs.org).
2. Run the `.msi` file, accept the terms, click **Next** through all default prompts, and click **Finish**.
3. Open a new **PowerShell** window and verify:
   ```powershell
   node --version
   npm --version
   ```
   *Expected output: e.g. `v20.x.x` (or newer) and `10.x.x` (or newer).*

---

### Step 2: Install PostgreSQL & pgAdmin 4
1. Download the **PostgreSQL Windows x86-64 installer** from [EnterpriseDB (EDB)](https://www.enterprisedb.com/downloads/postgres-postgresql-downloads).
2. Run the installer:
   * **Components to Install:** Check **PostgreSQL Server**, **pgAdmin 4**, and **Command Line Tools**.
   * **Data Directory:** Accept default (`C:\Program Files\PostgreSQL\17\data`).
   * **Password:** Enter **`password123`** (or your preferred password and note it down).
   * **Port:** Leave as default **`5432`**.
   * **Locale:** Leave as default.
3. Finish the installation. If the **Stack Builder** wizard pops up at the end, simply **Cancel / Uncheck** it—it is not needed.
4. Verify the PostgreSQL Windows Service is active:
   * Press `Win + R`, type `services.msc`, press **Enter**.
   * Locate `postgresql-x64-17` (or similar) and confirm its status is **Running**.

---

### Step 3: Extract the VaultHub Project
1. Extract the downloaded `VaultHub.zip` to a clean folder on your drive (for example: `C:\software projects\VaultHub` or `C:\Users\<YourUser>\VaultHub`).
2. Open **PowerShell** and navigate to that project root directory:
   ```powershell
   cd "C:\software projects\VaultHub"
   ```

---

### Step 4: Configure Environment Variables (`.env`)
The `.env` file holds database credentials and the 256-bit cryptographic master key. Because `.env` is gitignored for security, you will create it from the provided template:

1. In PowerShell inside the project directory, run:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Open `.env` in VS Code, Notepad, or any editor and verify the connection settings:
   ```env
   PORT=3000
   NODE_ENV=development
   APP_BASE_URL=http://localhost:3000
   
   # Unified 256-bit (64-char hex) master encryption key (must match across team for encrypted payloads)
   VAULT_ENCRYPTION_KEY=your_32_plus_char_or_64_hex_master_key_here

   # Official Xendit Payment Gateway (Test Mode)
   XENDIT_SECRET_KEY=xnd_development_your_xendit_secret_api_key_here
   XENDIT_WEBHOOK_TOKEN=your_xendit_webhook_verification_token_here
   # Optional: omit to let Xendit display all eligible channels enabled on your account
   # XENDIT_ALLOWED_PAYMENT_CHANNELS=CARDS,GCASH,PAYMAYA

   # Optional: Resend HTTPS API for Forgot Password emails (omit in local dev to print reset links in terminal)
   # RESEND_API_KEY=re_your_resend_api_key_here
   # RESEND_FROM="VaultHub Security <onboarding@resend.dev>"

   # Option A (Cloud Neon PostgreSQL):
   # DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require

   # Option B (Local PostgreSQL Configuration):
   SQL_HOST=localhost
   SQL_PORT=5432
   SQL_USER=postgres
   SQL_PASSWORD=password123
   SQL_ADMIN_USER=postgres
   SQL_ADMIN_PASSWORD=password123
   SQL_DB_NAME=vaulthub_database
   ```
   > [!WARNING]
   > If you configured a PostgreSQL password other than `password123` during Step 2, update `SQL_PASSWORD` and `SQL_ADMIN_PASSWORD` in `.env` to match your chosen password.

---

### Step 5: Install Project Dependencies
In PowerShell inside the project folder:
```powershell
npm install
```
This installs all full-stack dependencies (React 19, Vite, Express, Drizzle ORM, `pg`, Lucide icons, Tailwind utilities).

---

### Step 6: Create the PostgreSQL Database (`vaulthub_database`)
The project requires a database named `vaulthub_database`. You can create it using either **pgAdmin 4** or **PowerShell**:

#### Option A: Using pgAdmin 4 (GUI)
1. Open **pgAdmin 4** from your Start menu.
2. In the left panel, expand **Servers** $\to$ click **PostgreSQL 17** (or your version).
3. Type the PostgreSQL password (`password123`) when prompted.
4. Right-click **Databases** $\to$ **Create** $\to$ **Database...**
5. Enter **`vaulthub_database`** as the Database name, ensure Owner is `postgres`, and click **Save**.

#### Option B: Using PowerShell (CLI)
Run this single command in PowerShell (update the path if your PostgreSQL version differs):
```powershell
& "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres -h localhost vaulthub_database
```
Enter your password (`password123`) when prompted.

---

### Step 7: Push Database Schema & Seed Subscription Plans
Now push the 7-table schema defined in `src/db/schema.ts` into PostgreSQL, then seed the 3 predefined subscription plans:

1. **Push Table Schema:**
   ```powershell
   npm run db:push
   ```
   *Expected output: Creates `users`, `vault_documents`, `activity_logs`, `subscription_plans`, `user_subscriptions`, `payment_transactions`, and `password_reset_tokens`.*

2. **Seed Subscription Plans (`free`, `standard`, `pro`):**
   ```powershell
   npm run db:seed
   ```
   *Expected output: Confirms Free (500 MB — ₱0), Standard (2 GB — ₱99), and Pro (5 GB — ₱199) plans are seeded (clean slate with no hardcoded demo user accounts).*

---

### Step 8: Start the Local Development Server (and Optional ngrok for Local Xendit Webhooks)
1. Launch the unified full-stack server (Express API + React 19 Vite frontend on port 3000):
   ```powershell
   npm run dev
   ```
2. Open your browser and navigate to **`http://localhost:3000`**.
3. **Optional — Testing Xendit Webhooks Locally with ngrok:**
   *(Only needed if testing Xendit webhooks on `localhost` instead of Render.)*
   - Connect your ngrok account once: `ngrok config add-authtoken <YOUR_NGROK_AUTHTOKEN>`
   - In a second terminal while `npm run dev` is running, start the tunnel:
     ```powershell
     ngrok http 3000
     ```
   - Copy the `https://....ngrok-free.dev` forwarding URL, set `APP_BASE_URL` in `.env` to that URL, restart `npm run dev`, and register `https://<your-ngrok-url>/api/payments/webhook/` in Xendit Dashboard → Settings → Webhooks.
   - Sign in on the **same** ngrok HTTPS URL so your session cookie stays active when Xendit redirects back after payment.

---

## 3. Getting Started (Clean-Slate Registration)

VaultHub starts with a clean database (with the 3 subscription plans pre-configured: Free 500 MB, Standard 2 GB, and Pro 5 GB):
1. Open **`http://localhost:3000`** in your browser.
2. Click **Create new account** to register your student profile (hashed with PBKDF2-HMAC-SHA256, 600,000 iterations).
3. Upload your own academic documents (PDF, PNG, JPG, DOC, DOCX, TXT) and test encryption, preview, download, deletion, and Xendit Test Mode storage upgrades.

---

## 4. How to Connect pgAdmin 4 to View Stored Data

pgAdmin 4 gives team members a graphical interface to prove data is encrypted and persistent in PostgreSQL.

### Step 1: Open pgAdmin 4 and Connect
1. Launch **pgAdmin 4** from the Windows Start menu.
2. If prompted, set a master password for pgAdmin (this can be anything you choose).
3. In the left browser tree, expand:
   `Servers` $\to$ **`PostgreSQL 17`** (enter `password123` to connect).

### Step 2: Browse the Tables
Expand the tree further:
```
Servers
  └── PostgreSQL 17
        └── Databases
              └── vaulthub_database
                    └── Schemas
                          └── public
                                └── Tables
```

You will see seven core tables:
* **`users`** — Student profiles, degree programs, `bigint` storage quotas, active `plan_code`, and salted PBKDF2-HMAC-SHA256 (600,000 iterations) password hashes.
* **`vault_documents`** — Real AES-256-GCM encrypted base64 ciphertext, 96-bit IVs (nonces), 128-bit MAC tags, and SHA-256 fingerprints.
* **`activity_logs`** — Complete security audit trail of all logins, failed logins, password resets, uploads, previews, downloads, deletions, and subscription upgrades.
* **`subscription_plans`** — Predefined storage tiers: Free (500 MB — ₱0), Standard (2 GB — ₱99), and Pro (5 GB — ₱199).
* **`user_subscriptions`** — Active storage plan per student.
* **`payment_transactions`** — Recorded Xendit Payment Sessions, payment IDs, amounts, and statuses.
* **`password_reset_tokens`** — Single-use, 15-minute expiring SHA-256 hashed password reset tokens.

### Step 3: View Table Rows
* **Right-click** any table (e.g. `vault_documents`) $\to$ hover over **View/Edit Data** $\to$ click **All Rows**.
* The data viewer grid will open on the right showing all live rows.

### Step 4: Run SQL Queries in pgAdmin
1. Click on **`vaulthub_database`** in the left tree.
2. Click **Tools** in the top navigation bar $\to$ select **Query Tool** (or press the lightning bolt icon).
3. Copy, paste, and run any of the following queries by pressing **`F5`**:

```sql
-- 1. Inspect Student Accounts & Salted PBKDF2 Password Hashes
SELECT id, student_id, full_name, email,
       substring(password_hash from 1 for 32) || '...' AS password_hash_preview,
       password_salt, degree_program 
FROM users;

-- 2. Inspect Encrypted Files, Nonces (IV), MAC Tags, and Base64 Ciphertext
SELECT id, title, category, file_size_bytes, checksum_sha256,
       encryption_iv_hex AS nonce_iv_12b,
       encryption_tag_hex AS mac_tag_16b,
       substring(ciphertext_base64 from 1 for 40) || '...' AS ciphertext_preview 
FROM vault_documents;

-- 3. Inspect Live Audit Trail
SELECT id, action, details, ip_address, client_device, status, timestamp 
FROM activity_logs 
ORDER BY created_at DESC 
LIMIT 10;
```

---

## 5. Built-in Terminal Helper Commands

For quick verification without opening pgAdmin, run these commands directly from PowerShell in the project directory:

| Objective | Command | What It Displays |
| :--- | :--- | :--- |
| **Inspect Stored Student Accounts** | `npm run db:users` | Table of student IDs, emails, PBKDF2 password hashes, and unique 128-bit salts. |
| **Inspect Encrypted Documents** | `npm run db:documents` | Table of document titles, SHA-256 checksums, 12-byte IVs, 16-byte MAC tags, and ciphertext previews. |
| **Run Any Arbitrary SQL Query** | `npm run db:query "SELECT * FROM activity_logs LIMIT 5;"` | Executes any custom SQL statement against PostgreSQL and formats the output. |
| **Reset / Re-seed Database** | `npm run db:seed` | Re-seeds sample demo student accounts and encrypted files. |

---

## 6. Troubleshooting Common Issues

| Issue / Error | Root Cause | Solution |
| :--- | :--- | :--- |
| **`password authentication failed for user "postgres"`** | The password in `.env` does not match the password entered during PostgreSQL installation. | Open `.env` and update `SQL_PASSWORD=your_actual_password` and `SQL_ADMIN_PASSWORD=your_actual_password`. |
| **`relation "users" does not exist`** | The database schema has not been pushed to PostgreSQL yet. | Run `npx drizzle-kit push --config=src/db/drizzle.config.ts`. |
| **`database "vaulthub_database" does not exist`** | The database was not created in PostgreSQL. | Open pgAdmin 4 or run the `createdb` command from Step 6 to create `vaulthub_database`. |
| **`Port 3000 is already in use`** | Another application or previous node process is using port 3000. | Open `.env`, set `PORT=3001`, restart `npm run dev`, and visit `http://localhost:3001`. |
| **`psql / createdb is not recognized`** | PostgreSQL `bin` directory is not yet in the system `PATH`. | Use the full path `& "C:\Program Files\PostgreSQL\17\bin\createdb.exe"` or create the database using pgAdmin 4. |
| **Node / npm command not found** | Node.js was just installed but the terminal session was opened beforehand. | Close PowerShell and open a fresh PowerShell window so updated system `PATH` variables take effect. |
| **Xendit redirects to old ngrok URL or shows SSL mismatch** | `APP_BASE_URL` in Render Environment still points to ngrok or has a typo (e.g. duplicate `.onrender.com`). | Set `APP_BASE_URL` in Render to your exact `https://<service>.onrender.com` (no trailing `/`) and save/redeploy. |
| **Forgot Password email not arriving on Render** | `RESEND_API_KEY` is missing or testing with an email different from your Resend account on the free tier. | Add `RESEND_API_KEY` in Render Environment and test with an account registered under your Resend signup email. |

---

## 7. Next Steps: Manual Testing & Presentation

Once your server is running and connected to PostgreSQL, proceed to:
👉 **[`MANUAL_TESTING_GUIDE.md`](./MANUAL_TESTING_GUIDE.md)** for the complete evaluation guide, cryptographic test procedures, and live defense walkthrough.
