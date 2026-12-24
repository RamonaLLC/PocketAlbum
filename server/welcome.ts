import { db } from './db.ts';

// Only the first request for an existing account claims the welcome.
export function claimWelcome(userId: string): boolean | null {
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) return null;
  const result = db.prepare('INSERT OR IGNORE INTO user_welcome_seen (user_id, seen_at) VALUES (?, ?)')
    .run(userId, new Date().toISOString());
  return Number(result.changes) === 1;
}
