/**
 * MongoDB initialization script (to be executed with mongosh).
 * - Creates collections: users, roles, prescriptions, audits
 * - Applies JSON schema validators
 * - Creates indexes (unique and compound) optimized for expected queries
 * - Seeds default roles if they do not exist
 *
 * Usage:
 *   Ensure environment variables are available:
 *     MONGODB_URL, MONGODB_DB
 *
 *   Example run:
 *     mongosh --file database_store/scripts/init_db.js
 *   or using wrapper:
 *     bash database_store/scripts/init_db.sh
 */

// Helper: get env safely (mongosh provides `process.env`)
function envOrThrow(name) {
  const v = (typeof process !== 'undefined' && process.env && process.env[name]) ? process.env[name] : null;
  if (!v) {
    throw new Error(`Missing environment variable ${name}. Please set it or source .env`);
  }
  return v;
}

const MONGODB_URL = envOrThrow('MONGODB_URL');
const MONGODB_DB = envOrThrow('MONGODB_DB');

// Connect
// new Mongo() is available in mongosh
const conn = new Mongo(MONGODB_URL);
const db = conn.getDB(MONGODB_DB);

print(`Connected to ${MONGODB_URL}`);
print(`Using database: ${MONGODB_DB}`);

// Helper: create or modify collection with validator
function ensureCollection(name, validator) {
  const exists = db.getCollectionNames().includes(name);
  if (!exists) {
    print(`Creating collection: ${name}`);
    db.createCollection(name, {
      validator,
      validationLevel: "moderate",
      validationAction: "error"
    });
  } else {
    print(`Applying validator to existing collection: ${name}`);
    db.runCommand({
      collMod: name,
      validator,
      validationLevel: "moderate",
      validationAction: "error"
    });
  }
}

// USERS collection
const usersValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["email", "password_hash", "status", "created_at"],
    additionalProperties: true,
    properties: {
      _id: { bsonType: "objectId" },
      email: {
        bsonType: "string",
        description: "User email (unique, case-insensitive).",
        // basic email-like pattern
        pattern: "^\\S+@\\S+\\.\\S+$"
      },
      password_hash: {
        bsonType: "string",
        description: "Hashed password (never store plaintext).",
        minLength: 30
      },
      public_key: {
        bsonType: ["string", "null"],
        description: "Solana public key/address (base58), optional but unique if present."
      },
      full_name: {
        bsonType: ["string", "null"],
        description: "User full name (display)."
      },
      role_ids: {
        bsonType: ["array"],
        description: "Array of Role _id references.",
        items: { bsonType: "objectId" }
      },
      status: {
        enum: ["active", "suspended"],
        description: "Account status."
      },
      created_at: { bsonType: "date" },
      updated_at: { bsonType: ["date", "null"] },
      // Optional tfa secret or other security metadata should be stored encrypted by the backend.
      security_meta: {
        bsonType: ["object", "null"],
        description: "Optional opaque security metadata, preferably encrypted at app layer.",
      }
    }
  }
};
ensureCollection("users", usersValidator);

// ROLES collection
const rolesValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["name", "permissions", "created_at"],
    additionalProperties: true,
    properties: {
      _id: { bsonType: "objectId" },
      name: {
        bsonType: "string",
        description: "Role name (unique): doctor | pharmacist | admin"
      },
      permissions: {
        bsonType: "array",
        description: "List of permission identifiers.",
        items: { bsonType: "string" }
      },
      created_at: { bsonType: "date" },
      updated_at: { bsonType: ["date", "null"] }
    }
  }
};
ensureCollection("roles", rolesValidator);

// PRESCRIPTIONS collection
// Secure metadata envelope (application-level encryption recommended)
// meta_encrypted:
//   - version: string
//   - alg: string (e.g., 'xchacha20-poly1305')
//   - nonce: string (base64/base58)
//   - ciphertext: string (base64/base58)
//   - aad: string (optional associated data)
const prescriptionsValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["doctor_id", "patient_name", "issue_date", "status", "created_at"],
    additionalProperties: true,
    properties: {
      _id: { bsonType: "objectId" },
      doctor_id: { bsonType: "objectId", description: "Reference to users._id (doctor)" },
      pharmacist_id: { bsonType: ["objectId", "null"], description: "Reference to users._id (pharmacist who dispensed), optional." },
      patient_name: { bsonType: "string" },
      patient_dob: { bsonType: ["date", "null"] },
      medications: {
        bsonType: "array",
        description: "List of prescribed medications",
        items: {
          bsonType: "object",
          required: ["drug_name", "dosage", "quantity"],
          properties: {
            drug_name: { bsonType: "string" },
            dosage: { bsonType: "string" },       // e.g., "500mg twice daily"
            quantity: { bsonType: "string" },     // e.g., "30 tablets"
            instructions: { bsonType: ["string", "null"] }
          }
        }
      },
      notes: { bsonType: ["string", "null"] },
      status: {
        enum: ["issued", "dispensed", "cancelled", "expired"],
        description: "State of the prescription"
      },
      issue_date: { bsonType: "date" },
      dispensed_at: { bsonType: ["date", "null"] },
      expires_at: { bsonType: ["date", "null"] },
      // Blockchain-related metadata
      tx_signature: {
        bsonType: ["string", "null"],
        description: "Solana transaction signature for on-chain recording."
      },
      verification_hash: {
        bsonType: ["string", "null"],
        description: "Deterministic hash used to verify the prescription off-chain."
      },
      // Encrypted metadata envelope (application-level encryption recommended)
      meta_encrypted: {
        bsonType: ["object", "null"],
        properties: {
          version: { bsonType: "string" },
          alg: { bsonType: "string" },
          nonce: { bsonType: "string" },
          ciphertext: { bsonType: "string" },
          aad: { bsonType: ["string", "null"] }
        },
        description: "Opaque encrypted metadata; do not store plaintext sensitive PHI."
      },
      created_at: { bsonType: "date" },
      updated_at: { bsonType: ["date", "null"] }
    }
  }
};
ensureCollection("prescriptions", prescriptionsValidator);

// AUDITS collection
const auditsValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["action", "entity", "entity_id", "timestamp"],
    additionalProperties: true,
    properties: {
      _id: { bsonType: "objectId" },
      user_id: { bsonType: ["objectId", "null"], description: "User performing the action (if any)" },
      action: { bsonType: "string", description: "Action type, e.g., CREATE_PRESCRIPTION" },
      entity: { bsonType: "string", description: "Entity type, e.g., prescription | user | role" },
      entity_id: { bsonType: "objectId", description: "Target entity _id" },
      ip: { bsonType: ["string", "null"] },
      user_agent: { bsonType: ["string", "null"] },
      details: { bsonType: ["object", "null"], description: "Additional structured details" },
      timestamp: { bsonType: "date" }
    }
  }
};
ensureCollection("audits", auditsValidator);

// Indexes
print("Creating indexes...");

// Users indexes
db.users.createIndexes([
  { key: { email: 1 }, name: "email_unique_ci", unique: true, collation: { locale: "en", strength: 2 } },
  { key: { public_key: 1 }, name: "public_key_unique", unique: true, sparse: true },
  { key: { role_ids: 1 }, name: "role_ids_idx" },
  { key: { created_at: -1 }, name: "users_created_at_desc" }
]);

// Roles indexes
db.roles.createIndexes([
  { key: { name: 1 }, name: "role_name_unique", unique: true },
  { key: { created_at: -1 }, name: "roles_created_at_desc" }
]);

// Prescriptions indexes
db.prescriptions.createIndexes([
  { key: { doctor_id: 1, issue_date: -1 }, name: "doctor_issueDate" },
  { key: { status: 1, issue_date: -1 }, name: "status_issueDate" },
  { key: { tx_signature: 1 }, name: "tx_signature_unique", unique: true, sparse: true },
  { key: { verification_hash: 1 }, name: "verification_hash_unique", unique: true },
  { key: { pharmacist_id: 1, dispensed_at: -1 }, name: "pharmacist_dispensedAt" },
  { key: { created_at: -1 }, name: "prescriptions_created_at_desc" }
]);

// Audits indexes
db.audits.createIndexes([
  { key: { entity: 1, entity_id: 1, timestamp: -1 }, name: "entity_entityId_timestamp" },
  { key: { user_id: 1, timestamp: -1 }, name: "user_timestamp" },
  { key: { timestamp: -1 }, name: "audits_timestamp_desc" }
]);

// Seed default roles (idempotent)
function upsertRole(name, permissions) {
  const now = new Date();
  const existing = db.roles.findOne({ name });
  if (!existing) {
    print(`Seeding role: ${name}`);
    db.roles.insertOne({ name, permissions, created_at: now, updated_at: now });
  } else {
    // keep permissions up to date but don't overwrite unknown additions
    const mergedPerms = Array.from(new Set([...(existing.permissions || []), ...permissions]));
    db.roles.updateOne(
      { _id: existing._id },
      { $set: { permissions: mergedPerms, updated_at: now } }
    );
  }
}

upsertRole("doctor", [
  "prescription:create",
  "prescription:view",
  "prescription:list",
  "prescription:cancel"
]);

upsertRole("pharmacist", [
  "prescription:view",
  "prescription:list",
  "prescription:dispense",
  "prescription:verify"
]);

upsertRole("admin", [
  "user:manage",
  "role:manage",
  "prescription:list",
  "audit:view",
  "system:config"
]);

print("Database initialization complete.");
