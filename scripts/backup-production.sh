#!/usr/bin/env bash
# ==============================================================================
# MAGIZH SMART CHIT — AIC CLOUD Automated Production Backup Script
# Backs up isolated PostgreSQL DB (custom format) + private payment proofs + SHA-256 manifest.
# Schedule via cron (e.g., daily at 02:30 IST):
#   30 2 * * * /opt/magizh-smart-chit/scripts/backup-production.sh >> /var/log/magizh-chit-backup.log 2>&1
# ==============================================================================
set -euo pipefail

ENV_FILE="${ENV_FILE:-/etc/magizh-smart-chit/production.env}"
if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  set -a && source "${ENV_FILE}" && set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  exit 1
fi

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/magizh-smart-chit}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
UPLOAD_DIR="${LOCAL_PRIVATE_UPLOAD_DIR:-/var/lib/magizh-smart-chit/private_uploads}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

umask 077
mkdir -p "${OUT_DIR}"

echo "[1/4] Dumping MAGIZH SMART CHIT PostgreSQL database..."
pg_dump "${DATABASE_URL}" --format=custom --no-owner --no-privileges \
  --file="${OUT_DIR}/magizh_smart_chit_prod.dump"

echo "[2/4] Archiving private payment proofs (${UPLOAD_DIR})..."
if [[ -d "${UPLOAD_DIR}" ]]; then
  tar -czf "${OUT_DIR}/private_uploads.tar.gz" -C "${UPLOAD_DIR}" .
else
  echo "WARNING: Upload directory ${UPLOAD_DIR} not found; creating empty archive."
  tar -czf "${OUT_DIR}/private_uploads.tar.gz" --files-from /dev/null
fi

echo "[3/4] Generating SHA-256 integrity manifest..."
(
  cd "${OUT_DIR}"
  sha256sum magizh_smart_chit_prod.dump private_uploads.tar.gz > SHA256SUMS
)

echo "[4/4] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "Backup complete: ${OUT_DIR}"
ls -lh "${OUT_DIR}"
