#!/usr/bin/env bash
# Backup MongoDB database to compressed archive using mongodump.
# Requires env vars: MONGODB_URL, MONGODB_DB

set -euo pipefail

# Load .env if present
if [ -f "$(dirname "$0")/../.env" ]; then
  # shellcheck disable=SC1091
  source "$(dirname "$0")/../.env"
fi

if [ -z "${MONGODB_URL:-}" ] || [ -z "${MONGODB_DB:-}" ]; then
  echo "Error: MONGODB_URL and MONGODB_DB must be set."
  exit 1
fi

if ! command -v mongodump >/dev/null 2>&1; then
  echo "Error: mongodump is not installed or not in PATH. Please install MongoDB Database Tools."
  exit 1
fi

BACKUP_DIR="$(cd "$(dirname "$0")/../" && pwd)/backups"
mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +'%Y%m%d_%H%M%S')"
ARCHIVE_PATH="${BACKUP_DIR}/${MONGODB_DB}_${TIMESTAMP}.gz"

echo "Starting backup..."
echo " - URL: ${MONGODB_URL}"
echo " - DB : ${MONGODB_DB}"
echo " - Out: ${ARCHIVE_PATH}"

mongodump \
  --uri="${MONGODB_URL}" \
  --db="${MONGODB_DB}" \
  --archive="${ARCHIVE_PATH}" \
  --gzip

echo "Backup completed: ${ARCHIVE_PATH}"
