import { existsSync } from 'node:fs';
import { provisionOwnerAdmin } from '../server/ownerAdmin.ts';

// Explicitly require an existing database and a Firebase UID independently
// confirmed by the project owner. Do not initialize/seed another database.
const path = process.env.POCKETALBUM_DB_PATH;
const uid = process.env.POCKETALBUM_OWNER_FIREBASE_UID;
if (!path || path === ':memory:' || !existsSync(path) || !uid || uid.length > 128 || /\s/.test(uid)) {
  throw new Error('Provide an existing POCKETALBUM_DB_PATH and verified POCKETALBUM_OWNER_FIREBASE_UID.');
}
const { db } = await import('../server/db.ts');
try {
  if (!provisionOwnerAdmin(db, uid, uid)) throw new Error('No verified local account mapping for that Firebase UID. Sign in first.');
  console.log('Verified owner account has administrator and moderator access.');
} finally { db.close(); }
