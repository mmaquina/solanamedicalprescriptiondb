#!/usr/bin/env bash
# Initialize MongoDB collections, validators, and indexes.
# This script requires MONGODB_URL and MONGODB_DB to be set.
# You can copy .env.example to .env and fill in values, then source it.

set -euo pipefail

# Load .env if present
if [ -f "$(dirname "$0")/../.env" ]; then
  # shellcheck disable=SC1091
  source "$(dirname "$0")/../.env"
fi

if [ -z "${MONGODB_URL:-}" ] || [ -z "${MONGODB_DB:-}" ]; then
  echo "Error: MONGODB_URL and MONGODB_DB must be set."
  echo "Optionally create database_store/.env from .env.example and update values:"
  echo "  cp database_store/.env.example database_store/.env"
  echo "  $EDITOR database_store/.env"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
INIT_SCRIPT="${SCRIPT_DIR}/init_db.js"

if ! command -v mongosh >/dev/null 2>&1; then
  echo "Error: mongosh is not installed or not in PATH. Please install MongoDB Shell."
  exit 1
fi

echo "Running database initialization with mongosh..."
echo " - URL: ${MONGODB_URL}"
echo " - DB : ${MONGODB_DB}"
MONGODB_URL="${MONGODB_URL}" MONGODB_DB="${MONGODB_DB}" mongosh --quiet --file "${INIT_SCRIPT}"

echo "Initialization completed successfully."
