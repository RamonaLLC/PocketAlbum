import type { DatabaseSync } from 'node:sqlite';

// Only a server operator may configure this immutable Firebase identity.
// Never elevate someone based on a profile name, email form or client payload.
export function provisionOwnerAdmin(db: DatabaseSync, firebaseUid: string, configuredUid?: string): boolean {
  if (!configuredUid || firebaseUid !== configuredUid) return false;
  const mapping = db.prepare('SELECT user_id FROM auth_identities WHERE firebase_uid = ?').get(firebaseUid);
  if (!mapping) return false;
  const updated = db.prepare('UPDATE users SET is_admin = 1, is_mod = 1 WHERE id = ?')
    .run(String(mapping.user_id));
  return updated.changes === 1 || updated.changes === 1n;
}
