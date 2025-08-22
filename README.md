# database_store (MongoDB)

This container provides the MongoDB data store for the Solana-based medical prescription application. It manages:

- Collections:
  - users
  - roles
  - prescriptions
  - audits
- JSON-schema validation for write safety
- Indexes optimized for common queries
- Basic scaffolding for secure metadata storage (application-level encryption envelope)
- Backup and restore scripts

Environment Variables (defined by platform):
- MONGODB_URL
- MONGODB_DB

A `.env.example` is included for local development. Do not commit real credentials. Copy it to `.env` and update values as needed.

## Quick Start

1. Ensure MongoDB is running. This workspace includes a helper `startup.sh` which may already be used in your environment.
2. Prepare environment variables:
   - Copy `.env.example` to `.env` and update values.
3. Initialize schema, validators, and indexes:
   - bash scripts/init_db.sh

This uses `mongosh` to run `scripts/init_db.js`, applying validators and indexes idempotently, and seeding default roles.

## Collections and Schemas

The initialization script enforces JSON schema validation (moderate level) to protect critical fields and data types.

### users

- Required: `email`, `password_hash`, `status`, `created_at`
- Fields:
  - `email` (string, unique, case-insensitive)
  - `password_hash` (string, hashed by backend)
  - `public_key` (string, optional, Solana address; unique if present)
  - `full_name` (string, optional)
  - `role_ids` (array of ObjectId -> roles._id)
  - `status` (active|suspended)
  - `created_at`, `updated_at`
  - `security_meta` (object, optional; store only encrypted/opaque data)

Indexes:
- Unique: `email` (collation `en`, strength 2 for case-insensitive)
- Unique sparse: `public_key`
- `role_ids`
- `created_at` desc

### roles

- Required: `name`, `permissions`, `created_at`
- Fields:
  - `name` (unique; doctor | pharmacist | admin)
  - `permissions` (string array)
  - `created_at`, `updated_at`

Indexes:
- Unique: `name`
- `created_at` desc

Seeder:
- doctor: prescription:create, prescription:view, prescription:list, prescription:cancel
- pharmacist: prescription:view, prescription:list, prescription:dispense, prescription:verify
- admin: user:manage, role:manage, prescription:list, audit:view, system:config

### prescriptions

- Required: `doctor_id`, `patient_name`, `issue_date`, `status`, `created_at`
- Fields:
  - `doctor_id` (ObjectId -> users._id)
  - `pharmacist_id` (ObjectId -> users._id, optional)
  - `patient_name`, `patient_dob`
  - `medications[]` items: `drug_name`, `dosage`, `quantity`, `instructions?`
  - `notes?`
  - `status` (issued|dispensed|cancelled|expired)
  - `issue_date`, `dispensed_at?`, `expires_at?`
  - Blockchain: `tx_signature?`, `verification_hash?`
  - `meta_encrypted?`:
    - `version`, `alg`, `nonce`, `ciphertext`, `aad?`
  - `created_at`, `updated_at?`

Indexes:
- `{ doctor_id: 1, issue_date: -1 }`
- `{ status: 1, issue_date: -1 }`
- Unique sparse: `{ tx_signature: 1 }`
- Unique: `{ verification_hash: 1 }`
- `{ pharmacist_id: 1, dispensed_at: -1 }`
- `created_at` desc

Security Note:
- Do NOT store plaintext PHI or credentials. Use application-level encryption and store opaque envelopes in `meta_encrypted`.

### audits

- Required: `action`, `entity`, `entity_id`, `timestamp`
- Fields:
  - `user_id?` (actor)
  - `action` (string)
  - `entity` (string; e.g., prescription|user|role)
  - `entity_id` (ObjectId)
  - `ip?`, `user_agent?`
  - `details?` (object)
  - `timestamp` (date)

Indexes:
- `{ entity: 1, entity_id: 1, timestamp: -1 }`
- `{ user_id: 1, timestamp: -1 }`
- `timestamp` desc

## Backup and Restore

The scripts rely on MongoDB Database Tools being installed (`mongodump`, `mongorestore`).

- Backup:
  - bash scripts/backup.sh
  - Produces: `backups/<db>_YYYYMMDD_HHMMSS.gz`

- Restore:
  - bash scripts/restore.sh backups/<archive.gz>

Both scripts read `MONGODB_URL` and `MONGODB_DB` from the environment or `.env`.

## Integration Notes (Backend API)

- Connection: use the environment variables provided by the platform:
  - MONGODB_URL
  - MONGODB_DB
- Authentication and encryption are handled in the backend; this database enforces schema and provides secure storage fields.
- Recommended backend patterns:
  - Hash passwords with a strong algorithm (e.g., Argon2/bcrypt) before storage.
  - Use application-layer encryption for sensitive metadata and store only the envelope in `meta_encrypted`.
  - For email uniqueness, write and query with the same collation (`{ locale: "en", strength: 2 }`) or normalize to lowercase before storing/validating.
  - When writing transaction signatures or verification hashes, uniqueness constraints in this DB will prevent duplicates.

## Troubleshooting

- If initialization fails, verify:
  - `mongosh` is installed and on PATH.
  - `MONGODB_URL` includes credentials and `authSource` as needed.
  - The MongoDB instance is reachable and the user has privileges to create/modify collections and indexes.
