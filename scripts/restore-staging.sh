#!/usr/bin/env bash
# ==============================================================================
# MAGIZH SMART CHIT — Staging Backup Verification & Restore Script
# Verifies SHA-256 checksum before restoring into the isolated Staging database.
# ==============================================================================
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Usage: $0 <path-to-backup-directory>"
  exit 1
fi

BACKUP_DIR="$1"
DUMP_FILE="${BACKUP_DIR}/magizh_chit_staging.dump"
SUM_FILE="${BACKUP_DIR}/SHA256SUMS"
PG_CONTAINER="${PG_CONTAINER:-magizh-smart-chit-postgres-staging}"
PG_USER="${STAGING_POSTGRES_USER:-magizh_chit_staging}"
PG_DB="${STAGING_POSTGRES_DB:-magizh_chit_staging}"

if [ ! -f "${DUMP_FILE}" ] || [ ! -f "${SUM_FILE}" ]; then
  echo "ERROR: Missing dump or SHA256SUMS in ${BACKUP_DIR}"
  exit 1
fi

echo "[1/2] Verifying SHA-256 integrity..."
(cd "${BACKUP_DIR}" && sha256sum -c SHA256SUMS)

echo "[2/2] Restoring verified dump into Staging database (${PG_DB})..."
docker exec -i "${PG_CONTAINER}" pg_restore -U "${PG_USER}" -d "${PG_DB}" --clean --if-exists --no-owner \
  < "${DUMP_FILE}"

echo "Staging restore complete and verified."
