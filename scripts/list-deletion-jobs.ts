import { existsSync } from 'node:fs';
const path = process.env.POCKETALBUM_DB_PATH;
if (!path || path === ':memory:' || !existsSync(path)) throw new Error('Existing POCKETALBUM_DB_PATH required.');
const { db } = await import('../server/db.ts');
try {
  const jobs = db.prepare('SELECT requested_at, firebase_deleted, local_deleted, last_error FROM account_deletion_jobs ORDER BY requested_at').all();
  const pendingPosts = db.prepare('SELECT DISTINCT facebook_post_id FROM external_post_deletions ORDER BY facebook_post_id').all();
  console.log(JSON.stringify({ jobs, pendingPosts }, null, 2));
} finally { db.close(); }
