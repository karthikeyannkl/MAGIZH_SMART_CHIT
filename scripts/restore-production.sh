#!/usr/bin/env bash
# ==============================================================================
# MAGIZH SMART CHIT — AIC CLOUD Production Restore Script
# Usage: CONFIRM_RESTORE=YES ./scripts/restore-production.sh /var/backups/magizh-smart-chit/<TIMESTAMP>
# ==============================================================================
set -euo pipefail

BACKUP_DIR="${1:-}"
if [[ -z "${BACKUP_DIR}" || ! -d "${BACKUP_DIR}" ]]; then
  echo "Usage: CONFIRM_RESTORE=YES $0 /var/backups/magizh-smart-chit/<TIMESTAMP>" >&2
  exit 1
fi

if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo "ABORTED: Set CONFIRM_RESTORE=YES after stopping magizh-smart-chit.service and confirming target DB." >&2
  exit 1
fi

ENV_FILE="${ENV_FILE:-/etc/magizh-smart-chit/production.env}"
if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  set -a && source "${ENV_FILE}" && set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  exit 1
fi

UPLOAD_DIR="${LOCAL_PRIVATE_UPLOAD_DIR:-/var/lib/magizh-smart-chit/private_uploads}"

echo "[1/3] Verifying SHA-256 checksum manifest..."
(cd "${BACKUP_DIR}" && sha256sum -c SHA256SUMS)

echo "[2/3] Restoring PostgreSQL database..."
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="${DATABASE_URL}" "${BACKUP_DIR}/magizh_smart_chit_prod.dump"

echo "[3/3] Restoring private payment proofs to ${UPLOAD_DIR}..."
mkdir -p "${UPLOAD_DIR}"
chmod 700 "${UPLOAD_DIR}"
tar -xzf "${BACKUP_DIR}/private_uploads.tar.gz" -C "${UPLOAD_DIR}"

echo "Restore complete. Start magizh-smart-chit.service and verify /chit/api/v1/health."
