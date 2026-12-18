#!/usr/bin/env bash
# ==============================================================================
# MAGIZH SMART CHIT — Isolated Staging Backup Script
# Creates a timestamped PostgreSQL custom-format dump + SHA-256 manifest.
# NEVER run against or share paths with Production or Magizh Shopping / B5.
# ==============================================================================
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-./backups/staging}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
PG_CONTAINER="${PG_CONTAINER:-magizh-smart-chit-postgres-staging}"
PG_USER="${STAGING_POSTGRES_USER:-magizh_chit_staging}"
PG_DB="${STAGING_POSTGRES_DB:-magizh_chit_staging}"

mkdir -p "${OUT_DIR}"

echo "[1/2] Dumping Staging PostgreSQL database (${PG_DB})..."
docker exec -t "${PG_CONTAINER}" pg_dump -U "${PG_USER}" -d "${PG_DB}" --format=custom --no-owner \
  > "${OUT_DIR}/magizh_chit_staging.dump"

echo "[2/2] Generating SHA-256 checksum manifest..."
sha256sum "${OUT_DIR}/magizh_chit_staging.dump" > "${OUT_DIR}/SHA256SUMS"

echo "Staging backup complete: ${OUT_DIR}"
ls -lh "${OUT_DIR}"
