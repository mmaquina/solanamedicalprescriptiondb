#!/usr/bin/env bash
# Restore MongoDB database from compressed archive using mongorestore.
# Requires env vars: MONGODB_URL, MONGODB_DB
# Usage:
#   bash database_store/scripts/restore.sh path/to/archive.gz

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

ARCHIVE_PATH="${1:-}"
if [ -z "${ARCHIVE_PATH}" ]; then
  echo "Usage: $0 path/to/archive.gz"
  exit 1
fi

if [ ! -f "${ARCHIVE_PATH}" ]; then
  echo "Error: Archive not found at ${ARCHIVE_PATH}"
  exit 1
fi

if ! command -v mongorestore >/dev/null 2>&1; then
  echo "Error: mongorestore is not installed or not in PATH. Please install MongoDB Database Tools."
  exit 1
fi

echo "Starting restore..."
echo " - URL: ${MONGODB_URL}"
echo " - DB : ${MONGODB_DB}"
echo " - Src: ${ARCHIVE_PATH}"

# Drop the target database first if you need a clean restore; uncomment to enable:
# echo "Dropping target database ${MONGODB_DB} before restore..."
# mongosh "${MONGODB_URL}" --quiet --eval "db.getSiblingDB('${MONGODB_DB}').dropDatabase()"

mongorestore \
  --uri="${MONGODB_URL}" \
  --nsFrom="${MONGODB_DB}.*" \
  --nsTo="${MONGODB_DB}.*" \
  --archive="${ARCHIVE_PATH}" \
  --gzip \
  --stopOnError

echo "Restore completed successfully."
