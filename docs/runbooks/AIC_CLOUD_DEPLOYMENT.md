# MAGIZH SMART CHIT — AIC CLOUD Production Deployment Guide

> **Strict Isolation Policy:** MAGIZH SMART CHIT runs as a 100% independent application at `https://magizhgroups.in/chit` with its own PostgreSQL database, private upload directory, credentials, and process. It NEVER shares databases, tables, or cookies with MAGIZH SHOPPING or B5.

---

## 1. Server Prerequisites (AIC CLOUD Linux VPS)
- **OS:** Ubuntu 22.04 LTS / 24.04 LTS (or Debian 12)
- **Runtime:** Node.js **20 LTS** (`node -v`) + npm 10+
- **Database:** PostgreSQL **16** (dedicated database & least-privilege DB role)
- **Reverse Proxy & SSL:** Nginx + Certbot (Let's Encrypt) or AIC CLOUD SSL certificate
- **SMTP:** AIC CLOUD SMTP (`mail.aiccloud.in`, port `587` STARTTLS) with SPF, DKIM, and DMARC configured on `magizhgroups.in`

---

## 2. Create Dedicated System User, Directories & Isolated PostgreSQL DB

```bash
# Create non-root service account
sudo useradd --system --shell /usr/sbin/nologin --home /opt/magizh-smart-chit magizhchit

# Create application, private upload, secret config, and backup directories
sudo mkdir -p /opt/magizh-smart-chit /var/www/magizh-smart-chit/client /etc/magizh-smart-chit
sudo mkdir -p /var/lib/magizh-smart-chit/private_uploads /var/backups/magizh-smart-chit
sudo chown -R magizhchit:magizhchit /opt/magizh-smart-chit /var/lib/magizh-smart-chit
sudo chmod 700 /var/lib/magizh-smart-chit/private_uploads /etc/magizh-smart-chit
```

Create the isolated PostgreSQL database and role:
```sql
CREATE USER magizh_chit_prod WITH PASSWORD 'REPLACE_WITH_STRONG_UNIQUE_PASSWORD';
CREATE DATABASE magizh_smart_chit_prod OWNER magizh_chit_prod;
REVOKE ALL ON DATABASE magizh_smart_chit_prod FROM PUBLIC;
```

---

## 3. Production Build & Artifact Placement

On your build machine or AIC CLOUD server (from the approved `release/production-aic-cloud` branch):
```bash
npm ci
npm run build
```

Verify the production build:
- `client/dist/index.html` references `/chit/assets/...` (zero preview demo code, zero `/design-system`).
- `server/dist/index.js` compiled cleanly with `0` TypeScript errors.

Deploy artifacts:
```bash
# Copy backend + shared + prisma migrations + scripts to /opt/magizh-smart-chit
# Copy compiled frontend static bundle (client/dist) to /var/www/magizh-smart-chit/client/dist
sudo chown -R magizhchit:magizhchit /opt/magizh-smart-chit
```

---

## 4. Environment Configuration (Zero Secrets in Git)

```bash
sudo cp /opt/magizh-smart-chit/.env.production.example /etc/magizh-smart-chit/production.env
sudo chown root:magizhchit /etc/magizh-smart-chit/production.env
sudo chmod 640 /etc/magizh-smart-chit/production.env
```

Generate a fresh 32-byte AES-256-GCM key for member bank account encryption:
```bash
openssl rand -hex 32
```

Populate `/etc/magizh-smart-chit/production.env` with real AIC CLOUD PostgreSQL credentials, `FIELD_ENCRYPTION_KEY`, AIC CLOUD SMTP credentials (`mail.aiccloud.in`), `FINANCIAL_MODE=PRODUCTION_RATIFIED`, and one-time `BOOTSTRAP_ADMIN_EMAIL` + `BOOTSTRAP_ADMIN_PASSWORD` (min 12 chars). Keep `SHOPPING_SSO_ENABLED=false`.

---

## 5. Run Reviewed Prisma Database Migrations

```bash
set -a && source /etc/magizh-smart-chit/production.env && set +a
cd /opt/magizh-smart-chit
npx --workspace=server prisma migrate deploy
npx --workspace=server prisma migrate status
```

Confirm both migrations are applied cleanly:
1. `20261216000000_init_magizh_smart_chit_schema`
2. `20261218000000_production_rules_carryforward_and_sso`

---

## 6. Start Backend Service & Bootstrap Initial SUPER_ADMIN

```bash
sudo cp /opt/magizh-smart-chit/deploy/aic-cloud/magizh-smart-chit.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now magizh-smart-chit.service
sudo systemctl status magizh-smart-chit.service
```

Verify local health endpoint:
```bash
curl -s http://127.0.0.1:4001/chit/api/v1/health
curl -s http://127.0.0.1:4001/chit/api/v1/ready
```

**CRITICAL ONE-TIME SECURITY STEP:**
1. Log into `https://magizhgroups.in/chit/admin/login` using the bootstrap email/password.
2. Immediately change the password in **Admin Portal → Settings → Change Password**.
3. Remove `BOOTSTRAP_ADMIN_PASSWORD` from `/etc/magizh-smart-chit/production.env` and restart `magizh-smart-chit.service`.
4. Confirm zero sample plans, zero sample members, and zero fake payment records exist.

For offline emergency Admin password reset on AIC CLOUD:
```bash
set -a && source /etc/magizh-smart-chit/production.env && set +a
cd /opt/magizh-smart-chit
npm run admin:manage --workspace=server -- reset-password --email admin@magizhgroups.in
```

---

## 7. Domain & SSL Configuration (`https://magizhgroups.in/chit`)

```bash
sudo cp /opt/magizh-smart-chit/deploy/aic-cloud/nginx-magizh-smart-chit.conf /etc/nginx/sites-available/magizh-smart-chit.conf
sudo ln -sf /etc/nginx/sites-available/magizh-smart-chit.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

If issuing a new Let's Encrypt certificate:
```bash
sudo certbot --nginx -d magizhgroups.in
```

---

## 8. Automated Backups, Reminders & Security Maintenance (Cron)

Install root/service cron entries (`sudo crontab -e`):
```cron
# Daily automated PostgreSQL + Private Payment Proofs backup at 02:30 IST
30 2 * * * /opt/magizh-smart-chit/scripts/backup-production.sh >> /var/log/magizh-chit-backup.log 2>&1

# Daily expired session / reset token / SSO nonce cleanup at 03:15 IST
15 3 * * * set -a && . /etc/magizh-smart-chit/production.env && set +a && cd /opt/magizh-smart-chit && npm run security:cleanup --workspace=server >> /var/log/magizh-chit-cleanup.log 2>&1

# Monthly payment due reminders on the 5th of every month at 09:00 IST (combined total only)
0 9 5 * * set -a && . /etc/magizh-smart-chit/production.env && set +a && cd /opt/magizh-smart-chit && npm run reminders:send --workspace=server >> /var/log/magizh-chit-reminders.log 2>&1
```

To restore from a verified backup:
```bash
sudo systemctl stop magizh-smart-chit.service
sudo CONFIRM_RESTORE=YES /opt/magizh-smart-chit/scripts/restore-production.sh /var/backups/magizh-smart-chit/<TIMESTAMP>
sudo systemctl start magizh-smart-chit.service
```

---

## 9. Production Go-Live Verification Checklist
- [ ] `https://magizhgroups.in/chit/api/v1/health` returns HTTP `200`, `database: "connected"`, `storage.healthy: true`, `email: "smtp-configured"`, `shoppingSsoEnabled: false`.
- [ ] `https://magizhgroups.in/chit/` loads Public Website over HTTPS with valid SSL & zero console errors.
- [ ] `https://magizhgroups.in/chit/admin/login` opens directly (SPA rewrite working) and requires real `scrypt` Admin credentials (no demo buttons).
- [ ] `https://magizhgroups.in/chit/design-system` redirects safely (excluded from production build).
- [ ] Direct request to `/chit/private_uploads/` returns HTTP `404` / `403`.
- [ ] Database starts completely clean (`0` sample plans, `0` sample members, `0` fake payments).
- [ ] Initial `BOOTSTRAP_ADMIN_PASSWORD` removed after Admin password rotation.
- [ ] Test backup script executed and `SHA256SUMS` verified cleanly.
