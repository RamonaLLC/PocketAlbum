import type { DatabaseSync } from 'node:sqlite';

// One canonical key for all account creation, self-edits and administrator edits.
// Normalize compatibility characters and Unicode case (including e.g. ß/SS).
export function usernameKey(name: string) {
  return name.trim().normalize('NFKC').toUpperCase().toLowerCase().normalize('NFKC');
}

export function validUsername(name: unknown): name is string {
  return typeof name === 'string' && name.trim().length >= 3 && name.trim().length <= 40 &&
    !/[\p{Cc}\p{Cf}]/u.test(name) && /[\p{L}\p{N}]/u.test(name);
}

function fit(value: string, max: number) {
  let result = '';
  for (const ch of value) {
    if (result.length + ch.length > max) break;
    result += ch;
  }
  return result;
}

function namePart(value: unknown) {
  if (typeof value !== 'string' || value.length > 200 || /[\p{Cc}\p{Cf}]/u.test(value)) return '';
  const cleaned = value.trim().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}'’\-]+/gu, '_').replace(/^_+|_+$/g, '');
  return /\p{L}/u.test(cleaned) ? cleaned : '';
}

export function nameUsername(first: unknown, last: unknown): string | null {
  const given = namePart(first), family = namePart(last);
  if (!given || !family) return null;
  // Retain both components, even if the supplied names are long.
  const base = fit(given, 19) + '_' + fit(family, 20);
  return validUsername(base) ? base : null;
}

export function usernameFromDisplayName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parts = value.trim().split(/\s+/u);
  return parts.length >= 2 ? nameUsername(parts[0], parts.slice(1).join(' ')) : null;
}

export function usernameTaken(db: DatabaseSync, name: string, exceptId = '') {
  return !!db.prepare('SELECT 1 FROM users WHERE username_key=? AND id<>?').get(usernameKey(name), exceptId);
}

export function usernameWithSuffix(base: string, number: number) {
  const suffix = number === 0 ? '' : String(number);
  return fit(base, 40 - suffix.length) + suffix;
}

export function availableUsername(db: DatabaseSync, base: string) {
  for (let number = 0; ; number++) {
    const candidate = usernameWithSuffix(base, number);
    if (!usernameTaken(db, candidate)) return candidate;
  }
}

export function usernameConflict(error: unknown) {
  return error instanceof Error && /UNIQUE constraint failed: users\.(username_key|username)/.test(error.message);
}

// Existing profiles keep their names unless there is already a collision.
// The oldest profile wins; only colliding names acquire a numeric suffix.
// IDs, permissions, collections and relationships remain unchanged.
export function initUsernameUniqueness(db: DatabaseSync) {
  db.exec('SAVEPOINT usernames_schema');
  try {
    if (!db.prepare("PRAGMA table_info('users')").all().some(row => row.name === 'username_key')) {
      db.exec('ALTER TABLE users ADD COLUMN username_key TEXT');
      const rows = db.prepare('SELECT id,username FROM users ORDER BY created_at,id').all() as {id:string;username:string}[];
      const reserved = new Set(rows.map(row => usernameKey(row.username)));
      const assigned = new Set<string>();
      const update = db.prepare('UPDATE users SET username=?,username_key=? WHERE id=?');
      for (const row of rows) {
        let name = row.username;
        let key = usernameKey(name);
        if (assigned.has(key)) {
          let number = 1;
          do { name = usernameWithSuffix(row.username.trim(), number++); key = usernameKey(name); }
          while (reserved.has(key) || assigned.has(key));
        }
        update.run(name,key,row.id);
        assigned.add(key);
      }
    }
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_unique_username_key ON users(username_key);
      CREATE TRIGGER IF NOT EXISTS users_require_username_key_insert BEFORE INSERT ON users
      WHEN NEW.username_key IS NULL OR NEW.username_key='' BEGIN SELECT RAISE(ABORT,'Username key required'); END;
      CREATE TRIGGER IF NOT EXISTS users_require_username_key_update BEFORE UPDATE OF username,username_key ON users
      WHEN NEW.username_key IS NULL OR NEW.username_key='' BEGIN SELECT RAISE(ABORT,'Username key required'); END;`);
    db.exec('RELEASE usernames_schema');
  } catch (error) {
    db.exec('ROLLBACK TO usernames_schema; RELEASE usernames_schema');
    throw error;
  }
}
