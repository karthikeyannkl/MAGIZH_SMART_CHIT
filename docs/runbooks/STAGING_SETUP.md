# MAGIZH SMART CHIT — Staging Deployment & Acceptance Runbook

**Environment:** Isolated Staging (`NODE_ENV=staging`)  
**Target Sub-Path:** `https://staging.magizhgroups.in/chit` (or configured staging host)  
**Strict Isolation Rule:** Staging MUST use its own database (`magizh_chit_staging`), its own private upload storage, and its own session cookie names (`magizh_chit_staging_*`). **NEVER connect Staging to Production payment records or Magizh Shopping / B5.**

---

## 1. Prerequisites

- Docker Engine 24+ & Docker Compose v2 on the Staging host (cloud-agnostic: VPS, DigitalOcean, AWS EC2, GCP Compute Engine, or container platform).
- TLS termination (Cloudflare / Nginx / Caddy / Load Balancer) forwarding `https://staging.magizhgroups.in/chit/*` to the Staging Nginx container (`STAGING_HTTP_PORT`, default `8080`).
- Zero shared networks or credentials with Production or Magizh Shopping / B5.

---

## 2. Environment Setup

1. Clone this repository on the Staging host (checkout the approved release commit/tag):
   ```bash
   git checkout main
   ```
2. Create the isolated `.env.staging` file (strictly gitignored — never commit):
   ```bash
   cp .env.staging.example .env.staging
   chmod 600 .env.staging
   ```
3. Populate `.env.staging` with strong, Staging-only values:
   - `CLIENT_ORIGIN=https://staging.magizhgroups.in` (must match the exact HTTPS origin; wildcard `*` is rejected by `loadEnv()`).
   - `STAGING_POSTGRES_PASSWORD` and matching `DATABASE_URL`.
   - `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` (minimum 12 characters).

---

## 3. Build & Start Isolated Staging Stack

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build
```

Verify container health:
```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml ps
curl -sS http://127.0.0.1:8080/chit/api/v1/health
```
Expected health response:
- `status: "ok"`
- `environment: "staging"`
- `timezone: "Asia/Kolkata"`

Apply Prisma schema to the isolated Staging PostgreSQL database:
```bash
docker exec -it magizh-smart-chit-api-staging npx prisma migrate deploy --schema=server/prisma/schema.prisma
```

---

## 4. Controlled Staging Test Accounts (Non-Production Only)

To populate controlled Staging QA personas (`Staging Leader Kavitha`, `Staging Member Rajesh` referred by Kavitha, and `Staging Applicant Deepa` in `PENDING` status — with **zero fake approved ledger entries**):

```bash
docker exec -it magizh-smart-chit-api-staging node -e "console.log('Run via tsx or staging job')"
# Or from repo root pointed at Staging store:
NODE_ENV=staging npm run seed:staging --workspace=server
```

> **Hard Safety Guard:** `seedStaging.ts` throws `STAGING_SEED_FORBIDDEN_IN_PRODUCTION` immediately if `NODE_ENV=production`.

---

## 5. Backup & Restore Drill (Mandatory Before Staging Sign-Off)

1. Execute a Staging backup:
   ```bash
   bash scripts/backup-staging.sh
   ```
2. Verify the SHA-256 checksum and test restore into Staging:
   ```bash
   bash scripts/restore-staging.sh ./backups/staging/<TIMESTAMP>
   ```
3. Confirm `/chit/api/v1/health` and Admin Reports reconcile identically after restore.

---

## 6. Staging Acceptance Sign-Off Checklist (Required Before Phase 12 Production)

- [ ] Public Website (`/chit/`, `/chit/plans`, `/chit/plans/:slug`) accessible without login; zero admin links; zero draft plans exposed.
- [ ] Registration → Pending login blocked (`403`) → Admin Approval → Member Login verified on Staging.
- [ ] Multi-plan enrollment under one Member ID verified without creating duplicate accounts.
- [ ] Dynamic Plan Builder + Versioned schedule edit verified without altering existing enrolled members' locked schedules.
- [ ] Manual UPI payment + screenshot upload + Admin verification → immutable `payment_ledger` + private proof viewer verified.
- [ ] Referral commission (2% / 3% / 5% payment-sequence, 15th IST cut-off, same-month leader deduction, duplicate prevention) verified.
- [ ] Seat / Prize allocation request → Admin approval → immutable allocation history verified.
- [ ] Admin Reports (Members, Payments, Referrals, Commissions) + CSV export + Admin/Member Notifications verified.
- [ ] Backup & Restore drill passed with verified SHA-256 checksum.
- [ ] All open business-rule items (`Q1-Open` through `Q6-Open` in `docs/architecture/BUSINESS_RULES.md`) reviewed and signed off by Admin / Stakeholders before Production release.
