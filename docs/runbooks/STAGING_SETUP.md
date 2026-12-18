# MAGIZH SMART CHIT — Staging Deployment & Secure Admin Provisioning Runbook

**Environment:** Isolated Staging (`NODE_ENV=staging`, `FINANCIAL_MODE=STAGING_TEST_ONLY`)  
**Database:** Isolated PostgreSQL 16 (`magizh_chit_staging`) via Prisma 6.19.3 (`server/prisma/migrations/`)  
**Strict Isolation Rule:** Staging MUST use its own PostgreSQL database, its own private payment-proof storage, and its own session cookie names (`magizh_chit_staging_*`). **NEVER connect Staging to Production payment records or Magizh Shopping / B5.**

---

## 1. Option A (Approved) — Render Staging Deployment Architecture

### Step 1A: Create Isolated Staging PostgreSQL 16 Database on Render
1. In Render Dashboard → **New +** → **PostgreSQL** (`magizh-chit-staging-db`, PostgreSQL 16).
2. Copy the **Internal Database URL** for Step 1B (never share with Production or B5).

### Step 1B: Create Isolated Staging Backend Web Service on Render
1. In Render Dashboard → **New +** → **Web Service** (`magizh-smart-chit-staging-api`).
2. Connect GitHub repository `karthikeyannkl/MAGIZH_SMART_CHIT`, branch `staging/postgres-admin-provisioning`.
3. Runtime: **Docker**, Dockerfile Path: `deploy/Dockerfile.server`.
4. Attach a **Persistent Disk** mounted at `/var/lib/magizh-chit/uploads` (strictly outside web root for private payment proofs).
5. Set **Pre-Deploy Command**:
   ```bash
   npx prisma migrate deploy --schema=server/prisma/schema.prisma
   ```
6. Configure Environment Variables (using Render encrypted secret env vars — never commit to Git):
   - `NODE_ENV=staging`
   - `APP_BASE_PATH=/chit`
   - `TRUST_PROXY=1`
   - `APP_TIMEZONE=Asia/Kolkata`
   - `FINANCIAL_MODE=STAGING_TEST_ONLY`
   - `COOKIE_SAME_SITE=lax`
   - `CLIENT_ORIGIN=https://magizh-smart-chit-1.onrender.com`
   - `DATABASE_URL=<Internal Staging PostgreSQL URL>`
   - `MEMBER_COOKIE_NAME=magizh_chit_staging_member_sid`
   - `ADMIN_COOKIE_NAME=magizh_chit_staging_admin_sid`
   - `LOCAL_PRIVATE_UPLOAD_DIR=/var/lib/magizh-chit/uploads`
   - `BOOTSTRAP_ADMIN_EMAIL=<your chosen Staging Super Admin email>`
   - `BOOTSTRAP_ADMIN_PASSWORD=<strong unique 16+ char password>`

### Step 1C: Connect Render Static Site (`magizh-smart-chit-1`) via Same-Origin Proxy Rewrite
In Render Dashboard → `magizh-smart-chit-1` → **Redirects/Rewrites**, configure in this **exact order**:
1. **Rule 1 (API Same-Origin Proxy):**
   - Source: `/chit/api/*`
   - Destination: `https://<your-staging-api>.onrender.com/chit/api/*`
   - Action: `Rewrite`
2. **Rule 2 (SPA Deep-Link Fallback):**
   - Source: `/*`
   - Destination: `/index.html`
   - Action: `Rewrite`

This preserves `HttpOnly; Secure; SameSite=Lax` first-party cookies across Chrome, Safari, iOS, and Firefox without exposing backend URLs in frontend code.

---

## 2. Secure Initial Admin Verification & Post-Bootstrap Cleanup

1. Verify health endpoint:
   ```bash
   curl -sS https://magizh-smart-chit-1.onrender.com/chit/api/v1/health
   ```
   Confirm: `"status": "ok"`, `"environment": "staging"`, `"database": "connected"`, `"financialMode": "STAGING_TEST_ONLY"`.
2. Sign in at `https://magizh-smart-chit-1.onrender.com/admin/login`.
3. Immediately **delete `BOOTSTRAP_ADMIN_PASSWORD`** from Render Environment Variables so plaintext credentials do not linger in runtime env vars.
4. Rotate your password any time inside **Admin Portal → Settings → Administrator Account Security** (automatically revokes other active Admin sessions and records `ADMIN_PASSWORD_CHANGED` in immutable Audit History).

---

## 3. Offline Break-Glass Admin CLI (Shell Access Only)

Never expose Admin reset over public HTTP. Inside an authorized Staging shell/container with `DATABASE_URL` set:

```bash
# Provision initial SUPER_ADMIN (aborts if any admin already exists)
npm run admin:manage --workspace=server -- create-initial-admin

# Reset an existing Admin password (masked prompt, revokes ALL active sessions, writes audit log)
npm run admin:manage --workspace=server -- reset-admin-password

# Revoke all active sessions for an Admin account (writes audit log)
npm run admin:manage --workspace=server -- revoke-admin-sessions
```

Passwords are read strictly via masked `stdin` — passing `--password` CLI flags is explicitly rejected.

---

## 4. Alternative: Local / VPS Docker Staging Stack

```bash
cp .env.staging.example .env.staging
chmod 600 .env.staging
docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build
docker exec -it magizh-smart-chit-api-staging npx prisma migrate deploy --schema=server/prisma/schema.prisma
```

Backup & restore drill:
```bash
bash scripts/backup-staging.sh
bash scripts/restore-staging.sh ./backups/staging/<TIMESTAMP>
```

---

## 5. Pre-Production Gate (DO NOT DEPLOY TO PRODUCTION YET)

- Production startup is explicitly blocked (`UNRATIFIED_COMMISSION_POLICY`) while `Q1-Open` through `Q6-Open` in [BUSINESS_RULES.md](../architecture/BUSINESS_RULES.md) remain open.
- Zero real member funds or production payment records may be connected to Staging.
